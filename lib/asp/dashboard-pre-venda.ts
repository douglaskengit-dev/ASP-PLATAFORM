/** Pré-venda nos Dashboards Comercial e de Gerência: questionários enviados
 * ao cliente, propostas calculadas (gp_propostas) e clientes em pré-cadastro
 * (agregações puras; o carregamento fica em carregarPreVenda, no fim).
 *
 * Filtro de cliente vale para tudo; o de procedimento não se aplica (o
 * questionário e a proposta não têm procedimento único). “Agora” = estado
 * atual; “no período” = eventos com data dentro do período (Brasília).
 *
 * Revisões: quando uma proposta é revisada, a versão antiga fica
 * “substituída” e a nova segue o fluxo — as substituídas não contam (vale a
 * versão que a substituiu), para o mesmo envio não contar duas vezes. */
import { TIPOS_QUESTIONARIO } from "../questionarios/definicoes";
import { diaBrasilia } from "../validacao";
import { diferencaDias, estatistica, intervaloDoPeriodo, noIntervalo, type Estatistica, type FiltrosDashboard } from "./dashboard";

/** Questionário sem resposta há mais que isso = cobrar o cliente. */
export const LIMITE_COBRAR_QUESTIONARIO_DIAS = 7;
/** Proposta enviada sem resposta há mais que isso = cobrar o cliente. */
export const LIMITE_RESPOSTA_PROPOSTA_DIAS = 15;
/** Proposta esperando a Gerência há mais que isso = alerta. */
export const LIMITE_APROVACAO_DIAS = 2;

export interface QuestionarioBruto {
  id: string; orgao_id: string; tipo: string; situacao: string;
  criado_em: string; respondido_em: string | null; revisado_em: string | null;
}
export interface PropostaBruta {
  id: string; orgao_id: string; titulo: string; situacao: string; numero_revisao: number;
  criado_em: string; aprovacao_pedida_em: string | null; aprovado_em: string | null;
  enviada_em: string | null; resposta_em: string | null;
  preco_total: number | null; valor_aceito: number | null; margem_total_pct: number | null; abaixo_minimo: boolean;
}
export interface ClientePreVenda { id: string; razao_social: string; pre_cadastro: boolean }
export interface DadosPreVenda { questionarios: QuestionarioBruto[]; propostas: PropostaBruta[]; clientes: ClientePreVenda[] }

export interface PainelPreVenda {
  questionarios: {
    criados: number; respondidos: number; revisados: number;
    /** Respondidos ÷ criados, só os criados no período. */
    taxaResposta: number | null; respondidosDosCriados: number;
    tempoResposta: Estatistica | null;
    aguardandoCliente: number; atrasados: number; paraRevisar: number;
  };
  questionariosAcao: { id: string; cliente: string; tipo: string; situacao: "aguardando" | "revisar"; desde: string; dias: number; atrasado: boolean }[];
  propostas: {
    rascunhos: number; emAprovacao: number; aprovacaoAtrasada: number; aprovadasSemEnvio: number;
    aguardandoResposta: number; valorAguardando: number; respostaAtrasada: number;
    enviadas: number; valorEnviado: number;
    aceitas: number; valorAceito: number; recusadas: number; taxaAceite: number | null;
    margemMedia: number | null; abaixoMinimo: number;
  };
  filaAprovacao: { id: string; titulo: string; cliente: string; revisao: number; preco: number | null; margem: number | null; abaixoMinimo: boolean; desde: string | null; dias: number | null }[];
  propostasAcao: { id: string; titulo: string; cliente: string; revisao: number; preco: number | null; situacao: "aprovada" | "enviada"; desde: string | null; dias: number | null; atrasada: boolean }[];
  enviadasPeriodo: { id: string; titulo: string; cliente: string; revisao: number; enviadaEm: string; preco: number | null; margem: number | null; abaixoMinimo: boolean; situacao: string }[];
  preCadastro: {
    clientes: number;
    /** Em pré-cadastro com proposta aceita: o Fechar ganho fica travado. */
    travados: number;
    lista: { clienteId: string; cliente: string; questionarios: number; propostas: number; aceitas: number }[];
  };
}

