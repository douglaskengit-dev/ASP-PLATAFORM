import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { hojeBrasil, podeUsarCrm } from "@/lib/validacao";
import { recalcular, type QuestionarioDaProposta } from "@/lib/propostas/api";
import type { Parametros } from "@/lib/propostas/calculo";
import { blocosEscolhidos, modulosDaProposta, numeroDaProposta, servicosEmTexto, sugestaoStandby } from "@/lib/propostas/envio/montar";
import { DOCUMENTO_EDITAVEL, MSG_MIGRACAO_DOCUMENTO, assinanteDe, lerBlocos, lerConfig, normalizarDados } from "@/lib/propostas/envio/servidor";
import { ROTULO_SECAO, type Bloco, type DadosDocumento } from "@/lib/propostas/envio/tipos";

export const runtime = "nodejs";

/** Nome do bloco na tela: título, primeiro subtítulo ou começo do texto. */
function rotuloBloco(b: Bloco): string {
  if (b.titulo) return b.titulo;
  for (const e of b.conteudo) {
    if (e.t === "sub") return e.texto;
    if (e.t === "p") return e.texto.replace(/\*\*/g, "").slice(0, 80);
    if (e.t === "lista" && e.itens[0]) return e.itens[0].slice(0, 80);
    if (e.t === "check" && e.grupos[0]) return `Check list: ${e.grupos.map((g) => g.titulo).join(", ")}`.slice(0, 80);
    if (e.t === "imagens") return `Fotos: ${e.legenda || e.itens.map((i) => i.legenda).filter(Boolean).join(", ") || "sem legenda"}`.slice(0, 80);
    if (e.t === "ficha") return e.titulo || "Ficha técnica";
  }
  return b.id;
}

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
  const [cfg, { blocos, padrao }, assinante] = await Promise.all([lerConfig(supabase), lerBlocos(supabase), assinanteDe(supabase, profile, dados)]);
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
      standbyEmOperacao: sb.em, standbyForaOperacao: sb.fora, prazo: `${r.totais.prazoDias.toLocaleString("pt-BR")} dias`,
      pagamento: "30 DDL", inicio: "A combinar", impostos: "Inclusos", data: p.enviada_em || hojeBrasil(),
    },
    bibliotecaPadrao: padrao,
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
  const { data, error: eUp } = await getSupabaseAdmin().from("gp_propostas")
    .update({ documento_dados: dados, atualizado_por: profile.id, atualizado_em: new Date().toISOString() })
    .eq("id", p.id).eq("situacao", p.situacao).select("id");
  if (eUp) return NextResponse.json({ erro: eUp.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ erro: "A proposta mudou enquanto você trabalhava. Atualize a tela." }, { status: 409 });
  return NextResponse.json({ ok: true, dados });
}
