/** Questionários de serviço (os 7 PDFs de Questinoarios/revisados) como
 * definição única: o formulário do cliente (/q/[token]) e a revisão do
 * Comercial (/questionarios/[id]) são montados a partir daqui.
 * Puro (sem Supabase). docs/ESPEC-CALCULO-PROPOSTA.md, seções 9 e 10.
 *
 * Respostas: objeto { [idDoCampo]: valor }, sempre texto ou lista de texto
 * (números ficam como digitados, "12,5"; o cálculo converte):
 *   texto | textoLongo | numero | data  → string
 *   simnao                              → "sim" | "nao" | ""   (+ `${id}__detalhe` se houver)
 *   escolha (única)                     → string               (+ `${id}__outro` se houver "Outro")
 *   escolha (múltipla)                  → string[]             (+ `${id}__outro`)
 *   tabela                              → { [coluna]: string }[]
 */

export type TipoQuestionario = "agua" | "produto" | "dutos" | "pig" | "raspador" | "torre" | "costado";

export interface Opcao { valor: string; rotulo: string }
interface Base {
  id: string;
  rotulo: string;
  ajuda?: string;
  /** Usado no cálculo da proposta: em branco vira pendência na revisão. */
  calculo?: boolean;
}
export type Campo =
  | (Base & { tipo: "texto" | "textoLongo" | "data" })
  | (Base & { tipo: "numero"; unidade: string })
  | (Base & { tipo: "simnao"; detalhe?: { rotulo: string; unidade?: string; numero?: boolean } })
  | (Base & { tipo: "escolha"; opcoes: Opcao[]; multipla?: boolean; outro?: boolean })
  | (Base & { tipo: "tabela"; item: string; colunas: Coluna[]; minimo?: number });
export type Coluna =
  | { id: string; rotulo: string; tipo: "texto"; calculo?: boolean }
  | { id: string; rotulo: string; tipo: "numero"; unidade: string; calculo?: boolean }
  | { id: string; rotulo: string; tipo: "escolha"; opcoes: Opcao[]; calculo?: boolean };

export interface Secao { titulo: string; descricao?: string; campos: Campo[] }
export interface DefinicaoQuestionario {
  tipo: TipoQuestionario; titulo: string; nota?: string; secoes: Secao[];
  /** O que pedir ao cliente como anexo (fotos, desenhos). */
  anexos: string[];
}

export type Valor = string | string[] | Record<string, string>[];
export type Respostas = Record<string, Valor>;

const op = (...v: [string, string][]): Opcao[] => v.map(([valor, rotulo]) => ({ valor, rotulo }));
const FORMATO = op(["circular", "Circular"], ["retangular", "Retangular"]);
const SN = op(["sim", "Sim"], ["nao", "Não"]);

// ── Blocos comuns ────────────────────────────────────────────────────────────

const CLIENTE: Secao = {
  titulo: "Empresa e local",
  campos: [
    { id: "empresa", tipo: "texto", rotulo: "Nome da empresa", calculo: true },
    { id: "cnpj", tipo: "texto", rotulo: "CNPJ" },
    { id: "cidade_uf", tipo: "texto", rotulo: "Cidade / UF do local do serviço", ajuda: "Ex.: Paulínia / SP", calculo: true },
    { id: "endereco", tipo: "texto", rotulo: "Endereço ou unidade" },
  ],
};

