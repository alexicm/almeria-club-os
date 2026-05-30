import { getMyInvestorContext } from "@/lib/data/investor";
import { maskCpf } from "@/lib/format";
import { ProfileActions } from "@/components/profile-actions";

export default async function PerfilPage() {
  const ctx = await getMyInvestorContext();
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-lg font-semibold">Perfil</h1>
      <div className="rounded-xl bg-white p-4 text-sm">
        <p className="font-medium">{ctx?.profile?.nome}</p>
        <p className="text-slate-500">{maskCpf(ctx?.profile?.cpf ?? null)}</p>
      </div>
      <ProfileActions />
    </div>
  );
}
