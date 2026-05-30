# FASE 2 — Dashboard do Investidor (Almeria One) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o app do investidor: login, dashboard com saldo, QR de consumo, gestão de subusuários, extrato com PDF e PWA instalável.

**Architecture:** Next.js 16 App Router com grupos de rota `(auth)` (público) e `(app)` (protegido por middleware + guard no layout). Leitura via Server Components (RLS da FASE 1); escrita/refetch via TanStack Query. Criação de subusuário usa route handler com `service_role` (cria `auth.user`) + RPC `fn_provision_sub_user` (SECURITY DEFINER). Novos RPCs na migration `0016`. UI com Shadcn/UI + Tailwind.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Supabase (Auth + Postgres), Tailwind v4, Shadcn/UI, TanStack Query, Zod, `qrcode.react`, `@react-pdf/renderer`, Vitest.

**Schema confirmado (FASE 1):**
- `profiles(id uuid PK → auth.users, nome text, foto_url text, cpf text unique ~'^[0-9]{11}$', telefone text)` — **sem coluna email** (e-mail vive em `auth.users`).
- `investors(id, profile_id unique, status text default 'active', kyc jsonb)`.
- `contracts(id, investor_id, aporte, taxa_conversao, valor_contratado generated, status contract_status, activated_at, ...)`.
- `sub_users(id, profile_id unique, investor_id, limite_por_transacao numeric, status text default 'active')`.
- `ledger_entries(contract_id, entry_type ledger_entry_type, valor_signed, ref_table, ref_id, created_by, created_at)`.
- `transactions(id, contract_id, consumer_type, consumer_id, house_id, operator_id, valor, pedido, status, created_at)`.
- `audit_log(entidade, entidade_id, acao, antes, depois, autor, motivo, created_at)`.
- `roles(id, code role_code)`; `user_roles(user_id, role_id, house_id)`.
- Enums: `contract_status('draft','pending_signature','active','suspended','settled','cancelled')`, `ledger_entry_type('RELEASE_INITIAL','RELEASE','CONSUMPTION','ADJUSTMENT','REFUND')`.

**Convenção de commits:** `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>` ao final de cada mensagem.

---

## FASE A — Backend (migration 0016 + testes + wrappers)

### Task 1: Migration 0016 — RPCs de subusuário e extrato

**Files:**
- Create: `supabase/migrations/0016_subuser_statement.sql`

- [ ] **Step 1: Escrever a migration completa**

```sql
-- 0016_subuser_statement.sql — RPCs do app do investidor (FASE 2)
-- Todas SECURITY DEFINER, validam que o caller é o investidor dono.

-- helper interno: id do investidor do caller (ou null)
create or replace function fn_my_investor_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from investors where profile_id = auth.uid();
$$;

-- provisiona subusuário. O auth.user (p_auth_user_id) já foi criado pela route /api/sub-users.
create or replace function fn_provision_sub_user(
  p_auth_user_id uuid, p_nome text, p_cpf text, p_limite numeric)
returns sub_users
language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_role uuid; v_cpf text; v_sub sub_users;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden: caller nao e investidor'; end if;
  if p_auth_user_id is null then raise exception 'auth_user_id obrigatorio'; end if;
  if coalesce(trim(p_nome),'') = '' then raise exception 'nome obrigatorio'; end if;
  v_cpf := regexp_replace(coalesce(p_cpf,''), '\D', '', 'g');
  if v_cpf !~ '^[0-9]{11}$' then raise exception 'cpf invalido'; end if;
  if p_limite is null or p_limite < 0 then raise exception 'limite invalido'; end if;
  select id into v_role from roles where code = 'SUB_USER';

  insert into profiles(id, nome, cpf) values (p_auth_user_id, p_nome, v_cpf);
  insert into user_roles(user_id, role_id) values (p_auth_user_id, v_role);
  insert into sub_users(profile_id, investor_id, limite_por_transacao, status)
    values (p_auth_user_id, v_inv, p_limite, 'active')
    returning * into v_sub;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('sub_users', v_sub.id, 'create',
            jsonb_build_object('investor_id', v_inv, 'limite', p_limite), auth.uid(), 'provision subusuario');
  return v_sub;
end; $$;

-- altera status (active/blocked) — só o dono
create or replace function fn_set_sub_user_status(p_sub_id uuid, p_status text)
returns sub_users
language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_sub sub_users;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  if p_status not in ('active','blocked') then raise exception 'status invalido'; end if;
  update sub_users set status = p_status
    where id = p_sub_id and investor_id = v_inv
    returning * into v_sub;
  if not found then raise exception 'subusuario nao encontrado'; end if;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('sub_users', v_sub.id, 'update', jsonb_build_object('status', p_status), auth.uid(), 'set status');
  return v_sub;
end; $$;

-- altera limite — só o dono
create or replace function fn_set_sub_user_limit(p_sub_id uuid, p_limite numeric)
returns sub_users
language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_sub sub_users;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  if p_limite is null or p_limite < 0 then raise exception 'limite invalido'; end if;
  update sub_users set limite_por_transacao = p_limite
    where id = p_sub_id and investor_id = v_inv
    returning * into v_sub;
  if not found then raise exception 'subusuario nao encontrado'; end if;
  insert into audit_log(entidade, entidade_id, acao, depois, autor, motivo)
    values ('sub_users', v_sub.id, 'update', jsonb_build_object('limite', p_limite), auth.uid(), 'set limite');
  return v_sub;
end; $$;

-- lista subusuários do investidor do caller (CPF mascarado + total consumido)
create or replace function fn_list_my_sub_users()
returns table(id uuid, nome text, cpf_mascarado text, limite numeric, status text, total_consumido numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_inv uuid;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  return query
    select s.id, p.nome, '***.***.***-'||right(p.cpf,2),
           s.limite_por_transacao, s.status,
           coalesce((select sum(t.valor) from transactions t
                     where t.consumer_type='sub_user' and t.consumer_id=s.id and t.status='approved'),0)::numeric
    from sub_users s join profiles p on p.id = s.profile_id
    where s.investor_id = v_inv
    order by p.nome;
end; $$;

-- extrato consolidado do contrato do caller no período
create or replace function fn_my_statement(p_from date, p_to date)
returns table(data timestamptz, tipo ledger_entry_type, valor numeric, descricao text)
language plpgsql stable security definer set search_path = public as $$
declare v_inv uuid; v_ct uuid;
begin
  v_inv := fn_my_investor_id();
  if v_inv is null then raise exception 'forbidden'; end if;
  select c.id into v_ct from contracts c where c.investor_id = v_inv
    order by (c.status='active') desc, c.activated_at desc nulls last, c.created_at desc limit 1;
  if v_ct is null then return; end if;
  return query
    select le.created_at, le.entry_type, le.valor_signed,
           case le.entry_type
             when 'CONSUMPTION' then coalesce('Consumo · '||h.nome, 'Consumo')
             when 'RELEASE_INITIAL' then 'Liberação inicial'
             when 'RELEASE' then 'Liberação de crédito'
             when 'ADJUSTMENT' then 'Ajuste'
             when 'REFUND' then 'Estorno'
           end
    from ledger_entries le
    left join transactions t on le.ref_table='transactions' and t.id = le.ref_id
    left join houses h on h.id = t.house_id
    where le.contract_id = v_ct
      and le.created_at >= p_from and le.created_at < (p_to + 1)
    order by le.created_at desc;
end; $$;

-- grants: helpers internos e funções de negócio nunca para anon/public
revoke execute on function fn_my_investor_id() from public, anon;
revoke execute on function fn_provision_sub_user(uuid, text, text, numeric) from public, anon;
revoke execute on function fn_set_sub_user_status(uuid, text) from public, anon;
revoke execute on function fn_set_sub_user_limit(uuid, numeric) from public, anon;
revoke execute on function fn_list_my_sub_users() from public, anon;
revoke execute on function fn_my_statement(date, date) from public, anon;

grant execute on function fn_provision_sub_user(uuid, text, text, numeric) to authenticated;
grant execute on function fn_set_sub_user_status(uuid, text) to authenticated;
grant execute on function fn_set_sub_user_limit(uuid, numeric) to authenticated;
grant execute on function fn_list_my_sub_users() to authenticated;
grant execute on function fn_my_statement(date, date) to authenticated;
```