const SEGURANCA: (opts?: { semAreaClassificada?: boolean }) => Secao = (o = {}) => ({
  titulo: "Segurança e acesso ao local",
  descricao: "Estas informações definem o prazo e o custo da mobilização.",
  campos: [
    { id: "seg_integracao", tipo: "simnao", rotulo: "É exigida integração de segurança para a equipe?", calculo: true,
      detalhe: { rotulo: "Duração", unidade: "dias", numero: true } },
    { id: "seg_documentos", tipo: "textoLongo", rotulo: "Treinamentos, exames ou documentos exigidos", ajuda: "ASO, NR-33, NR-35, NR-10, outros" },
    { id: "seg_confinado", tipo: "simnao", rotulo: "O serviço envolve espaço confinado (NR-33)?" },
    { id: "seg_pt_cliente", tipo: "simnao", rotulo: "A permissão de trabalho (PT) é emitida pelo cliente?" },
    ...(o.semAreaClassificada ? [] : [{ id: "seg_area_classificada", tipo: "simnao", rotulo: "O equipamento está em área classificada?",
      detalhe: { rotulo: "Classificação" } } as Campo]),
    { id: "seg_hora_inicio", tipo: "numero", rotulo: "Horário de trabalho permitido: início", unidade: "h", calculo: true },
    { id: "seg_hora_fim", tipo: "numero", rotulo: "Horário de trabalho permitido: fim", unidade: "h", calculo: true },
    { id: "seg_dias_extras", tipo: "escolha", rotulo: "Também é possível trabalhar", multipla: true,
      opcoes: op(["sabado", "Sábado"], ["domingo", "Domingo"], ["noturno", "Noturno"]) },
    { id: "seg_energia", tipo: "simnao", rotulo: "Há energia elétrica disponível perto do equipamento?", calculo: true,
      detalhe: { rotulo: "Tensão", unidade: "V" } },
    { id: "seg_agua", tipo: "simnao", rotulo: "Há ponto de água disponível para a limpeza?", calculo: true },
    { id: "seg_banheiro", tipo: "simnao", rotulo: "Há banheiro e vestiário para a equipe?", calculo: true },
    { id: "seg_apoio", tipo: "simnao", rotulo: "Há área para apoio e guarda dos equipamentos?" },
    { id: "seg_caminhao", tipo: "simnao", rotulo: "Caminhão consegue chegar até o equipamento?" },
    { id: "seg_guindaste", tipo: "simnao", rotulo: "Será preciso guindaste ou munck?" },
    { id: "seg_observacoes", tipo: "textoLongo", rotulo: "Outras exigências ou observações de segurança" },
  ],
});

const RESPONSAVEL: Secao = {
  titulo: "Responsável pelo preenchimento",
  campos: [
    { id: "resp_nome", tipo: "texto", rotulo: "Nome", calculo: true },
    { id: "resp_cargo", tipo: "texto", rotulo: "Cargo" },
    { id: "resp_email", tipo: "texto", rotulo: "E-mail", calculo: true },
    { id: "resp_telefone", tipo: "texto", rotulo: "Telefone" },
    { id: "comentarios", tipo: "textoLongo", rotulo: "Comentários" },
  ],
};

const ORIGEM_AGUA = op(["concessionaria", "Concessionária"], ["poco", "Poço"], ["rio", "Rio"], ["tratamento_interno", "Tratamento interno"]);

// ── Os 7 questionários ───────────────────────────────────────────────────────

