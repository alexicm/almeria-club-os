-- 0012_fn_release_lookup.sql — liberação de crédito por parcela e lookup de contingência
create or replace function fn_release_credit(p_release_schedule_id uuid)
returns ledger_entries
language plpgsql security definer set search_path=public as $$
declare v_rs release_schedule; v_entry ledger_entries;
begin
  if not (fn_has_role('MANAGER') or fn_is_admin()) then raise exception 'forbidden'; end if;
  select * into v_rs from release_schedule where id=p_release_schedule_id for update;
  if not found then raise exception 'parcela inexistente'; end if;
  if v_rs.status = 'released' then raise exception 'parcela ja liberada'; end if;

  perform 1 from contracts where id = v_rs.contract_id for update;
  insert into ledger_entries(contract_id, entry_type, valor_signed, ref_table, ref_id, created_by)
    values (v_rs.contract_id, 'RELEASE', v_rs.valor, 'release_schedule', v_rs.id, auth.uid())
    returning * into v_entry;
  update release_schedule set status='released', ledger_entry_id=v_entry.id where id=v_rs.id;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('release_schedule', v_rs.id, 'release', jsonb_build_object('valor', v_rs.valor), auth.uid(), 'liberacao de credito');
  return v_entry;
end; $$;

-- Contingência: SOMENTE leitura. Confirmação visual com CPF mascarado e vínculo com titular.
create or replace function fn_lookup_consumer(p_cpf text default null, p_nome text default null)
returns table(consumer_type consumer_type, consumer_id uuid, nome text,
              cpf_mascarado text, foto_url text, titular text)
language plpgsql stable security definer set search_path=public as $$
begin
  if not fn_has_role('PDV_OPERATOR') then raise exception 'forbidden'; end if;
  return query
    select 'investor'::consumer_type, i.id, p.nome,
           '***.***.**'||right(p.cpf,3) as cpf_mascarado, p.foto_url, p.nome as titular
    from investors i join profiles p on p.id=i.profile_id
    where (p_cpf is null or p.cpf = regexp_replace(coalesce(p_cpf,''),'\D','','g'))
      and (p_nome is null or p.nome ilike '%'||p_nome||'%')
  union all
    select 'sub_user'::consumer_type, s.id, p.nome,
           '***.***.**'||right(p.cpf,3), p.foto_url, tp.nome as titular
    from sub_users s join profiles p on p.id=s.profile_id
    join investors inv on inv.id=s.investor_id join profiles tp on tp.id=inv.profile_id
    where (p_cpf is null or p.cpf = regexp_replace(coalesce(p_cpf,''),'\D','','g'))
      and (p_nome is null or p.nome ilike '%'||p_nome||'%');
end; $$;
