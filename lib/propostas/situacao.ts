/** Situações da proposta (as próximas etapas usam o restante da lista). */
export type SituacaoProposta = "rascunho" | "em_aprovacao" | "aprovada" | "enviada" | "aceita" | "aceita_parcial" | "recusada" | "cancelada" | "substituida";

export const ROTULO_SITUACAO_PROPOSTA: Record<SituacaoProposta, string> = {
  rascunho: "Rascunho", em_aprovacao: "Em aprovação", aprovada: "Aprovada", enviada: "Enviada ao cliente",
  aceita: "Aceita", aceita_parcial: "Aceita em parte", recusada: "Recusada", cancelada: "Cancelada", substituida: "Substituída",
};