export const QUESTIONARIOS: Record<TipoQuestionario, DefinicaoQuestionario> = {
  agua: {
    tipo: "agua", titulo: "Serviços em Tanques de Água",
    anexos: ["Desenho do tanque", "Fotos do tanque (geral, boca de visita e acesso)"],
    secoes: [
      CLIENTE,
      { titulo: "Serviço", campos: [
        { id: "servicos", tipo: "escolha", rotulo: "Qual o serviço solicitado?", multipla: true, calculo: true,
          opcoes: op(["inspecao_visual", "Inspeção visual"], ["batimetria", "Batimetria"], ["limpeza", "Limpeza"],
            ["ut_fundo", "Inspeção ultrassônica da chapa do fundo"], ["inspecao_costado", "Inspeção pontual de costado"]) },
        { id: "origem_agua", tipo: "escolha", rotulo: "Origem da água", opcoes: ORIGEM_AGUA, outro: true },
        { id: "consumo_humano", tipo: "simnao", rotulo: "A água se destina a consumo humano?", calculo: true },
        { id: "fora_operacao", tipo: "simnao", rotulo: "O tanque pode ficar fora de operação sem impactar a planta?" },
        { id: "descarte", tipo: "escolha", rotulo: "Descarte da água com os resíduos", calculo: true,
          opcoes: op(["galeria_pluvial", "Descarte na galeria de água pluvial"],
            ["separacao", "Filtragem/separação dos sedimentos e retorno da água ao tanque (maior custo)"]) },
      ] },
      { titulo: "Tanques", descricao: "Uma linha por tanque. Use as unidades indicadas.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Tanques", item: "tanque", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Tanque / TAG", tipo: "texto", calculo: true },
          { id: "formato", rotulo: "Formato", tipo: "escolha", opcoes: FORMATO, calculo: true },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", calculo: true },
          { id: "comprimento", rotulo: "Comprimento", tipo: "numero", unidade: "m" },
          { id: "largura", rotulo: "Largura", tipo: "numero", unidade: "m" },
          { id: "altura", rotulo: "Altura", tipo: "numero", unidade: "m", calculo: true },
          { id: "boca_visita", rotulo: "Boca de visita no teto", tipo: "numero", unidade: "cm" },
          { id: "sedimentos", rotulo: "Altura média de sedimentos", tipo: "numero", unidade: "cm", calculo: true },
          { id: "ultima_limpeza", rotulo: "Última limpeza", tipo: "texto" },
        ] },
      ] },
      SEGURANCA(), RESPONSAVEL,
    ],
  },
  produto: {
    tipo: "produto", titulo: "Serviços em Tanques de Produto",
    anexos: ["Desenho do tanque", "Fotos do tanque (geral, bocas de visita e costado)"],
    nota: "Para a entrada dos equipamentos, o tanque deve estar descomissionado e isento de gases tóxicos.",
    secoes: [
      CLIENTE,
      { titulo: "Serviço", campos: [
        { id: "servicos", tipo: "escolha", rotulo: "Qual tipo de serviço?", multipla: true, calculo: true,
          opcoes: op(["inspecao_visual", "Inspeção visual conforme API 653/NR-13"], ["ut_fundo", "Inspeção ultrassônica de fundo conforme API 653/NR-13"],
            ["limpeza_costado", "Limpeza de costado"]) },
        { id: "material", tipo: "escolha", rotulo: "Material de construção da chapa", opcoes: op(["aco_carbono", "Aço carbono"], ["inox", "Inox"]), outro: true },
        { id: "revestimento", tipo: "simnao", rotulo: "Possui revestimento interno?", detalhe: { rotulo: "Qual" } },
        { id: "tipo_incrustacao", tipo: "texto", rotulo: "Tipo de incrustação" },
        { id: "faces", tipo: "escolha", rotulo: "Faces a serem limpas", multipla: true, opcoes: op(["costado", "Costado"], ["teto", "Teto"]) },
        { id: "lado", tipo: "escolha", rotulo: "Lado a limpar", multipla: true, opcoes: op(["externo", "Externo"], ["interno", "Interno"]) },
      ] },
      { titulo: "Tanques", descricao: "Uma linha por tanque. Use as unidades indicadas.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Tanques", item: "tanque", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Tanque / TAG", tipo: "texto", calculo: true },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", calculo: true },
          { id: "altura", rotulo: "Altura", tipo: "numero", unidade: "m", calculo: true },
          { id: "produto", rotulo: "Produto armazenado", tipo: "texto", calculo: true },
          { id: "bv_teto", rotulo: "Ø boca de visita do teto", tipo: "numero", unidade: "mm" },
          { id: "bv_costado", rotulo: "Ø boca de visita do costado", tipo: "numero", unidade: "mm" },
          { id: "espessura", rotulo: "Espessura mínima da chapa do costado", tipo: "numero", unidade: "mm" },
          { id: "sedimentos", rotulo: "Altura média de sedimentos", tipo: "numero", unidade: "cm" },
        ] },
      ] },
      SEGURANCA(), RESPONSAVEL,
    ],
  },
  dutos: {
    tipo: "dutos", titulo: "Serviços em Dutos e Tubulações",
    anexos: ["Desenho da tubulação", "Fotos da tubulação", "Medidas e fotos dos acessos para a entrada do robô"],
    secoes: [
      CLIENTE,
      { titulo: "Serviço", campos: [
        { id: "proposito", tipo: "escolha", rotulo: "Propósito da inspeção", multipla: true, calculo: true,
          opcoes: op(["trinca", "Trinca"], ["obstrucao", "Obstrução"], ["vazamento", "Vazamento"], ["limpeza", "Limpeza"]) },
      ] },
      { titulo: "Trechos", descricao: "Uma linha por trecho de tubulação. Envie também desenho e fotos dos acessos para o robô.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Trechos", item: "trecho", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Trecho / TAG", tipo: "texto", calculo: true },
          { id: "material", rotulo: "Tipo de tubulação x material", tipo: "texto" },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "mm", calculo: true },
          { id: "comprimento", rotulo: "Comprimento", tipo: "numero", unidade: "m", calculo: true },
          { id: "curvas", rotulo: "Curvas", tipo: "numero", unidade: "un." },
          { id: "com_agua", rotulo: "Com água durante o ensaio", tipo: "escolha", opcoes: SN },
          { id: "acessos", rotulo: "Acessos", tipo: "numero", unidade: "un." },
        ] },
      ] },
      SEGURANCA(), RESPONSAVEL,
    ],
  },
  pig: {
    tipo: "pig", titulo: "Serviços em Dutos e Tubulações utilizando pig",
    anexos: ["Desenho isométrico / as built", "Fotos da tubulação", "Fotos e desenho do canhão lançador e recebedor (se houver)", "Relatório de inspeção ou limpeza anterior (se houver)"],
    secoes: [
      CLIENTE,
      { titulo: "Serviço", campos: [
        { id: "proposito_limpeza", tipo: "escolha", rotulo: "Propósito da limpeza", multipla: true,
          opcoes: op(["obstrucao", "Obstrução"], ["sedimento_calcario", "Sedimento calcário"], ["sedimento_ferroso", "Sedimento ferroso"], ["reducao_secao", "Redução de seção"]) },
        { id: "proposito_inspecao", tipo: "escolha", rotulo: "Propósito da inspeção", multipla: true, outro: true,
          opcoes: op(["corrosao", "Corrosão"], ["sedimento", "Sedimento"], ["trinca", "Trinca"], ["amassamento", "Amassamento"], ["vazamento", "Vazamento"]) },
        { id: "liquido", tipo: "texto", rotulo: "Qual líquido percorre a tubulação?" },
        { id: "controle_fluxo", tipo: "simnao", rotulo: "É possível controlar o fluxo em ambos os lados?" },
        { id: "canhao", tipo: "simnao", rotulo: "Possui canhão lançador e recebedor?", ajuda: "Se sim, envie fotos e desenho." },
        { id: "valvula", tipo: "escolha", rotulo: "Tipo de válvula existente", opcoes: op(["gaveta", "Gaveta"], ["esfera", "Esfera"]), outro: true },
        { id: "agua_incendio", tipo: "simnao", rotulo: "É possível usar água da rede de incêndio?" },
        { id: "inspecionado_antes", tipo: "simnao", rotulo: "O duto já foi inspecionado antes?" },
        { id: "limpo_antes", tipo: "simnao", rotulo: "O duto já foi limpo antes?" },
        { id: "relatorio_anterior", tipo: "simnao", rotulo: "Existe relatório disponível?" },
      ] },
      { titulo: "Trechos", descricao: "Uma linha por trecho. Envie também desenho isométrico/as built e fotos.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Trechos", item: "trecho", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Trecho / TAG", tipo: "texto", calculo: true },
          { id: "lancamento", rotulo: "Ponto de lançamento", tipo: "texto" },
          { id: "recebimento", rotulo: "Ponto de recebimento", tipo: "texto" },
          { id: "material", rotulo: "Material", tipo: "escolha", opcoes: op(["concreto", "Concreto"], ["aco", "Aço"], ["pead", "PEAD"], ["outro", "Outro"]) },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "mm", calculo: true },
          { id: "comprimento", rotulo: "Comprimento", tipo: "numero", unidade: "m", calculo: true },
          { id: "espessura", rotulo: "Espessura de parede", tipo: "numero", unidade: "mm" },
          { id: "classe_pressao", rotulo: "Classe de pressão", tipo: "texto" },
          { id: "curvas", rotulo: "Curvas", tipo: "numero", unidade: "un." },
          { id: "raio_curvatura", rotulo: "Raio de curvatura", tipo: "escolha", opcoes: op(["1,5D", "1,5 × D"], ["3D", "3 × D"], ["5D", "5 × D"]) },
          { id: "tees", rotulo: "Tees", tipo: "numero", unidade: "un." },
          { id: "tee_mesmo_diametro", rotulo: "Tee do mesmo diâmetro", tipo: "escolha", opcoes: SN },
          { id: "barras_grades", rotulo: "Barras ou grades", tipo: "escolha", opcoes: SN },
          { id: "diferenca_nivel", rotulo: "Diferença de nível entre os extremos", tipo: "numero", unidade: "m" },
        ] },
      ] },
      SEGURANCA(), RESPONSAVEL,
    ],
  },
  raspador: {
    tipo: "raspador", titulo: "Dimensionamento de Raspadores de Lodo em Decantadores",
    anexos: ["Desenho do decantador", "Fotos do decantador (piso e interferências)"],
    secoes: [
      CLIENTE,
      { titulo: "Decantadores", descricao: "Uma linha por decantador.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Decantadores", item: "decantador", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Decantador / TAG", tipo: "texto", calculo: true },
          { id: "formato", rotulo: "Formato", tipo: "escolha", opcoes: FORMATO, calculo: true },
          { id: "comprimento", rotulo: "Comprimento (se retangular)", tipo: "numero", unidade: "m" },
          { id: "largura", rotulo: "Largura (se retangular)", tipo: "numero", unidade: "m" },
          { id: "diametro", rotulo: "Diâmetro (se circular)", tipo: "numero", unidade: "m" },
          { id: "lodo", rotulo: "Lodo acumulado no fundo", tipo: "numero", unidade: "m³/dia" },
        ] },
      ] },
      { titulo: "Piso, operação e descarte", campos: [
        { id: "piso_concreto", tipo: "simnao", rotulo: "O piso do decantador é de concreto?", detalhe: { rotulo: "Se não, qual o material" } },
        { id: "interferencias", tipo: "simnao", rotulo: "Existem interferências estruturais ou obstáculos no piso?", detalhe: { rotulo: "Quais" } },
        { id: "distancia_descarte", tipo: "numero", rotulo: "Distância do decantador até o local de descarte mais próximo", unidade: "m" },
        { id: "fora_operacao", tipo: "simnao", rotulo: "O decantador pode ficar fora de operação para a instalação sem impactar a planta?" },
      ] },
      SEGURANCA(), RESPONSAVEL,
    ],
  },
  torre: {
    tipo: "torre", titulo: "Serviços em Torres de Resfriamento",
    anexos: ["Desenho da torre", "Fotos da torre e das células"],
    nota: "O projeto se divide em duas fases: 1ª inspeção visual e batimetria; 2ª limpeza e separação dos resíduos. O poço de sucção não é objeto da limpeza.",
    secoes: [
      CLIENTE,
      { titulo: "Serviço", campos: [
        { id: "servicos", tipo: "escolha", rotulo: "Fases desejadas", multipla: true, calculo: true,
          opcoes: op(["visual_batimetria", "Fase 1: inspeção visual e batimetria"], ["limpeza", "Fase 2: limpeza e separação dos resíduos"]) },
        { id: "origem_agua", tipo: "escolha", rotulo: "Origem da água", opcoes: ORIGEM_AGUA, outro: true },
        { id: "ventilador", tipo: "simnao", rotulo: "Durante os trabalhos, o ventilador de determinada célula pode ser desligado?" },
        { id: "celulas_interligadas", tipo: "simnao", rotulo: "As células da torre estão interligadas?" },
        { id: "descarte", tipo: "escolha", rotulo: "A água com os resíduos pode ser descartada ou precisa ser separada?", calculo: true,
          opcoes: op(["descarte", "Pode ser descartada"], ["separacao", "Precisa ser separada (geobags)"]) },
      ] },
      { titulo: "Torres", descricao: "Uma linha por torre. Use as unidades indicadas.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Torres", item: "torre", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Torre / TAG", tipo: "texto", calculo: true },
          { id: "celulas", rotulo: "Nº de células", tipo: "numero", unidade: "un.", calculo: true },
          { id: "comprimento", rotulo: "Comprimento da célula", tipo: "numero", unidade: "m", calculo: true },
          { id: "largura", rotulo: "Largura da célula", tipo: "numero", unidade: "m", calculo: true },
          { id: "sedimentos", rotulo: "Altura média de sedimentos", tipo: "numero", unidade: "cm", calculo: true },
          { id: "ultima_limpeza", rotulo: "Última limpeza", tipo: "texto" },
        ] },
      ] },
      SEGURANCA(), RESPONSAVEL,
    ],
  },
  costado: {
    tipo: "costado", titulo: "Serviços de Limpeza de Costado",
    anexos: ["Desenho do equipamento a ser limpo", "Fotos do equipamento (costado e teto)"],
    secoes: [
      CLIENTE,
      { titulo: "Serviço", campos: [
        { id: "material", tipo: "escolha", rotulo: "Material de construção da chapa", opcoes: op(["aco_carbono", "Aço carbono"], ["inox", "Inox"]), outro: true },
        { id: "area_classificada", tipo: "simnao", rotulo: "O tanque se encontra em área classificada?" },
        { id: "atex", tipo: "escolha", rotulo: "Se sim, qual a classificação?", opcoes: op(["atex0", "ATEX 0"], ["atex1", "ATEX 1"], ["atex2", "ATEX 2"]) },
        { id: "tipo_incrustacao", tipo: "texto", rotulo: "Tipo de incrustação" },
        { id: "faces", tipo: "escolha", rotulo: "Faces a serem limpas", multipla: true, calculo: true, opcoes: op(["costado", "Costado"], ["teto", "Teto"]) },
        { id: "lado", tipo: "escolha", rotulo: "Lado a limpar", multipla: true, opcoes: op(["externo", "Externo"], ["interno", "Interno"]) },
      ] },
      { titulo: "Tanques", descricao: "Uma linha por tanque. Use as unidades indicadas.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Tanques", item: "tanque", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Tanque / TAG", tipo: "texto", calculo: true },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", calculo: true },
          { id: "altura", rotulo: "Altura", tipo: "numero", unidade: "m", calculo: true },
          { id: "espessura", rotulo: "Espessura da chapa do costado", tipo: "numero", unidade: "mm" },
        ] },
      ] },
      SEGURANCA({ semAreaClassificada: true }), RESPONSAVEL,
    ],
  },
};

