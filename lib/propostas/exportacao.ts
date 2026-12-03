/** Monta os dados do cálculo interno (planilha / relatório) a partir da
 *  proposta salva: usado na exportação de uma proposta e na de várias. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { recalcular, type QuestionarioDaProposta } from "./api";
import { ROTULO_SITUACAO_PROPOSTA, type SituacaoProposta } from "./situacao";
import type { DadosPlanilha } from "./planilha";
import type { Parametros } from "./calculo";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Rótulo e unidade de cada parâmetro da tabela de preços. */
export async function lerRotulos(supabase: SupabaseClient): Promise<DadosPlanilha["rotulos"]> {
  const { data } = await supabase.from("gp_precificacao_parametros").select("chave, rotulo, unidade");
  const rotulos: DadosPlanilha["rotulos"] = {};
  for (const x of (data || []) as { chave: string; rotulo: string; unidade: string }[]) rotulos[x.chave] = { rotulo: x.rotulo, unidade: x.unidade };
  return rotulos;
}

export const agoraBrasil = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** "2026-11-05" → "05/11/2026". */
export const dataBr = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : null);

/** Recalcula a proposta salva (linha de gp_propostas) e monta os dados. */
export function dadosDaProposta(p: any, extra: { cliente: string | null; rotulos: DadosPlanilha["rotulos"]; geradoEm: string; geradoPor: string | null }): DadosPlanilha {
  const parametros = p.parametros as Parametros;
  const distancia = p.distancia_km == null ? null : Number(p.distancia_km);
  const resultado = recalcular({
    parametros, questionarios: p.questionarios as QuestionarioDaProposta[], distancia_km: distancia, margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
  });
  return {
    titulo: p.titulo, cliente: extra.cliente, local: p.local,
    situacao: ROTULO_SITUACAO_PROPOSTA[p.situacao as SituacaoProposta] || p.situacao, revisao: p.numero_revisao ?? 1, distanciaKm: distancia,
    geradoEm: extra.geradoEm, geradoPor: extra.geradoPor, parametros, rotulos: extra.rotulos, ajustes: p.ajustes || {}, resultado,
  };
}
