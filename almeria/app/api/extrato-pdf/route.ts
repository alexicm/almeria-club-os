import { createClient } from "@/lib/supabase/server";
import { myStatement, statementRangeSchema } from "@/lib/rpc/statement";
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import React from "react";

export const runtime = "nodejs";

const s = StyleSheet.create({
  page: { padding: 32, fontSize: 10 },
  title: { fontSize: 16, marginBottom: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, borderBottom: "1 solid #eee" },
});

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const url = new URL(req.url);
  const parsed = statementRangeSchema.safeParse({
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  if (!parsed.success) return new Response("invalid range", { status: 400 });

  const rows = await myStatement(supabase, parsed.data);
  const doc = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: s.page },
      React.createElement(Text, { style: s.title }, `Extrato — ${parsed.data.from} a ${parsed.data.to}`),
      ...rows.map((r, i) =>
        React.createElement(
          View,
          { key: i, style: s.row },
          React.createElement(
            Text,
            null,
            `${new Date(r.data as string).toLocaleDateString("pt-BR")}  ${r.descricao ?? ""}`,
          ),
          React.createElement(Text, null, Number(r.valor).toFixed(2)),
        ),
      ),
    ),
  );
  const buffer = await renderToBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="extrato.pdf"`,
    },
  });
}
