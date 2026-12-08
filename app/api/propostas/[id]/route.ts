import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { podeUsarCrm } from "@/lib/validacao";
import {
  colunasDoResultado, lerParametros, lerQuestionariosRevisados, MSG_MIGRACAO_PROPOSTAS, recalcular, type QuestionarioDaProposta,
} from "@/lib/propostas/api";
import { validarAjustes, validarDistancia, validarMargem } from "@/lib/propostas/ajustes";
import { divisorPreco, type Ajustes, type Parametros } from "@/lib/propostas/calculo";
import { validarValidadeDias } from "@/lib/propostas/fluxo";
import { mesmaVersao } from "@/lib/asp/usuario-api";

const MSG_ALTERADA = "A proposta foi alterada por outra pessoa (ou mudou de situação) depois que você abriu. Atualize a tela — suas alterações não foram salvas; anote-as antes.";

export const runtime = "nodejs";

const SEM_ACESSO = { erro: "As propostas são do Comercial, da Gerência e da Administração." };
const SO_RASCUNHO = { erro: "Só é possível alterar uma proposta em rascunho." };

async function exigirAcesso() {
  const profile = await getProfileAtual();
  if (!profile) return { resp: NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 }) };
  if (!podeUsarCrm(profile.perfil)) return { resp: NextResponse.json(SEM_ACESSO, { status: 403 }) };
  return { profile };
}

async function lerProposta(supabase: ReturnType<typeof getSupabaseRouteClient>, id: string) {
  const { data, error } = await supabase.from("gp_propostas").select("*").eq("id", id).maybeSingle();
  if (error && faltaMigracaoCrm(error)) return { resp: NextResponse.json({ erro: MSG_MIGRACAO_PROPOSTAS }, { status: 409 }) };
  if (error) return { resp: NextResponse.json({ erro: error.message }, { status: 500 }) };
  if (!data) return { resp: NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 }) };
  return { p: data as any };
}

/** Ids dos itens que existem com estes questionários (para limpar ajustes antigos). */
const idsDosItens = (parametros: Parametros, questionarios: QuestionarioDaProposta[]) =>
  new Set(recalcular({ parametros, questionarios, distancia_km: null, margem_pct: 25, ajustes: {} }).itens.map((i) => i.id));

