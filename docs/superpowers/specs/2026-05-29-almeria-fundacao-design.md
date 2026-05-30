# Almeria Club OS — Spec da Fundação (FASE 1)

> **Data:** 2026-05-29
> **Escopo deste documento:** Fundação — modelo de domínio, schema PostgreSQL, RLS,
> RBAC e funções financeiras (FASE 1 do roadmap). As fases seguintes (dashboards,
> PDV UI, BI, admin, PWA) terão specs próprios construídos sobre esta base.
> **Status:** Aguardando revisão final do usuário.

---

## 1. Visão

Almeria Club OS é a plataforma operacional que controla **contratos de mútuo conversível
em consumo**. Um investidor aporta recursos ao Grupo Almeria; esse aporte, multiplicado por
uma taxa de conversão (ágio), gera crédito de consumo utilizável nas casas/restaurantes do grupo.

O app voltado ao consumidor chama-se **Almeria One**. A plataforma operacional por trás é o
**Almeria Club OS**.

### Objetivo desta fase
Estabelecer a fundação correta e à prova de fraude: domínio, ledger financeiro,
segurança (RBAC + RLS) e as funções transacionais. Tudo o que vem depois depende disto.

---

## 2. Decisões arquiteturais (aprovadas)

| # | Decisão | Escolha |
|---|---------|---------|
| 1 | Modelo financeiro | Mútuo conversível **1:N com ágio**: `valor_contratado = aporte × taxa_conversao` |
| 2 | Cronogramas | **Dois independentes**: pagamento do aporte (recebível) e liberação de crédito |
| 3 | Onde vive a lógica financeira | **Postgres RPC + triggers** (`SECURITY DEFINER`). Frontend/API só leem. |
| 4 | Cálculo de saldo | **Ledger event-sourced append-only**, saldo somado on-read (sem materialized view na V1) |
| 5 | RBAC | `auth.users` + `profiles` + `user_roles` (N:N **com escopo de casa**) + `role_permissions` |
| 6 | Multi-tenant | **Múltiplas casas desde o dia 1**, isoladas por RLS |
| 7 | MFA | **TOTP** (padrão) + **e-mail OTP** (fallback) para perfis sensíveis |
| 8 | Identificação no PDV | **QR Code dinâmico** (recomendado) + **CPF/nome** (contingência), sempre com confirmação visual |
| 9 | Subusuário | **Identidade digital própria** (auth.user + profile + role `sub_user`), escopo restrito |
| 10 | Ajuste/estorno | **Dual approval acima de limite parametrizável** (default R$1.000) |

### Stack
Next.js 15+ (App Router, TS strict) · Tailwind · Shadcn/UI · React Hook Form · Zod ·
TanStack Query · Framer Motion · Supabase (Auth + PostgreSQL) · Vercel · PWA.

### Proibições (do master prompt)
Sem Firebase. Sem `localStorage` para dados críticos. Sem validação financeira no frontend.
Sem endpoint público. Sem tabela sem RLS. Sem armazenar senha. Sem `any` em TypeScript.

---

## 3. Perfis (roles)

`INVESTOR` · `SUB_USER` · `PDV_OPERATOR` · `MANAGER` · `ADMIN` · `SUPER_ADMIN`

- **INVESTOR** — titular do contrato. Vê saldo, contrato, cronogramas, consumos, subusuários, extratos.
- **SUB_USER** — identidade própria, escopo restrito. Vê **apenas**: seus consumos, seu status,
  seu limite por transação, seu QR Code. **Nunca** vê saldo, valor contratado, cronograma,
  ajustes, extratos do titular ou outros subusuários.
- **PDV_OPERATOR** — operador de uma casa. Cria transações de consumo; vê histórico do seu turno/casa.
  Não altera saldo, contrato ou faz estorno.
- **MANAGER** — direção. Cadastra investidores/contratos, solicita/aprova ajustes e estornos,
  vê BI e auditoria.
