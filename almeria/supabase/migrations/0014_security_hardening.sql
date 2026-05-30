-- 0014_security_hardening.sql — fecha vazamento de saldo e reforça grants
-- (a) saldo interno: usado pelas funções de negócio; NUNCA exposto a clients
create or replace function fn_balance_internal(p_contract_id uuid)
returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(valor_signed), 0)::numeric(14,2)
  from ledger_entries where contract_id = p_contract_id;
$$;

-- (b) fn_get_balance: agora exige autorização (dono do contrato, MANAGER ou ADMIN)
create or replace function fn_get_balance(p_contract_id uuid)
returns numeric
language plpgsql stable security definer set search_path = public as $$
begin
  if not (
    fn_has_role('MANAGER') or fn_is_admin()
    or exists (select 1 from contracts c join investors i on i.id=c.investor_id
               where c.id = p_contract_id and i.profile_id = auth.uid())
  ) then
    raise exception 'forbidden';
  end if;
  return fn_balance_internal(p_contract_id);
end; $$;

-- (c) chamadores internos passam a usar fn_balance_internal (sem authz)
create or replace function fn_pdv_create_transaction(
  p_token text, p_house_id uuid, p_valor numeric, p_pedido jsonb default '{}'::jsonb)
returns transactions
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_ct consumer_type; v_cid uuid; v_contract contracts; v_tx transactions;
  v_limit numeric; v_saldo numeric; v_allow_neg boolean;
begin
  if not fn_has_role('PDV_OPERATOR', p_house_id) then raise exception 'forbidden'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'valor invalido'; end if;
  select consumer_type, consumer_id into v_ct, v_cid from fn_resolve_qr_token(p_token);
  if v_ct = 'investor' then
    select c.* into v_contract from contracts c where c.investor_id = v_cid
      and c.status='active' order by c.activated_at desc limit 1;
  else
    select c.* into v_contract from contracts c
      join sub_users s on s.investor_id = c.investor_id
      where s.id = v_cid and c.status='active' order by c.activated_at desc limit 1;
  end if;
  if v_contract.id is null then raise exception 'contrato ativo nao encontrado'; end if;
  perform 1 from contracts where id = v_contract.id for update;
  if v_ct = 'sub_user' then
    select limite_por_transacao into v_limit from sub_users where id = v_cid;
    if p_valor > v_limit then raise exception 'limite por transacao excedido'; end if;
  end if;
  v_saldo := fn_balance_internal(v_contract.id);
  select (value)::boolean into v_allow_neg from app_settings where key='allow_negative_balance';
  if (v_saldo - p_valor) < 0 and not coalesce(v_allow_neg,false) then
    raise exception 'saldo insuficiente: disponivel %, requisitado %', v_saldo, p_valor;
  end if;
  insert into transactions(contract_id, consumer_type, consumer_id, house_id, operator_id,
                           valor, pedido, status)
    values (v_contract.id, v_ct, v_cid, p_house_id, auth.uid(), p_valor, p_pedido, 'approved')
    returning * into v_tx;
  insert into ledger_entries(contract_id, entry_type, valor_signed, ref_table, ref_id, created_by)
    values (v_contract.id, 'CONSUMPTION', -p_valor, 'transactions', v_tx.id, auth.uid());
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('transactions', v_tx.id, 'create',
            jsonb_build_object('valor', p_valor, 'contract', v_contract.id), auth.uid(), 'consumo PDV');
  return v_tx;
end; $$;

create or replace function fn_request_adjustment(p_contract_id uuid, p_valor numeric, p_motivo text)
returns credit_adjustments
language plpgsql security definer set search_path=public as $$
declare v_threshold numeric; v_adj credit_adjustments; v_saldo numeric; v_allow boolean;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then raise exception 'forbidden'; end if;
  if p_motivo is null or length(trim(p_motivo))=0 then raise exception 'motivo obrigatorio'; end if;
  select (value)::numeric into v_threshold from app_settings where key='dual_approval_threshold';
  perform 1 from contracts where id = p_contract_id for update;
  if p_valor < 0 then
    v_saldo := fn_balance_internal(p_contract_id);
    select (value)::boolean into v_allow from app_settings where key='allow_negative_balance';
    if (v_saldo + p_valor) < 0 and not coalesce(v_allow,false) then
      raise exception 'ajuste deixaria saldo negativo'; end if;
  end if;
  if abs(p_valor) <= v_threshold then
    insert into credit_adjustments(contract_id, valor_signed, motivo, status, requested_by, approved_at)
      values (p_contract_id, p_valor, p_motivo, 'executed', auth.uid(), now())
      returning * into v_adj;
    perform fn_apply_adjustment_ledger(v_adj);
  else
    insert into credit_adjustments(contract_id, valor_signed, motivo, status, requested_by)
      values (p_contract_id, p_valor, p_motivo, 'pending_approval', auth.uid())
      returning * into v_adj;
  end if;
  return v_adj;