const ACEITAS = new Set(["aceita", "aceita_parcial"]);
const ENVIADAS = new Set(["enviada", "aceita", "aceita_parcial", "recusada"]);
const rotTipo = new Map<string, string>(TIPOS_QUESTIONARIO.map((t) => [t.valor, t.rotulo]));
const r1 = (v: number) => Math.round(v * 10) / 10;
const desc = <T extends { dias: number | null }>(a: T, b: T) => (b.dias ?? -1) - (a.dias ?? -1);

export function montarPreVenda(d: DadosPreVenda, f: Pick<FiltrosDashboard, "periodo" | "de" | "ate" | "cliente">, hoje: string): PainelPreVenda {
  const periodo = intervaloDoPeriodo(f, hoje);
  const nomes = new Map(d.clientes.map((c) => [c.id, c.razao_social] as const));
  const nome = (id: string) => nomes.get(id) || "Cliente";
  const doCliente = <T extends { orgao_id: string }>(l: T[]) => (f.cliente ? l.filter((x) => x.orgao_id === f.cliente) : l);
  const idade = (ts: string | null) => (ts ? Math.max(0, diferencaDias(diaBrasilia(ts) || ts.slice(0, 10), hoje)) : null);

  // ── Questionários ──────────────────────────────────────────────────────────
  const qs = doCliente(d.questionarios);
  const criadosP = qs.filter((q) => noIntervalo(diaBrasilia(q.criado_em), periodo));
  const respondidosP = qs.filter((q) => noIntervalo(diaBrasilia(q.respondido_em), periodo));
  const respondidosDosCriados = criadosP.filter((q) => !!q.respondido_em).length;
  const questionariosAcao: PainelPreVenda["questionariosAcao"] = [];
  for (const q of qs) {
    if (q.situacao === "enviado") {
      const dias = idade(q.criado_em) ?? 0;
      questionariosAcao.push({ id: q.id, cliente: nome(q.orgao_id), tipo: rotTipo.get(q.tipo) || q.tipo, situacao: "aguardando",
        desde: diaBrasilia(q.criado_em) || q.criado_em.slice(0, 10), dias, atrasado: dias > LIMITE_COBRAR_QUESTIONARIO_DIAS });
    } else if (q.situacao === "respondido" || q.situacao === "em_revisao") {
      const base = q.respondido_em || q.criado_em;
      questionariosAcao.push({ id: q.id, cliente: nome(q.orgao_id), tipo: rotTipo.get(q.tipo) || q.tipo, situacao: "revisar",
        desde: diaBrasilia(base) || base.slice(0, 10), dias: idade(base) ?? 0, atrasado: false });
    }
  }
  // Primeiro o que está para revisar (é nosso), depois quem cobrar; mais antigos antes.
  questionariosAcao.sort((a, b) => (a.situacao === b.situacao ? b.dias - a.dias : a.situacao === "revisar" ? -1 : 1));

  // ── Propostas calculadas ───────────────────────────────────────────────────
  const ps = doCliente(d.propostas).filter((p) => p.situacao !== "substituida" && p.situacao !== "cancelada");
  const emAprovacao = ps.filter((p) => p.situacao === "em_aprovacao");
  const filaAprovacao = emAprovacao.map((p) => ({
    id: p.id, titulo: p.titulo, cliente: nome(p.orgao_id), revisao: p.numero_revisao, preco: p.preco_total, margem: p.margem_total_pct,
    abaixoMinimo: p.abaixo_minimo, desde: diaBrasilia(p.aprovacao_pedida_em) || null, dias: idade(p.aprovacao_pedida_em),
  })).sort(desc);
  const propostasAcao: PainelPreVenda["propostasAcao"] = [];
  for (const p of ps) {
    if (p.situacao === "aprovada") {
      const dias = idade(p.aprovado_em);
      propostasAcao.push({ id: p.id, titulo: p.titulo, cliente: nome(p.orgao_id), revisao: p.numero_revisao, preco: p.preco_total,
        situacao: "aprovada", desde: diaBrasilia(p.aprovado_em) || null, dias, atrasada: (dias ?? 0) > LIMITE_APROVACAO_DIAS });
    } else if (p.situacao === "enviada") {
      const dias = p.enviada_em ? Math.max(0, diferencaDias(p.enviada_em, hoje)) : null;
      propostasAcao.push({ id: p.id, titulo: p.titulo, cliente: nome(p.orgao_id), revisao: p.numero_revisao, preco: p.preco_total,
        situacao: "enviada", desde: p.enviada_em, dias, atrasada: (dias ?? 0) > LIMITE_RESPOSTA_PROPOSTA_DIAS });
    }
  }
  propostasAcao.sort((a, b) => (a.situacao === b.situacao ? desc(a, b) : a.situacao === "aprovada" ? -1 : 1));
  const aguardando = ps.filter((p) => p.situacao === "enviada");

  const enviadasP = ps.filter((p) => ENVIADAS.has(p.situacao) && p.enviada_em && noIntervalo(p.enviada_em, periodo));
  const comMargem = enviadasP.filter((p) => p.margem_total_pct != null);
  const respondidasP = ps.filter((p) => p.resposta_em && noIntervalo(p.resposta_em, periodo));
  const aceitasP = respondidasP.filter((p) => ACEITAS.has(p.situacao));
  const recusadasP = respondidasP.filter((p) => p.situacao === "recusada");
  const soma = (l: PropostaBruta[], v: (p: PropostaBruta) => number | null) => l.reduce((s, p) => s + (v(p) ?? 0), 0);

  // ── Pré-cadastro ───────────────────────────────────────────────────────────
  const clientesPre = d.clientes.filter((c) => c.pre_cadastro && (!f.cliente || c.id === f.cliente));
  const lista = clientesPre.map((c) => {
    const props = ps.filter((p) => p.orgao_id === c.id);
    return {
      clienteId: c.id, cliente: c.razao_social,
      questionarios: d.questionarios.filter((q) => q.orgao_id === c.id).length,
      propostas: props.length, aceitas: props.filter((p) => ACEITAS.has(p.situacao)).length,
    };
  }).sort((a, b) => b.aceitas - a.aceitas || b.propostas - a.propostas || a.cliente.localeCompare(b.cliente, "pt-BR"));

  return {
    questionarios: {
      criados: criadosP.length, respondidos: respondidosP.length,
      revisados: qs.filter((q) => noIntervalo(diaBrasilia(q.revisado_em), periodo)).length,
      taxaResposta: criadosP.length ? respondidosDosCriados / criadosP.length : null, respondidosDosCriados,
      tempoResposta: estatistica(respondidosP.map((q) => r1((Date.parse(q.respondido_em!) - Date.parse(q.criado_em)) / 86400000))),
      aguardandoCliente: questionariosAcao.filter((q) => q.situacao === "aguardando").length,
      atrasados: questionariosAcao.filter((q) => q.atrasado).length,
      paraRevisar: questionariosAcao.filter((q) => q.situacao === "revisar").length,
    },
    questionariosAcao,
    propostas: {
      rascunhos: ps.filter((p) => p.situacao === "rascunho").length,
      emAprovacao: emAprovacao.length, aprovacaoAtrasada: filaAprovacao.filter((p) => (p.dias ?? 0) > LIMITE_APROVACAO_DIAS).length,
      aprovadasSemEnvio: propostasAcao.filter((p) => p.situacao === "aprovada").length,
      aguardandoResposta: aguardando.length, valorAguardando: soma(aguardando, (p) => p.preco_total),
      respostaAtrasada: propostasAcao.filter((p) => p.situacao === "enviada" && p.atrasada).length,
      enviadas: enviadasP.length, valorEnviado: soma(enviadasP, (p) => p.preco_total),
      aceitas: aceitasP.length, valorAceito: soma(aceitasP, (p) => p.valor_aceito ?? p.preco_total),
      recusadas: recusadasP.length,
      taxaAceite: aceitasP.length + recusadasP.length ? aceitasP.length / (aceitasP.length + recusadasP.length) : null,
      margemMedia: comMargem.length ? comMargem.reduce((s, p) => s + Number(p.margem_total_pct), 0) / comMargem.length : null,
      abaixoMinimo: enviadasP.filter((p) => p.abaixo_minimo).length,
    },
    filaAprovacao,
    propostasAcao,
    enviadasPeriodo: enviadasP.map((p) => ({
      id: p.id, titulo: p.titulo, cliente: nome(p.orgao_id), revisao: p.numero_revisao, enviadaEm: p.enviada_em!,
      preco: p.preco_total, margem: p.margem_total_pct, abaixoMinimo: p.abaixo_minimo, situacao: p.situacao,
    })).sort((a, b) => (a.margem ?? Infinity) - (b.margem ?? Infinity)),
    preCadastro: { clientes: clientesPre.length, travados: lista.filter((c) => c.aceitas > 0).length, lista },
  };
}

