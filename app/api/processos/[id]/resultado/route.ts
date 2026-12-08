import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm, MSG_MIGRACAO_CRM, situacaoPropostaAtual } from "@/lib/processos/crm-api";
import { conferirMudanca, erroDasRegras, situacaoDoBanco } from "@/lib/processos/regras-status";
import { hojeBrasil, podeUsarCrm, validarResultado } from "@/lib/validacao";
import { propostaAcompanhaVersao } from "@/lib/propostas/sincronizar";

export const runtime = "nodejs";

/** Fecha a oportunidade como ganha ou perdida (com o motivo), ou a reabre.
 * Fechar limpa a próxima ação. Body: { resultado, data, motivo?, detalhe?, justificativa? }.
 * Regras de status: lib/processos/regras-status.ts (ganho exige proposta não
 * recusada e valor; com projeto aberto não reabre nem perde). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) {
    return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  }
  if (!podeUsarCrm(profile.perfil)) {
    return NextResponse.json({ erro: "Só Comercial, Gerência e Administração fecham oportunidades." }, { status: 403 });
  }
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const hoje = hojeBrasil();
  const v = validarResultado(corpo, hoje);
  if ("erro" in v) return NextResponse.json({ erro: v.erro }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const { data: atual, error: erroBusca } = await supabase.from("gp_processos").select("*").eq("id", params.id).maybeSingle();
  if (erroBusca || !atual) return NextResponse.json({ erro: "Oportunidade não encontrada." }, { status: 404 });
  if (atual.resultado === undefined) return NextResponse.json({ erro: MSG_MIGRACAO_CRM }, { status: 409 });
  if (atual.resultado === v.resultado && v.resultado === "aberta") return NextResponse.json({ ok: true });

  const regras = conferirMudanca(situacaoDoBanco(atual, await situacaoPropostaAtual(supabase, params.id)), { resultado: v.resultado });
  const erroRegra = erroDasRegras(regras, profile.perfil, corpo.justificativa as string | undefined);
  if (erroRegra) return NextResponse.json({ erro: erroRegra, regras }, { status: 422 });
  // Só conferir (o Fechar ganho confere antes de criar o projeto e as OSs).
  if (corpo.soConferir === true) return NextResponse.json({ ok: true, conferido: true });
  const just = regras.length ? String(corpo.justificativa).trim().slice(0, 500) : null;

  const agora = new Date().toISOString();
  const historico = Array.isArray(atual.historico_etapas) ? atual.historico_etapas : [];
  const mudanca: Record<string, unknown> = {
    resultado: v.resultado,
    resultado_em: v.data,
    motivo_perda: v.motivo,
    motivo_perda_detalhe: v.detalhe,
    historico_etapas: [...historico, {
      evento: "resultado", resultado: v.resultado, anterior: atual.resultado || "aberta",
      data: v.data || hoje, motivo: v.motivo, alterado_em: agora, alterado_por: profile.id,
      ...(just ? { justificativa: just } : {}),
    }],
    updated_at: agora,
  };
  if (v.resultado !== "aberta") Object.assign(mudanca, { proxima_acao: null, proxima_acao_em: null });

  // Só grava se ninguém mudou a oportunidade desde a leitura (o histórico é reescrito inteiro).
  const { data: gravou, error } = await supabase.from("gp_processos").update(mudanca).eq("id", params.id).eq("updated_at", atual.updated_at).select("id");
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO_CRM }, { status: 409 });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!gravou?.length) return NextResponse.json({ erro: "Outra pessoa alterou a oportunidade ao mesmo tempo. Atualize a tela e tente de novo." }, { status: 409 });
  const aviso = v.resultado !== "aberta" ? await fecharPropostaAtual(supabase, params.id, v.resultado, v.data || hoje, profile.id) : null;
  return NextResponse.json({ ok: true, resultado: v.resultado, ...(aviso ? { aviso } : {}) });
}

/** Ganha: a versão mais nova da proposta, se ainda "enviada" e nenhuma outra
 *  aceita, vira aceita. Perdida: a mais nova "enviada" vira recusada.
 *  Complementar: sem a migração 20261121100000 (ou sem versões), não faz nada. */
async function fecharPropostaAtual(supabase: any, processoId: string, resultado: "ganha" | "perdida", dia: string, autor: string): Promise<string | null> {
  try {
    const { data: versoes } = await supabase.from("gp_processo_propostas").select("*")
      .eq("processo_id", processoId).order("versao", { ascending: false });
    const atual = versoes?.[0];
    if (!atual || atual.situacao !== "enviada") return null;
    if (resultado === "ganha" && versoes.some((x: any) => x.situacao === "aceita")) return null;
    const situacao = resultado === "ganha" ? "aceita" : "recusada";
    const { data } = await supabase.from("gp_processo_propostas")
      .update({ situacao, situacao_em: dia, situacao_por: autor })
      .eq("id", atual.id).eq("situacao", "enviada").select("id");
    if (!data?.length) return null;
    // A proposta calculada ligada a essa versão recebe a mesma resposta.
    return await propostaAcompanhaVersao({
      versaoId: atual.id, situacao, dia, autorId: autor,
      origem: resultado === "ganha" ? "Oportunidade marcada como ganha no Follow-up" : "Oportunidade marcada como perdida no Follow-up",
    });
  } catch { return null; /* segue: a oportunidade já foi fechada */ }
}
