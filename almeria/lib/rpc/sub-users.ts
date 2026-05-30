import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../supabase/types";

type Sb = SupabaseClient<Database>;
const onlyDigits = (s: string) => s.replace(/\D/g, "");

// nota: o campo email é usado pela route /api/sub-users (cria o auth.user); o RPC não o recebe
export const createSubUserSchema = z.object({
  nome: z.string().trim().min(1),
  cpf: z.string().transform(onlyDigits).refine((v) => /^[0-9]{11}$/.test(v), "cpf invalido"),
  email: z.email(),
  limite: z.number().nonnegative(),
});
export type CreateSubUserInput = z.infer<typeof createSubUserSchema>;

export const setLimitSchema = z.object({ subId: z.uuid(), limite: z.number().nonnegative() });
export const setStatusSchema = z.object({ subId: z.uuid(), status: z.enum(["active", "blocked"]) });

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
