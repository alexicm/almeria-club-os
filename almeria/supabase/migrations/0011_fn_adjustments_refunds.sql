-- 0011_fn_adjustments_refunds.sql — ajustes e estornos com dual approval
create or replace function fn_apply_adjustment_ledger(p_adj credit_adjustments)
returns void language plpgsql security definer set search_path=public as $$
begin
  insert into ledger_entries(contract_id, entry_type, valor_signed, ref_table, ref_id, created_by)
    values (p_adj.contract_id, 'ADJUSTMENT', p_adj.valor_signed, 'credit_adjustments', p_adj.id, auth.uid());
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('credit_adjustments', p_adj.id, 'execute',
            jsonb_build_object('valor', p_adj.valor_signed), auth.uid(), p_adj.motivo);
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
    v_saldo := fn_get_balance(p_contract_id);
    select (value)::boolean into v_allow from app_settings where key='allow_negative_balance';
    if (v_saldo + p_valor) < 0 and not coalesce(v_allow,false) then
      raise exception 'ajuste deixaria saldo negativo'; end if;
  end if;

  if abs(p_valor) <= v_threshold then
    -- abaixo do limite: auto-executa, sem segundo aprovador (approved_by null por design)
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
    v_saldo := fn_get_balance(v_adj.contract_id);
    select (value)::boolean into v_allow from app_settings where key='allow_negative_balance';
    if (v_saldo + v_adj.valor_signed) < 0 and not coalesce(v_allow,false) then
      raise exception 'ajuste deixaria saldo negativo'; end if;
  end if;

  update credit_adjustments set status='executed', approved_by=auth.uid(), approved_at=now()
    where id=p_adjustment_id returning * into v_adj;
  perform fn_apply_adjustment_ledger(v_adj);
  return v_adj;
end; $$;

create or replace function fn_request_refund(p_transaction_id uuid, p_motivo text)
returns refunds
language plpgsql security definer set search_path=public as $$
declare v_tx transactions; v_threshold numeric; v_ref refunds;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then raise exception 'forbidden'; end if;
  if p_motivo is null or length(trim(p_motivo))=0 then raise exception 'motivo obrigatorio'; end if;
  select * into v_tx from transactions where id=p_transaction_id;
  if not found then raise exception 'transacao inexistente'; end if;
  if v_tx.status = 'refunded' then raise exception 'transacao ja estornada'; end if;
  select (value)::numeric into v_threshold from app_settings where key='dual_approval_threshold';

  if v_tx.valor <= v_threshold then
    -- abaixo do limite: auto-executa, sem segundo aprovador (approved_by null por design)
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

create or replace function fn_approve_refund(p_refund_id uuid)
returns refunds
language plpgsql security definer set search_path=public as $$
declare v_ref refunds;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then raise exception 'forbidden'; end if;
  select * into v_ref from refunds where id=p_refund_id for update;
  if not found then raise exception 'estorno inexistente'; end if;
  if v_ref.status <> 'pending_approval' then raise exception 'estorno nao esta pendente'; end if;
  if v_ref.requested_by = auth.uid() then raise exception 'aprovador deve ser diferente do solicitante'; end if;

  update refunds set status='executed', approved_by=auth.uid(), approved_at=now()
    where id=p_refund_id returning * into v_ref;
  insert into ledger_entries(contract_id, entry_type, valor_signed, ref_table, ref_id, created_by)
    values (v_ref.contract_id, 'REFUND', v_ref.valor, 'refunds', v_ref.id, auth.uid());
  update transactions set status='refunded' where id=v_ref.transaction_id;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('refunds', v_ref.id, 'approve', jsonb_build_object('valor', v_ref.valor), auth.uid(), v_ref.motivo);
  return v_ref;
end; $$;