- **ADMIN** — gestão de usuários, permissões, casas, operadores, parâmetros (ex.: limite de dual approval), logs.
- **SUPER_ADMIN** — controle total.

---

## 4. Modelo de domínio

```
IDENTIDADE & ACESSO
  profiles(id→auth.users, nome, foto_url, cpf, telefone, created_at)
  roles(id, code)                       -- enum dos 6 perfis
  permissions(id, code, descricao)      -- ações atômicas
  role_permissions(role_id, permission_id)
  user_roles(user_id, role_id, house_id?, created_at)  -- escopo opcional por casa

NEGÓCIO
  investors(id, profile_id, status, kyc_jsonb, created_at)
  contracts(id, investor_id, aporte, taxa_conversao,
            valor_contratado GENERATED (aporte*taxa_conversao),
            status, data_inicio, data_fim)
      status ∈ {draft, pending_signature, active, suspended, settled, cancelled}
      -- consumo só é permitido com status = active
  payment_schedule(id, contract_id, n_parcela, vencimento, valor, status)
  release_schedule(id, contract_id, n_parcela, data_liberacao, valor, status, ledger_entry_id?)
  sub_users(id, profile_id, investor_id, limite_por_transacao, status)

OPERAÇÃO
  houses(id, nome, status, created_at)
  -- operadores = user_roles(role=PDV_OPERATOR, house_id)

FINANCEIRO (event-sourced, append-only)
  ledger_entries(id, contract_id, entry_type, valor_signed, ref_table, ref_id, created_by, created_at)
      entry_type ∈ {RELEASE_INITIAL, RELEASE, CONSUMPTION, ADJUSTMENT, REFUND}
      -- RELEASE_INITIAL: gerado automaticamente na ativação do contrato (ver §5.8)
      -- RELEASE: liberação de parcela do release_schedule
  transactions(id, contract_id, consumer_type, consumer_id, house_id, operator_id,
               valor, pedido, status, qr_token_id?, created_at)
      status ∈ {pending, approved, rejected, refunded, cancelled}
      -- V1 aprova direto (approved), mas a estrutura nasce pronta p/ fluxos futuros
  credit_adjustments(id, contract_id, valor_signed, motivo, status,
                     requested_by, approved_by?, requested_at, approved_at?)
  refunds(id, transaction_id, contract_id, valor, motivo, status,
          requested_by, approved_by?, requested_at, approved_at?)

AUDITORIA & SESSÃO
  audit_log(id, entidade, entidade_id, acao, antes_jsonb, depois_jsonb,
            autor, ip, motivo, created_at)   -- IMUTÁVEL
  access_log(id, user_id, evento, ip, user_agent, created_at)
  qr_tokens(id, token_hash, consumer_type, consumer_id, expires_at, used_at?)
  notifications(id, user_id, tipo, payload_jsonb, lida, created_at)
  app_settings(key, value_jsonb)  -- ex.: dual_approval_threshold = 1000, allow_negative_balance = false
```

### Regra de saldo (fonte única da verdade)
```
saldo_disponivel(contract) =
    Σ ledger(RELEASE)
  − Σ ledger(CONSUMPTION)
  ± Σ ledger(ADJUSTMENT)      -- ajuste carrega o próprio sinal
  + Σ ledger(REFUND)
```
Equivalente: `saldo_disponivel = Σ valor_signed de todas as ledger_entries do contrato`.

---

## 5. Regras financeiras e de integridade

1. **Trava de concorrência:** toda função que escreve `ledger_entry` executa
   `SELECT ... FOR UPDATE` no `contract_id` antes de calcular saldo. Evita corrida em
   consumos simultâneos.
2. **Saldo não-negativo:** antes de efetivar CONSUMPTION/ADJUSTMENT(−)/REFUND(−), a função
   calcula saldo antes/depois e **bloqueia** qualquer operação que deixe `saldo_disponivel < 0`.
   Exceção apenas via `app_settings.allow_negative_balance = true` (default **false**), com
   registro de auditoria explícito.
