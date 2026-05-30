"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileActions() {
  const router = useRouter();
  const sb = createClient();
  const [password, setPassword] = useState("");

  async function changePassword() {
    const { error } = await sb.auth.updateUser({ password });
    if (error) toast.error("Não foi possível trocar a senha.");
    else {
      toast.success("Senha atualizada.");
      setPassword("");
    }
  }
  async function signOut() {
    await sb.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-xl bg-white p-4">
      <div className="space-y-1">
        <Label htmlFor="np">Nova senha</Label>
        <Input
          id="np"
          type="password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button variant="outline" disabled={password.length < 8} onClick={changePassword}>
        Trocar senha
      </Button>
      <Button variant="destructive" className="w-full" onClick={signOut}>
        Sair
      </Button>
    </div>
  );
}
