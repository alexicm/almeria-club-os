import { describe, expect, it } from "vitest";

import { pdvTransactionSchema } from "../../lib/rpc/transactions";
import {
  requestAdjustmentSchema,
  requestRefundSchema,
} from "../../lib/rpc/adjustments";

const VALID_UUID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

describe("pdvTransactionSchema", () => {
  it("accepts a valid object and defaults pedido to {}", () => {
    const parsed = pdvTransactionSchema.parse({
      token: "abc",
      houseId: VALID_UUID,
      valor: 10,
    });
    expect(parsed.pedido).toEqual({});
    expect(parsed.valor).toBe(10);
  });

  it("rejects a negative valor", () => {
    expect(() =>
      pdvTransactionSchema.parse({
        token: "abc",
        houseId: VALID_UUID,
        valor: -1,
      }),
    ).toThrow();
  });

  it("rejects zero valor", () => {
    expect(() =>
      pdvTransactionSchema.parse({
        token: "abc",
        houseId: VALID_UUID,
        valor: 0,
      }),
    ).toThrow();
  });

  it("rejects a non-uuid houseId", () => {
    expect(() =>
      pdvTransactionSchema.parse({
        token: "abc",
        houseId: "not-a-uuid",
        valor: 10,
      }),
    ).toThrow();
  });

  it("rejects an empty token", () => {
    expect(() =>
      pdvTransactionSchema.parse({
        token: "",
        houseId: VALID_UUID,
        valor: 10,
      }),
    ).toThrow();
  });
});

describe("requestAdjustmentSchema", () => {
  it("accepts a valid object", () => {
    const parsed = requestAdjustmentSchema.parse({
      contractId: VALID_UUID,
      valor: -50,
      motivo: "estorno parcial",
    });
    expect(parsed.contractId).toBe(VALID_UUID);
  });

  it("rejects an empty motivo", () => {
    expect(() =>
      requestAdjustmentSchema.parse({
        contractId: VALID_UUID,
        valor: 50,
        motivo: "",
      }),
    ).toThrow();
  });

  it("rejects a non-uuid contractId", () => {
    expect(() =>
      requestAdjustmentSchema.parse({
        contractId: "nope",
        valor: 50,
        motivo: "ok",
      }),
    ).toThrow();
  });
});

describe("requestRefundSchema", () => {
  it("accepts a valid object", () => {
    const parsed = requestRefundSchema.parse({
      transactionId: VALID_UUID,
      motivo: "produto devolvido",
    });
    expect(parsed.transactionId).toBe(VALID_UUID);
  });

  it("rejects an empty motivo", () => {
    expect(() =>
      requestRefundSchema.parse({
        transactionId: VALID_UUID,
        motivo: "",
      }),
    ).toThrow();
  });
});
