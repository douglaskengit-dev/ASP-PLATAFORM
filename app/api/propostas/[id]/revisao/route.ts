import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { podeUsarCrm } from "@/lib/validacao";
import { podeRevisar } from "@/lib/propostas/fluxo";

export const runtime = "nodejs";

const MSG_MIGRACAO = "A revisão da proposta precisa da migração 20261211100000_asp_propostas_revisao no Supabase. Peça ao administrador para rodá-la.";

/** POST /api/propostas/[id]/revisao  Body: { motivo }
 *  Cria a revisão: um rascunho novo com os mesmos questionários (como foram
 *  usados), tabela de preços, distância, margem, ajustes, validade e
 *  condições, ligado à mesma oportunidade. A anterior fica "substituida".
 *  Se a revisão (ainda rascunho) for excluída, a anterior volta (DELETE em
 *  /api/propostas/[id]). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim().slice(0, 900) : "";
  if (!motivo) return NextResponse.json({ erro: "Informe o motivo da revisão (ex.: valor revisado após a batimetria)." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const { data: p, error } = await supabase.from("gp_propostas").select("*").eq("id", params.id).maybeSingle();
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });
  if (p.numero_revisao === undefined) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
  const pode = podeRevisar(p);
  if ("erro" in pode) return NextResponse.json({ erro: pode.erro }, { status: 409 });

  const numero = Number(p.numero_revisao || 1) + 1;
  const { data: nova, error: eIns } = await supabase.from("gp_propostas").insert({
    orgao_id: p.orgao_id, processo_id: p.processo_id, titulo: p.titulo, local: p.local,
    parametros: p.parametros, questionarios: p.questionarios, distancia_km: p.distancia_km, margem_pct: p.margem_pct, ajustes: p.ajustes || {},
    resultado: p.resultado, preco_total: p.preco_total, custo_total: p.custo_total, margem_total_pct: p.margem_total_pct,
    prazo_dias: p.prazo_dias, estimada: p.estimada, validade_dias: p.validade_dias, condicoes: p.condicoes,
    numero_revisao: numero, revisao_de: p.id, criado_por: profile.id, atualizado_por: profile.id,
    // Documento ao cliente: mesmo número (84/MG/26 Rev 2) e os mesmos dados.
    ...(p.numero !== undefined ? { numero: p.numero, numero_ano: p.numero_ano, documento_dados: p.documento_dados || {} } : {}),
  }).select("id").single();
  // Índice único em revisao_de: outra pessoa criou a revisão ao mesmo tempo.
  if (eIns?.code === "23505") return NextResponse.json({ erro: "Esta proposta já tem uma revisão. Atualize a tela." }, { status: 409 });
  if (eIns) return NextResponse.json({ erro: eIns.message }, { status: 500 });

  const admin = getSupabaseAdmin();
  const { data: feito, error: eUp } = await admin.from("gp_propostas").update({ situacao: "substituida", substituida_por: nova.id })
    .eq("id", p.id).eq("situacao", p.situacao).is("substituida_por", null).select("id");
  if (eUp || !feito?.length) {
    await admin.from("gp_propostas").delete().eq("id", nova.id);
    return NextResponse.json({ erro: eUp?.message || "A proposta mudou enquanto você trabalhava. Atualize a tela." }, { status: eUp ? 500 : 409 });
  }
  await admin.from("gp_proposta_historico").insert([
    { proposta_id: p.id, de: p.situacao, para: "substituida", motivo: `Rev. ${numero}: ${motivo}`, por: profile.id },
    { proposta_id: nova.id, de: "rascunho", para: "rascunho", motivo: `Revisão da Rev. ${numero - 1}: ${motivo}`, por: profile.id },
  ]);
  return NextResponse.json({ ok: true, id: nova.id, numero });
}
