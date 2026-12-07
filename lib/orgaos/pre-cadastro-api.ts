/** Pré-cadastro: lado servidor das sugestões do questionário para completar
 *  o cadastro do cliente (regras puras em lib/validacao/cliente.ts). */
import { clientesCadastrados, contatosDoCliente } from "./validacao-api";
import { faltasDoCadastro, sugestoesDoQuestionario, type CadastroAtual } from "@/lib/validacao";

/** Respostas que valem: a revisão (corrigida) se houver, senão as do cliente. */
export const respostasQueValem = (q: { revisao?: unknown; respostas?: unknown }) =>
  ((q.revisao && typeof q.revisao === "object" ? q.revisao : q.respostas) || {}) as Record<string, unknown>;

/** Cartão "Completar o cadastro" da revisão do questionário: null quando o
 *  cliente não está em pré-cadastro. */
export async function cartaoCadastro(orgao: (CadastroAtual & { id: string }) | null, respostas: Record<string, unknown>) {
  if (!orgao || orgao.pre_cadastro !== true) return null;
  const [clientes, contatos] = await Promise.all([clientesCadastrados(), contatosDoCliente(orgao.id)]);
  const s = sugestoesDoQuestionario(orgao, respostas, { clientes, excluirId: orgao.id, contatos });
  return { faltas: faltasDoCadastro(orgao), ...s };
}
