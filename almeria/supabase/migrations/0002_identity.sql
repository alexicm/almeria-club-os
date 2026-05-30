-- 0002_identity.sql — identidade & RBAC
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  foto_url text,
  cpf text unique check (cpf ~ '^[0-9]{11}$'),   -- normalizado: só dígitos
  telefone text,
  created_at timestamptz not null default now()
);

create table roles (
  id uuid primary key default gen_random_uuid(),
  code role_code not null unique
);

create table permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  descricao text not null
);

create table role_permissions (
  role_id uuid not null references roles(id) on delete cascade,
  permission_id uuid not null references permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table houses (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references roles(id) on delete cascade,
  house_id uuid references houses(id) on delete cascade,   -- escopo opcional
  created_at timestamptz not null default now(),
  unique (user_id, role_id, house_id)
);

create index on user_roles(user_id);
create index on user_roles(house_id);

-- seed dos 6 papéis
insert into roles(code) values
  ('INVESTOR'),('SUB_USER'),('PDV_OPERATOR'),('MANAGER'),('ADMIN'),('SUPER_ADMIN');
