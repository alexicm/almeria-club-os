# Almeria Club OS — FASE 2: Dashboard do Investidor (Almeria One)

**Data:** 2026-05-29
**Status:** Spec aprovado em design; aguardando revisão do spec escrito.
**Pré-requisito:** FASE 1 (fundação) aplicada no Supabase remoto e em produção.

## Objetivo

Primeira camada de UI real do Almeria Club OS: o app do investidor ("Almeria One").
Mobile-first, PWA instalável. Permite ao investidor autenticar-se, acompanhar saldo e
consumo, gerar o próprio QR Code de consumo, gerenciar seus subusuários e consultar/exportar
o extrato.

## Decisões de produto (capturadas no brainstorming)

| Tema | Decisão |
|------|---------|
| Escopo | Completo: leitura + gestão de subusuários (novos RPCs) + QR próprio do investidor |
| Autenticação | Supabase Auth com **e-mail + senha**. MFA fica para depois. |
| Onboarding | Conta **pré-criada** (admin/seed) + fluxo "esqueci minha senha" para definir senha. Sem auto-cadastro. Convite por e-mail fica para a FASE 3 (Admin). |
| UI Kit | **Shadcn/UI + Tailwind** |
| Layout da home | **Saldo como herói**; QR é ação rápida. Bottom-nav: Início / Subusuários / Extrato / Perfil. |
| PWA | **Instalável** (manifest + ícones + theme-color + standalone). **Sem** service worker/offline nesta fase. |
| Extrato | Tela navegável (filtro por período) + **exportar PDF**. |
| Criação de subusuário | **Server-side**: route handler usa `service_role` (admin) para criar o `auth.user`; depois RPC `fn_provision_sub_user` (SECURITY DEFINER) grava profile + papel + linha `sub_users`. |
| Estratégia de dados | **Server Components** para leitura (RLS aplicada); **TanStack Query** para mutações e refetch (QR, subusuários). |

## Arquitetura de rotas (App Router)

```
app/
  (auth)/                       ← grupo público (sem sessão)
    login/page.tsx              ← e-mail + senha
    recuperar-senha/page.tsx    ← dispara e-mail de reset
    redefinir-senha/page.tsx    ← define nova senha a partir do token
  (app)/                        ← grupo protegido; layout com bottom-nav
    layout.tsx                  ← shell + <BottomNav> + guard de sessão (Server Component)
    inicio/page.tsx             ← saldo herói + ações rápidas + últimos consumos
    qr/page.tsx                 ← QR fullscreen com countdown de 60s
    subusuarios/page.tsx        ← lista + criar + bloquear/desbloquear + alterar limite
    extrato/page.tsx            ← lista filtrável por período + exportar PDF
    perfil/page.tsx             ← dados do investidor, trocar senha, sair
  api/
    sub-users/route.ts          ← POST: cria auth.user (service_role) + chama fn_provision_sub_user
    extrato-pdf/route.ts        ← GET: gera PDF do extrato do período
middleware.ts                   ← refresh de sessão Supabase + proteção de rotas
```

`(app)/layout.tsx` é Server Component: valida a sessão (redireciona para `/login` se ausente)
e renderiza o shell com a bottom-nav. O middleware faz o refresh do cookie de sessão em toda
requisição e bloqueia acesso às rotas `(app)` sem sessão.

## Componentes (Shadcn/UI)

A instalar conforme necessidade: `button`, `card`, `input`, `label`, `form`, `dialog`,
`dropdown-menu`, `table`, `badge`, `switch`, `sonner` (toast), `skeleton`, `tabs`.

Componentes próprios:
- `BalanceCard` — saldo disponível, valor contratado, ágio.
- `BottomNav` — navegação inferior fixa (Início / Subusuários / Extrato / Perfil).
- `QrDisplay` — renderiza o QR a partir do token, countdown de 60s, botão "gerar novo".
- `SubUserList` / `SubUserForm` / `SubUserRow` — gestão de subusuários.
- `StatementList` / `StatementFilters` — extrato.

## Camada de dados e RPCs

### Leitura (Server Components, RLS aplicada)
- Saldo: `fn_get_balance(contract_id)` (já exige autorização — FASE 1).
- Contrato / cronograma / últimos consumos: SELECT direto (policies de RLS já existem).

### Novos RPCs (migration `0016_subuser_statement.sql`)
Todos `SECURITY DEFINER`, `set search_path = public`, validam papel/escopo do caller.

- `fn_provision_sub_user(p_auth_user_id uuid, p_nome text, p_cpf text, p_limite numeric) returns sub_users`
  Valida que o caller (`auth.uid()`) é o investidor dono. Insere `profiles` (CPF normalizado,
  constraint `^[0-9]{11}$`), atribui papel `SUB_USER` em `user_roles`, cria linha em `sub_users`
  vinculada ao investidor do caller, com `status='active'`. O `auth.user` referenciado por
  `p_auth_user_id` já foi criado pela route `/api/sub-users` (admin). Tudo numa transação;
  grava `audit_log`.
- `fn_set_sub_user_status(p_sub_id uuid, p_status text) returns sub_users`
  Só o investidor dono pode bloquear/desbloquear (`active`/`blocked`, conforme o tipo de
  status já definido em `sub_users` na FASE 1 — confirmar no schema na implementação).
  Grava `audit_log`.
