-- fase2_subuser_statement.test.sql
-- Cobre: provision (dono-only), set_status/set_limit (escopo), list (máscara CPF +
-- total consumido), statement (lançamentos do período, isolamento entre contratos).
do $$
declare
  v_house uuid := gen_random_uuid();
  inv1 uuid := gen_random_uuid(); inv2 uuid := gen_random_uuid();
  newsub uuid := gen_random_uuid(); op uuid := gen_random_uuid(); mgr uuid := gen_random_uuid();
  v_inv1 uuid; v_inv2 uuid; v_ct uuid; v_sub uuid; v_token text; v_tx transactions;
  r_inv uuid; r_op uuid; r_mgr uuid; v_total numeric; v_mask text; v_cnt int;
begin
  select id into r_inv from roles where code='INVESTOR';
  select id into r_op  from roles where code='PDV_OPERATOR';
  select id into r_mgr from roles where code='MANAGER';
  insert into auth.users(id, instance_id, aud, role, email) values
    (inv1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',inv1||'@t.dev'),
    (inv2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',inv2||'@t.dev'),
    (newsub,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',newsub||'@t.dev'),
    (op,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',op||'@t.dev'),
    (mgr,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',mgr||'@t.dev');
  insert into profiles(id,nome,cpf) values
    (inv1,'Inv1','20000000001'),(inv2,'Inv2','20000000002'),(op,'Op','20000000003'),(mgr,'Mgr','20000000005');
  insert into houses(id,nome) values (v_house,'Casa F2');
  insert into user_roles(user_id,role_id) values (inv1,r_inv),(inv2,r_inv),(mgr,r_mgr);
  insert into user_roles(user_id,role_id,house_id) values (op,r_op,v_house);
  insert into investors(profile_id) values (inv1) returning id into v_inv1;
  insert into investors(profile_id) values (inv2) returning id into v_inv2;
  insert into contracts(investor_id,aporte,taxa_conversao,status) values (v_inv1,1000,1.2,'draft') returning id into v_ct;

  -- manager ativa contrato do inv1 (libera 1200)
  perform set_config('request.jwt.claims', json_build_object('sub',mgr::text)::text, true);
  perform fn_activate_contract(v_ct);

  -- inv1 a partir daqui

  -- inv1 provisiona subusuário
  perform set_config('request.jwt.claims', json_build_object('sub',inv1::text)::text, true);
  v_sub := (fn_provision_sub_user(newsub, 'Sub Novo', '300.000.000-04', 50)).id;
  assert (select count(*) from user_roles ur join roles r on r.id=ur.role_id
          where ur.user_id=newsub and r.code='SUB_USER')=1, 'subusuario deve ter papel SUB_USER';
  assert (select cpf from profiles where id=newsub)='30000000004', 'cpf deve ser normalizado';

  -- inv2 NÃO pode mexer no subusuário de inv1
  perform set_config('request.jwt.claims', json_build_object('sub',inv2::text)::text, true);
  begin perform fn_set_sub_user_limit(v_sub, 999);
    raise exception 'FALHOU: inv2 alterou sub de inv1'; exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if; end;

  -- consumo do subusuário (300 -> 50 limite, então usa 40)
  perform set_config('request.jwt.claims', json_build_object('sub',newsub::text)::text, true);
  v_token := fn_generate_qr_token('sub_user', v_sub);
  perform set_config('request.jwt.claims', json_build_object('sub',op::text)::text, true);
  v_tx := fn_pdv_create_transaction(v_token, v_house, 40, '{}'::jsonb);

  -- inv1: list mostra total consumido 40 e máscara correta
  perform set_config('request.jwt.claims', json_build_object('sub',inv1::text)::text, true);
  select total_consumido, cpf_mascarado into v_total, v_mask from fn_list_my_sub_users() where id=v_sub;
  assert v_total=40, 'total consumido deve ser 40';
  assert v_mask='***.***.***-04', 'mascara deve ser ***.***.***-04';

  -- set_status bloqueia
  perform fn_set_sub_user_status(v_sub, 'blocked');
  assert (select status from sub_users where id=v_sub)='blocked', 'status deve ser blocked';

  -- extrato do inv1 tem RELEASE_INITIAL (+1200) e CONSUMPTION (-40)
  select count(*) into v_cnt from fn_my_statement(current_date - 1, current_date);
  assert v_cnt>=2, 'extrato deve ter ao menos 2 lancamentos';
  assert (select sum(valor) from fn_my_statement(current_date-1, current_date))=1160, 'saldo do extrato 1160';

  -- inv2 (sem contrato com lançamentos) tem extrato vazio
  perform set_config('request.jwt.claims', json_build_object('sub',inv2::text)::text, true);
  assert (select count(*) from fn_my_statement(current_date-1, current_date))=0, 'inv2 extrato vazio';

  raise notice 'OK: RPCs da FASE 2 passaram';
  raise exception 'ROLLBACK_OK';
exception when others then
  if sqlerrm <> 'ROLLBACK_OK' then raise; end if;
end $$;
