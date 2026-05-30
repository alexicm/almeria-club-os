export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const maskCpf = (cpf: string | null) =>
  cpf ? `***.***.***-${cpf.slice(-2)}` : "";
