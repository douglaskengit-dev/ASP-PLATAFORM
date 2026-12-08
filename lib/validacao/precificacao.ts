/** Parâmetros de precificação da proposta (docs/ESPEC-CALCULO-PROPOSTA.md):
 * grupos da tela, quem edita, leitura do número digitado e validação.
 * Puro (sem Supabase). */

export interface ParametroPrecificacao {
  chave: string;
  grupo: string;
  rotulo: string;
  valor: number;
  unidade: string;
  referencia: string | null;
  ordem: number;
  confirmado: boolean;
  atualizado_em: string;
  atualizado_por_nome?: string | null;
}

/** Ordem e texto dos grupos na tela. pendente = um dos pontos em aberto da especificação. */
export const GRUPOS_PRECIFICACAO: { grupo: string; titulo: string; descricao: string }[] = [
  { grupo: "equipe", titulo: "1. Diárias da equipe", descricao: "Valor por função, em vez de por pessoa. Entra nos dias de cada fase em que a função trabalha." },
  { grupo: "equipe_padrao", titulo: "Equipe padrão por serviço", descricao: "Quantas pessoas de cada função vão em cada tipo de serviço. A proposta parte daqui e o Comercial pode mudar item a item." },
  { grupo: "inspecao",titulo: "2. Dias padrão de inspeção", descricao: "Dias de serviço por equipamento (ou metros por dia, no duto). O Comercial ainda pode ajustar em cada proposta." },
  { grupo: "mobilizacao", titulo: "3. Mobilização", descricao: "Distância da base (Itu/SP) até o local do serviço. Define os dias de viagem e quando a viagem é aérea." },
  { grupo: "limpeza", titulo: "4. Padrões de limpeza", descricao: "Produtividade, horas de trabalho e insumos usados no cálculo dos dias de limpeza. Horas/dia é o padrão quando o cliente não informa o horário." },
  { grupo: "custos", titulo: "Custos unitários", descricao: "Estadia, transporte, equipamentos e insumos." },
  { grupo: "percentuais", titulo: "Percentuais", descricao: "Preço = custo ÷ (1 − impostos − comissão − negociação − margem). Margens em % do preço de venda." },
];

export const PERFIS_EDITAM_PRECIFICACAO = ["admin", "gerencia", "comercial"];
export const PERFIS_VEEM_PRECIFICACAO = ["admin", "gerencia", "comercial"];
export const podeEditarPrecificacao = (perfil: string | null | undefined) => !!perfil && PERFIS_EDITAM_PRECIFICACAO.includes(perfil);
export const podeVerPrecificacao = (perfil: string | null | undefined) => !!perfil && PERFIS_VEEM_PRECIFICACAO.includes(perfil);

/** Número digitado em pt-BR ("1.846,15", "0,0625", "12,5") ou com ponto
 *  decimal ("1.5"). Até 4 casas. null = vazio; NaN = inválido. */
export function lerNumeroDecimal(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 10000) / 10000 : NaN;
  let s = String(v).replace(/[R$%\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : NaN;
}

/** Número para o campo, em pt-BR, sem separador de milhar ("1846,15"). */
export const numeroParaCampo = (n: number) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: 4, useGrouping: false });

/** Valida as alterações: valor numérico, não negativo, % até 100. */
export function validarAlteracoesPrecificacao(
  alteracoes: unknown,
  unidadePorChave: Map<string, string>,
): { alteracoes: { chave: string; valor: number }[] } | { erro: string } {
  if (!Array.isArray(alteracoes)) return { erro: "Nada para salvar." };
  const saida: { chave: string; valor: number }[] = [];
  for (const a of alteracoes as any[]) {
    const chave = typeof a?.chave === "string" ? a.chave : "";
    if (!unidadePorChave.has(chave)) return { erro: `Parâmetro desconhecido: ${chave || "(vazio)"}.` };
    const valor = lerNumeroDecimal(a.valor);
    if (valor === null) return { erro: "Preencha todos os valores alterados." };
    if (Number.isNaN(valor)) return { erro: `Valor inválido: ${String(a.valor)}.` };
    if (valor < 0) return { erro: "Os valores não podem ser negativos." };
    if (valor > 1e9) return { erro: "Valor grande demais." };
    if ((unidadePorChave.get(chave) || "").trim().startsWith("%") && valor > 100) return { erro: "Percentual acima de 100%." };
    saida.push({ chave, valor });
  }
  return { alteracoes: saida };
}
