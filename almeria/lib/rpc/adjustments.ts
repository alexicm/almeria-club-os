import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "../supabase/types";

type Sb = SupabaseClient<Database>;

export const requestAdjustmentSchema = z.object({
  contractId: z.string().uuid(),
  valor: z.number(),
  motivo: z.string().min(1),
});

export const requestRefundSchema = z.object({
  transactionId: z.string().uuid(),
  motivo: z.string().min(1),
});

export type RequestAdjustmentInput = z.input<typeof requestAdjustmentSchema>;
export type RequestRefundInput = z.input<typeof requestRefundSchema>;

export async function requestAdjustment(sb: Sb, input: RequestAdjustmentInput) {
  const parsed = requestAdjustmentSchema.parse(input);
  const { data, error } = await sb.rpc("fn_request_adjustment", {
    p_contract_id: parsed.contractId,
    p_valor: parsed.valor,
    p_motivo: parsed.motivo,
  });
  if (error) throw error;
  return data;
}

export async function approveAdjustment(sb: Sb, adjustmentId: string) {
  const { data, error } = await sb.rpc("fn_approve_adjustment", {
    p_adjustment_id: adjustmentId,
  });
  if (error) throw error;
  return data;
}

export async function requestRefund(sb: Sb, input: RequestRefundInput) {
  const parsed = requestRefundSchema.parse(input);
  const { data, error } = await sb.rpc("fn_request_refund", {
    p_transaction_id: parsed.transactionId,
    p_motivo: parsed.motivo,
  });
  if (error) throw error;
  return data;
}

export async function approveRefund(sb: Sb, refundId: string) {
  const { data, error } = await sb.rpc("fn_approve_refund", {
    p_refund_id: refundId,
  });
  if (error) throw error;
  return data;
}
