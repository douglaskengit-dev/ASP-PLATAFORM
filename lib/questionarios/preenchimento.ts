/** Respostas iniciais do questionário a partir do cadastro do cliente e do
 * contato escolhido: o link já chega com empresa, CNPJ, cidade/UF, endereço e
 * responsável preenchidos, e o cliente só confere. Puro (sem Supabase). */
import { mascaraCnpj, mascaraTelefone } from "@/lib/mascaras";
import { normalizarRespostas, type DefinicaoQuestionario, type Respostas } from "./definicoes";

export interface CadastroCliente { razao_social?: string | null; cnpj?: string | null; cidade?: string | null; uf?: string | null; endereco?: string | null }
export interface ContatoCliente { nome_completo?: string | null; cargo?: string | null; email?: string | null; telefone?: string | null }

const t = (v: string | null | undefined) => (typeof v === "string" ? v.trim() : "");

export function respostasDoCadastro(def: DefinicaoQuestionario, orgao: CadastroCliente, contato?: ContatoCliente | null): Respostas {
  const cidade = t(orgao.cidade), uf = t(orgao.uf);
  const bruto: Record<string, string> = {
    empresa: t(orgao.razao_social),
    cnpj: t(orgao.cnpj) ? mascaraCnpj(t(orgao.cnpj)) : "",
    cidade_uf: cidade && uf ? `${cidade} / ${uf}` : cidade || uf,
    endereco: t(orgao.endereco),
  };
  if (contato) {
    bruto.resp_nome = t(contato.nome_completo);
    bruto.resp_cargo = t(contato.cargo);
    bruto.resp_email = t(contato.email);
    bruto.resp_telefone = t(contato.telefone) ? mascaraTelefone(t(contato.telefone)) : "";
  }
  // Só os campos que existem no questionário; o resto fica em branco.
  const r = normalizarRespostas(def, bruto);
  return Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v === "string" && v)) as Respostas;
}

/** Quantos campos vieram do cadastro (para avisar o Comercial). */
export const camposPreenchidos = (r: Respostas) => Object.keys(r).length;
