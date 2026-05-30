-- 0009_fn_qr_tokens.sql — geração e resolução de QR tokens (uso único, 60s)
-- Token aleatório opaco; guardamos só o hash. Sem CPF/ID/dados sensíveis no token.
create or replace function fn_generate_qr_token(p_consumer_type consumer_type, p_consumer_id uuid)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_token text; v_hash text;
begin
  if p_consumer_type = 'investor' then
    if not exists (select 1 from investors i where i.id=p_consumer_id and i.profile_id=auth.uid()) then
      raise exception 'forbidden'; end if;
  else
    if not exists (select 1 from sub_users s where s.id=p_consumer_id and s.profile_id=auth.uid()) then
      raise exception 'forbidden'; end if;
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  v_hash  := encode(digest(v_token, 'sha256'), 'hex');
  insert into qr_tokens(token_hash, consumer_type, consumer_id, expires_at)
    values (v_hash, p_consumer_type, p_consumer_id, now() + interval '60 seconds');
  return v_token;
end; $$;

-- Resolve: valida expiração + uso único; marca used_at; retorna consumer. Chamado pelo PDV.
create or replace function fn_resolve_qr_token(p_token text)
returns table(consumer_type consumer_type, consumer_id uuid)
language plpgsql security definer set search_path = public, extensions as $$
declare v_hash text; v_row qr_tokens;
begin
  if not fn_has_role('PDV_OPERATOR') then raise exception 'forbidden'; end if;
  v_hash := encode(digest(p_token, 'sha256'), 'hex');
  select * into v_row from qr_tokens where token_hash = v_hash for update;
  if not found then raise exception 'token invalido'; end if;
  if v_row.used_at is not null then raise exception 'token ja utilizado'; end if;
  if v_row.expires_at < now() then raise exception 'token expirado'; end if;
  update qr_tokens set used_at = now() where id = v_row.id;
  return query select v_row.consumer_type, v_row.consumer_id;
end; $$;
