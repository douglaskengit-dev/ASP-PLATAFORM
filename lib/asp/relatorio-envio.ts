/** Relatório de execução pronto (versão assinada): quem é avisado e as
 *  marcações "Enviado ao cliente" / "Enviado para impressão". Puro. */

export const TIPO_AVISO_RELATORIO_PRONTO = "relatorio_pronto";
/** Quem marca o envio (os mesmos que enviam a versão assinada). */
export const PERFIS_MARCAR_ENVIO = ["admin", "comercial", "gerencia"];

export type MarcaEnvio = "cliente" | "impressao";
export const ROTULO_MARCA: Record<MarcaEnvio, string> = { cliente: "Enviado ao cliente", impressao: "Enviado para impressão" };
export const COLUNAS_MARCA: Record<MarcaEnvio, { em: string; por: string }> = {
  cliente: { em: "enviado_cliente_em", por: "enviado_cliente_por" },
  impressao: { em: "enviado_impressao_em", por: "enviado_impressao_por" },
};

export interface PerfilAviso { id: string; perfil: string; ativo: boolean }

/** Quem recebe o aviso: o responsável pela oportunidade que gerou o projeto,
 *  se for do Comercial e estiver ativo; senão, todo o Comercial ativo. Quem
 *  enviou a versão assinada não é avisado de si mesmo. */
export function destinatariosRelatorioPronto(o: { responsavel: PerfilAviso | null; comerciais: PerfilAviso[]; autorId: string | null }): string[] {
  const r = o.responsavel;
  const base = r && r.ativo && r.perfil === "comercial"
    ? [r.id]
    : o.comerciais.filter((p) => p.ativo && p.perfil === "comercial").map((p) => p.id);
  return Array.from(new Set(base)).filter((id) => id !== o.autorId);
}

/** Pode marcar/desmarcar? Só a versão assinada do relatório de execução. */
export function erroMarcarEnvio(o: { perfil: string | null | undefined; tipo: string; status: string }): string | null {
  if (!o.perfil || !PERFIS_MARCAR_ENVIO.includes(o.perfil)) return "Só Comercial, Gerência e Administrador marcam o envio do relatório.";
  if (o.tipo !== "execucao") return "A marcação de envio é do relatório de execução.";
  if (o.status !== "assinado") return "Envie a versão assinada antes de marcar o envio.";
  return null;
}

/** Os dois envios foram marcados (o aviso deixa de ser pendência). */
export const envioCompleto = (r: { enviado_cliente_em?: string | null; enviado_impressao_em?: string | null }) =>
  !!r.enviado_cliente_em && !!r.enviado_impressao_em;
