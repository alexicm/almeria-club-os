"use client";
import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useMutation } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { generateInvestorQrToken } from "@/lib/rpc/qr";
import { Button } from "@/components/ui/button";

export function QrDisplay({ investorId }: { investorId: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);

  const gen = useMutation({
    mutationFn: async () => generateInvestorQrToken(createClient(), investorId),
    onSuccess: (t) => { setToken(t); setSecs(60); },
  });

  const regenerate = useCallback(() => gen.mutate(), [gen]);
  useEffect(() => { regenerate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (secs <= 0) return;
    const id = setInterval(() => setSecs((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [secs]);

  return (
    <div className="flex flex-col items-center gap-4 p-4">
      <div className="rounded-2xl bg-white p-6">
        {token ? <QRCodeSVG value={token} size={220} /> : <div className="h-[220px] w-[220px] animate-pulse rounded bg-slate-100" />}
      </div>
      {secs > 0
        ? <p className="text-sm text-slate-600">Expira em {secs}s · mostre no caixa</p>
        : <p className="text-sm text-red-600">QR expirado</p>}
      <Button onClick={regenerate} disabled={gen.isPending} variant="secondary">Gerar novo</Button>
    </div>
  );
}
