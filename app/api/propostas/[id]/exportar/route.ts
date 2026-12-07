import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { respostaArquivo } from "@/lib/processos/arquivos";
import { lerLogo } from "@/lib/propostas/api";
import { aprovaProposta } from "@/lib/propostas/fluxo";
import { agoraBrasil, dadosDaProposta, lerRotulos, XLSX_MIME } from "@/lib/propostas/exportacao";
import { gerarPlanilhaProposta } from "@/lib/propostas/planilha";
import { gerarRelatorioInterno } from "@/lib/propostas/relatorio";

export const runtime = "nodejs";
export const maxDuration = 60;

/** GET /api/propostas/[id]/exportar?formato=planilha|relatorio
 *  Cálculo interno da proposta para a Gerência (e a Administração): planilha
 *  Excel com as fórmulas nas células ou relatório PDF com custos, margem e
 *  memória. Usa os dados salvos da proposta (os mesmos da tela). */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!aprovaProposta(profile.perfil)) return NextResponse.json({ erro: "A exportação do cálculo é da Gerência e da Administração." }, { status: 403 });
  const formato = req.nextUrl.searchParams.get("formato");
  if (formato !== "planilha" && formato !== "relatorio") return NextResponse.json({ erro: "Formato inválido." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const { data: p, error } = await supabase.from("gp_propostas").select("*").eq("id", params.id).maybeSingle();
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });
  const [{ data: orgao }, rotulos] = await Promise.all([
    supabase.from("gp_orgaos").select("razao_social").eq("id", p.orgao_id).maybeSingle(),
    lerRotulos(supabase),
  ]);
  const dados = dadosDaProposta(p, { cliente: orgao?.razao_social || null, rotulos, geradoEm: agoraBrasil(), geradoPor: profile.nome_completo || null });
  const nome = `Cálculo ASP - ${p.titulo}${dados.revisao > 1 ? ` Rev. ${dados.revisao}` : ""}`.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 120).trim();
  try {
    if (formato === "planilha") return respostaArquivo(await gerarPlanilhaProposta(dados), `${nome}.xlsx`, XLSX_MIME);
    return respostaArquivo(await gerarRelatorioInterno({ ...dados, logo: await lerLogo() }), `${nome}.pdf`, "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ erro: `Falha ao gerar o arquivo: ${e?.message || e}` }, { status: 500 });
  }
}
