import { brl } from "@/lib/format";

export function BalanceCard({
  balance,
  contratado,
  taxa,
}: {
  balance: number;
  contratado: number;
  taxa: number;
}) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-blue-900 p-5 text-white">
      <p className="text-xs uppercase tracking-wide opacity-80">
        Saldo disponível
      </p>
      <p className="mt-1 text-3xl font-bold">{brl(balance)}</p>
      <p className="mt-2 text-xs opacity-70">
        Contratado {brl(contratado)} · ágio {taxa.toLocaleString("pt-BR")}×
      </p>
    </div>
  );
}
