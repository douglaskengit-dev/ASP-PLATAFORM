/**
 * Follow-up de Projetos — quadro dos projetos ganhos até antes da execução.
 * Um card por projeto, na coluna da OS mais atrasada (menor fase entre as OSs
 * ativas e não encerradas). Colunas: Abertura (projeto sem OS) e as fases
 * 2 a 6 (lib/asp/fases.ts). Quando todas as OSs chegam à Execução (fase 7),
 * o projeto sai do quadro. As fases mudam na OS, com as regras dela — o
 * quadro só mostra e leva até lá. Funções puras (testadas em
 * scripts/testar-followup-projetos.js).
 */
import { tituloFase } from "./fases";

/** Fase da Execução: daqui em diante o projeto sai do quadro. */
export const FASE_EXECUCAO = 7;
/** Card parado há mais que isto na mesma fase fica em alerta. */
export const LIMITE_PARADO_DIAS = 7;

export interface ColunaProjeto { fase: number; titulo: string }

/** 1 = Abertura (projeto ainda sem OS); 2..6 = fases das OSs. */
export const COLUNAS_PROJETO: ColunaProjeto[] = [
  { fase: 1, titulo: "Abertura (sem OS)" },
  ...[2, 3, 4, 5, 6].map((f) => ({ fase: f, titulo: tituloFase(f) })),
];

export interface OsBruta {
  id: string;
  identificacao: string | null;
  fase: number;
  com_inspecao?: boolean | null;
  criado_em: string;
  encerrada_em?: string | null;
  excluido_em?: string | null;
}
export interface ProjetoBruto {
  id: string;
  codigo_projeto: string | null;
  pedido_compra: string | null;
  responsavel_projeto: string | null;
  data_abertura: string;
  criado_em: string;
  concluido_em?: string | null;
  excluido_em?: string | null;
  cliente: { id: string; razao_social: string } | null;
  inspecoes: OsBruta[];
}
/** Última entrada de fase de cada OS (gp_fase_historico). */
export interface EntradaFase { inspecao_id: string; fase_para: number | null; data_autenticacao: string }
/** Agendamento de execução (gp_agendamentos tipo execucao). */
export interface AgendamentoExec { inspecao_id: string; data_visita: string | null }

export interface OsCard { id: string; identificacao: string; fase: number; desde: string; dias: number; execucaoEm: string | null }
export interface CardProjeto {
  id: string;
  codigo: string | null;
  pedido: string | null;
  responsavel: string | null;
  cliente: { id: string; razao_social: string } | null;
  /** Coluna do card: menor fase entre as OSs que faltam (1 = sem OS). */
  fase: number;
  /** Desde quando o card está nesta coluna (a OS mais antiga nela). */
  desde: string;
  dias: number;
  parado: boolean;
  /** Quantas OSs em cada fase (inclui as já em execução, 7+). */
  porFase: Record<number, number>;
  /** OSs que ainda não chegaram à execução. */
  pendentes: OsCard[];
  /** OSs na coluna do card. */
  osNaColuna: number;
  /** Na fase 6: OSs com a execução já agendada e a data mais próxima. */
  execucaoAgendada: number;
  proximaExecucao: string | null;
}

const dia = (iso: string) => iso.slice(0, 10);
function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10));
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10));
  return Math.max(0, Math.round((b - a) / 86400000));
}

/** Monta os cards. `hoje` em AAAA-MM-DD (horário de Brasília). */
export function montarQuadroProjetos(
  projetos: ProjetoBruto[], historico: EntradaFase[], agendamentos: AgendamentoExec[], hoje: string,
): CardProjeto[] {
  // Última entrada na fase atual de cada OS.
  const entrada = new Map<string, { fase: number | null; em: string }>();
  for (const h of historico) {
    const atual = entrada.get(h.inspecao_id);
    if (!atual || h.data_autenticacao > atual.em) entrada.set(h.inspecao_id, { fase: h.fase_para, em: h.data_autenticacao });
  }
  const execPorOs = new Map<string, string>();
  for (const a of agendamentos) {
    if (!a.data_visita) continue;
    const atual = execPorOs.get(a.inspecao_id);
    if (!atual || a.data_visita > atual) execPorOs.set(a.inspecao_id, a.data_visita);
  }

  const cards: CardProjeto[] = [];
  for (const p of projetos) {
    if (p.excluido_em || p.concluido_em) continue;
    const ativas = (p.inspecoes || []).filter((i) => !i.excluido_em && !i.encerrada_em);
    // Teve OS, mas todas foram encerradas: não é mais pré-execução.
    if (!ativas.length && (p.inspecoes || []).some((i) => !i.excluido_em)) continue;

    const porFase: Record<number, number> = {};
    for (const i of ativas) porFase[i.fase] = (porFase[i.fase] || 0) + 1;
    const pendentes: OsCard[] = ativas.filter((i) => i.fase < FASE_EXECUCAO).map((i) => {
      const e = entrada.get(i.id);
      // A entrada só vale se for para a fase em que a OS está.
      const desde = dia(e && e.fase === i.fase ? e.em : i.criado_em);
      return { id: i.id, identificacao: i.identificacao || "OS", fase: i.fase, desde, dias: diasEntre(desde, hoje), execucaoEm: execPorOs.get(i.id) || null };
    }).sort((a, b) => a.fase - b.fase || a.desde.localeCompare(b.desde));
    if (ativas.length && !pendentes.length) continue; // todas já em execução

    const fase = pendentes.length ? pendentes[0].fase : 1;
    const naColuna = pendentes.filter((o) => o.fase === fase);
    const desde = naColuna.length ? naColuna.reduce((m, o) => (o.desde < m ? o.desde : m), naColuna[0].desde) : dia(p.data_abertura || p.criado_em);
    const dias = diasEntre(desde, hoje);
    const agendadas = fase === 6 ? naColuna.filter((o) => o.execucaoEm && o.execucaoEm >= hoje) : [];
    cards.push({
      id: p.id, codigo: p.codigo_projeto, pedido: p.pedido_compra, responsavel: p.responsavel_projeto, cliente: p.cliente,
      fase, desde, dias, parado: dias > LIMITE_PARADO_DIAS, porFase, pendentes,
      osNaColuna: naColuna.length,
      execucaoAgendada: agendadas.length,
      proximaExecucao: agendadas.length ? agendadas.map((o) => o.execucaoEm!).sort()[0] : null,
    });
  }
  // Mais tempo parado primeiro.
  return cards.sort((a, b) => b.dias - a.dias || (a.codigo || "").localeCompare(b.codigo || ""));
}

/** Na fase 6 com alguma OS ainda sem data de execução. */
export const faltaAgendarExecucao = (c: CardProjeto) => c.fase === 6 && c.execucaoAgendada < c.osNaColuna;

/** Resumo do topo do quadro. */
export function resumoQuadroProjetos(cards: CardProjeto[]) {
  return {
    total: cards.length,
    parados: cards.filter((c) => c.parado).length,
    semOs: cards.filter((c) => c.fase === 1).length,
    paraAgendarVisita: cards.filter((c) => c.fase === 2).length,
    paraAgendarExecucao: cards.filter(faltaAgendarExecucao).length,
  };
}
