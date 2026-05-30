-- 0016_subuser_statement.sql — RPCs do app do investidor (FASE 2)
-- Todas SECURITY DEFINER, validam que o caller é o investidor dono.

-- helper interno: id do investidor do caller (ou null)
create or replace function fn_my_investor_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from investors where profile_id = auth.uid();
$$;

-- provisiona subusuário. O auth.user (p_auth_user_id) já foi criado pela route /api/sub-users.
create or replace function fn_provision_sub_user(
  p_auth_user_id uuid, p_nome text, p_cpf text, p_limite numeric)
returns sub_users
language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_role uuid; v_cpf text; v_sub sub_users;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden: caller nao e investidor'; end if;
  if p_auth_user_id is null then raise exception 'auth_user_id obrigatorio'; end if;
  if coalesce(trim(p_nome),'') = '' then raise exception 'nome obrigatorio'; end if;
  v_cpf := regexp_replace(coalesce(p_cpf,''), '\D', '', 'g');
  if v_cpf !~ '^[0-9]{11}$' then raise exception 'cpf invalido'; end if;
  if p_limite is null or p_limite < 0 then raise exception 'limite invalido'; end if;
  select id into v_role from roles where code = 'SUB_USER';
  if v_role is null then raise exception 'role SUB_USER inexistente'; end if;

  insert into profiles(id, nome, cpf) values (p_auth_user_id, p_nome, v_cpf);
  insert into user_roles(user_id, role_id) values (p_auth_user_id, v_role);
  insert into sub_users(profile_id, investor_id, limite_por_transacao, status)
    values (p_auth_user_id, v_inv, p_limite, 'active')
    returning * into v_sub;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('sub_users', v_sub.id, 'create',
            jsonb_build_object('investor_id', v_inv, 'limite', p_limite), auth.uid(), 'provision subusuario');
  return v_sub;
end; $$;

-- altera status (active/blocked) — só o dono
create or replace function fn_set_sub_user_status(p_sub_id uuid, p_status text)
returns sub_users
language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_sub sub_users;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  if p_status not in ('active','blocked') then raise exception 'status invalido'; end if;
  update sub_users set status = p_status
    where id = p_sub_id and investor_id = v_inv
    returning * into v_sub;
  if not found then raise exception 'subusuario nao encontrado'; end if;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('sub_users', v_sub.id, 'update', jsonb_build_object('status', p_status), auth.uid(), 'set status');
  return v_sub;
end; $$;

-- altera limite — só o dono
create or replace function fn_set_sub_user_limit(p_sub_id uuid, p_limite numeric)
returns sub_users
language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_sub sub_users;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  if p_limite is null or p_limite < 0 then raise exception 'limite invalido'; end if;
  update sub_users set limite_por_transacao = p_limite
    where id = p_sub_id and investor_id = v_inv
    returning * into v_sub;
  if not found then raise exception 'subusuario nao encontrado'; end if;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('sub_users', v_sub.id, 'update', jsonb_build_object('limite', p_limite), auth.uid(), 'set limite');
  return v_sub;
end; $$;

-- lista subusuários do investidor do caller (CPF mascarado + total consumido)
create or replace function fn_list_my_sub_users()
returns table(id uuid, nome text, cpf_mascarado text, limite numeric, status text, total_consumido numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_inv uuid;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  return query
    select s.id, p.nome, '***.***.***-'||right(p.cpf,2),
           s.limite_por_transacao, s.status,
           coalesce((select sum(t.valor) from transactions t
                     where t.consumer_type='sub_user' and t.consumer_id=s.id and t.status='approved'),0)::numeric
    from sub_users s join profiles p on p.id = s.profile_id
    where s.investor_id = v_inv
    order by p.nome;
end; $$;

-- extrato consolidado do contrato do caller no período
create or replace function fn_my_statement(p_from date, p_to date)
returns table(data timestamptz, tipo ledger_entry_type, valor numeric, descricao text)
language plpgsql stable security definer set search_path = public as $$
declare v_inv uuid; v_ct uuid;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  select c.id into v_ct from contracts c where c.investor_id = v_inv
    order by (c.status='active') desc, c.activated_at desc nulls last, c.created_at desc limit 1;
  if v_ct is null then return; end if;
  return query
    select le.created_at, le.entry_type, le.valor_signed,
           case le.entry_type
             when 'CONSUMPTION' then coalesce('Consumo · '||h.nome, 'Consumo')
             when 'RELEASE_INITIAL' then 'Liberação inicial'
             when 'RELEASE' then 'Liberação de crédito'
             when 'ADJUSTMENT' then 'Ajuste'
             when 'REFUND' then 'Estorno'
             else le.entry_type::text
           end
    from ledger_entries le
    left join transactions t on le.ref_table='transactions' and t.id = le.ref_id
    left join houses h on h.id = t.house_id
    where le.contract_id = v_ct
      and le.created_at >= p_from and le.created_at < (p_to + 1)
    order by le.created_at desc;
end; $$;

-- grants: helpers internos e funções de negócio nunca para anon/public
revoke execute on function fn_my_investor_id() from public, anon;
revoke execute on function fn_provision_sub_user(uuid, text, text, numeric) from public, anon;
revoke execute on function fn_set_sub_user_status(uuid, text) from public, anon;
revoke execute on function fn_set_sub_user_limit(uuid, numeric) from public, anon;
revoke execute on function fn_list_my_sub_users() from public, anon;
revoke execute on function fn_my_statement(date, date) from public, anon;

grant execute on function fn_provision_sub_user(uuid, text, text, numeric) to authenticated;
grant execute on function fn_set_sub_user_status(uuid, text) to authenticated;
grant execute on function fn_set_sub_user_limit(uuid, numeric) to authenticated;
grant execute on function fn_list_my_sub_users() to authenticated;
grant execute on function fn_my_statement(date, date) to authenticated;
