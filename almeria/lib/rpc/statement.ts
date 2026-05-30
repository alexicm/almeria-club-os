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