3. **Imutabilidade:** `ledger_entries` e `audit_log` não têm policy de UPDATE/DELETE para
   nenhum papel. São append-only.
4. **Escrita financeira só via RPC:** RLS proíbe INSERT/UPDATE/DELETE direto do cliente nas
   tabelas financeiras. Toda mutação passa por função `SECURITY DEFINER`.
5. **Validação de papel na função:** toda função `SECURITY DEFINER` valida explicitamente o
   papel via `auth.uid()` (`fn_has_role`), **nunca** confiando apenas no RLS.
6. **Limite do subusuário:** CONSUMPTION com `consumer_type = sub_user` valida
   `valor <= sub_users.limite_por_transacao`.
7. **Dual approval:** ajuste/estorno com `|valor| > dual_approval_threshold` entram como
   `pending_approval` e exigem aprovador com papel MANAGER/ADMIN **diferente** do solicitante.
   Abaixo do limite, executam direto. Todos registram solicitante, aprovador, data/hora,
   motivo, valor, antes e depois.
8. **Origem explícita do saldo inicial:** a **ativação do contrato** (transição para `active`)
   gera automaticamente uma `ledger_entry` do tipo `RELEASE_INITIAL` no valor total
   `valor_contratado` (ou, se houver `release_schedule`, libera a 1ª parcela conforme o
   cronograma). O saldo nunca "aparece" sem um evento no ledger — origem 100% auditável.
   Função: `fn_activate_contract`. Só ocorre uma vez por contrato (idempotente).
9. **Status como guarda:** nenhuma função financeira gera CONSUMPTION se o contrato não
   estiver `active`. `suspended`/`settled`/`cancelled` bloqueiam novos consumos.
10. **Proteção de CPF / dados sensíveis:**
    - CPF armazenado **normalizado** (só dígitos, validado por constraint/format).
    - CPF **sempre mascarado** na interface; PDV **nunca** exibe CPF completo.
    - QR Code **nunca** contém CPF, ID ou qualquer dado pessoal — apenas token opaco.
    - Acesso a CPF completo restrito a MANAGER/ADMIN via RLS, e ainda assim mascarado em UI por padrão.

---

## 6. Funções RPC (assinaturas)

```sql
fn_has_role(p_role text, p_house_id uuid default null) returns boolean
fn_is_self(p_profile_id uuid) returns boolean
fn_get_balance(p_contract_id uuid) returns numeric        -- só papéis autorizados

fn_generate_qr_token(p_consumer_type text, p_consumer_id uuid) returns text
    -- token aleatório (>=32 bytes), guarda hash, expires_at = now()+60s

fn_resolve_qr_token(p_token text) returns consumer_info
    -- valida exp + used_at IS NULL; marca used_at; retorna consumer (sem dados sensíveis no token)

fn_pdv_create_transaction(p_token text, p_house_id uuid, p_valor numeric, p_pedido jsonb)
    returns transaction
    -- resolve token → consumer → contrato; FOR UPDATE; valida limite (sub_user) e saldo;
    -- INSERT transaction(approved) + ledger(CONSUMPTION,-valor); audit_log. Atômico.

fn_request_adjustment(p_contract_id uuid, p_valor numeric, p_motivo text) returns credit_adjustment
fn_approve_adjustment(p_adjustment_id uuid) returns credit_adjustment   -- aprovador ≠ solicitante
fn_request_refund(p_transaction_id uuid, p_motivo text) returns refund
fn_approve_refund(p_refund_id uuid) returns refund

fn_release_credit(p_release_schedule_id uuid) returns ledger_entry      -- libera parcela de crédito
fn_activate_contract(p_contract_id uuid) returns contract
    -- transição draft/pending_signature → active; gera RELEASE_INITIAL (idempotente)
fn_lookup_consumer(p_cpf text, p_nome text) returns consumer_info[]
    -- contingência: SÓ busca/exibe (foto, nome, CPF mascarado, vínculo c/ titular). NÃO transaciona.
```

