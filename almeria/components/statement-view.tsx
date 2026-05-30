"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { myStatement } from "@/lib/rpc/statement";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function isoDaysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function StatementView() {
  const sb = createClient();
  const [from, setFrom] = useState(isoDaysAgo(30));
  const [to, setTo] = useState(isoDaysAgo(0));
  const { data = [], isFetching } = useQuery({
    queryKey: ["statement", from, to],
    queryFn: () => myStatement(sb, { from, to }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <label className="text-xs">De</label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="flex-1">
          <label className="text-xs">Até</label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button asChild variant="secondary">
          <a href={`/api/extrato-pdf?from=${from}&to=${to}`} target="_blank" rel="noopener">
            PDF
          </a>
        </Button>
      </div>
      <ul className="divide-y rounded-xl bg-white">
        {isFetching && <li className="px-4 py-3 text-sm text-slate-500">Carregando...</li>}
        {!isFetching && data.length === 0 && (
          <li className="px-4 py-3 text-sm text-slate-500">Nenhum lançamento no período.</li>
        )}
        {data.map((r, i) => (
          <li key={i} className="flex justify-between px-4 py-3 text-sm">
            <span>
              <span className="block">{r.descricao}</span>
              <span className="text-xs text-slate-500">
                {new Date(r.data as string).toLocaleDateString("pt-BR")}
              </span>
            </span>
            <span className={Number(r.valor) < 0 ? "text-red-600" : "text-green-600"}>
              {brl(Number(r.valor))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
