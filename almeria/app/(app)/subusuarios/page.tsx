import { createClient } from "@/lib/supabase/server";
import { listMySubUsers } from "@/lib/rpc/sub-users";
import { SubUserManager } from "@/components/sub-user-manager";

export default async function SubusuariosPage() {
  const supabase = await createClient();
  const subs = await listMySubUsers(supabase);
  return (
    <div className="p-4">
      <h1 className="mb-4 text-lg font-semibold">Subusuários</h1>
      <SubUserManager initial={subs} />
    </div>
  );
}