export const TIPOS_QUESTIONARIO = Object.values(QUESTIONARIOS).map((q) => ({ valor: q.tipo, rotulo: q.titulo }));
export const ehTipoQuestionario = (v: unknown): v is TipoQuestionario => typeof v === "string" && v in QUESTIONARIOS;

export type SituacaoQuestionario = "enviado" | "respondido" | "em_revisao" | "revisado";
export const ROTULO_SITUACAO: Record<SituacaoQuestionario, string> = {
  enviado: "Aguardando o cliente", respondido: "Respondido", em_revisao: "Em revisão", revisado: "Revisado",
};

/** Todos os campos (sem as seções). */
export const camposDe = (d: DefinicaoQuestionario) => d.secoes.flatMap((s) => s.campos);

const LIMITE_TEXTO = 2000;
const LIMITE_LINHAS = 50;
const txt = (v: unknown, max = LIMITE_TEXTO) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : "");

/** Limpa as respostas que chegaram do navegador: só campos e opções da
 *  definição, tipos certos, textos e tabela com tamanho máximo. */
export function normalizarRespostas(d: DefinicaoQuestionario, bruto: unknown): Respostas {
  const r = (bruto && typeof bruto === "object" && !Array.isArray(bruto) ? bruto : {}) as Record<string, unknown>;
  const out: Respostas = {};
  for (const c of camposDe(d)) {
    const v = r[c.id];
    if (c.tipo === "tabela") {
      const linhas = Array.isArray(v) ? v.slice(0, LIMITE_LINHAS) : [];
      out[c.id] = linhas.map((l) => {
        const lin = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
        const o: Record<string, string> = {};
        for (const col of c.colunas) {
          const cv = txt(lin[col.id], 300);
          o[col.id] = col.tipo === "escolha" && cv && !col.opcoes.some((x) => x.valor === cv) ? "" : cv;
        }
        return o;
      });
    } else if (c.tipo === "escolha") {
      if (c.multipla) {
        const lista = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
        out[c.id] = Array.from(new Set(lista.filter((x) => c.opcoes.some((o) => o.valor === x) || (c.outro && x === "outro"))));
      } else {
        const s = txt(v, 100);
        out[c.id] = c.opcoes.some((o) => o.valor === s) || (c.outro && s === "outro") ? s : "";
      }
      if (c.outro) out[`${c.id}__outro`] = txt(r[`${c.id}__outro`], 300);
    } else if (c.tipo === "simnao") {
      out[c.id] = v === "sim" || v === "nao" ? v : "";
      if (c.detalhe) out[`${c.id}__detalhe`] = txt(r[`${c.id}__detalhe`], 300);
    } else {
      out[c.id] = txt(v, c.tipo === "textoLongo" ? LIMITE_TEXTO : 300);
    }
  }
  return out;
}

