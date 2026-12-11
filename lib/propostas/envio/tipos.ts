/** Documento da proposta enviado ao cliente (Word e PDF no modelo das propostas MG).
 *  O mesmo conteúdo é desenhado nos dois formatos (docx.ts e pdf.tsx). */

/** Texto com **negrito** entre asteriscos duplos. */
export type Texto = string;

/** Imagem: "modelo:<arquivo>" (lib/propostas/modelo/imagens), "foto:<uuid>"
 *  (biblioteca) ou "anexo:<questionário>/<arquivo>" (desenho ou foto anexada
 *  ao questionário). */
export interface Imagem { src: string; legenda?: string }

export interface LinhaCheck { texto: string; asp: boolean; cliente: boolean }
export interface GrupoCheck { titulo: string; linhas: LinhaCheck[] }

export type Elemento =
  | { t: "p"; texto: Texto;
      /** Destaque (linha da estimativa de sedimentos): vermelho e negrito. */
      destaque?: boolean }
  /** Lista com marcadores. */
  | { t: "lista"; itens: Texto[] }
  /** Subtítulo numerado (3.1, 3.2…). */
  | { t: "sub"; texto: string }
  /** Ficha técnica: rótulo / valor. */
  | { t: "ficha"; titulo?: string; linhas: [string, string][];
      /** Até 2 fotos ao lado das características. Linha sem valor = subtítulo. */
      imagens?: Imagem[] }
  /** Gráfico de barras (histograma de mão de obra: pessoas por etapa). */
  | { t: "barras"; titulo: string; nota?: string; itens: { rotulo: string; valor: number }[] }
  /** Tabela simples com cabeçalho. */
  | { t: "tabela"; titulo?: string; cab: string[]; linhas: string[][]; larguras?: number[] }
  /** Até 3 imagens lado a lado, com legenda em cada uma e/ou embaixo. */
  | { t: "imagens"; itens: Imagem[]; legenda?: string }
  | { t: "check"; grupos: GrupoCheck[] }
  /** Página inteira de um documento da ASP (imagem "doc:<uuid>.jpg"). */
  | { t: "pagina"; src: string }
  | { t: "precos"; titulo?: string; itens: { n: string; descricao: string; preco: string; unidade?: string; lc?: string }[]; total?: string; rotuloTotal?: string;
      /** Com a coluna "LC" (código do serviço, ex.: 7.10). */
      comLc?: boolean;
      /** Com a coluna "Unidade de medida" (preço unitário: R$/unidade, R$/m³). */
      comUnidade?: boolean }
  /** Tabela de 2 colunas (stand-by: descrição / valor). */
  | { t: "valores"; titulo?: string; linhas: [string, string][] }
  /** Item dos termos: título em negrito + valor com marcador (11.1 Início dos serviços / A combinar). */
  | { t: "termo"; titulo: string; valor: string };

export interface Secao { titulo: string; elementos: Elemento[] }

export interface Assinante { nome: string; cargo: string; telefone: string; celular: string }

export interface DocumentoProposta {
  capa: { titulo: string; mesAno: string; cliente: string; numero: string; att: string; tel: string; email: string };
  carta: {
    cidadeData: string; cliente: string; att: string; saudacao: string; ref: string;
    elementos: Elemento[]; fecho: string;
  };
  assinantes: Assinante[];
  secoes: Secao[];
  /** Marca d'água "RASCUNHO" (proposta ainda não aprovada). */
  rascunho: boolean;
  nomeArquivo: string;
}

/** Seções da biblioteca de textos (na ordem do documento). */
export const SECOES_BLOCO = ["carta", "introducao", "equipamentos", "escopo", "premissas", "checklist", "precos", "fornecimentos", "termos", "historico", "anexos"] as const;
export type SecaoBloco = (typeof SECOES_BLOCO)[number];
export const ROTULO_SECAO: Record<SecaoBloco, string> = {
  carta: "Carta de apresentação", introducao: "Introdução da técnica", equipamentos: "Dados dos equipamentos",
  escopo: "Escopo da proposta", premissas: "Premissas", checklist: "Check list das atividades", precos: "Observações dos preços",
  fornecimentos: "Fornecimentos", termos: "Termos e condições", historico: "Histórico e capacidade da ASP", anexos: "Fotos dos equipamentos (final)",
};