end; $$;

create or replace function fn_approve_adjustment(p_adjustment_id uuid)
returns credit_adjustments
language plpgsql security definer set search_path=public as $$
declare v_adj credit_adjustments; v_saldo numeric; v_allow boolean;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then raise exception 'forbidden'; end if;
  select * into v_adj from credit_adjustments where id=p_adjustment_id for update;
  if not found then raise exception 'ajuste inexistente'; end if;
  if v_adj.status <> 'pending_approval' then raise exception 'ajuste nao esta pendente'; end if;
  if v_adj.requested_by = auth.uid() then raise exception 'aprovador deve ser diferente do solicitante'; end if;
  perform 1 from contracts where id = v_adj.contract_id for update;
  if v_adj.valor_signed < 0 then
    v_saldo := fn_balance_internal(v_adj.contract_id);
    select (value)::boolean into v_allow from app_settings where key='allow_negative_balance';
    if (v_saldo + v_adj.valor_signed) < 0 and not coalesce(v_allow,false) then
      raise exception 'ajuste deixaria saldo negativo'; end if;
  end if;
  update credit_adjustments set status='executed', approved_by=auth.uid(), approved_at=now()
    where id=p_adjustment_id returning * into v_adj;
  perform fn_apply_adjustment_ledger(v_adj);
  return v_adj;
end; $$;

-- (d) search_path fixo no trigger de imutabilidade
create or replace function fn_block_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Operacao % proibida em tabela imutavel %', tg_op, tg_table_name;
end; $$;

-- (e) grants: helpers internos não-exponíveis; revoga anon/public nas funções de negócio
revoke execute on function fn_balance_internal(uuid) from public;
revoke execute on function fn_apply_adjustment_ledger(credit_adjustments) from public;

revoke execute on function fn_get_balance(uuid) from public;
revoke execute on function fn_activate_contract(uuid) from public, anon;
revoke execute on function fn_generate_qr_token(consumer_type, uuid) from public, anon;
revoke execute on function fn_resolve_qr_token(text) from public, anon;
revoke execute on function fn_pdv_create_transaction(text, uuid, numeric, jsonb) from public, anon;
revoke execute on function fn_request_adjustment(uuid, numeric, text) from public, anon;
revoke execute on function fn_approve_adjustment(uuid) from public, anon;
revoke execute on function fn_request_refund(uuid, text) from public, anon;
revoke execute on function fn_approve_refund(uuid) from public, anon;
revoke execute on function fn_release_credit(uuid) from public, anon;
revoke execute on function fn_lookup_consumer(text, text) from public, anon;

grant execute on function fn_get_balance(uuid) to authenticated;
grant execute on function fn_activate_contract(uuid) to authenticated;
grant execute on function fn_generate_qr_token(consumer_type, uuid) to authenticated;
grant execute on function fn_resolve_qr_token(text) to authenticated;
grant execute on function fn_pdv_create_transaction(text, uuid, numeric, jsonb) to authenticated;
grant execute on function fn_request_adjustment(uuid, numeric, text) to authenticated;
grant execute on function fn_approve_adjustment(uuid) to authenticated;
grant execute on function fn_request_refund(uuid, text) to authenticated;
grant execute on function fn_approve_refund(uuid) to authenticated;
grant execute on function fn_release_credit(uuid) to authenticated;
grant execute on function fn_lookup_consumer(text, text) to authenticated;
-- fn_has_role / fn_is_admin permanecem executáveis (usadas dentro das policies de RLS).
