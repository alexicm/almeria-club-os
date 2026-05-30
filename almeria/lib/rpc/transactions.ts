import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database, Json } from "../supabase/types";

type Sb = SupabaseClient<Database>;

export const pdvTransactionSchema = z.object({
  token: z.string().min(1),
  houseId: z.string().uuid(),
  valor: z.number().positive(),
  pedido: z.record(z.string(), z.unknown()).default({}),
});

export type PdvTransactionInput = z.input<typeof pdvTransactionSchema>;

export async function createPdvTransaction(sb: Sb, input: PdvTransactionInput) {
  const parsed = pdvTransactionSchema.parse(input);
  const { data, error } = await sb.rpc("fn_pdv_create_transaction", {
    p_token: parsed.token,
    p_house_id: parsed.houseId,
    p_valor: parsed.valor,
    p_pedido: parsed.pedido as Json,
  });
  if (error) throw error;
  return data;
}