/** "12,5" / "1.234,5" / "12.5" → número; vazio ou inválido → null. */
export function numeroDe(v: unknown): number | null {
  if (typeof v !== "string" || !v.trim()) return null;
  let s = v.trim().replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const vazio = (v: Valor | undefined) => v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

export interface Pendencia { campo: string; rotulo: string; texto: string; tipo: "falta" | "verificar" | "custo" }

/** O que a revisão deve olhar (não bloqueia): campos do cálculo em branco,
 *  números inválidos ou incoerentes e respostas que acrescentam custo. */
export function pendencias(d: DefinicaoQuestionario, r: Respostas): Pendencia[] {
  const p: Pendencia[] = [];
  for (const c of camposDe(d)) {
    const v = r[c.id];
    if (c.tipo === "tabela") {
      const linhas = (Array.isArray(v) ? v : []) as Record<string, string>[];
      if (linhas.length < (c.minimo || 0)) p.push({ campo: c.id, rotulo: c.rotulo, tipo: "falta", texto: `Nenhum ${c.item} informado.` });
      linhas.forEach((l, i) => {
        const nome = l.tag?.trim() || `${c.item} ${i + 1}`;
        const circular = l.formato !== "retangular";
        for (const col of c.colunas) {
          const cv = l[col.id] || "";
          const exigido = col.calculo || (col.id === "comprimento" && l.formato === "retangular") || (col.id === "largura" && l.formato === "retangular");
          const dispensado = col.id === "diametro" && l.formato === "retangular";
          if (exigido && !dispensado && !cv.trim()) p.push({ campo: `${c.id}.${i}.${col.id}`, rotulo: `${nome}: ${col.rotulo}`, tipo: "falta", texto: "Em branco: usado no cálculo." });
          if (col.tipo === "numero" && cv.trim() && numeroDe(cv) === null) p.push({ campo: `${c.id}.${i}.${col.id}`, rotulo: `${nome}: ${col.rotulo}`, tipo: "verificar", texto: `"${cv}" não é um número.` });
        }
        const diam = numeroDe(l.diametro || ""), alt = numeroDe(l.altura || ""), sed = numeroDe(l.sedimentos || "");
        const colDiam = c.colunas.find((x) => x.id === "diametro");
        if (colDiam && colDiam.tipo === "numero" && colDiam.unidade === "m" && diam != null && diam > 150 && circular)
          p.push({ campo: `${c.id}.${i}.diametro`, rotulo: `${nome}: Diâmetro`, tipo: "verificar", texto: `${l.diametro} m parece estar em mm ou cm.` });
        if (alt != null && sed != null && sed / 100 > alt)
          p.push({ campo: `${c.id}.${i}.sedimentos`, rotulo: `${nome}: Sedimentos`, tipo: "verificar", texto: `Sedimentos (${l.sedimentos} cm) maiores que a altura do tanque (${l.altura} m).` });
      });
      continue;
    }
    if (c.calculo && vazio(v)) p.push({ campo: c.id, rotulo: c.rotulo, tipo: "falta", texto: "Em branco: usado no cálculo." });
    if (c.tipo === "numero" && typeof v === "string" && v.trim() && numeroDe(v) === null)
      p.push({ campo: c.id, rotulo: c.rotulo, tipo: "verificar", texto: `"${v}" não é um número.` });
  }
  const ini = numeroDe(r.seg_hora_inicio as string), fim = numeroDe(r.seg_hora_fim as string);
  if (ini != null && fim != null && fim <= ini) p.push({ campo: "seg_hora_fim", rotulo: "Horário de trabalho", tipo: "verificar", texto: "O fim do horário é antes do início." });
  if (ini != null && (ini < 0 || ini > 24)) p.push({ campo: "seg_hora_inicio", rotulo: "Horário de trabalho", tipo: "verificar", texto: "Hora fora de 0 a 24." });
  if (r.seg_energia === "nao") p.push({ campo: "seg_energia", rotulo: "Energia elétrica", tipo: "custo", texto: "Sem energia no local: entra gerador e combustível." });
  if (r.seg_banheiro === "nao") p.push({ campo: "seg_banheiro", rotulo: "Banheiro e vestiário", tipo: "custo", texto: "Sem banheiro: entra banheiro químico." });
  if (r.descarte === "separacao") p.push({ campo: "descarte", rotulo: "Descarte", tipo: "custo", texto: "Descarte com separação: entram geobag, floculante e polímero." });
  if (r.seg_integracao === "sim") p.push({ campo: "seg_integracao", rotulo: "Integração", tipo: "custo", texto: `Integração de ${r.seg_integracao__detalhe || "?"} dia(s): entra a fase de integração.` });
  return p;
}

/** Valor legível para listas e histórico de correções. */
export function textoDoValor(d: DefinicaoQuestionario, campo: string, v: Valor | undefined): string {
  if (v == null) return "—";
  const c = camposDe(d).find((x) => x.id === campo);
  const rotuloOp = (ops: Opcao[], x: string) => ops.find((o) => o.valor === x)?.rotulo || (x === "outro" ? "Outro" : x);
  if (Array.isArray(v)) {
    if (v.length && typeof v[0] === "object") return `${v.length} linha(s)`;
    return c && c.tipo === "escolha" ? (v as string[]).map((x) => rotuloOp(c.opcoes, x)).join(", ") || "—" : (v as string[]).join(", ") || "—";
  }
  if (typeof v !== "string" || !v.trim()) return "—";
  if (c?.tipo === "simnao") return v === "sim" ? "Sim" : v === "nao" ? "Não" : "—";
  if (c?.tipo === "escolha") return rotuloOp(c.opcoes, v);
  if (c?.tipo === "numero") return `${v} ${c.unidade}`;
  return v;
}

/** Valor num caminho: "campo" ou "tabela.linha.coluna". */
export function valorNoCaminho(r: Respostas | null | undefined, caminho: string): Valor | undefined {
  if (!r) return undefined;
  const [campo, linha, coluna] = caminho.split(".");
  const v = r[campo];
  if (linha === undefined) return v;
  const l = Array.isArray(v) ? (v[Number(linha)] as Record<string, string> | undefined) : undefined;
  return l && typeof l === "object" ? l[coluna] : undefined;
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");

/** O que mudou de `antes` para `depois`, campo a campo. Tabela com o mesmo
 *  número de linhas: por célula ("equipamentos.1.diametro"); com linhas a mais
 *  ou a menos: a tabela inteira. Inclui os complementos (__outro, __detalhe). */
export function diferencas(d: DefinicaoQuestionario, antes: Respostas, depois: Respostas): { caminho: string; antes: Valor | undefined; depois: Valor | undefined }[] {
  const out: { caminho: string; antes: Valor | undefined; depois: Valor | undefined }[] = [];
  for (const c of camposDe(d)) {
    const a = antes[c.id], b = depois[c.id];
    if (c.tipo === "tabela") {
      const la = (Array.isArray(a) ? a : []) as Record<string, string>[];
      const lb = (Array.isArray(b) ? b : []) as Record<string, string>[];
      if (la.length !== lb.length) { if (!igual(la, lb)) out.push({ caminho: c.id, antes: la, depois: lb }); continue; }
      lb.forEach((l, i) => c.colunas.forEach((col) => {
        if (!igual(la[i]?.[col.id], l[col.id])) out.push({ caminho: `${c.id}.${i}.${col.id}`, antes: la[i]?.[col.id], depois: l[col.id] });
      }));
      continue;
    }
    if (!igual(a, b)) out.push({ caminho: c.id, antes: a, depois: b });
    for (const extra of [`${c.id}__outro`, `${c.id}__detalhe`]) {
      if (extra in antes || extra in depois) if (!igual(antes[extra], depois[extra])) out.push({ caminho: extra, antes: antes[extra], depois: depois[extra] });
    }
  }
  return out;
}

/** Rótulo legível de um caminho ("Tanques › TQ-01 › Diâmetro"). */
export function rotuloDoCaminho(d: DefinicaoQuestionario, r: Respostas | null, caminho: string): string {
  const [campo, linha, coluna] = caminho.split(".");
  const base = campo.replace(/__(outro|detalhe)$/, "");
  const c = camposDe(d).find((x) => x.id === base);
  if (!c) return caminho;
  const sufixo = campo.endsWith("__outro") ? " (outro)" : campo.endsWith("__detalhe") ? " (detalhe)" : "";
  if (c.tipo !== "tabela" || linha === undefined) return c.rotulo + sufixo;
  const l = (r?.[c.id] as Record<string, string>[] | undefined)?.[Number(linha)];
  const col = c.colunas.find((x) => x.id === coluna);
  return `${c.rotulo} › ${l?.tag?.trim() || `${c.item} ${Number(linha) + 1}`} › ${col?.rotulo || coluna}`;
}
