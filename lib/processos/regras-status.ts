/**
 * Regras de mudança de status do Follow-up de Propostas (etapa e resultado).
 * Função pura: a tela usa para avisar antes, e as rotas
 * /api/processos/[id]/etapa e /resultado conferem de novo no servidor.
 *
 * Dois tipos de regra:
 *  - "justificar": qualquer perfil do CRM segue, escrevendo o porquê;
 *  - "bloqueio": só Gerência e Administração liberam, com justificativa.
 * A justificativa vai para o histórico da oportunidade.
 * Testes: scripts/testar-regras-status.js.
 */
import { ETAPAS_FLUXO } from "./etapas";

export const ETAPA_PROPOSTA_FU = 3;
export const ETAPA_NEGOCIACAO = 4;
export const TAM_MIN_JUSTIFICATIVA = 10;
export const PERFIS_LIBERAM_BLOQUEIO = ["admin", "gerencia"];

export interface Regra { tipo: "justificar" | "bloqueio"; texto: string }

export interface SituacaoOp {
  etapa: number;
  resultado: "aberta" | "ganha" | "perdida";
  valor: number | null;
  projetoId: string | null;
  /** Situação da versão mais nova da proposta; nula = sem proposta. */
  propostaSituacao: string | null;
}
export type Destino = { etapa: number } | { resultado: "aberta" | "ganha" | "perdida" };

const nome = (i: number) => ETAPAS_FLUXO[i]?.nome || `etapa ${i + 1}`;

export function conferirMudanca(op: SituacaoOp, destino: Destino): Regra[] {
  const regras: Regra[] = [];
  const fechada = op.resultado !== "aberta";
  const comProjeto = op.resultado === "ganha" && !!op.projetoId;

  if ("etapa" in destino) {
    const e = destino.etapa;
    if (comProjeto) regras.push({ tipo: "bloqueio", texto: "A oportunidade está ganha e já tem projeto aberto. Desligue o projeto na ficha antes de reabri-la." });
    if (!fechada && e > op.etapa + 1) {
      const puladas = ETAPAS_FLUXO.slice(op.etapa + 1, e).map((x) => x.nome).join(", ");
      regras.push({ tipo: "justificar", texto: `Pula ${e - op.etapa - 1 > 1 ? "as etapas" : "a etapa"} ${puladas}.` });
    }
    if (e >= ETAPA_NEGOCIACAO && !op.propostaSituacao) {
      regras.push({ tipo: "bloqueio", texto: `Para ir para ${nome(e)}, registre antes a proposta enviada (bloco Versões da proposta, na ficha, ou envio pelo módulo Propostas).` });
    }
    if (e >= ETAPA_NEGOCIACAO && op.propostaSituacao === "recusada") {
      regras.push({ tipo: "justificar", texto: "A última proposta foi recusada; registre uma nova versão ou explique por que segue em negociação." });
    }
    return regras;
  }

  const r = destino.resultado;
  if (r === "ganha" && op.resultado !== "ganha") {
    if (!op.propostaSituacao) regras.push({ tipo: "bloqueio", texto: "Não há proposta registrada nesta oportunidade." });
    else if (op.propostaSituacao === "recusada") regras.push({ tipo: "bloqueio", texto: "A última proposta foi recusada. Registre a versão aceita antes do ganho." });
    if (!op.valor) regras.push({ tipo: "bloqueio", texto: "Informe o valor da oportunidade." });
    if (op.resultado === "aberta" && op.etapa < ETAPA_PROPOSTA_FU) {
      regras.push({ tipo: "justificar", texto: `Ganha direto de ${nome(op.etapa)}, sem passar por Proposta e Negociação.` });
    }
  }
  if (r === "perdida" && comProjeto) {
    regras.push({ tipo: "bloqueio", texto: "A oportunidade tem projeto aberto. Desligue o projeto na ficha antes de marcá-la como perdida." });
  }
  if (r === "aberta" && comProjeto) {
    regras.push({ tipo: "bloqueio", texto: "A oportunidade tem projeto aberto. Desligue o projeto na ficha antes de reabri-la." });
  }
  return regras;
}

/** Pode seguir? Sem regras: sim. Com regras: precisa de justificativa; com
 *  bloqueio, só Gerência/Administração. Devolve o erro, ou null se pode. */
export function erroDasRegras(regras: Regra[], perfil: string | null | undefined, justificativa: string | null | undefined): string | null {
  if (!regras.length) return null;
  const bloqueio = regras.some((r) => r.tipo === "bloqueio");
  if (bloqueio && !PERFIS_LIBERAM_BLOQUEIO.includes(perfil || "")) {
    return regras.filter((r) => r.tipo === "bloqueio").map((r) => r.texto).join(" ") + " (só a Gerência ou a Administração podem liberar.)";
  }
  if ((justificativa || "").trim().length < TAM_MIN_JUSTIFICATIVA) {
    return `Escreva a justificativa (mínimo ${TAM_MIN_JUSTIFICATIVA} caracteres): ${regras.map((r) => r.texto).join(" ")}`;
  }
  return null;
}

/** Situação atual lida do banco (servidor). */
export function situacaoDoBanco(p: { etapa: number; resultado?: string | null; valor?: number | string | null; projeto_id?: string | null }, propostaSituacao: string | null): SituacaoOp {
  const valor = p.valor == null || p.valor === "" ? null : Number(p.valor);
  return {
    etapa: p.etapa, resultado: (p.resultado as SituacaoOp["resultado"]) || "aberta",
    valor: Number.isFinite(valor as number) ? valor : null, projetoId: p.projeto_id || null, propostaSituacao,
  };
}
