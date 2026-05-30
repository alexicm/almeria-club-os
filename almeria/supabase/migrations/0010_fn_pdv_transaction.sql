-- 0010_fn_pdv_transaction.sql — transação de consumo no PDV (núcleo financeiro)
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

  -- resolve token (uso único)
  select consumer_type, consumer_id into v_ct, v_cid from fn_resolve_qr_token(p_token);

  -- localizar contrato ativo do consumer
  if v_ct = 'investor' then
    select c.* into v_contract from contracts c where c.investor_id = v_cid
      and c.status='active' order by c.activated_at desc limit 1;
  else
    select c.* into v_contract from contracts c
      join sub_users s on s.investor_id = c.investor_id
      where s.id = v_cid and c.status='active' order by c.activated_at desc limit 1;
  end if;
  if v_contract.id is null then raise exception 'contrato ativo nao encontrado'; end if;

  -- TRAVA o contrato contra concorrência
  perform 1 from contracts where id = v_contract.id for update;

  -- limite do subusuário
  if v_ct = 'sub_user' then
    select limite_por_transacao into v_limit from sub_users where id = v_cid;
    if p_valor > v_limit then raise exception 'limite por transacao excedido'; end if;
  end if;

  -- valida saldo (não-negativo, salvo exceção admin parametrizada)
  v_saldo := fn_get_balance(v_contract.id);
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
