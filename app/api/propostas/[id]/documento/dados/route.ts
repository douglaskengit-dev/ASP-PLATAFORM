import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { hojeBrasil, podeUsarCrm } from "@/lib/validacao";
import { recalcular, type QuestionarioDaProposta } from "@/lib/propostas/api";
import type { Parametros } from "@/lib/propostas/calculo";
import { blocosEscolhidos, modulosDaProposta, numeroDaProposta, prazoDeExecucao, servicosEmTexto, sugestaoStandby } from "@/lib/propostas/envio/montar";
import { DOCUMENTO_EDITAVEL, MSG_MIGRACAO_DOCUMENTO, anexosDaProposta, assinanteDe, documentoDaProposta, lerBlocos, lerConfig, lerDocumentosAsp, normalizarDados } from "@/lib/propostas/envio/servidor";
import { ROTULO_SECAO, type DadosDocumento } from "@/lib/propostas/envio/tipos";
import { rotuloBloco } from "@/lib/propostas/envio/biblioteca";

export const runtime = "nodejs";

async function lerProposta(id: string) {
  const supabase = getSupabaseRouteClient();
  const { data: p, error } = await supabase.from("gp_propostas").select("*").eq("id", id).maybeSingle();
  return { supabase, p, error };
}

/** GET: dados do documento + sugestões + blocos da biblioteca para ligar/desligar. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const { supabase, p, error } = await lerProposta(params.id);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });
  const migracao = p.documento_dados === undefined;
  const dados = (p.documento_dados || {}) as DadosDocumento;

  const questionarios = (p.questionarios || []) as QuestionarioDaProposta[];
  const r = recalcular({
    parametros: p.parametros as Parametros, questionarios,
    distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
  });
  const [cfg, { blocos, padrao }, assinante, anexos, documentosAsp] = await Promise.all([lerConfig(supabase), lerBlocos(supabase), assinanteDe(supabase, profile, dados), anexosDaProposta(questionarios), lerDocumentosAsp(supabase)]);
  // Check list padrão (da biblioteca, pelos serviços): ponto de partida para o Comercial ajustar.
  const semAjuste = await documentoDaProposta(supabase, p, { profile, data: hojeBrasil(), reservar: false, dados: { ...dados, checklist: undefined, anexos: undefined, documentosAsp: undefined } });
  const ck = semAjuste.secoes.find((x) => x.titulo === "CHECK LIST DAS ATIVIDADES")?.elementos.find((x) => x.t === "check");
  const checklistPadrao = ck && ck.t === "check" ? ck.grupos : [];
  const modulos = modulosDaProposta(questionarios, r.itens);
  const auto = new Set(blocosEscolhidos(blocos, modulos).map((b) => b.id));
  const serv = servicosEmTexto(questionarios, r.itens);
  const sb = sugestaoStandby(r);
  // Respostas do questionário: sugestão de Att., telefone e e-mail.
  const resp = questionarios.map((q) => q.respostas || {}).find((x) => x.resp_nome) || {};
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  return NextResponse.json({
    migracao: migracao ? MSG_MIGRACAO_DOCUMENTO : null,
    editavel: !migracao && DOCUMENTO_EDITAVEL.includes(p.situacao),
    numero: numeroDaProposta(p.numero ?? null, p.numero_ano ?? null, cfg.sigla, p.numero_revisao ?? 1) || null,
    dados,
    diretor: cfg.diretor,
    assinante,
    sugestao: {
      titulo: `Proposta Técnica Comercial para ${serv.texto || p.titulo}${serv.vro ? " com Veículo Remotamente Operado (VRO)" : ""}`,
      ref: `REF.: PROPOSTA TÉCNICA COMERCIAL PARA ${(serv.texto || p.titulo).toUpperCase()}.`,
      att: s(resp.resp_nome), attCargo: s(resp.resp_cargo), tel: s(resp.resp_telefone), email: s(resp.resp_email),
      standbyEmOperacao: sb.em, standbyForaOperacao: sb.fora,
      standbyFase2EmOperacao: sb.fase2?.em ?? null, standbyFase2ForaOperacao: sb.fase2?.fora ?? null, standbyTitulos: sb.titulos ?? null,
      temSedimento: r.itens.some((i) => !i.removido && (i.sedimento?.volume ?? 0) > 0),
      temInspecaoComLimpeza: r.podePorFase,
      prazo: `${prazoDeExecucao(r).toLocaleString("pt-BR")} dias`,
      pagamento: "30 DDL", inicio: "A combinar", impostos: "Inclusos", data: p.enviada_em || hojeBrasil(),
    },
    bibliotecaPadrao: padrao,
    checklistPadrao,
    documentosAsp: documentosAsp.map((x) => ({ id: x.id, nome: x.nome, paginas: x.paginas.length })),
    // Desenhos e fotos dos questionários que podem entrar no Escopo.
    anexos: anexos.map((a) => ({ id: a.id, nome: a.nome, tamanho: a.tamanho, doCliente: a.doCliente })),
    blocos: blocos.filter((b) => b.ativo).map((b) => ({
      id: b.id, secao: b.secao, secaoRotulo: ROTULO_SECAO[b.secao] || b.secao, rotulo: rotuloBloco(b), auto: auto.has(b.id),
      ligado: dados.blocos?.[b.id] ?? auto.has(b.id),
    })),
  });
}

/** PUT { dados }: grava os dados do documento (até a proposta ser enviada). */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { p, error } = await lerProposta(params.id);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });
  if (p.documento_dados === undefined) return NextResponse.json({ erro: MSG_MIGRACAO_DOCUMENTO }, { status: 409 });
  if (!DOCUMENTO_EDITAVEL.includes(p.situacao))
    return NextResponse.json({ erro: "A proposta já foi enviada: o documento não muda mais. Para alterar, crie uma revisão." }, { status: 409 });
  const dados = normalizarDados(corpo.dados);
  // Gravado pela chave de serviço (a proteção do banco só deixa o Comercial
  // alterar rascunho); só os dados do documento, na mesma situação lida.
  // Não muda atualizado_em: ele é a versão do cálculo (preço/margem) que a
  // tela confere ao salvar e ao aprovar — o texto do documento não conta.
  const { data, error: eUp } = await getSupabaseAdmin().from("gp_propostas")
    .update({ documento_dados: dados })
    .eq("id", p.id).eq("situacao", p.situacao).select("id");
  if (eUp) return NextResponse.json({ erro: eUp.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ erro: "A proposta mudou enquanto você trabalhava. Atualize a tela." }, { status: 409 });
  return NextResponse.json({ ok: true, dados });
}