- [ ] **Step 2: Aplicar a migration no remoto**

Aplicar via MCP `apply_migration` (name: `subuser_statement`) ou `supabase db push`.
Esperado: sucesso, sem erro de sintaxe.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0016_subuser_statement.sql
git commit -m "feat(db): RPCs de subusuario e extrato (FASE 2, migration 0016)"
```

---

### Task 2: Teste E2E SQL dos novos RPCs

**Files:**
- Create: `supabase/tests/fase2_subuser_statement.test.sql`

- [ ] **Step 1: Escrever o teste E2E (roda em 1 transação, rollback ao final)**

```sql
-- fase2_subuser_statement.test.sql
-- Cobre: provision (dono-only), set_status/set_limit (escopo), list (máscara CPF +
-- total consumido), statement (lançamentos do período, isolamento entre contratos).
do $$
declare
  v_house uuid := gen_random_uuid();
  inv1 uuid := gen_random_uuid(); inv2 uuid := gen_random_uuid();
  newsub uuid := gen_random_uuid(); op uuid := gen_random_uuid();
  v_inv1 uuid; v_inv2 uuid; v_ct uuid; v_sub uuid; v_token text; v_tx transactions;
  r_inv uuid; r_op uuid; v_total numeric; v_mask text; v_cnt int;
