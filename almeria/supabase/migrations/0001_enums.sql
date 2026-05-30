-- 0001_enums.sql — enums de domínio do Almeria Club OS
create type role_code as enum
  ('INVESTOR','SUB_USER','PDV_OPERATOR','MANAGER','ADMIN','SUPER_ADMIN');

create type contract_status as enum
  ('draft','pending_signature','active','suspended','settled','cancelled');

create type transaction_status as enum
  ('pending','approved','rejected','refunded','cancelled');

create type ledger_entry_type as enum
  ('RELEASE_INITIAL','RELEASE','CONSUMPTION','ADJUSTMENT','REFUND');

create type consumer_type as enum ('investor','sub_user');

create type approval_status as enum ('pending_approval','approved','rejected','executed');

create type schedule_status as enum ('pending','paid','released','overdue','cancelled');