/** Bloco da biblioteca: entra no documento quando a proposta tem algum dos
 *  módulos (serviços) listados; "geral" entra sempre. */
export interface Bloco {
  id: string;
  secao: SecaoBloco;
  modulos: string[];
  titulo?: string | null;
  conteudo: Elemento[];
  ordem: number;
  ativo: boolean;
}

/** Módulos (serviços) que escolhem os textos. */
export const MODULOS = {
  geral: "Todas as propostas",
  vro: "Tanques e torres com VRO (qualquer serviço)",
  vro_inspecao: "Inspeção visual com VRO (tanque ou torre)",
  insp_tanque: "Inspeção visual de tanque de água",
  batimetria: "Batimetria",
  vro_limpeza: "Limpeza com VRO (tanque ou torre)",
  limpeza_tanque: "Limpeza de tanque de água",
  sanitizacao: "Sanitização (água para consumo humano)",
  ut_fundo: "UT de fundo",
  insp_produto: "Inspeção de tanque de produto (API 653)",
  torre: "Torre de resfriamento",
  limpeza_torre: "Limpeza de torre (separação de resíduos)",
  costado: "Limpeza externa de costado",
  duto: "Inspeção de duto/tubulação com robô (crawler)",
  pig: "Pig (limpeza e inspeção)",
  pig_limpeza: "Limpeza com pig",
  pig_inspecao: "Inspeção com pig instrumentado (MFL)",
} as const;
export type Modulo = keyof typeof MODULOS;

/** Dados do documento que o Comercial preenche (gp_propostas.documento_dados). */
export interface DadosDocumento {
  titulo?: string;
  ref?: string;
  att?: string;
  attCargo?: string;
  tel?: string;
  email?: string;
  saudacao?: string;
  /** Uma condição por linha (ex.: "30 DDL" ou "50% na assinatura do contrato;"). */
  pagamento?: string;
  inicio?: string;
  prazo?: string;
  impostos?: string;
  /** Diárias de stand-by (R$). Em branco = sugestão do sistema. */
  standbyEmOperacao?: number | null;
  standbyForaOperacao?: number | null;
  /** Stand-by da 2ª fase (limpeza), quando a proposta tem as duas fases.
   *  Nesse caso os dois campos acima valem para a 1ª fase. */
  standbyFase2EmOperacao?: number | null;
  standbyFase2ForaOperacao?: number | null;
  /** Tabela de preços: limpeza em R$/m³ de lodo (com o total para o volume). */
  precoPorM3?: boolean;
  /** Tabela de preços: mobilização e desmobilização em linhas separadas (metade cada). */
  mobDesmobSeparadas?: boolean;
  /** Tabela de preços: inspeção (visual, batimetria) do mesmo equipamento
   *  dentro do preço da limpeza. */
  embutirInspecao?: boolean;
  /** Código do serviço (LC), ex.: "7.10": coluna na tabela de preços (e item nos termos, se ligado). */
  codigoServico?: string;
  /** Seções opcionais (desligadas por padrão): cronograma (etapas e mão de
   *  obra), histórico e capacidade da ASP e o código do serviço nos termos. */
  comCronograma?: boolean;
  comHistorico?: boolean;
  codigoNosTermos?: boolean;
  /** Período da medição/faturamento na nota dos termos, em dias (padrão 30). */
  diasMedicao?: number | null;
  /** Check list desta proposta (o Comercial ajusta tarefas e responsáveis).
   *  Vazio = o check list padrão da biblioteca. */
  checklist?: GrupoCheck[];
  /** Documentos da ASP (ids) que entram na seção "DOCUMENTOS ASP". */
  documentosAsp?: string[];
  /** Desenhos e fotos anexados ao questionário que entram no Escopo, depois
   *  da tabela do equipamento (na ordem escolhida). */
  anexos?: { id: string; legenda?: string }[];
  /** Observações extras dos preços, uma por linha. */
  observacoes?: string;
  assinante?: Partial<Assinante>;
  /** Blocos da biblioteca ligados (true) ou desligados (false) nesta
   *  proposta, contra a escolha automática pelos serviços. */
  blocos?: Record<string, boolean>;
}