/** Proposta completa e o que mudou desde o cálculo (respostas e tabela de preços). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const supabase = getSupabaseRouteClient();
  const l = await lerProposta(supabase, params.id);
  if (l.resp) return l.resp;
  const p = l.p;
  const snap = (p.questionarios || []) as QuestionarioDaProposta[];

  const [{ data: orgao }, { data: qAtuais }, { data: parAtuais }, { data: hist }] = await Promise.all([
    supabase.from("gp_orgaos").select("razao_social").eq("id", p.orgao_id).maybeSingle(),
    supabase.from("gp_questionarios").select("id, situacao, revisado_em").in("id", snap.map((q) => q.id)),
    supabase.from("gp_precificacao_parametros").select("chave, rotulo, valor, unidade"),
    // Sem a migração 20261209100000 a tabela não existe: histórico vazio.
    supabase.from("gp_proposta_historico").select("de, para, motivo, por, em").eq("proposta_id", p.id).order("em", { ascending: false }),
  ]);
  // Oportunidades abertas do cliente (para registrar o envio no Follow-up).
  const { data: procs } = await supabase.from("gp_processos").select("id, titulo, resultado").eq("orgao_id", p.orgao_id).order("updated_at", { ascending: false }).limit(30);
  const idsPessoas = Array.from(new Set([p.atualizado_por, p.aprovacao_pedida_por, p.aprovado_por, p.enviada_por, p.resposta_por, ...(hist || []).map((h: any) => h.por)].filter(Boolean)));
  const { data: pessoas } = idsPessoas.length ? await supabase.from("gp_profiles").select("id, nome_completo").in("id", idsPessoas) : { data: [] };
  const nome = (id: string | null | undefined) => (id && (pessoas || []).find((x: any) => x.id === id)?.nome_completo) || null;
  const porId = new Map((qAtuais || []).map((q: any) => [q.id, q]));
  const questionariosAlterados = snap.flatMap((q) => {
    const atual: any = porId.get(q.id);
    if (!atual) return [{ id: q.id, tipo: q.tipo, motivo: "excluído" }];
    if (atual.situacao !== "revisado") return [{ id: q.id, tipo: q.tipo, motivo: "revisão reaberta" }];
    if (atual.revisado_em !== q.revisado_em) return [{ id: q.id, tipo: q.tipo, motivo: "revisado de novo" }];
    return [];
  });
  const usados = (p.parametros || {}) as Parametros;
  const parametrosAlterados = (parAtuais || []).flatMap((x: any) => {
    const agora = Number(x.valor);
    const antes = usados[x.chave];
    return antes === undefined || antes !== agora ? [{ chave: x.chave, rotulo: x.rotulo, unidade: x.unidade, antes: antes ?? null, agora }] : [];
  });
  const rotulos: Record<string, { rotulo: string; unidade: string }> = {};
  for (const x of (parAtuais || []) as any[]) rotulos[x.chave] = { rotulo: x.rotulo, unidade: x.unidade };

  return NextResponse.json({
    ok: true,
    proposta: {
      id: p.id, titulo: p.titulo, situacao: p.situacao, local: p.local, orgao_id: p.orgao_id, cliente: orgao?.razao_social || null,
      processo_id: p.processo_id, distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct),
      parametros: usados, questionarios: snap, ajustes: p.ajustes || {}, criado_em: p.criado_em, atualizado_em: p.atualizado_em,
      atualizado_por: nome(p.atualizado_por),
      validade_dias: p.validade_dias ?? null, condicoes: p.condicoes ?? null,
      aprovacao_pedida_em: p.aprovacao_pedida_em ?? null, aprovacao_pedida_por: nome(p.aprovacao_pedida_por),
      aprovado_em: p.aprovado_em ?? null, aprovado_por: nome(p.aprovado_por),
      enviada_em: p.enviada_em ?? null, enviada_por: nome(p.enviada_por), tem_documento: !!p.documento,
      itens_aceitos: Array.isArray(p.itens_aceitos) ? p.itens_aceitos : null, valor_aceito: p.valor_aceito == null ? null : Number(p.valor_aceito),
      resposta_em: p.resposta_em ?? null, resposta_por: nome(p.resposta_por), resposta_obs: p.resposta_obs ?? null,
      // Revisão (migração 20261211100000; sem ela: Rev. 1, sem vínculos).
      numero_revisao: p.numero_revisao ?? 1, revisao_de: p.revisao_de ?? null, substituida_por: p.substituida_por ?? null,
      tem_revisao: p.numero_revisao !== undefined,
    },
    oportunidades: (procs || []).filter((x: any) => !x.resultado || x.resultado === "aberta").map((x: any) => ({ id: x.id, titulo: x.titulo })),
    historico: (hist || []).map((h: any) => ({ de: h.de, para: h.para, motivo: h.motivo, por: nome(h.por), em: h.em })),
    rotulos, questionariosAlterados, parametrosAlterados, perfil: a.profile!.perfil,
  });
}

/** Salva os ajustes do Comercial e recalcula. Body: { titulo?, local?, distanciaKm, margemPct, ajustes, validadeDias?, condicoes? }. */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const supabase = getSupabaseRouteClient();
  const l = await lerProposta(supabase, params.id);
  if (l.resp) return l.resp;
  const p = l.p;
  if (p.situacao !== "rascunho") return NextResponse.json(SO_RASCUNHO, { status: 409 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // Concorrência: a tela manda a versão (atualizado_em) que abriu.
  if (corpo.versao !== undefined && !mesmaVersao(corpo.versao, p.atualizado_em)) {
    return NextResponse.json({ erro: MSG_ALTERADA, conflitoVersao: true }, { status: 409 });
  }

  const d = validarDistancia(corpo.distanciaKm);
  if ("erro" in d) return NextResponse.json({ erro: d.erro }, { status: 400 });
  const m = validarMargem(corpo.margemPct);
  if ("erro" in m) return NextResponse.json({ erro: m.erro }, { status: 400 });
  const parametros = p.parametros as Parametros;
  const questionarios = p.questionarios as QuestionarioDaProposta[];
  const aj = validarAjustes(corpo.ajustes, idsDosItens(parametros, questionarios));
  if ("erro" in aj) return NextResponse.json({ erro: aj.erro }, { status: 400 });
  // Margem que, somada a impostos, comissão e negociação, deixa o preço impossível.
  const margens = [m.margem, ...Object.values(aj.ajustes).map((x) => x.margem).filter((x): x is number => x != null)];
  if (margens.some((x) => divisorPreco(parametros, x) <= 0.05))
    return NextResponse.json({ erro: "Margem alta demais: com os impostos, a comissão e a negociação atuais o preço fica impossível." }, { status: 400 });
  const titulo = typeof corpo.titulo === "string" && corpo.titulo.trim() ? corpo.titulo.trim().slice(0, 200) : p.titulo;
  const local = typeof corpo.local === "string" ? corpo.local.trim().slice(0, 200) || null : p.local;
  // Validade e condições do documento (só com a migração 20261209100000).
  const doc: Record<string, unknown> = {};
  if (p.validade_dias !== undefined) {
    if (corpo.validadeDias !== undefined) {
      const vd = validarValidadeDias(corpo.validadeDias);
      if ("erro" in vd) return NextResponse.json({ erro: vd.erro }, { status: 400 });
      doc.validade_dias = vd.dias;
    }
    if (typeof corpo.condicoes === "string") doc.condicoes = corpo.condicoes.trim().slice(0, 4000) || null;
  }

  const base = { parametros, questionarios, distancia_km: d.km, margem_pct: m.margem, ajustes: aj.ajustes };
  const r = recalcular(base);
  const { data: gravou, error } = await supabase.from("gp_propostas").update({
    titulo, local, distancia_km: d.km, margem_pct: m.margem, ajustes: aj.ajustes, ...doc, ...colunasDoResultado(r),
    atualizado_por: a.profile!.id, atualizado_em: new Date().toISOString(),
  }).eq("id", p.id).eq("situacao", "rascunho").eq("atualizado_em", p.atualizado_em).select("id");
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!gravou?.length) return NextResponse.json({ erro: MSG_ALTERADA, conflitoVersao: true }, { status: 409 });
  return NextResponse.json({ ok: true, totais: r.totais });
}

