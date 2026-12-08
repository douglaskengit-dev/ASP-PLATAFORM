/** Fluxo da proposta depois do cálculo (docs/ESPEC-CALCULO-PROPOSTA.md, 9.6):
 *   rascunho → (margem abaixo do mínimo) em_aprovacao → aprovada → enviada
 *   rascunho → (margem ok)                              aprovada → enviada
 * A Gerência (e a Administração) aprova ou devolve; quem pediu pode retirar o
 * pedido; uma proposta aprovada pode voltar a rascunho para mudar; qualquer
 * proposta ainda não respondida pode ser cancelada. Puro (sem Supabase). */
import type { SituacaoProposta } from "./situacao";

export type AcaoProposta = "pedir_aprovacao" | "aprovar" | "devolver" | "reabrir" | "enviar" | "responder" | "desfazer_resposta" | "cancelar";

export const ROTULO_ACAO: Record<AcaoProposta, string> = {
  pedir_aprovacao: "Enviar para aprovação", aprovar: "Aprovar", devolver: "Devolver ao Comercial",
  reabrir: "Voltar para rascunho", enviar: "Registrar envio ao cliente", responder: "Registrar resposta do cliente",
  desfazer_resposta: "Desfazer a resposta", cancelar: "Cancelar proposta",
};

export const ehAcaoProposta = (v: unknown): v is AcaoProposta => typeof v === "string" && v in ROTULO_ACAO;

export const aprovaProposta = (perfil: string | null | undefined) => perfil === "gerencia" || perfil === "admin";

/** Ações que exigem um texto (motivo). */
export const PEDE_MOTIVO: AcaoProposta[] = ["devolver", "cancelar"];

export interface Contexto {
  situacao: SituacaoProposta;
  perfil: string | null | undefined;
  /** Margem total abaixo do mínimo (da proposta salva). */
  abaixoMinimo: boolean;
}

export type Transicao = { para: SituacaoProposta } | { erro: string };

export function transicao(acao: AcaoProposta, c: Contexto): Transicao {
  const gerente = aprovaProposta(c.perfil);
  switch (acao) {
    case "pedir_aprovacao":
      if (c.situacao !== "rascunho") return { erro: "Só um rascunho pode ir para aprovação." };
      if (!c.abaixoMinimo) return { erro: "A margem está no mínimo ou acima: a proposta não precisa de aprovação." };
      return { para: "em_aprovacao" };
    case "aprovar":
      if (c.situacao === "rascunho") {
        if (c.abaixoMinimo && !gerente) return { erro: "Margem abaixo do mínimo: envie para a aprovação da Gerência." };
        return { para: "aprovada" };
      }
      if (c.situacao === "em_aprovacao") {
        if (!gerente) return { erro: "Só a Gerência ou a Administração aprova propostas com margem abaixo do mínimo." };
        return { para: "aprovada" };
      }
      return { erro: "Esta proposta não está aguardando aprovação." };
    case "devolver":
      if (c.situacao !== "em_aprovacao") return { erro: "Só uma proposta em aprovação pode ser devolvida." };
      if (!gerente) return { erro: "Só a Gerência ou a Administração devolve propostas." };
      return { para: "rascunho" };
    case "reabrir":
      if (c.situacao !== "em_aprovacao" && c.situacao !== "aprovada") return { erro: "Só uma proposta em aprovação ou aprovada volta para rascunho." };
      return { para: "rascunho" };
    case "enviar":
      if (c.situacao !== "aprovada") return { erro: "Só uma proposta aprovada pode ser enviada ao cliente." };
      return { para: "enviada" };
    case "responder":
      // A situação final (aceita, aceita em parte, recusada) sai dos itens aceitos: resultadoDaResposta.
      if (c.situacao !== "enviada") return { erro: "Só uma proposta enviada recebe a resposta do cliente." };
      return { para: "aceita" };
    case "desfazer_resposta":
      if (!["aceita", "aceita_parcial", "recusada"].includes(c.situacao)) return { erro: "Esta proposta não tem resposta registrada." };
      return { para: "enviada" };
    case "cancelar":
      if (!["rascunho", "em_aprovacao", "aprovada", "enviada"].includes(c.situacao)) return { erro: "Esta proposta já foi encerrada." };
      return { para: "cancelada" };
  }
}

