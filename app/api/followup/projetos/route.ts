import { NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { hojeBrasil, podeUsarCrm } from "@/lib/validacao";
import { montarQuadroProjetos, type AgendamentoExec, type EntradaFase, type ProjetoBruto } from "@/lib/asp/followup-projetos";

export const runtime = "nodejs";

/** Follow-up de Projetos: projetos em aberto até antes da execução, um card
 *  por projeto (lib/asp/followup-projetos.ts). Admin, Gerência e Comercial. */
export async function GET() {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) {
    return NextResponse.json({ erro: "O Follow-up é do Comercial, da Gerência e da Administração." }, { status: 403 });
  }
  const supabase = getSupabaseRouteClient();
  const hoje = hojeBrasil();

  // gp_inspecoes(*): encerrada_em/com_inspecao sem quebrar antes das migrações.
  const { data, error } = await supabase
    .from("gp_projetos")
    .select("*, cliente:gp_orgaos(id, razao_social), inspecoes:gp_inspecoes(*)")
    .is("excluido_em", null)
    .order("criado_em", { ascending: false });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });

  const projetos = ((data || []) as any[])
    .filter((p) => !p.concluido_em)
    .map((p): ProjetoBruto => ({
      id: p.id, codigo_projeto: p.codigo_projeto, pedido_compra: p.pedido_compra, responsavel_projeto: p.responsavel_projeto,
      data_abertura: p.data_abertura, criado_em: p.criado_em, concluido_em: p.concluido_em || null, excluido_em: p.excluido_em || null,
      cliente: p.cliente || null,
      inspecoes: (p.inspecoes || []).map((i: any) => ({
        id: i.id, identificacao: i.identificacao, fase: i.fase, com_inspecao: i.com_inspecao !== false,
        criado_em: i.criado_em, encerrada_em: i.encerrada_em || null, excluido_em: i.excluido_em || null,
      })),
    }));

  // Só as OSs que ainda não chegaram à execução precisam de histórico e agenda.
  const ids = projetos.flatMap((p) => p.inspecoes.filter((i) => !i.excluido_em && !i.encerrada_em && i.fase < 7).map((i) => i.id));
  let historico: EntradaFase[] = [];
  let agendamentos: AgendamentoExec[] = [];
  for (let k = 0; k < ids.length; k += 200) {
    const lote = ids.slice(k, k + 200);
    const [rh, ra] = await Promise.all([
      supabase.from("gp_fase_historico").select("inspecao_id, fase_para, data_autenticacao").in("inspecao_id", lote),
      supabase.from("gp_agendamentos").select("inspecao_id, data_visita").eq("tipo", "execucao").in("inspecao_id", lote),
    ]);
    // Sem histórico/agenda o quadro ainda funciona (conta da criação da OS).
    historico = historico.concat((rh.data || []) as EntradaFase[]);
    agendamentos = agendamentos.concat((ra.data || []) as AgendamentoExec[]);
  }

  return NextResponse.json({ ok: true, hoje, cards: montarQuadroProjetos(projetos, historico, agendamentos, hoje) });
}
