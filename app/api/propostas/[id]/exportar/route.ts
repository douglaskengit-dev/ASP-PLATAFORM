import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { respostaArquivo } from "@/lib/processos/arquivos";
import { lerLogo, recalcular, type QuestionarioDaProposta } from "@/lib/propostas/api";
import { aprovaProposta } from "@/lib/propostas/fluxo";
import { ROTULO_SITUACAO_PROPOSTA, type SituacaoProposta } from "@/lib/propostas/situacao";
import { gerarPlanilhaProposta, type DadosPlanilha } from "@/lib/propostas/planilha";
import { gerarRelatorioInterno } from "@/lib/propostas/relatorio";
import type { Parametros } from "@/lib/propostas/calculo";

export const runtime = "nodejs";
export const maxDuration = 60;

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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
  const [{ data: orgao }, { data: pars }] = await Promise.all([
    supabase.from("gp_orgaos").select("razao_social").eq("id", p.orgao_id).maybeSingle(),
    supabase.from("gp_precificacao_parametros").select("chave, rotulo, unidade"),
  ]);
  const rotulos: DadosPlanilha["rotulos"] = {};
  for (const x of (pars || []) as { chave: string; rotulo: string; unidade: string }[]) rotulos[x.chave] = { rotulo: x.rotulo, unidade: x.unidade };

  const parametros = p.parametros as Parametros;
  const distancia = p.distancia_km == null ? null : Number(p.distancia_km);
  const resultado = recalcular({
    parametros, questionarios: p.questionarios as QuestionarioDaProposta[], distancia_km: distancia, margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
  });
  const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  const revisao = p.numero_revisao ?? 1;
  const dados: DadosPlanilha = {
    titulo: p.titulo, cliente: orgao?.razao_social || null, local: p.local,
    situacao: ROTULO_SITUACAO_PROPOSTA[p.situacao as SituacaoProposta] || p.situacao, revisao, distanciaKm: distancia,
    geradoEm: agora, geradoPor: profile.nome_completo || null, parametros, rotulos, ajustes: p.ajustes || {}, resultado,
  };
  const nome = `Cálculo ASP - ${p.titulo}${revisao > 1 ? ` Rev. ${revisao}` : ""}`.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 120).trim();
  try {
    if (formato === "planilha") return respostaArquivo(gerarPlanilhaProposta(dados), `${nome}.xlsx`, XLSX_MIME);
    return respostaArquivo(await gerarRelatorioInterno({ ...dados, logo: await lerLogo() }), `${nome}.pdf`, "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ erro: `Falha ao gerar o arquivo: ${e?.message || e}` }, { status: 500 });
  }
}
