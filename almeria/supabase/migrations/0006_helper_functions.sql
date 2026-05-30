-- 0006_helper_functions.sql — funções auxiliares (papéis, saldo)
create or replace function fn_has_role(p_role role_code, p_house_id uuid default null)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur
    join roles r on r.id = ur.role_id
    where ur.user_id = auth.uid()
      and r.code = p_role
      and (p_house_id is null or ur.house_id = p_house_id or ur.house_id is null)
  );
$$;

create or replace function fn_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select fn_has_role('ADMIN') or fn_has_role('SUPER_ADMIN');
$$;

create or replace function fn_get_balance(p_contract_id uuid)
returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(valor_signed), 0)::numeric(14,2)
  from ledger_entries where contract_id = p_contract_id;
$$;
