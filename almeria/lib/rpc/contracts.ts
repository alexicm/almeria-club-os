import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "../supabase/types";

type Sb = SupabaseClient<Database>;

export async function activateContract(sb: Sb, contractId: string) {
  const { data, error } = await sb.rpc("fn_activate_contract", {
    p_contract_id: contractId,
  });
  if (error) throw error;
  return data;
}

export async function getBalance(sb: Sb, contractId: string) {
  const { data, error } = await sb.rpc("fn_get_balance", {
    p_contract_id: contractId,
  });
  if (error) throw error;
  return data;
}
