import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { enviarAvisosTarefas } from "@/lib/asp/relatorio-comercial-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Chamada pela rotina do banco (pg_cron + pg_net) às 8h de Brasília, de
 * segunda a sexta, com o cabeçalho x-cron-token (gp_config_interna). Avisa
 * cada pessoa do Comercial que tem tarefas no dia (sino + push), uma vez por
 * dia.
 */
export async function POST(req: NextRequest) {
  const admin = getSupabaseAdmin();
  const recebido = req.headers.get("x-cron-token") || "";
  const { data } = await admin.from("gp_config_interna").select("valor").eq("chave", "cron_token").maybeSingle();
  const esperado = String((data as any)?.valor || "");
  const a = Buffer.from(recebido), b = Buffer.from(esperado);
  if (!esperado || a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }
  const r = await enviarAvisosTarefas(admin);
  return NextResponse.json({ ok: true, ...r });
}
