import { describe, it, expect } from "vitest";
import { createSubUserSchema, setLimitSchema, setStatusSchema } from "../../lib/rpc/sub-users";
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

describe("setStatusSchema", () => {
  it("aceita status active/blocked", () => {
    expect(setStatusSchema.parse({ subId: crypto.randomUUID(), status: "blocked" }).status).toBe("blocked");
  });
  it("rejeita status inválido", () => {
    expect(() => setStatusSchema.parse({ subId: crypto.randomUUID(), status: "x" })).toThrow();
  });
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