begin
  select id into r_inv from roles where code='INVESTOR';
  select id into r_op  from roles where code='PDV_OPERATOR';
  insert into auth.users(id, instance_id, aud, role, email) values
    (inv1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',inv1||'@t.dev'),
    (inv2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',inv2||'@t.dev'),
    (newsub,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',newsub||'@t.dev'),
    (op,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',op||'@t.dev');
  insert into profiles(id,nome,cpf) values
    (inv1,'Inv1','20000000001'),(inv2,'Inv2','20000000002'),(op,'Op','20000000003');
  insert into houses(id,nome) values (v_house,'Casa F2');
  insert into user_roles(user_id,role_id) values (inv1,r_inv),(inv2,r_inv);
  insert into user_roles(user_id,role_id,house_id) values (op,r_op,v_house);
  insert into investors(profile_id) values (inv1) returning id into v_inv1;
  insert into investors(profile_id) values (inv2) returning id into v_inv2;
  insert into contracts(investor_id,aporte,taxa_conversao,status) values (v_inv1,1000,1.2,'draft') returning id into v_ct;

  -- inv1 ativa contrato (libera 1200)
  perform set_config('request.jwt.claims', json_build_object('sub',inv1::text)::text, true);
  perform fn_activate_contract(v_ct);

  -- inv1 provisiona subusuário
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
```

- [ ] **Step 2: Rodar o teste no remoto**

Executar o conteúdo via MCP `execute_sql`. Esperado: `NOTICE: OK: RPCs da FASE 2 passaram` e nenhum erro (o `ROLLBACK_OK` é capturado).

- [ ] **Step 3: Commit**

```bash
git add supabase/tests/fase2_subuser_statement.test.sql
git commit -m "test(db): E2E dos RPCs da FASE 2"
```

---

### Task 3: Regenerar tipos TypeScript

**Files:**
- Modify: `lib/supabase/types.ts`

- [ ] **Step 1: Regenerar os tipos**

Via MCP `generate_typescript_types` (ou `supabase gen types typescript`) e salvar a saída
sobrescrevendo `lib/supabase/types.ts`. Isso inclui as novas funções `fn_*` em `Database`.

- [ ] **Step 2: Verificar compilação**

Run: `pnpm exec tsc --noEmit`
Expected: PASS (sem erros).

- [ ] **Step 3: Commit**

```bash
git add lib/supabase/types.ts
git commit -m "chore(db): regenera tipos com RPCs da FASE 2"
```

---

### Task 4: Wrappers tipados + schemas Zod + testes unit

**Files:**
- Create: `lib/rpc/sub-users.ts`, `lib/rpc/statement.ts`, `lib/rpc/qr.ts`
- Create: `tests/unit/fase2-input.test.ts`

- [ ] **Step 1: Escrever o teste unit dos schemas (falha primeiro)**

```ts
// tests/unit/fase2-input.test.ts
import { describe, it, expect } from "vitest";
import { createSubUserSchema, setLimitSchema } from "../../lib/rpc/sub-users";
import { statementRangeSchema } from "../../lib/rpc/statement";

describe("createSubUserSchema", () => {
  it("aceita CPF com pontuação e normaliza", () => {
    const r = createSubUserSchema.parse({ nome: "Ana", cpf: "300.000.000-04", email: "a@b.com", limite: 50 });
    expect(r.cpf).toBe("30000000004");
  });
  it("rejeita CPF com menos de 11 dígitos", () => {
    expect(() => createSubUserSchema.parse({ nome: "Ana", cpf: "123", email: "a@b.com", limite: 50 })).toThrow();
  });
  it("rejeita e-mail inválido", () => {
    expect(() => createSubUserSchema.parse({ nome: "Ana", cpf: "30000000004", email: "x", limite: 50 })).toThrow();
  });
  it("rejeita limite negativo", () => {
    expect(() => createSubUserSchema.parse({ nome: "Ana", cpf: "30000000004", email: "a@b.com", limite: -1 })).toThrow();
  });
});

describe("setLimitSchema", () => {
  it("aceita limite >= 0", () => { expect(setLimitSchema.parse({ subId: crypto.randomUUID(), limite: 0 }).limite).toBe(0); });
});

describe("statementRangeSchema", () => {
  it("aceita datas ISO", () => {
    const r = statementRangeSchema.parse({ from: "2026-01-01", to: "2026-01-31" });
    expect(r.from).toBe("2026-01-01");
  });
  it("rejeita from depois de to", () => {
    expect(() => statementRangeSchema.parse({ from: "2026-02-01", to: "2026-01-01" })).toThrow();
  });
});
```

- [ ] **Step 2: Rodar o teste para ver falhar**

Run: `pnpm exec vitest run tests/unit/fase2-input.test.ts`
Expected: FAIL (módulos ainda não existem).

- [ ] **Step 3: Implementar `lib/rpc/sub-users.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../supabase/types";

type Sb = SupabaseClient<Database>;
const onlyDigits = (s: string) => s.replace(/\D/g, "");

export const createSubUserSchema = z.object({
  nome: z.string().trim().min(1),
  cpf: z.string().transform(onlyDigits).refine((v) => /^[0-9]{11}$/.test(v), "cpf invalido"),
  email: z.email(),
  limite: z.number().nonnegative(),
});
export type CreateSubUserInput = z.infer<typeof createSubUserSchema>;

export const setLimitSchema = z.object({ subId: z.uuid(), limite: z.number().nonnegative() });
export const setStatusSchema = z.object({ subId: z.uuid(), status: z.enum(["active", "blocked"]) });

// chamado server-side pela route /api/sub-users (já com auth.user criado)
export async function provisionSubUser(sb: Sb, authUserId: string, input: CreateSubUserInput) {
  const { data, error } = await sb.rpc("fn_provision_sub_user", {
    p_auth_user_id: authUserId, p_nome: input.nome, p_cpf: input.cpf, p_limite: input.limite,
  });
  if (error) throw error;
  return data;
}
export async function listMySubUsers(sb: Sb) {
  const { data, error } = await sb.rpc("fn_list_my_sub_users");
  if (error) throw error;
  return data ?? [];
}
export async function setSubUserStatus(sb: Sb, subId: string, status: "active" | "blocked") {
  const { data, error } = await sb.rpc("fn_set_sub_user_status", { p_sub_id: subId, p_status: status });
  if (error) throw error;
  return data;
}
export async function setSubUserLimit(sb: Sb, subId: string, limite: number) {
  const { data, error } = await sb.rpc("fn_set_sub_user_limit", { p_sub_id: subId, p_limite: limite });
  if (error) throw error;
  return data;
}
```

- [ ] **Step 4: Implementar `lib/rpc/statement.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../supabase/types";

type Sb = SupabaseClient<Database>;

export const statementRangeSchema = z
  .object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
  .refine((v) => v.from <= v.to, "from deve ser <= to");
export type StatementRange = z.infer<typeof statementRangeSchema>;

export async function myStatement(sb: Sb, range: StatementRange) {
  const { data, error } = await sb.rpc("fn_my_statement", { p_from: range.from, p_to: range.to });
  if (error) throw error;
  return data ?? [];
}
```

- [ ] **Step 5: Implementar `lib/rpc/qr.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/types";

type Sb = SupabaseClient<Database>;

export async function generateInvestorQrToken(sb: Sb, investorId: string) {
  const { data, error } = await sb.rpc("fn_generate_qr_token", {
    p_consumer_type: "investor", p_consumer_id: investorId,
  });
  if (error) throw error;
  return data as string;
}
```

> Nota: confira na implementação os nomes exatos dos parâmetros de `fn_generate_qr_token`
> em `lib/supabase/types.ts` (gerados na Task 3) e ajuste as chaves se divergirem.

- [ ] **Step 6: Rodar os testes (devem passar)**

Run: `pnpm exec vitest run tests/unit/fase2-input.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/rpc/sub-users.ts lib/rpc/statement.ts lib/rpc/qr.ts tests/unit/fase2-input.test.ts
git commit -m "feat(rpc): wrappers e schemas Zod da FASE 2 + testes unit"
```

---

## FASE B — App shell, autenticação e PWA

### Task 5: Setup Tailwind + Shadcn/UI

**Files:**
- Create: `components.json`, `lib/utils.ts`, `components/ui/*`
- Modify: `app/globals.css`, `package.json`

- [ ] **Step 1: Instalar dependências de UI**

```bash
pnpm add class-variance-authority clsx tailwind-merge lucide-react @tanstack/react-query qrcode.react
pnpm add tailwindcss-animate -D
```

- [ ] **Step 2: Inicializar Shadcn**

```bash
pnpm dlx shadcn@latest init -d
```
Quando perguntado, usar base color `slate` e CSS variables. Isso cria `components.json` e `lib/utils.ts` (com `cn`).

- [ ] **Step 3: Adicionar os componentes usados no app**

```bash
pnpm dlx shadcn@latest add button card input label dialog dropdown-menu table badge switch skeleton sonner tabs
```

- [ ] **Step 4: Verificar build**

Run: `pnpm exec tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components.json lib/utils.ts components/ui app/globals.css package.json pnpm-lock.yaml
git commit -m "chore(ui): setup Shadcn/UI + Tailwind e componentes base"
```

---

### Task 6: Admin client + QueryClient provider

**Files:**
- Create: `lib/supabase/admin.ts`, `app/providers.tsx`
- Modify: `app/layout.tsx`

- [ ] **Step 1: Criar o admin client (server-only)**

```ts
// lib/supabase/admin.ts
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient<Database>(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
```

- [ ] **Step 2: Instalar `server-only`**

```bash
pnpm add server-only
```

- [ ] **Step 3: Criar o provider do TanStack Query**

```tsx
// app/providers.tsx
"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
```

- [ ] **Step 4: Envolver o app no provider + metadata PWA**

Modificar `app/layout.tsx` para envolver `{children}` em `<Providers>` e adicionar `themeColor`/`manifest` ao `metadata`/`viewport`:

```tsx
import type { Metadata, Viewport } from "next";
import { Providers } from "./providers";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Almeria One",
  description: "App do investidor — Almeria Club",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#0d3b9e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Providers>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
```

- [ ] **Step 5: Verificar build**

Run: `pnpm exec tsc --noEmit && pnpm build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/supabase/admin.ts app/providers.tsx app/layout.tsx package.json pnpm-lock.yaml
git commit -m "feat: admin client server-only + provider TanStack Query"
```

---

### Task 7: Middleware de sessão e proteção de rotas

**Files:**
- Create: `middleware.ts`, `lib/supabase/middleware.ts`

- [ ] **Step 1: Helper de refresh de sessão**

```ts
// lib/supabase/middleware.ts
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/login", "/recuperar-senha", "/redefinir-senha"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          cookies.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((p) => path.startsWith(p));
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/inicio";
    return NextResponse.redirect(url);
  }
  return response;
}
```

- [ ] **Step 2: Registrar o middleware**

```ts
// middleware.ts
import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons|.*\\.png$).*)"],
};
```

- [ ] **Step 3: Verificar build**

Run: `pnpm build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add middleware.ts lib/supabase/middleware.ts
git commit -m "feat(auth): middleware de sessão e proteção de rotas"
```

---

### Task 8: Tela de login

**Files:**
- Create: `app/(auth)/login/page.tsx`, `app/(auth)/layout.tsx`

- [ ] **Step 1: Layout do grupo (auth)**

```tsx
// app/(auth)/layout.tsx
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
```

- [ ] **Step 2: Página de login**

```tsx
// app/(auth)/login/page.tsx
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) { setError("E-mail ou senha inválidos."); return; }
    router.push("/inicio");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader><CardTitle>Almeria One</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password">Senha</Label>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Entrando..." : "Entrar"}
          </Button>
          <Link href="/recuperar-senha" className="block text-center text-sm text-blue-700">
            Esqueci minha senha
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Verificar build**

Run: `pnpm build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "app/(auth)/login/page.tsx" "app/(auth)/layout.tsx"
git commit -m "feat(auth): tela de login"
```

---

### Task 9: Recuperar e redefinir senha

**Files:**
- Create: `app/(auth)/recuperar-senha/page.tsx`, `app/(auth)/redefinir-senha/page.tsx`

- [ ] **Step 1: Recuperar senha**

```tsx
// app/(auth)/recuperar-senha/page.tsx
"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
    setSent(true);
  }

  return (
    <Card>
      <CardHeader><CardTitle>Recuperar senha</CardTitle></CardHeader>
      <CardContent>
        {sent ? (
          <p className="text-sm">Se o e-mail existir, enviamos um link para redefinir a senha.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <Button type="submit" className="w-full">Enviar link</Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Redefinir senha**

```tsx
// app/(auth)/redefinir-senha/page.tsx
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function RedefinirSenhaPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { setError("Não foi possível atualizar. O link pode ter expirado."); return; }
    router.push("/inicio");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader><CardTitle>Definir nova senha</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="password">Nova senha</Label>
            <Input id="password" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" className="w-full">Salvar</Button>
        </form>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Verificar build + commit**

```bash
pnpm build
git add "app/(auth)/recuperar-senha/page.tsx" "app/(auth)/redefinir-senha/page.tsx"
git commit -m "feat(auth): recuperar e redefinir senha"
```

---

### Task 10: Layout protegido (app) + BottomNav

**Files:**
- Create: `app/(app)/layout.tsx`, `components/bottom-nav.tsx`, `lib/data/investor.ts`

- [ ] **Step 1: Helper de dados do investidor logado**

```ts
// lib/data/investor.ts
import { createClient } from "@/lib/supabase/server";

export async function getMyInvestorContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("nome, cpf").eq("id", user.id).single();
  const { data: investor } = await supabase.from("investors").select("id").eq("profile_id", user.id).single();
  if (!investor) return { user, profile, investorId: null, contract: null, balance: 0 };
  const { data: contract } = await supabase
    .from("contracts").select("id, aporte, taxa_conversao, valor_contratado, status")
    .eq("investor_id", investor.id)
    .order("activated_at", { ascending: false, nullsFirst: false })
    .limit(1).maybeSingle();
  let balance = 0;
  if (contract) {
    const { data } = await supabase.rpc("fn_get_balance", { p_contract_id: contract.id });
    balance = Number(data ?? 0);
  }
  return { user, profile, investorId: investor.id, contract, balance };
}
```

- [ ] **Step 2: BottomNav**

```tsx
// components/bottom-nav.tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Users, ReceiptText, User } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/inicio", label: "Início", icon: Home },
  { href: "/subusuarios", label: "Subusuários", icon: Users },
  { href: "/extrato", label: "Extrato", icon: ReceiptText },
  { href: "/perfil", label: "Perfil", icon: User },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t bg-white">
      {items.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href}
          className={cn("flex flex-1 flex-col items-center gap-0.5 py-2 text-xs",
            path.startsWith(href) ? "text-blue-700" : "text-slate-500")}>
          <Icon className="h-5 w-5" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
```

- [ ] **Step 3: Layout protegido**

```tsx
// app/(app)/layout.tsx
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "@/components/bottom-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return (
    <div className="mx-auto min-h-dvh max-w-md bg-slate-50 pb-16">
      {children}
      <BottomNav />
    </div>
  );
}
```

- [ ] **Step 4: Verificar build + commit**

```bash
pnpm build
git add "app/(app)/layout.tsx" components/bottom-nav.tsx lib/data/investor.ts
git commit -m "feat(app): layout protegido + bottom-nav + contexto do investidor"
```

---

### Task 11: Tela Início (saldo herói)

**Files:**
- Create: `app/(app)/inicio/page.tsx`, `components/balance-card.tsx`, `lib/format.ts`

- [ ] **Step 1: Helper de formatação**

```ts
// lib/format.ts
export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const maskCpf = (cpf: string | null) =>
  cpf ? `***.***.***-${cpf.slice(-2)}` : "";
```

- [ ] **Step 2: BalanceCard**

```tsx
// components/balance-card.tsx
import { brl } from "@/lib/format";

export function BalanceCard({ balance, contratado, taxa }: { balance: number; contratado: number; taxa: number }) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 p-5 text-white">
      <p className="text-xs uppercase tracking-wide opacity-80">Saldo disponível</p>
      <p className="mt-1 text-3xl font-bold">{brl(balance)}</p>
      <p className="mt-2 text-xs opacity-70">
        Contratado {brl(contratado)} · ágio {taxa.toLocaleString("pt-BR")}×
      </p>
    </div>
  );
}
```

- [ ] **Step 3: Página Início**

```tsx
// app/(app)/inicio/page.tsx
import Link from "next/link";
import { getMyInvestorContext } from "@/lib/data/investor";
import { createClient } from "@/lib/supabase/server";
import { BalanceCard } from "@/components/balance-card";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";

export default async function InicioPage() {
  const ctx = await getMyInvestorContext();
  if (!ctx?.contract) {
    return <div className="p-4"><p className="text-sm text-slate-600">Nenhum contrato ativo encontrado.</p></div>;
  }
  const supabase = await createClient();
  const { data: consumos } = await supabase
    .from("ledger_entries")
    .select("created_at, entry_type, valor_signed")
    .eq("contract_id", ctx.contract.id)
    .order("created_at", { ascending: false })
    .limit(5);

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-slate-600">Olá, {ctx.profile?.nome ?? "investidor"}</p>
      <BalanceCard balance={ctx.balance} contratado={Number(ctx.contract.valor_contratado)} taxa={Number(ctx.contract.taxa_conversao)} />
      <div className="flex gap-3">
        <Button asChild className="flex-1"><Link href="/qr">Meu QR</Link></Button>
        <Button asChild variant="secondary" className="flex-1"><Link href="/extrato">Extrato</Link></Button>
      </div>
      <div>
        <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Últimos lançamentos</p>
        <ul className="divide-y rounded-xl bg-white">
          {(consumos ?? []).map((c, i) => (
            <li key={i} className="flex justify-between px-4 py-3 text-sm">
              <span>{c.entry_type}</span>
              <span className={Number(c.valor_signed) < 0 ? "text-red-600" : "text-green-600"}>
                {brl(Number(c.valor_signed))}
              </span>
            </li>
          ))}
          {(consumos ?? []).length === 0 && <li className="px-4 py-3 text-sm text-slate-500">Nenhum lançamento ainda.</li>}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verificar build + commit**

```bash
pnpm build
git add "app/(app)/inicio/page.tsx" components/balance-card.tsx lib/format.ts
git commit -m "feat(app): tela inicio com saldo e ultimos lancamentos"
```

---

### Task 12: Tela QR (countdown 60s)

**Files:**
- Create: `app/(app)/qr/page.tsx`, `components/qr-display.tsx`

- [ ] **Step 1: QrDisplay (client)**

```tsx
// components/qr-display.tsx
"use client";
import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useMutation } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { generateInvestorQrToken } from "@/lib/rpc/qr";
import { Button } from "@/components/ui/button";

export function QrDisplay({ investorId }: { investorId: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);

  const gen = useMutation({
    mutationFn: async () => generateInvestorQrToken(createClient(), investorId),
    onSuccess: (t) => { setToken(t); setSecs(60); },
  });

  const regenerate = useCallback(() => gen.mutate(), [gen]);
  useEffect(() => { regenerate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (secs <= 0) return;
    const id = setInterval(() => setSecs((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [secs]);

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      <div className="rounded-2xl bg-white p-6">
        {token ? <QRCodeSVG value={token} size={220} /> : <div className="h-[220px] w-[220px] animate-pulse rounded bg-slate-100" />}
      </div>
      {secs > 0
        ? <p className="text-sm text-slate-600">Expira em {secs}s · mostre no caixa</p>
        : <p className="text-sm text-red-600">QR expirado</p>}
      <Button onClick={regenerate} disabled={gen.isPending} variant="secondary">Gerar novo</Button>
    </div>
  );
}
```

- [ ] **Step 2: Página QR**

```tsx
// app/(app)/qr/page.tsx
import { getMyInvestorContext } from "@/lib/data/investor";
import { QrDisplay } from "@/components/qr-display";

export default async function QrPage() {
  const ctx = await getMyInvestorContext();
  if (!ctx?.investorId) return <div className="p-4 text-sm text-slate-600">Investidor não encontrado.</div>;
  return (
    <div className="p-2">
      <h1 className="px-2 py-4 text-lg font-semibold">Meu QR de consumo</h1>
      <QrDisplay investorId={ctx.investorId} />
    </div>
  );
}
```

- [ ] **Step 3: Verificar build + commit**

```bash
pnpm build
git add "app/(app)/qr/page.tsx" components/qr-display.tsx
git commit -m "feat(app): tela de QR com countdown e regeneracao"
```

---

### Task 13: Route handler de criação de subusuário

**Files:**
- Create: `app/api/sub-users/route.ts`

- [ ] **Step 1: Implementar a route (valida sessão → cria auth.user → RPC)**

```ts
// app/api/sub-users/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSubUserSchema, provisionSubUser } from "@/lib/rpc/sub-users";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = createSubUserSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "invalid", issues: parsed.error.issues }, { status: 400 });
  const input = parsed.data;

  const admin = createAdminClient();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: input.email,
    email_confirm: true,
    user_metadata: { nome: input.nome },
  });
  if (createErr || !created.user) {
    return NextResponse.json({ error: "email_em_uso_ou_invalido" }, { status: 409 });
  }
  try {
    const sub = await provisionSubUser(supabase, created.user.id, input);
    return NextResponse.json({ subUser: sub }, { status: 201 });
  } catch (e) {
    await admin.auth.admin.deleteUser(created.user.id); // rollback do auth.user se o RPC falhar
    return NextResponse.json({ error: "provision_failed" }, { status: 400 });
  }
}
```

- [ ] **Step 2: Verificar build + commit**

```bash
pnpm build
git add "app/api/sub-users/route.ts"
git commit -m "feat(api): criacao de subusuario (service_role + fn_provision_sub_user)"
```

---

### Task 14: Tela Subusuários

**Files:**
- Create: `app/(app)/subusuarios/page.tsx`, `components/sub-user-manager.tsx`

- [ ] **Step 1: Página (server) carrega lista inicial**

```tsx
// app/(app)/subusuarios/page.tsx
import { createClient } from "@/lib/supabase/server";
import { listMySubUsers } from "@/lib/rpc/sub-users";
import { SubUserManager } from "@/components/sub-user-manager";

export default async function SubusuariosPage() {
  const supabase = await createClient();
  const subs = await listMySubUsers(supabase);
  return (
    <div className="p-4">
      <h1 className="mb-4 text-lg font-semibold">Subusuários</h1>
      <SubUserManager initial={subs} />
    </div>
  );
}
```

- [ ] **Step 2: Manager (client) — lista + criar + bloquear + limite**

```tsx
// components/sub-user-manager.tsx
"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { listMySubUsers, setSubUserStatus, setSubUserLimit } from "@/lib/rpc/sub-users";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Sub = Awaited<ReturnType<typeof listMySubUsers>>[number];

export function SubUserManager({ initial }: { initial: Sub[] }) {
  const qc = useQueryClient();
  const sb = createClient();
  const { data: subs = initial } = useQuery({ queryKey: ["subs"], queryFn: () => listMySubUsers(sb), initialData: initial });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "active" | "blocked" }) => setSubUserStatus(sb, id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["subs"] }),
    onError: () => toast.error("Não foi possível alterar o status."),
  });
  const limitMut = useMutation({
    mutationFn: ({ id, limite }: { id: string; limite: number }) => setSubUserLimit(sb, id, limite),
    onSuccess: () => { toast.success("Limite atualizado."); qc.invalidateQueries({ queryKey: ["subs"] }); },
    onError: () => toast.error("Não foi possível alterar o limite."),
  });

  return (
    <div className="space-y-4">
      <CreateDialog onCreated={() => qc.invalidateQueries({ queryKey: ["subs"] })} />
      <ul className="divide-y rounded-xl bg-white">
        {subs.map((s) => (
          <li key={s.id} className="space-y-2 px-4 py-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">{s.nome}</p>
                <p className="text-xs text-slate-500">{s.cpf_mascarado} · consumido {brl(Number(s.total_consumido))}</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>{s.status === "active" ? "Ativo" : "Bloqueado"}</span>
                <Switch checked={s.status === "active"}
                  onCheckedChange={(v) => statusMut.mutate({ id: s.id, status: v ? "active" : "blocked" })} />
              </div>
            </div>
            <LimitEditor current={Number(s.limite)} onSave={(limite) => limitMut.mutate({ id: s.id, limite })} />
          </li>
        ))}
        {subs.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">Nenhum subusuário ainda.</li>}
      </ul>
    </div>
  );
}

function LimitEditor({ current, onSave }: { current: number; onSave: (n: number) => void }) {
  const [v, setV] = useState(String(current));
  return (
    <div className="flex items-center gap-2">
      <Label className="text-xs">Limite/transação</Label>
      <Input className="h-8 w-28" type="number" min={0} value={v} onChange={(e) => setV(e.target.value)} />
      <Button size="sm" variant="outline" onClick={() => onSave(Number(v))}>Salvar</Button>
    </div>
  );
}

function CreateDialog({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ nome: "", cpf: "", email: "", limite: "50" });
  const mut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/sub-users", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, limite: Number(form.limite) }),
      });
      if (!res.ok) throw new Error("falha");
    },
    onSuccess: () => { toast.success("Subusuário criado."); setOpen(false); onCreated(); },
    onError: () => toast.error("Não foi possível criar o subusuário."),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="w-full">Adicionar subusuário</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo subusuário</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {(["nome", "cpf", "email"] as const).map((f) => (
            <div key={f} className="space-y-1">
              <Label htmlFor={f} className="capitalize">{f}</Label>
              <Input id={f} value={form[f]} onChange={(e) => setForm({ ...form, [f]: e.target.value })} />
            </div>
          ))}
          <div className="space-y-1">
            <Label htmlFor="limite">Limite por transação</Label>
            <Input id="limite" type="number" min={0} value={form.limite} onChange={(e) => setForm({ ...form, limite: e.target.value })} />
          </div>
          <Button className="w-full" disabled={mut.isPending} onClick={() => mut.mutate()}>
            {mut.isPending ? "Criando..." : "Criar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 3: Verificar build + commit**

```bash
pnpm build
git add "app/(app)/subusuarios/page.tsx" components/sub-user-manager.tsx
git commit -m "feat(app): tela de gestao de subusuarios"
```

---

### Task 15: Tela Extrato + exportação PDF

**Files:**
- Create: `app/(app)/extrato/page.tsx`, `components/statement-view.tsx`, `app/api/extrato-pdf/route.ts`
- Modify: `package.json`

- [ ] **Step 1: Instalar gerador de PDF**

```bash
pnpm add @react-pdf/renderer
```

- [ ] **Step 2: StatementView (client) com filtro de período**

```tsx
// components/statement-view.tsx
"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { myStatement } from "@/lib/rpc/statement";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function isoDaysAgo(days: number) {
  const d = new Date(); d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function StatementView() {
  const sb = createClient();
  const [from, setFrom] = useState(isoDaysAgo(30));
  const [to, setTo] = useState(isoDaysAgo(0));
  const { data = [], isFetching } = useQuery({
    queryKey: ["statement", from, to],
    queryFn: () => myStatement(sb, { from, to }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-2">
        <div className="flex-1"><label className="text-xs">De</label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="flex-1"><label className="text-xs">Até</label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <Button asChild variant="secondary"><a href={`/api/extrato-pdf?from=${from}&to=${to}`} target="_blank" rel="noopener">PDF</a></Button>
      </div>
      <ul className="divide-y rounded-xl bg-white">
        {isFetching && <li className="px-4 py-3 text-sm text-slate-500">Carregando...</li>}
        {!isFetching && data.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">Nenhum lançamento no período.</li>}
        {data.map((r, i) => (
          <li key={i} className="flex justify-between px-4 py-3 text-sm">
            <span>
              <span className="block">{r.descricao}</span>
              <span className="text-xs text-slate-500">{new Date(r.data as string).toLocaleDateString("pt-BR")}</span>
            </span>
            <span className={Number(r.valor) < 0 ? "text-red-600" : "text-green-600"}>{brl(Number(r.valor))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 3: Página Extrato**

```tsx
// app/(app)/extrato/page.tsx
import { StatementView } from "@/components/statement-view";

export default function ExtratoPage() {
  return (
    <div className="p-4">
      <h1 className="mb-4 text-lg font-semibold">Extrato</h1>
      <StatementView />
    </div>
  );
}
```

- [ ] **Step 4: Route do PDF**

```ts
// app/api/extrato-pdf/route.ts
import { createClient } from "@/lib/supabase/server";
import { myStatement, statementRangeSchema } from "@/lib/rpc/statement";
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import React from "react";

const s = StyleSheet.create({
  page: { padding: 32, fontSize: 10 },
  title: { fontSize: 16, marginBottom: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, borderBottom: "1 solid #eee" },
});

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const url = new URL(req.url);
  const parsed = statementRangeSchema.safeParse({ from: url.searchParams.get("from"), to: url.searchParams.get("to") });
  if (!parsed.success) return new Response("invalid range", { status: 400 });

  const rows = await myStatement(supabase, parsed.data);
  const doc = React.createElement(Document, null,
    React.createElement(Page, { size: "A4", style: s.page },
      React.createElement(Text, { style: s.title }, `Extrato — ${parsed.data.from} a ${parsed.data.to}`),
      ...rows.map((r, i) =>
        React.createElement(View, { key: i, style: s.row },
          React.createElement(Text, null, `${new Date(r.data as string).toLocaleDateString("pt-BR")}  ${r.descricao}`),
          React.createElement(Text, null, Number(r.valor).toFixed(2)),
        )),
    ));
  const buffer = await renderToBuffer(doc);
  return new Response(buffer, {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="extrato.pdf"` },
  });
}
```

- [ ] **Step 5: Verificar build + commit**

```bash
pnpm build
git add "app/(app)/extrato/page.tsx" components/statement-view.tsx "app/api/extrato-pdf/route.ts" package.json pnpm-lock.yaml
git commit -m "feat(app): extrato com filtro e exportacao PDF"
```

---

### Task 16: Tela Perfil

**Files:**
- Create: `app/(app)/perfil/page.tsx`, `components/profile-actions.tsx`

- [ ] **Step 1: Página Perfil (server)**

```tsx
// app/(app)/perfil/page.tsx
import { getMyInvestorContext } from "@/lib/data/investor";
import { maskCpf } from "@/lib/format";
import { ProfileActions } from "@/components/profile-actions";

export default async function PerfilPage() {
  const ctx = await getMyInvestorContext();
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-lg font-semibold">Perfil</h1>
      <div className="rounded-xl bg-white p-4 text-sm">
        <p className="font-medium">{ctx?.profile?.nome}</p>
        <p className="text-slate-500">{maskCpf(ctx?.profile?.cpf ?? null)}</p>
      </div>
      <ProfileActions />
    </div>
  );
}
```

- [ ] **Step 2: ProfileActions (client) — trocar senha + sair**

```tsx
// components/profile-actions.tsx
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileActions() {
  const router = useRouter();
  const sb = createClient();
  const [password, setPassword] = useState("");

  async function changePassword() {
    const { error } = await sb.auth.updateUser({ password });
    if (error) toast.error("Não foi possível trocar a senha.");
    else { toast.success("Senha atualizada."); setPassword(""); }
  }
  async function signOut() {
    await sb.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-xl bg-white p-4">
      <div className="space-y-1">
        <Label htmlFor="np">Nova senha</Label>
        <Input id="np" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <Button variant="outline" disabled={password.length < 8} onClick={changePassword}>Trocar senha</Button>
      <Button variant="destructive" className="w-full" onClick={signOut}>Sair</Button>
    </div>
  );
}
```

- [ ] **Step 3: Verificar build + commit**

```bash
pnpm build
git add "app/(app)/perfil/page.tsx" components/profile-actions.tsx
git commit -m "feat(app): tela de perfil (trocar senha, sair)"
```

---

### Task 17: PWA manifest + ícones + raiz redireciona

**Files:**
- Create: `app/manifest.ts`, `public/icons/icon-192.png`, `public/icons/icon-512.png`
- Modify: `app/page.tsx`

- [ ] **Step 1: Manifest**

```ts
// app/manifest.ts
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Almeria One",
    short_name: "Almeria",
    start_url: "/inicio",
    display: "standalone",
    background_color: "#0f1115",
    theme_color: "#0d3b9e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
}
```

- [ ] **Step 2: Gerar ícones placeholder**

Gerar dois PNGs quadrados (192 e 512) com a cor de marca `#0d3b9e` e a letra "A" central.
Pode usar ImageMagick:

```bash
mkdir -p public/icons
magick -size 192x192 xc:'#0d3b9e' -gravity center -pointsize 110 -fill white -annotate 0 'A' public/icons/icon-192.png
magick -size 512x512 xc:'#0d3b9e' -gravity center -pointsize 300 -fill white -annotate 0 'A' public/icons/icon-512.png
```
(Se `magick` não existir, criar manualmente dois PNGs e colocar nesse caminho.)

- [ ] **Step 3: Raiz redireciona para /inicio**

```tsx
// app/page.tsx
import { redirect } from "next/navigation";
export default function Home() { redirect("/inicio"); }
```

- [ ] **Step 4: Verificar build + commit**

```bash
pnpm build
git add app/manifest.ts public/icons app/page.tsx
git commit -m "feat(pwa): manifest, icones e redirecionamento da raiz"
```

---

### Task 18: Verificação final + CI

**Files:**
- Verify: `.github/workflows/ci.yml`

- [ ] **Step 1: Rodar a suíte completa local**

Run: `pnpm exec tsc --noEmit && pnpm exec vitest run && pnpm build`
Expected: tudo PASS.

- [ ] **Step 2: Smoke manual (dev server)**

Run: `pnpm dev` e validar manualmente: login → início (saldo) → QR (countdown) → subusuários (criar/bloquear/limite) → extrato (filtro + PDF) → perfil (sair). Investidor de teste deve existir (seed/admin).

- [ ] **Step 3: Confirmar que o CI roda no GitHub**

Se `.github/workflows/ci.yml` estiver em `almeria/.github/`, mover para a raiz do repositório
(`.github/workflows/ci.yml`) para o GitHub Actions reconhecer. Ajustar `working-directory: almeria`
nos steps se necessário.

- [ ] **Step 4: Commit final**

```bash
git add -A
git commit -m "chore(fase2): verificacao final e ajustes de CI"
```

---

## Notas de implementação

- **`fn_generate_qr_token`**: confirmar os nomes exatos dos parâmetros nos tipos gerados (Task 3) antes de finalizar `lib/rpc/qr.ts`.
- **`createUser` + senha**: o subusuário recebe acesso via fluxo "esqueci minha senha" (mesma porta do investidor). Não definimos senha na criação.
- **Segurança**: `service_role` só nas routes server (`/api/sub-users`). Nunca exposto ao client. A `lib/supabase/admin.ts` importa `server-only` para garantir.
- **RLS**: toda leitura passa pela sessão do investidor; os RPCs validam escopo (dono). Subusuário logado não tem acesso às telas de saldo/contrato (papel SUB_USER não satisfaz as policies da FASE 1).
