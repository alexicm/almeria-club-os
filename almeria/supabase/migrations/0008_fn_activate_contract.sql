-- 0008_fn_activate_contract.sql — ativação de contrato com RELEASE_INITIAL
create or replace function fn_activate_contract(p_contract_id uuid)
returns contracts
language plpgsql security definer set search_path = public as $$
declare v_contract contracts;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then
    raise exception 'forbidden: requer MANAGER/ADMIN';
  end if;

  select * into v_contract from contracts where id = p_contract_id for update;
  if not found then raise exception 'contrato inexistente'; end if;
  if v_contract.status = 'active' then
    return v_contract;  -- idempotente
  end if;
  if v_contract.status not in ('draft','pending_signature') then
    raise exception 'contrato nao pode ser ativado a partir de %', v_contract.status;
  end if;

  update contracts set status='active', activated_at=now() where id=p_contract_id
    returning * into v_contract;

  insert into ledger_entries(contract_id, entry_type, valor_signed, ref_table, ref_id, created_by)
    values (p_contract_id, 'RELEASE_INITIAL', v_contract.valor_contratado, 'contracts', p_contract_id, auth.uid());

  insert into audit_log(entidade, entidade_id, acao, antes, depois, autor, motivo)
    values ('contracts', p_contract_id, 'activate',
            jsonb_build_object('status','draft'),
            jsonb_build_object('status','active','release', v_contract.valor_contratado),
            auth.uid(), 'ativacao de contrato');

  return v_contract;
end; $$;
