import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSubUserSchema, provisionSubUser } from "@/lib/rpc/sub-users";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = createSubUserSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "invalid", issues: parsed.error.issues }, { status: 400 });
  const input = parsed.data;

  const admin = createAdminClient();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: input.email,
    email_confirm: true,
    user_metadata: { nome: input.nome },
  });
  if (createErr || !created.user) {
    return NextResponse.json({ error: "email_em_uso_ou_invalido" }, { status: 409 });
  }
  try {
    const sub = await provisionSubUser(supabase, created.user.id, input);
    return NextResponse.json({ subUser: sub }, { status: 201 });
  } catch {
    await admin.auth.admin.deleteUser(created.user.id); // rollback do auth.user se o RPC falhar
    return NextResponse.json({ error: "provision_failed" }, { status: 400 });
  }
}
