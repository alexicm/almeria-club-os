import { createClient } from "@/lib/supabase/server";

export async function getMyInvestorContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("nome, cpf")
    .eq("id", user.id)
    .maybeSingle();

  const { data: investor } = await supabase
    .from("investors")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (!investor) {
    return { user, profile, investorId: null, contract: null, balance: 0 };
  }

  const { data: contract } = await supabase
    .from("contracts")
    .select("id, aporte, taxa_conversao, valor_contratado, status")
    .eq("investor_id", investor.id)
    .order("activated_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  let balance = 0;
  if (contract) {
    const { data } = await supabase.rpc("fn_get_balance", {
      p_contract_id: contract.id,
    });
    balance = Number(data ?? 0);
  }

  return { user, profile, investorId: investor.id, contract, balance };
}