Toda função: valida papel → `FOR UPDATE` quando afeta saldo → valida regras → escreve
ledger/registro → grava `audit_log` → retorna. Erros sobem como exceção (rollback total).

---

## 7. RLS — matriz de leitura

| Tabela | INVESTOR | SUB_USER | PDV_OPERATOR | MANAGER/ADMIN |
|---|---|---|---|---|
| contracts / saldo / cronogramas | ✅ próprio | ❌ | ❌ | ✅ todos |
| sub_users | ✅ os seus | ✅ só ele | ❌ | ✅ |
| transactions | ✅ próprias | ✅ próprias | ✅ da sua casa | ✅ todas |
| ledger_entries | ✅ próprio | ❌ | ❌ | ✅ |
| credit_adjustments / refunds | ❌ | ❌ | ❌ | ✅ |
| audit_log | ❌ | ❌ | ❌ | ✅ (sem delete) |
| houses | ✅ | ✅ | ✅ a sua | ✅ |

**Escrita:** nenhum papel escreve direto em tabelas financeiras — apenas via RPC.
`SUPER_ADMIN` herda acesso de ADMIN + parâmetros sensíveis.

---

## 8. Segurança (transversal)

RBAC · RLS em 100% das tabelas · MFA (TOTP + e-mail OTP) · rate limiting · proteção de sessão ·
CSRF · XSS · SQL injection (queries parametrizadas / RPC) · audit trail imutável ·
security headers + CSP · bot protection. `access_log` registra login/dispositivo/IP.

---

## 9. Fluxo de consumo no PDV (referência)

**Principal (QR):** investidor/subusuário abre o Almeria One → app chama `fn_generate_qr_token`
→ exibe QR (token opaco, 60s) → operador lê → `fn_resolve_qr_token` identifica consumer e marca
uso único → PDV exibe confirmação visual (foto, nome, CPF mascarado) → operador lança valor →
`fn_pdv_create_transaction` valida saldo/limite e efetiva.

**Contingência (CPF/nome):** a busca por CPF/nome **nunca** dispara transação direta. Fluxo obrigatório:
1. Operador localiza o consumidor (`fn_lookup_consumer` — somente leitura).
2. Sistema exibe confirmação visual **obrigatória**: foto, nome completo, CPF mascarado e
   vínculo com o titular (no caso de subusuário).
3. Operador confirma a identidade.
4. Só então a transação pode prosseguir (`fn_pdv_create_transaction`).

QR é o caminho recomendado; CPF/nome é exceção controlada.

**QR:** contém só token aleatório + expiração + assinatura. Nunca CPF/ID/dados pessoais.

---

## 10. Testes (fundação)

- **Regras financeiras:** saldo nunca negativo; conversão por ágio; concorrência (duas
  transações simultâneas no mesmo contrato); dual approval acima/abaixo do limite; aprovador ≠ solicitante.
- **Permissões/RLS:** cada papel só lê o que deve; subusuário não vê saldo/contrato/outros subusuários;
  operador isolado por casa.
- **QR:** expiração 60s; uso único; token sem dados sensíveis.
- **Imutabilidade:** UPDATE/DELETE em ledger_entries/audit_log falham.
- **Funções `SECURITY DEFINER`:** rejeitam chamador sem papel adequado mesmo com RLS permissivo.

---

## 11. Fora de escopo desta fase (specs futuros)

UI dos dashboards (Investidor, Direção, Admin), UI do PDV, relatórios PDF/Excel/CSV,
KPIs/BI, push notifications, refinamento PWA, CI/CD completo. Esta fase entrega o **backend
de dados + segurança** e o scaffolding mínimo do projeto Next.js + Supabase.

---

## 12. Próximos passos

1. Revisão deste spec pelo usuário.
2. `writing-plans`: plano de implementação detalhado da fundação (migrations Supabase,
   funções, policies, seeds, testes pgTAP/Vitest, scaffolding Next.js).
3. Execução por fases conforme o plano.
