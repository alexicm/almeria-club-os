import { getMyInvestorContext } from "@/lib/data/investor";
import { QrDisplay } from "@/components/qr-display";

export default async function QrPage() {
  const ctx = await getMyInvestorContext();
  if (!ctx?.investorId) return <div className="p-4 text-sm text-slate-600">Investidor não encontrado.</div>;
  return (
    <div className="p-2">
      <h1 className="px-2 py-4 text-lg font-semibold">Meu QR de consumo</h1>
      <QrDisplay investorId={ctx.investorId} />
    </div>
  );
}
