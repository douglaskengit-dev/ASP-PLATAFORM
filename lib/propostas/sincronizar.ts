/** Proposta calculada (gp_propostas) ↔ versão no Follow-up
 *  (gp_processo_propostas), pelo vínculo processo_versao_id.
 *
 *  · Follow-up → proposta: marcar a versão aceita/recusada (ou desfazer), ou
 *    fechar a oportunidade como ganha/perdida, registra a mesma resposta na
 *    proposta calculada (aceita = todos os serviços principais).
 *  · Proposta → Follow-up: cancelar a proposta enviada marca a versão como
 *    recusada (a oferta deixa de valer).
 *
 *  Complementar: falhas aqui não desfazem a ação principal; devolvem um aviso.
 *  Servidor (chave de serviço — quem chama já conferiu o perfil). */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { recalcular, type QuestionarioDaProposta } from "./api";
import { resultadoDaResposta } from "./fluxo";
import type { Parametros } from "./calculo";

export type SituacaoVersao = "enviada" | "aceita" | "recusada";
const RESPONDIDAS = ["aceita", "aceita_parcial", "recusada"];

/** Situação que a proposta calculada deve ter para acompanhar a versão (ou
 *  null se não muda). Puro. */
export function situacaoDaPropostaPelaVersao(atual: string, versao: SituacaoVersao): "enviada" | "aceita" | "recusada" | null {
  if (versao === "enviada") return RESPONDIDAS.includes(atual) ? "enviada" : null;
  if (atual !== "enviada") return null; // já respondida pela proposta, cancelada ou substituída: não mexe
  return versao;
}

/** A versão do Follow-up mudou: a proposta calculada ligada acompanha. */
export async function propostaAcompanhaVersao(o: {
  versaoId: string; situacao: SituacaoVersao; dia: string; autorId: string; origem: string;
}): Promise<string | null> {
  try {
    const admin = getSupabaseAdmin();
    const { data: p } = await admin.from("gp_propostas").select("*").eq("processo_versao_id", o.versaoId).maybeSingle();
    if (!p || p.itens_aceitos === undefined) return null;
    const para = situacaoDaPropostaPelaVersao(p.situacao, o.situacao);
    if (!para) return null;

    const mud: Record<string, unknown> = { situacao: para, atualizado_por: o.autorId, atualizado_em: new Date().toISOString() };
    if (para === "enviada") {
      Object.assign(mud, { itens_aceitos: null, valor_aceito: null, resposta_em: null, resposta_por: null, resposta_obs: null });
    } else {
      const r = recalcular({
        parametros: p.parametros as Parametros, questionarios: p.questionarios as QuestionarioDaProposta[],
        distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
      });
      const principais = r.itens.filter((i) => !i.removido && !i.opcional && i.tipo === "servico").map((i) => i.id);
      const res = resultadoDaResposta(r.itens, para === "aceita" ? principais : []);
      Object.assign(mud, {
        situacao: res.situacao, itens_aceitos: res.aceitos, valor_aceito: res.situacao === "recusada" ? null : res.valor,
        resposta_em: o.dia, resposta_por: o.autorId, resposta_obs: `${o.origem} (todos os serviços principais).`,
      });
      if (res.situacao === "recusada") mud.resposta_obs = `${o.origem}.`;
    }
    const { data: feito } = await admin.from("gp_propostas").update(mud).eq("id", p.id).eq("situacao", p.situacao).select("id");
    if (!feito?.length) return "A proposta calculada mudou ao mesmo tempo e não acompanhou o Follow-up — confira a proposta.";
    await admin.from("gp_proposta_historico").insert({ proposta_id: p.id, de: p.situacao, para: mud.situacao, motivo: `${o.origem}.`, por: o.autorId });
    return null;
  } catch (e: any) {
    return `A proposta calculada não acompanhou o Follow-up: ${e?.message || e}`;
  }
}

/** Proposta calculada cancelada: a versão ainda "enviada" no Follow-up vira
 *  recusada (a oferta deixa de valer e sai das propostas a vencer). */
export async function versaoAcompanhaCancelamento(o: { versaoId: string | null; dia: string; autorId: string }): Promise<string | null> {
  if (!o.versaoId) return null;
  try {
    const { error } = await getSupabaseAdmin().from("gp_processo_propostas")
      .update({ situacao: "recusada", situacao_em: o.dia, situacao_por: o.autorId })
      .eq("id", o.versaoId).eq("situacao", "enviada");
    return error ? `A versão no Follow-up não foi marcada como recusada: ${error.message}` : null;
  } catch (e: any) {
    return `A versão no Follow-up não foi marcada como recusada: ${e?.message || e}`;
  }
}
