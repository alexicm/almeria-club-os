// seed-test-investor.mjs — cria um investidor de teste para login local.
// Uso: node --env-file=.env.local scripts/seed-test-investor.mjs
// NÃO usar em produção. Cria auth.user (senha conhecida) + profile + papel INVESTOR
// + contrato ativo + liberação inicial (saldo) usando a service_role (bypassa RLS).
import { createClient } from "@supabase/supabase-js";

const EMAIL = process.env.SEED_EMAIL || "investidor@almeria.test";
const PASSWORD = process.env.SEED_PASSWORD || "Almeria@2026";
const NOME = "Investidor Teste";
const CPF = "11111111111";
const APORTE = 1000;
const TAXA = 1.2;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no ambiente.");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

async function main() {
  // 1) cria (ou reaproveita) o auth.user com senha
  let userId;
  const created = await sb.auth.admin.createUser({
    email: EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { nome: NOME },
  });
  if (created.error) {
    if (!/already been registered|already exists/i.test(created.error.message)) throw created.error;
    // já existe: localiza o id
    const { data: list, error } = await sb.auth.admin.listUsers();
    if (error) throw error;
    userId = list.users.find((u) => u.email === EMAIL)?.id;
    if (!userId) throw new Error("usuário existe mas não foi localizado");
    await sb.auth.admin.updateUserById(userId, { password: PASSWORD, email_confirm: true });
    console.log("Usuário já existia — senha redefinida.");
  } else {
    userId = created.data.user.id;
  }

  // 2) profile (upsert por id)
  {
    const { error } = await sb.from("profiles").upsert({ id: userId, nome: NOME, cpf: CPF });
    if (error) throw error;
  }

  // 3) papel INVESTOR
  {
    const { data: role, error: rErr } = await sb.from("roles").select("id").eq("code", "INVESTOR").single();
    if (rErr) throw rErr;
    const { data: existing } = await sb.from("user_roles")
      .select("id").eq("user_id", userId).eq("role_id", role.id).maybeSingle();
    if (!existing) {
      const { error } = await sb.from("user_roles").insert({ user_id: userId, role_id: role.id });
      if (error) throw error;
    }
  }

  // 4) investor (reaproveita se já houver)
  let investorId;
  {
    const { data: inv } = await sb.from("investors").select("id").eq("profile_id", userId).maybeSingle();
    if (inv) investorId = inv.id;
    else {
      const { data, error } = await sb.from("investors").insert({ profile_id: userId }).select("id").single();
      if (error) throw error;
      investorId = data.id;
    }
  }

  // 5) contrato ativo (cria só se ainda não houver nenhum)
  let contractId, valorContratado;
  {
    const { data: ct } = await sb.from("contracts")
      .select("id, valor_contratado").eq("investor_id", investorId).limit(1).maybeSingle();
    if (ct) {
      contractId = ct.id; valorContratado = Number(ct.valor_contratado);
    } else {
      const { data, error } = await sb.from("contracts")
        .insert({ investor_id: investorId, aporte: APORTE, taxa_conversao: TAXA,
                  status: "active", activated_at: new Date().toISOString() })
        .select("id, valor_contratado").single();
      if (error) throw error;
      contractId = data.id; valorContratado = Number(data.valor_contratado);
      // liberação inicial (saldo) — INSERT é permitido pela trigger de imutabilidade
      const { error: lErr } = await sb.from("ledger_entries").insert({
        contract_id: contractId, entry_type: "RELEASE_INITIAL",
        valor_signed: valorContratado, ref_table: "contracts", ref_id: contractId, created_by: userId,
      });
      if (lErr) throw lErr;
    }
  }

  console.log("\n✅ Investidor de teste pronto:");
  console.log("   e-mail:", EMAIL);
  console.log("   senha :", PASSWORD);
  console.log("   saldo :", valorContratado, "(contrato ativo, ágio 1,2×)");
}

main().catch((e) => { console.error("Falha:", e.message || e); process.exit(1); });
