-- 0004_financial.sql — financeiro (ledger event-sourced)
create table ledger_entries (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id),
  entry_type ledger_entry_type not null,
  valor_signed numeric(14,2) not null,
  ref_table text,
  ref_id uuid,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on ledger_entries(contract_id);
create index on ledger_entries(contract_id, created_at);
create index on ledger_entries(contract_id, entry_type);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id),
  consumer_type consumer_type not null,
  consumer_id uuid not null,
  house_id uuid not null references houses(id),
  operator_id uuid not null references auth.users(id),
  valor numeric(14,2) not null check (valor > 0),
  pedido jsonb not null default '{}'::jsonb,
  status transaction_status not null default 'pending',
  qr_token_id uuid,
  created_at timestamptz not null default now()
);
create index on transactions(house_id, created_at);
create index on transactions(contract_id);

create table credit_adjustments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id),
  valor_signed numeric(14,2) not null check (valor_signed <> 0),
  motivo text not null,
  status approval_status not null default 'pending_approval',
  requested_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  check (approved_by is null or approved_by <> requested_by)
);

create table refunds (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references transactions(id),
  contract_id uuid not null references contracts(id),
  valor numeric(14,2) not null check (valor > 0),
  motivo text not null,
  status approval_status not null default 'pending_approval',
  requested_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  check (approved_by is null or approved_by <> requested_by)
);
