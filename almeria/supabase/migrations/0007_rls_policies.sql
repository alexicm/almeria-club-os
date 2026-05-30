-- 0007_rls_policies.sql — RLS em 100% das tabelas
alter table profiles            enable row level security;
alter table investors           enable row level security;
alter table contracts           enable row level security;
alter table payment_schedule    enable row level security;
alter table release_schedule    enable row level security;
alter table sub_users           enable row level security;
alter table houses              enable row level security;
alter table ledger_entries      enable row level security;
alter table transactions        enable row level security;
alter table credit_adjustments  enable row level security;
alter table refunds             enable row level security;
alter table audit_log           enable row level security;
alter table access_log          enable row level security;
alter table qr_tokens           enable row level security;
alter table notifications       enable row level security;
alter table app_settings        enable row level security;
alter table user_roles          enable row level security;
alter table roles               enable row level security;
alter table permissions         enable row level security;
alter table role_permissions    enable row level security;

-- profiles
create policy profiles_self_read on profiles for select
  using (id = auth.uid() or fn_has_role('MANAGER') or fn_is_admin());

-- investors
create policy investors_read on investors for select using (
  fn_has_role('MANAGER') or fn_is_admin() or profile_id = auth.uid()
);

-- contracts
create policy contracts_read on contracts for select using (
  fn_has_role('MANAGER') or fn_is_admin()
  or exists (select 1 from investors i where i.id = contracts.investor_id and i.profile_id = auth.uid())
);

-- cronogramas
create policy payment_sched_read on payment_schedule for select using (
  fn_has_role('MANAGER') or fn_is_admin()
  or exists (select 1 from contracts c join investors i on i.id=c.investor_id
             where c.id = payment_schedule.contract_id and i.profile_id = auth.uid())
);
create policy release_sched_read on release_schedule for select using (
  fn_has_role('MANAGER') or fn_is_admin()
  or exists (select 1 from contracts c join investors i on i.id=c.investor_id
             where c.id = release_schedule.contract_id and i.profile_id = auth.uid())
);

-- sub_users: titular vê os seus; o próprio subusuário vê só ele; admin/manager veem
create policy sub_users_read on sub_users for select using (
  fn_has_role('MANAGER') or fn_is_admin()
  or profile_id = auth.uid()
  or exists (select 1 from investors i where i.id = sub_users.investor_id and i.profile_id = auth.uid())
);

-- ledger: investidor dono; admin/manager; subusuário NÃO
create policy ledger_read on ledger_entries for select using (
  fn_has_role('MANAGER') or fn_is_admin()
  or exists (select 1 from contracts c join investors i on i.id=c.investor_id
             where c.id = ledger_entries.contract_id and i.profile_id = auth.uid())
);

-- transactions: dono (investor/sub), operador da casa, manager/admin
create policy transactions_read on transactions for select using (
  fn_has_role('MANAGER') or fn_is_admin()
  or fn_has_role('PDV_OPERATOR', house_id)
  or exists (select 1 from contracts c join investors i on i.id=c.investor_id
             where c.id = transactions.contract_id and i.profile_id = auth.uid())
  or (transactions.consumer_type='sub_user'
      and exists (select 1 from sub_users s where s.id = transactions.consumer_id and s.profile_id = auth.uid()))
);

-- adjustments/refunds: só manager/admin
create policy adj_read on credit_adjustments for select using (fn_has_role('MANAGER') or fn_is_admin());
create policy ref_read on refunds for select using (fn_has_role('MANAGER') or fn_is_admin());

-- audit_log
create policy audit_read on audit_log for select using (fn_has_role('MANAGER') or fn_is_admin());

-- houses: autenticados leem
create policy houses_read on houses for select using (auth.uid() is not null);

-- notifications: dono
create policy notif_read on notifications for select using (user_id = auth.uid());

-- roles/permissions: autenticados leem (catálogo)
create policy roles_read on roles for select using (auth.uid() is not null);
create policy permissions_read on permissions for select using (auth.uid() is not null);
create policy role_permissions_read on role_permissions for select using (auth.uid() is not null);

-- user_roles: o próprio usuário vê seus papéis; admin/manager veem todos
create policy user_roles_read on user_roles for select using (
  user_id = auth.uid() or fn_has_role('MANAGER') or fn_is_admin()
);

-- access_log / qr_tokens / app_settings: sem policy de SELECT para client comum.
-- Acesso ocorre via funções SECURITY DEFINER. Admin lê app_settings:
create policy settings_admin_read on app_settings for select using (fn_is_admin());

-- NENHUMA policy de INSERT/UPDATE/DELETE para client: escrita só via funções SECURITY DEFINER.