// ── Carregamento (servidor, sessão do usuário) ────────────────────────────────

const PAGINA = 1000;
async function todas(montar: () => any): Promise<any[]> {
  const out: any[] = [];
  for (let de = 0; de < 200 * PAGINA; de += PAGINA) {
    const { data, error } = await montar().range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if ((data || []).length < PAGINA) break;
  }
  return out;
}

/** Lê questionários, propostas e clientes. Complementar: sem as migrações (ou
 *  sem permissão — só Admin, Gerência e Comercial leem), devolve null e o
 *  Dashboard segue sem o bloco. */
export async function carregarPreVenda(supabase: any): Promise<DadosPreVenda | null> {
  try {
    const [questionarios, propostas, clientes] = await Promise.all([
      todas(() => supabase.from("gp_questionarios").select("id, orgao_id, tipo, situacao, criado_em, respondido_em, revisado_em").order("id")),
      todas(() => supabase.from("gp_propostas")
        .select("id, orgao_id, titulo, situacao, numero_revisao, criado_em, aprovacao_pedida_em, aprovado_em, enviada_em, resposta_em, preco_total, valor_aceito, margem_total_pct, abaixo_minimo:resultado->totais->abaixoMinimo")
        .order("id")),
      todas(() => supabase.from("gp_orgaos").select("id, razao_social, pre_cadastro").is("excluido_em", null).order("id")),
    ]);
    return {
      questionarios,
      propostas: propostas.map((p: any) => ({
        id: p.id, orgao_id: p.orgao_id, titulo: p.titulo, situacao: p.situacao, numero_revisao: Number(p.numero_revisao) || 1,
        criado_em: p.criado_em, aprovacao_pedida_em: p.aprovacao_pedida_em ?? null, aprovado_em: p.aprovado_em ?? null,
        enviada_em: p.enviada_em ?? null, resposta_em: p.resposta_em ?? null,
        preco_total: p.preco_total == null ? null : Number(p.preco_total), valor_aceito: p.valor_aceito == null ? null : Number(p.valor_aceito),
        margem_total_pct: p.margem_total_pct == null ? null : Number(p.margem_total_pct), abaixo_minimo: p.abaixo_minimo === true,
      })),
      clientes: clientes.map((c: any) => ({ id: c.id, razao_social: c.razao_social, pre_cadastro: c.pre_cadastro === true })),
    };
  } catch {
    return null;
  }
}