- `fn_set_sub_user_limit(p_sub_id uuid, p_limite numeric) returns sub_users`
  Só o dono; `p_limite >= 0`. Grava `audit_log`.
- `fn_list_my_sub_users() returns table(...)`
  Lista subusuários do investidor do caller: id, nome, CPF mascarado (`***.***.***-XX`),
  limite, status e total consumido.
- `fn_my_statement(p_from date, p_to date) returns table(...)`
  Extrato consolidado do contrato do caller no período: data, tipo (CONSUMPTION/RELEASE/
  ADJUSTMENT/REFUND/RELEASE_INITIAL), valor_signed, descrição/casa. Usado pela tela e pelo PDF.

### Escrita / refetch (cliente, TanStack Query)
- QR: `fn_generate_qr_token('investor', investor_id)` — token opaco, expira em 60s, uso único.
  Renderizado no cliente com biblioteca de QR; nunca contém CPF/ID/PII.
- Subusuários: criação via `POST /api/sub-users`; bloqueio/limite via RPCs.

### Wrappers tipados (`lib/rpc/`)
Novos arquivos seguindo o padrão da FASE 1, com validação Zod de input:
- `lib/rpc/sub-users.ts` — provision (chamado pela route), setStatus, setLimit, listMine.
- `lib/rpc/statement.ts` — myStatement.
- `lib/rpc/qr.ts` — generateInvestorQrToken.

## Telas (detalhe)

- **Início** (`/inicio`): `BalanceCard` (disponível, contratado, ágio 1,2×), botões *Meu QR* e
  *Extrato*, lista dos últimos 5 consumos com sinal e valor.
- **QR** (`/qr`): gera token, renderiza QR, countdown 60s, botão "gerar novo". Aviso de expiração.
- **Subusuários** (`/subusuarios`): lista (nome, CPF mascarado, limite, status). Dialog de
  criação (nome, CPF, e-mail, limite — validados com Zod). Switch bloquear/desbloquear; editar limite.
- **Extrato** (`/extrato`): filtro por período (presets + intervalo), lista de lançamentos via
  `fn_my_statement`, botão **Exportar PDF** (`GET /api/extrato-pdf?from=&to=`).
- **Perfil** (`/perfil`): dados do investidor (CPF mascarado), trocar senha (Supabase Auth), sair.

## Autenticação e onboarding

- Login: e-mail + senha via `supabase.auth.signInWithPassword`.
- Recuperar senha: `supabase.auth.resetPasswordForEmail` → e-mail com link para `/redefinir-senha`.
- Redefinir senha: `supabase.auth.updateUser({ password })` a partir da sessão do token de recovery.
- Contas de investidor são pré-criadas (seed/admin); o investidor define a senha via "esqueci minha senha".

## Segurança

- `service_role` **somente** na route `/api/sub-users` e `/api/extrato-pdf` (server). Nunca no client.
- A route `/api/sub-users` valida a sessão do investidor (cookie) **antes** de usar o admin client;
  CPF normalizado e validado (11 dígitos) com Zod; e-mail único (trata erro de duplicidade).
- Subusuário não enxerga saldo/contrato/cronograma/outros subusuários (garantido por RLS da FASE 1;
  as telas também respeitam o papel).
- Saldo e extrato sempre ao vivo (sem cache offline).
- QR: token aleatório opaco, só hash no banco, 60s, uso único (FASE 1) — sem PII.

## Erros e estados

- Loading: `skeleton` nos cards/listas durante fetch.
- Vazio: estados "nenhum consumo ainda", "nenhum subusuário".
- Falha de rede: toast (`sonner`) com mensagem clara; sem tela branca.
- Sessão expirada: redireciona para `/login`.

## Testes

- **Unit (Vitest + Zod):** schemas de input de subusuário (CPF, e-mail, limite), filtros de extrato.
- **E2E SQL:** novos RPCs — `fn_provision_sub_user` (dono-only, escopo correto, papel SUB_USER,
  CPF normalizado), `fn_set_sub_user_status`/`fn_set_sub_user_limit` (só dono), `fn_list_my_sub_users`
  (máscara de CPF, total consumido), `fn_my_statement` (lançamentos no período, isolamento entre
  contratos).
- **CI:** `tsc` + `vitest run` + `build` (já configurado na FASE 1).

## PWA

- `app/manifest.ts` (ou `manifest.webmanifest`) com `name`, `short_name`, `theme_color`,
  `background_color`, `display: 'standalone'`, `start_url: '/inicio'`, ícones (192/512, maskable).
- `theme-color` no layout. Sem service worker/cache offline nesta fase.

## Fora de escopo (FASE 2)

- MFA / 2FO.
- Convite por e-mail na criação do investidor (FASE 3 — Admin).
- App de PDV/operador (fase própria).
- Offline / service worker.
- Notificações push.

## Entregáveis

1. Migration `0016_subuser_statement.sql` + grants/revokes + testes SQL.
2. Wrappers tipados em `lib/rpc/` (sub-users, statement, qr).
3. Setup Shadcn/UI + Tailwind no projeto.
4. Rotas `(auth)` e `(app)` + `middleware.ts` + route handlers.
5. Telas: login, recuperar/redefinir senha, início, qr, subusuários, extrato, perfil.
6. Manifest PWA + ícones.
7. Testes unit + E2E SQL passando; CI verde.
