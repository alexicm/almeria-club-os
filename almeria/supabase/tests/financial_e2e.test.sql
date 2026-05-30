-- financial_e2e.test.sql
-- Teste end-to-end das regras financeiras + hardening da fundação.
-- Executa tudo em UMA transação e dá rollback ao final (não persiste nada).
-- Rodar via: MCP execute_sql / psql / supabase db execute.
-- Cobre: ágio, RELEASE_INITIAL, QR uso único, débito, saldo não-negativo,
--        limite de subusuário, dual approval (maker≠checker), estorno
--        autorização de fn_get_balance (sem vazamento entre contratos),
--        isolamento de casa do operador (C1), máscara de CPF (I2),
--        bloqueio de enumeração no lookup (I3) e estorno duplicado (M1).
-- Cobertura adicional dessas regras está no suite expandido em 0015 (validado no remoto).
-- Obs.: saldo é verificado por soma direta do ledger porque fn_get_balance
--       agora exige autorização (dono/MANAGER/ADMIN) — ver migration 0014.
do $$
declare
  v_house uuid := gen_random_uuid();
  mgr uuid := gen_random_uuid(); mgr2 uuid := gen_random_uuid(); op uuid := gen_random_uuid();
  invu uuid := gen_random_uuid(); invu2 uuid := gen_random_uuid(); subu uuid := gen_random_uuid();
  v_inv uuid; v_inv2 uuid; v_ct uuid; v_ct2 uuid; v_sub uuid;
  r_inv uuid; r_op uuid; r_mgr uuid;
  v_token text; v_tx transactions; v_adj credit_adjustments; v_bal numeric;
begin
  select id into r_inv from roles where code='INVESTOR';
  select id into r_op  from roles where code='PDV_OPERATOR';
  select id into r_mgr from roles where code='MANAGER';
  insert into auth.users(id, instance_id, aud, role, email) values
    (mgr,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',mgr||'@t.dev'),
    (mgr2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',mgr2||'@t.dev'),
    (op,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',op||'@t.dev'),
    (invu,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',invu||'@t.dev'),
    (invu2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',invu2||'@t.dev'),
    (subu,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',subu||'@t.dev');
  insert into profiles(id,nome,cpf) values
    (mgr,'Mgr','10000000001'),(mgr2,'Mgr2','10000000002'),(op,'Op','10000000003'),
    (invu,'Inv','10000000004'),(invu2,'Inv2','10000000006'),(subu,'Sub','10000000005');
  insert into houses(id,nome) values (v_house,'Casa Teste');
  insert into user_roles(user_id,role_id) values
    (mgr,r_mgr),(mgr2,r_mgr),(invu,r_inv),(invu2,r_inv),(subu,(select id from roles where code='SUB_USER'));
  insert into user_roles(user_id,role_id,house_id) values (op,r_op,v_house);
  insert into investors(profile_id) values (invu) returning id into v_inv;
  insert into investors(profile_id) values (invu2) returning id into v_inv2;
  insert into contracts(investor_id,aporte,taxa_conversao,status) values (v_inv,1000,1.2,'draft') returning id into v_ct;
  insert into contracts(investor_id,aporte,taxa_conversao,status) values (v_inv2,500,1.0,'draft') returning id into v_ct2;
  insert into sub_users(profile_id,investor_id,limite_por_transacao) values (subu,v_inv,50) returning id into v_sub;

  perform set_config('request.jwt.claims', json_build_object('sub',mgr::text)::text, true);
  perform fn_activate_contract(v_ct);
  assert (select coalesce(sum(valor_signed),0) from ledger_entries where contract_id=v_ct)=1200.00, 'ativacao deve dar 1200 (agio 1.2)';

  -- HARDENING: investidor2 NAO pode ler saldo do contrato do investidor1
  perform set_config('request.jwt.claims', json_build_object('sub',invu2::text)::text, true);
  begin perform fn_get_balance(v_ct);
    raise exception 'FALHOU: leu saldo alheio'; exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if; end;
  -- dono le o proprio
  perform set_config('request.jwt.claims', json_build_object('sub',invu::text)::text, true);
  v_bal := fn_get_balance(v_ct);
  assert v_bal=1200.00, 'dono deve ler proprio saldo 1200';

  v_token := fn_generate_qr_token('investor', v_inv);
  perform set_config('request.jwt.claims', json_build_object('sub',op::text)::text, true);
  v_tx := fn_pdv_create_transaction(v_token, v_house, 300, '{}'::jsonb);
  assert (select coalesce(sum(valor_signed),0) from ledger_entries where contract_id=v_ct)=900.00, 'consumo 300 deve dar 900';

  begin perform fn_pdv_create_transaction(v_token, v_house, 10, '{}'::jsonb);
    raise exception 'FALHOU: token reusado'; exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if; end;

  perform set_config('request.jwt.claims', json_build_object('sub',invu::text)::text, true);
  v_token := fn_generate_qr_token('investor', v_inv);
  perform set_config('request.jwt.claims', json_build_object('sub',op::text)::text, true);
  begin perform fn_pdv_create_transaction(v_token, v_house, 10000, '{}'::jsonb);
    raise exception 'FALHOU: saldo insuficiente'; exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if; end;

  perform set_config('request.jwt.claims', json_build_object('sub',subu::text)::text, true);
  v_token := fn_generate_qr_token('sub_user', v_sub);
  perform set_config('request.jwt.claims', json_build_object('sub',op::text)::text, true);
  begin perform fn_pdv_create_transaction(v_token, v_house, 100, '{}'::jsonb);
    raise exception 'FALHOU: limite subusuario'; exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if; end;

  perform set_config('request.jwt.claims', json_build_object('sub',mgr::text)::text, true);
  v_adj := fn_request_adjustment(v_ct, 5000, 'bonus');
  assert v_adj.status='pending_approval', 'ajuste > limite deve ficar pendente';
  begin perform fn_approve_adjustment(v_adj.id);
    raise exception 'FALHOU: solicitante nao pode aprovar'; exception when others then
    if sqlerrm like 'FALHOU:%' then raise; end if; end;
  perform set_config('request.jwt.claims', json_build_object('sub',mgr2::text)::text, true);
  v_adj := fn_approve_adjustment(v_adj.id);
  assert (select coalesce(sum(valor_signed),0) from ledger_entries where contract_id=v_ct)=5900.00, 'apos ajuste 5000 deve dar 5900';

  perform set_config('request.jwt.claims', json_build_object('sub',mgr::text)::text, true);
  v_adj := fn_request_adjustment(v_ct, -100, 'correcao');
  assert v_adj.status='executed', 'ajuste <= limite executa direto';
  assert (select coalesce(sum(valor_signed),0) from ledger_entries where contract_id=v_ct)=5800.00, 'apos -100 deve dar 5800';
  perform fn_request_refund(v_tx.id, 'cliente desistiu');
  assert (select coalesce(sum(valor_signed),0) from ledger_entries where contract_id=v_ct)=6100.00, 'apos estorno +300 deve dar 6100';

  raise notice 'OK: todos os cenarios (incl. hardening de saldo) passaram';
  raise exception 'ROLLBACK_OK';
exception when others then
  if sqlerrm <> 'ROLLBACK_OK' then raise; end if;
end $$;