/** Body: { acao }:
 *  · "atualizar_respostas"   lê de novo as respostas revisadas dos questionários.
 *  · "atualizar_parametros"  usa a tabela de preços atual.
 *  Os ajustes de itens que deixaram de existir são descartados. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const supabase = getSupabaseRouteClient();
  const l = await lerProposta(supabase, params.id);
  if (l.resp) return l.resp;
  const p = l.p;
  if (p.situacao !== "rascunho") return NextResponse.json(SO_RASCUNHO, { status: 409 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  let parametros = p.parametros as Parametros;
  let questionarios = p.questionarios as QuestionarioDaProposta[];
  let local = p.local as string | null;
  if (corpo.acao === "atualizar_respostas") {
    const qs = await lerQuestionariosRevisados(supabase, questionarios.map((q) => q.id), p.orgao_id);
    if ("erro" in qs) return NextResponse.json({ erro: qs.erro }, { status: qs.status });
    questionarios = qs.questionarios;
    local = local || qs.local;
  } else if (corpo.acao === "atualizar_parametros") {
    const par = await lerParametros(supabase);
    if ("erro" in par) return NextResponse.json({ erro: par.erro }, { status: 500 });
    parametros = par.parametros;
  } else {
    return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  }
  const aj = validarAjustes(p.ajustes as Ajustes, idsDosItens(parametros, questionarios));
  const ajustes = "erro" in aj ? {} : aj.ajustes;
  const base = { parametros, questionarios, distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct), ajustes };
  const r = recalcular(base);
  const { error } = await supabase.from("gp_propostas").update({
    parametros, questionarios, local, ajustes, ...colunasDoResultado(r), atualizado_por: a.profile!.id, atualizado_em: new Date().toISOString(),
  }).eq("id", p.id).eq("situacao", "rascunho");
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Exclui um rascunho. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const supabase = getSupabaseRouteClient();
  const { data, error } = await supabase.from("gp_propostas").delete().eq("id", params.id).eq("situacao", "rascunho").select("*");
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ erro: "Só dá para excluir um rascunho (criado por você, ou sendo administrador)." }, { status: 409 });
  // Revisão excluída: a proposta anterior volta à situação de antes.
  const anterior = (data[0] as any).revisao_de as string | null | undefined;
  if (anterior) await restaurarAnterior(anterior, a.profile!.id);
  return NextResponse.json({ ok: true, anterior: anterior || null });
}

async function restaurarAnterior(id: string, por: string) {
  const admin = getSupabaseAdmin();
  const { data: h } = await admin.from("gp_proposta_historico").select("de").eq("proposta_id", id).eq("para", "substituida")
    .order("em", { ascending: false }).limit(1);
  const de = (h?.[0] as any)?.de as string | undefined;
  if (!de) return;
  const { data: feito } = await admin.from("gp_propostas").update({ situacao: de, substituida_por: null })
    .eq("id", id).eq("situacao", "substituida").select("id");
  if (feito?.length) await admin.from("gp_proposta_historico").insert({ proposta_id: id, de: "substituida", para: de, motivo: "Revisão excluída.", por });
}
