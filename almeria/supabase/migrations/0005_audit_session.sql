-- 0005_audit_session.sql — auditoria, sessão, QR, settings, imutabilidade
create table audit_log (
  id uuid primary key default gen_random_uuid(),
  entidade text not null,
  entidade_id uuid,
  acao text not null,
  antes jsonb,
  depois jsonb,
  autor uuid references auth.users(id),
  ip inet,
  motivo text,
  created_at timestamptz not null default now()
);
create index on audit_log(entidade, entidade_id);

create table access_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  evento text not null,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create table qr_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  consumer_type consumer_type not null,
  consumer_id uuid not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
create index on qr_tokens(expires_at);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  tipo text not null,
  payload jsonb not null default '{}'::jsonb,
  lida boolean not null default false,
  created_at timestamptz not null default now()
);

create table app_settings (
  key text primary key,
  value jsonb not null
);
insert into app_settings(key, value) values
  ('dual_approval_threshold', '1000'::jsonb),
  ('allow_negative_balance', 'false'::jsonb);

-- Imutabilidade: bloquear UPDATE/DELETE em ledger_entries e audit_log
create or replace function fn_block_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'Operacao % proibida em tabela imutavel %', tg_op, tg_table_name;
end; $$;

create trigger trg_ledger_immutable
  before update or delete on ledger_entries
  for each row execute function fn_block_mutation();

create trigger trg_audit_immutable
  before update or delete on audit_log
  for each row execute function fn_block_mutation();
