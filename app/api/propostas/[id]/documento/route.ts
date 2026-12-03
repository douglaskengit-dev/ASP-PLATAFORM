import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { baixarArquivo, respostaArquivo } from "@/lib/processos/arquivos";
import { hojeBrasil, podeUsarCrm } from "@/lib/validacao";
import { lerLogo, nomeDoPdf, recalcular, type QuestionarioDaProposta } from "@/lib/propostas/api";
import { gerarPdfProposta } from "@/lib/propostas/documento";
import type { Parametros } from "@/lib/propostas/calculo";

export const runtime = "nodejs";
export const maxDuration = 60;

/** PDF da proposta. Enviada: o arquivo que foi ao cliente. Antes disso: gerado
 *  na hora com os dados salvos (marcado "RASCUNHO" se ainda não aprovada). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const supabase = getSupabaseRouteClient();
  const { data: p, error } = await supabase.from("gp_propostas").select("*").eq("id", params.id).maybeSingle();
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });

  if (p.documento) {
    try { return respostaArquivo(await baixarArquivo(p.documento), nomeDoPdf(p.titulo, p.numero_revisao), "application/pdf"); }
    catch { /* arquivo sumiu: gera de novo abaixo */ }
  }
  const { data: orgao } = await supabase.from("gp_orgaos").select("razao_social").eq("id", p.orgao_id).maybeSingle();
  const r = recalcular({
    parametros: p.parametros as Parametros, questionarios: p.questionarios as QuestionarioDaProposta[],
    distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
  });
  try {
    const pdf = await gerarPdfProposta({
      id: p.id, titulo: p.titulo, cliente: orgao?.razao_social || null, local: p.local, data: p.enviada_em || hojeBrasil(),
      validadeDias: p.validade_dias ?? 30, condicoes: p.condicoes ?? null, revisao: p.numero_revisao ?? 1,
      rascunho: !["aprovada", "enviada", "aceita", "aceita_parcial"].includes(p.situacao), resultado: r, logo: await lerLogo(),
    });
    return respostaArquivo(pdf, nomeDoPdf(p.titulo, p.numero_revisao), "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ erro: `Falha ao gerar o PDF: ${e?.message || e}` }, { status: 500 });
  }
}
