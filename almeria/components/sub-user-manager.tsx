"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { listMySubUsers, setSubUserStatus, setSubUserLimit } from "@/lib/rpc/sub-users";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Sub = Awaited<ReturnType<typeof listMySubUsers>>[number];

export function SubUserManager({ initial }: { initial: Sub[] }) {
  const qc = useQueryClient();
  const sb = createClient();
  const { data: subs = initial } = useQuery({ queryKey: ["subs"], queryFn: () => listMySubUsers(sb), initialData: initial });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "active" | "blocked" }) => setSubUserStatus(sb, id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["subs"] }),
    onError: () => toast.error("Não foi possível alterar o status."),
  });
  const limitMut = useMutation({
    mutationFn: ({ id, limite }: { id: string; limite: number }) => setSubUserLimit(sb, id, limite),
    onSuccess: () => { toast.success("Limite atualizado."); qc.invalidateQueries({ queryKey: ["subs"] }); },
    onError: () => toast.error("Não foi possível alterar o limite."),
  });

  return (
    <div className="space-y-4">
      <CreateDialog onCreated={() => qc.invalidateQueries({ queryKey: ["subs"] })} />
      <ul className="divide-y rounded-xl bg-white">
        {subs.map((s) => (
          <li key={s.id} className="space-y-2 px-4 py-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">{s.nome}</p>
                <p className="text-xs text-slate-500">{s.cpf_mascarado} · consumido {brl(Number(s.total_consumido))}</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>{s.status === "active" ? "Ativo" : "Bloqueado"}</span>
                <Switch checked={s.status === "active"}
                  onCheckedChange={(v) => statusMut.mutate({ id: s.id, status: v ? "active" : "blocked" })} />
              </div>
            </div>
            <LimitEditor current={Number(s.limite)} onSave={(limite) => limitMut.mutate({ id: s.id, limite })} />
          </li>
        ))}
        {subs.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">Nenhum subusuário ainda.</li>}
      </ul>
    </div>
  );
}

function LimitEditor({ current, onSave }: { current: number; onSave: (n: number) => void }) {
  const [v, setV] = useState(String(current));
  return (
    <div className="flex items-center gap-2">
      <Label className="text-xs">Limite/transação</Label>
      <Input className="h-8 w-28" type="number" min={0} value={v} onChange={(e) => setV(e.target.value)} />
      <Button size="sm" variant="outline" onClick={() => onSave(Number(v))}>Salvar</Button>
    </div>
  );
}

function CreateDialog({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ nome: "", cpf: "", email: "", limite: "50" });
  const mut = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/sub-users", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, limite: Number(form.limite) }),
      });
      if (!res.ok) throw new Error("falha");
    },
    onSuccess: () => { toast.success("Subusuário criado."); setOpen(false); onCreated(); },
    onError: () => toast.error("Não foi possível criar o subusuário."),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="w-full">Adicionar subusuário</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo subusuário</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {(["nome", "cpf", "email"] as const).map((f) => (
            <div key={f} className="space-y-1">
              <Label htmlFor={f} className="capitalize">{f}</Label>
              <Input id={f} value={form[f]} onChange={(e) => setForm({ ...form, [f]: e.target.value })} />
            </div>
          ))}
          <div className="space-y-1">
            <Label htmlFor="limite">Limite por transação</Label>
            <Input id="limite" type="number" min={0} value={form.limite} onChange={(e) => setForm({ ...form, limite: e.target.value })} />
          </div>
          <Button className="w-full" disabled={mut.isPending} onClick={() => mut.mutate()}>
            {mut.isPending ? "Criando..." : "Criar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
