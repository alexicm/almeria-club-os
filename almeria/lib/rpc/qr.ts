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
