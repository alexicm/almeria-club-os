-- 0003_business.sql — negócio
create table investors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id),
  status text not null default 'active',
  kyc jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table contracts (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references investors(id),
  aporte numeric(14,2) not null check (aporte > 0),
  taxa_conversao numeric(6,4) not null check (taxa_conversao > 0),
  valor_contratado numeric(14,2)
    generated always as (round(aporte * taxa_conversao, 2)) stored,
  status contract_status not null default 'draft',
  data_inicio date,
  data_fim date,
  activated_at timestamptz,
  created_at timestamptz not null default now()
);
create index on contracts(investor_id);

create table payment_schedule (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  n_parcela int not null,
  vencimento date not null,
  valor numeric(14,2) not null check (valor > 0),
  status schedule_status not null default 'pending',
  unique (contract_id, n_parcela)
);

create table release_schedule (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  n_parcela int not null,
  data_liberacao date not null,
  valor numeric(14,2) not null check (valor > 0),
  status schedule_status not null default 'pending',
  ledger_entry_id uuid,
  unique (contract_id, n_parcela)
);

create table sub_users (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id),
  investor_id uuid not null references investors(id),
  limite_por_transacao numeric(14,2) not null check (limite_por_transacao >= 0),
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create index on sub_users(investor_id);
