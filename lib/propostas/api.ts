/** Leitura e gravação da proposta no servidor (rotas /api/propostas). */
import type { SupabaseClient } from "@supabase/supabase-js";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import type { Respostas, TipoQuestionario } from "@/lib/questionarios/definicoes";
import { calcularProposta, type Ajustes, type Parametros, type ResultadoCalculo } from "./calculo";

export const MSG_MIGRACAO_PROPOSTAS =
  "As propostas precisam da migração 20261207100000_asp_propostas no Supabase. Peça ao administrador para rodá-la.";

/** Questionário como foi usado no cálculo (respostas revisadas do momento). */
export interface QuestionarioDaProposta { id: string; tipo: TipoQuestionario; revisado_em: string | null; respostas: Respostas }

/** Tabela de preços atual como { chave: valor }. */
export async function lerParametros(supabase: SupabaseClient): Promise<{ parametros: Parametros } | { erro: string; migracao?: boolean }> {
  const { data, error } = await supabase.from("gp_precificacao_parametros").select("chave, valor");
  if (error) return { erro: error.message, migracao: faltaMigracaoCrm(error) };
  const parametros: Parametros = {};
  for (const p of (data || []) as { chave: string; valor: number | string }[]) parametros[p.chave] = Number(p.valor);
  if (!Object.keys(parametros).length) return { erro: "A tabela de preços está vazia: rode a migração de precificação." };
  return { parametros };
}

/** Questionários revisados de um cliente, prontos para a proposta. */
export async function lerQuestionariosRevisados(supabase: SupabaseClient, ids: string[], orgaoId: string):
  Promise<{ questionarios: QuestionarioDaProposta[]; local: string | null } | { erro: string; status: number }> {
  const { data, error } = await supabase.from("gp_questionarios").select("id, tipo, situacao, orgao_id, revisao, revisado_em").in("id", ids);
  if (error) return { erro: error.message, status: 500 };
  const porId = new Map((data || []).map((q: any) => [q.id, q]));
  const out: QuestionarioDaProposta[] = [];
  for (const id of ids) {
    const q: any = porId.get(id);
    if (!q) return { erro: "Questionário não encontrado.", status: 404 };
    if (q.orgao_id !== orgaoId) return { erro: "Todos os questionários precisam ser do mesmo cliente.", status: 400 };
    if (q.situacao !== "revisado" || !q.revisao) return { erro: "Só questionários revisados entram na proposta. Libere a revisão antes.", status: 409 };
    out.push({ id: q.id, tipo: q.tipo, revisado_em: q.revisado_em, respostas: q.revisao as Respostas });
  }
  // Um local por proposta (seção 9.1): locais diferentes têm mobilização diferente.
  const locais = out.map((q) => (typeof q.respostas.cidade_uf === "string" ? q.respostas.cidade_uf.trim() : "")).filter(Boolean);
  const chave = (l: string) => l.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const distintos = Array.from(new Map(locais.map((l) => [chave(l), l])).values());
  if (distintos.length > 1)
    return { erro: `Questionários de locais diferentes (${distintos.join("; ")}): faça uma proposta por local.`, status: 400 };
  const local = distintos[0] || null;
  return { questionarios: out, local };
}

/** Colunas derivadas do resultado (para a lista e os filtros). */
export function colunasDoResultado(r: ResultadoCalculo) {
  return {
    resultado: r,
    preco_total: r.totais.preco,
    custo_total: r.totais.custo,
    margem_total_pct: r.totais.margemPct,
    prazo_dias: r.totais.prazoDias,
    estimada: r.estimado,
  };
}

export function recalcular(p: { parametros: Parametros; questionarios: QuestionarioDaProposta[]; distancia_km: number | null; margem_pct: number; ajustes: Ajustes }) {
  return calcularProposta({
    parametros: p.parametros, questionarios: p.questionarios, distanciaKm: p.distancia_km, margemPct: p.margem_pct, ajustes: p.ajustes,
  });
}

/** Logotipo do documento (PNG); sem ele o PDF sai com o nome em texto. */
export async function lerLogo(): Promise<Buffer | null> {
  try {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    return await readFile(join(process.cwd(), "public", "assets", "header-logo.png"));
  } catch { return null; }
}

/** Nome do arquivo do PDF: "Proposta ASP - <título>.pdf". */
export const nomeDoPdf = (titulo: string, revisao?: number | null) => `Proposta ASP - ${titulo}${revisao && revisao > 1 ? ` Rev. ${revisao}` : ""}`.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 120).trim() + ".pdf";