/** Ações que a tela oferece nesta situação (as que a regra aceitaria). */
export function acoesPossiveis(c: Contexto): AcaoProposta[] {
  const todas: AcaoProposta[] = ["pedir_aprovacao", "aprovar", "devolver", "reabrir", "enviar", "responder", "desfazer_resposta", "cancelar"];
  return todas.filter((a) => !("erro" in transicao(a, c)));
}

/** Revisão (seções 9.5 e 9.7): para reprecificar uma proposta que já saiu
 *  (enviada, respondida ou cancelada), cria-se um rascunho novo com os mesmos
 *  dados; a anterior fica "substituída". Uma revisão por proposta. */
export const PODE_REVISAR: SituacaoProposta[] = ["enviada", "aceita", "aceita_parcial", "recusada", "cancelada"];
export function podeRevisar(p: { situacao: SituacaoProposta; substituida_por?: string | null }): { ok: true } | { erro: string } {
  if (p.substituida_por || p.situacao === "substituida") return { erro: "Esta proposta já tem uma revisão." };
  if (!PODE_REVISAR.includes(p.situacao)) return { erro: "Só uma proposta enviada, respondida ou cancelada ganha revisão. Antes do envio, use Voltar para rascunho." };
  return { ok: true };
}

/** Validade da proposta: dias a partir do envio (padrão 30). */
export const VALIDADE_PADRAO = 30;
export function validarValidadeDias(v: unknown): { dias: number } | { erro: string } {
  if (v == null || v === "") return { dias: VALIDADE_PADRAO };
  const n = typeof v === "number" ? v : Number(String(v).trim());
  if (!Number.isInteger(n) || n < 1 || n > 365) return { erro: "Validade: de 1 a 365 dias." };
  return { dias: n };
}

/** Data (AAAA-MM-DD) somada de dias. */
export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Item como entra na resposta do cliente (do resultado do cálculo). */
export interface ItemResposta { id: string; tipo: "mobilizacao" | "integracao" | "servico"; preco: number; opcional: boolean; removido: boolean; fase?: 1 | 2 }

/** Resposta do cliente (seção 9.7): ele aceita serviço por serviço.
 *  · Com ao menos um serviço aceito, mobilização e integração entram sempre.
 *    Com uma mobilização por fase, a de cada fase entra só se algum serviço
 *    da fase for aceito.
 *  · Todos os serviços principais aceitos → "aceita" (opcionais à parte);
 *    parte deles → "aceita_parcial"; nenhum → "recusada".
 *  · O valor aceito é a soma dos preços dos itens, sem recalcular (para
 *    reprecificar, o Comercial faz uma nova proposta). */
export function resultadoDaResposta(itens: ItemResposta[], aceitosIds: string[]):
  { situacao: "aceita" | "aceita_parcial" | "recusada"; aceitos: string[]; valor: number } {
  const vis = itens.filter((i) => !i.removido);
  const servicos = vis.filter((i) => i.tipo === "servico");
  const marcados = new Set(aceitosIds);
  const aceitosServ = servicos.filter((i) => marcados.has(i.id));
  if (!aceitosServ.length) return { situacao: "recusada", aceitos: [], valor: 0 };
  const fasesAceitas = new Set(aceitosServ.map((i) => i.fase));
  const fixos = vis.filter((i) => i.tipo !== "servico" && (i.fase == null || fasesAceitas.has(i.fase)));
  const aceitos = [...fixos, ...aceitosServ];
  const principais = servicos.filter((i) => !i.opcional);
  const todos = principais.every((i) => marcados.has(i.id));
  const valor = Math.round(aceitos.reduce((s, i) => s + i.preco, 0) * 100) / 100;
  return { situacao: todos ? "aceita" : "aceita_parcial", aceitos: aceitos.map((i) => i.id), valor };
}
