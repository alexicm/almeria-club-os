-- 0015_review_fixes.sql — correções da revisão final
-- C1/I1: escopo de casa estrito. Quando p_house_id é informado, exige match EXATO
-- (não basta ter uma linha de papel com house_id NULL). Checagens globais passam
-- p_house_id = null e continuam casando qualquer linha do papel.
create or replace function fn_has_role(p_role role_code, p_house_id uuid default null)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur
    join roles r on r.id = ur.role_id
    where ur.user_id = auth.uid()
      and r.code = p_role
      and (p_house_id is null or ur.house_id = p_house_id)
  );
$$;

-- I2: máscara de CPF padrão (mostra só os 2 últimos dígitos).
-- I3: exige ao menos um critério de busca e nome com >= 3 chars (evita enumeração total).
create or replace function fn_lookup_consumer(p_cpf text default null, p_nome text default null)
returns table(consumer_type consumer_type, consumer_id uuid, nome text,
              cpf_mascarado text, foto_url text, titular text)
language plpgsql stable security definer set search_path=public as $$
declare v_cpf text := nullif(regexp_replace(coalesce(p_cpf,''),'\D','','g'),'');
        v_nome text := nullif(trim(coalesce(p_nome,'')),'');
begin
  if not fn_has_role('PDV_OPERATOR') then raise exception 'forbidden'; end if;
  if v_cpf is null and v_nome is null then
    raise exception 'informe CPF ou nome para a busca'; end if;
  if v_cpf is null and length(v_nome) < 3 then
    raise exception 'nome deve ter ao menos 3 caracteres'; end if;
  return query
    select 'investor'::consumer_type, i.id, p.nome,
           '***.***.***-'||right(p.cpf,2) as cpf_mascarado, p.foto_url, p.nome as titular
    from investors i join profiles p on p.id=i.profile_id
    where (v_cpf is null or p.cpf = v_cpf)
      and (v_nome is null or p.nome ilike '%'||v_nome||'%')
  union all
    select 'sub_user'::consumer_type, s.id, p.nome,
           '***.***.***-'||right(p.cpf,2), p.foto_url, tp.nome as titular
    from sub_users s join profiles p on p.id=s.profile_id
    join investors inv on inv.id=s.investor_id join profiles tp on tp.id=inv.profile_id
    where (v_cpf is null or p.cpf = v_cpf)
      and (v_nome is null or p.nome ilike '%'||v_nome||'%');
end; $$;

-- M3: guardas de status (subusuário/investidor bloqueado não transaciona).
create or replace function fn_pdv_create_transaction(
  p_token text, p_house_id uuid, p_valor numeric, p_pedido jsonb default '{}'::jsonb)
returns transactions
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_ct consumer_type; v_cid uuid; v_contract contracts; v_tx transactions;
  v_limit numeric; v_saldo numeric; v_allow_neg boolean; v_status text;
begin
  if not fn_has_role('PDV_OPERATOR', p_house_id) then raise exception 'forbidden'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'valor invalido'; end if;
  select consumer_type, consumer_id into v_ct, v_cid from fn_resolve_qr_token(p_token);

  if v_ct = 'investor' then
    select status into v_status from investors where id = v_cid;
    if v_status <> 'active' then raise exception 'investidor inativo'; end if;
    select c.* into v_contract from contracts c where c.investor_id = v_cid
      and c.status='active' order by c.activated_at desc limit 1;
  else
    select status into v_status from sub_users where id = v_cid;
    if v_status <> 'active' then raise exception 'subusuario bloqueado'; end if;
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

-- M1: estorno trava o contrato antes de checar/gravar (evita estorno duplicado concorrente).
create or replace function fn_request_refund(p_transaction_id uuid, p_motivo text)
returns refunds
language plpgsql security definer set search_path=public as $$
declare v_tx transactions; v_threshold numeric; v_ref refunds;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then raise exception 'forbidden'; end if;
  if p_motivo is null or length(trim(p_motivo))=0 then raise exception 'motivo obrigatorio'; end if;
  select * into v_tx from transactions where id=p_transaction_id;
  if not found then raise exception 'transacao inexistente'; end if;
  perform 1 from contracts where id = v_tx.contract_id for update;  -- trava o contrato
  select status into v_tx.status from transactions where id=p_transaction_id; -- releitura sob trava
  if v_tx.status = 'refunded' then raise exception 'transacao ja estornada'; end if;
  select (value)::numeric into v_threshold from app_settings where key='dual_approval_threshold';
  if v_tx.valor <= v_threshold then
    insert into refunds(transaction_id, contract_id, valor, motivo, status, requested_by, approved_at)
      values (v_tx.id, v_tx.contract_id, v_tx.valor, p_motivo, 'executed', auth.uid(), now())
      returning * into v_ref;
    insert into ledger_entries(contract_id, entry_type, valor_signed, ref_table, ref_id, created_by)
      values (v_tx.contract_id, 'REFUND', v_tx.valor, 'refunds', v_ref.id, auth.uid());
    update transactions set status='refunded' where id=v_tx.id;
    insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
      values ('refunds', v_ref.id, 'execute', jsonb_build_object('valor', v_tx.valor), auth.uid(), p_motivo);
  else
    insert into refunds(transaction_id, contract_id, valor, motivo, status, requested_by)
      values (v_tx.id, v_tx.contract_id, v_tx.valor, p_motivo, 'pending_approval', auth.uid())
      returning * into v_ref;
  end if;
  return v_ref;
end; $$;
