import Link from "next/link";
import { getMyInvestorContext } from "@/lib/data/investor";
import { createClient } from "@/lib/supabase/server";
import { BalanceCard } from "@/components/balance-card";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";

export default async function InicioPage() {
  const ctx = await getMyInvestorContext();
  if (!ctx?.contract) {
    return (
      <div className="p-4">
        <p className="text-sm text-slate-600">
          Nenhum contrato ativo encontrado.
        </p>
      </div>
    );
  }
  const contract = ctx.contract;
  const supabase = await createClient();
  const { data: consumos } = await supabase
    .from("ledger_entries")
    .select("created_at, entry_type, valor_signed")
    .eq("contract_id", contract.id)
    .order("created_at", { ascending: false })
    .limit(5);

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-slate-600">
        Olá, {ctx.profile?.nome ?? "investidor"}
      </p>
      <BalanceCard
        balance={ctx.balance}
        contratado={Number(contract.valor_contratado)}
        taxa={Number(contract.taxa_conversao)}
      />
      <div className="flex gap-3">
        <Button asChild className="flex-1">
          <Link href="/qr">Meu QR</Link>
        </Button>
        <Button asChild variant="secondary" className="flex-1">
          <Link href="/extrato">Extrato</Link>
        </Button>
      </div>
      <div>
        <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">
          Últimos lançamentos
        </p>
        <ul className="divide-y rounded-xl bg-white">
          {(consumos ?? []).map((c, i) => (
            <li key={i} className="flex justify-between px-4 py-3 text-sm">
              <span>{c.entry_type}</span>
              <span
                className={
                  Number(c.valor_signed) < 0 ? "text-red-600" : "text-green-600"
                }
              >
                {brl(Number(c.valor_signed))}
              </span>
            </li>
          ))}
          {(consumos ?? []).length === 0 && (
            <li className="px-4 py-3 text-sm text-slate-500">
              Nenhum lançamento ainda.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
