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
 *
 * Ids de campo, de coluna e valores de opção são usados no cálculo e nas
 * respostas já gravadas: mude só rótulos, ajudas e exemplos.
 */

export type TipoQuestionario = "agua" | "produto" | "dutos" | "pig" | "raspador" | "torre" | "costado";

export interface Opcao { valor: string; rotulo: string }
/** Mostra o campo só quando outro campo tem este valor (ou inclui, se for lista). */
export interface Condicao { campo: string; valor: string }
interface Base {
  id: string;
  rotulo: string;
  ajuda?: string;
  /** Exemplo dentro do campo vazio. */
  exemplo?: string;
  /** Usado no cálculo da proposta: em branco vira pendência na revisão. */
  calculo?: boolean;
  /** Basta uma condição valer (ou). Sem condição: sempre visível. */
  mostrarSe?: Condicao[];
  /** Teclado e preenchimento automático do navegador. */
  entrada?: "email" | "tel" | "nome" | "empresa";
  /** Pergunta do Comercial: não aparece no link do cliente; é respondida na
   *  revisão (sem motivo de correção). */
  interno?: boolean;
}
export type Campo =
  | (Base & { tipo: "texto" | "textoLongo" | "data" })
  | (Base & { tipo: "numero"; unidade: string; hora?: boolean })
  | (Base & { tipo: "simnao"; detalhe?: { rotulo: string; unidade?: string; numero?: boolean; quando?: "sim" | "nao" } })
  | (Base & { tipo: "escolha"; opcoes: Opcao[]; multipla?: boolean; outro?: boolean })
  | (Base & { tipo: "tabela"; item: string; colunas: Coluna[]; minimo?: number });
interface BaseColuna {
  id: string; rotulo: string; calculo?: boolean; exemplo?: string;
  /** Só aparece quando a coluna indicada tem (ou, com `nao`, não tem) o valor. */
  mostrarSe?: { coluna: string; valor: string; nao?: boolean };
}
export type Coluna =
  | (BaseColuna & { tipo: "texto" })
  | (BaseColuna & { tipo: "numero"; unidade: string })
  | (BaseColuna & { tipo: "escolha"; opcoes: Opcao[] });

export interface Secao { titulo: string; descricao?: string; campos: Campo[] }
export interface DefinicaoQuestionario {
  tipo: TipoQuestionario; titulo: string; nota?: string; secoes: Secao[];
  /** O que pedir em "Fotos e desenhos" (anexos). */
  anexos: string[];
}

export type Valor = string | string[] | Record<string, string>[];
export type Respostas = Record<string, Valor>;

/** O campo aparece com estas respostas? */
export function campoVisivel(c: Pick<Base, "mostrarSe">, r: Respostas): boolean {
  if (!c.mostrarSe?.length) return true;
  return c.mostrarSe.some((k) => {
    const v = r[k.campo];
    return Array.isArray(v) ? (v as unknown[]).includes(k.valor) : v === k.valor;
  });
}
/** A coluna aparece nesta linha da tabela? */
export function colunaVisivel(col: Pick<BaseColuna, "mostrarSe">, linha: Record<string, string>): boolean {
  if (!col.mostrarSe) return true;
  const igual = (linha[col.mostrarSe.coluna] || "") === col.mostrarSe.valor;
  return col.mostrarSe.nao ? !igual : igual;
}

const op = (...v: [string, string][]): Opcao[] => v.map(([valor, rotulo]) => ({ valor, rotulo }));
const FORMATO = op(["circular", "Circular (cilíndrico)"], ["retangular", "Retangular (caixa)"]);
const SN = op(["sim", "Sim"], ["nao", "Não"]);
const SO_RETANGULAR = { coluna: "formato", valor: "retangular" };
const SO_CIRCULAR = { coluna: "formato", valor: "retangular", nao: true };
const AREA_CLASSIFICADA_AJUDA = "Área onde pode haver gás ou vapor inflamável e só entram equipamentos à prova de explosão. Na dúvida, pergunte à segurança do trabalho.";

// ── Blocos comuns ────────────────────────────────────────────────────────────

const CLIENTE: Secao = {
  titulo: "Empresa e local",
  campos: [
    { id: "empresa", tipo: "texto", rotulo: "Nome da empresa", calculo: true, entrada: "empresa" },
    { id: "cnpj", tipo: "texto", rotulo: "CNPJ", ajuda: "Opcional.", exemplo: "00.000.000/0000-00" },
    { id: "cidade_uf", tipo: "texto", rotulo: "Cidade e estado onde o serviço será feito", calculo: true,
      ajuda: "Usamos para calcular o deslocamento da equipe.", exemplo: "Ex.: Paulínia / SP" },
    { id: "endereco", tipo: "texto", rotulo: "Endereço ou nome da unidade", exemplo: "Ex.: Av. das Indústrias, 500 – Unidade 2" },
  ],
};

const RESPONSAVEL: Secao = {
  titulo: "Quem está preenchendo",
  descricao: "Para a ASP tirar dúvidas e enviar a proposta.",
  campos: [
    { id: "resp_nome", tipo: "texto", rotulo: "Seu nome", calculo: true, entrada: "nome" },
    { id: "resp_cargo", tipo: "texto", rotulo: "Seu cargo", exemplo: "Ex.: Supervisor de manutenção" },
    { id: "resp_email", tipo: "texto", rotulo: "Seu e-mail", calculo: true, entrada: "email", exemplo: "nome@empresa.com.br" },
    { id: "resp_telefone", tipo: "texto", rotulo: "Telefone ou WhatsApp", entrada: "tel", exemplo: "(11) 90000-0000" },
  ],
};

const SEGURANCA = (o: { semAreaClassificada?: boolean } = {}): Secao => ({
  titulo: "Regras de segurança e horário",
  descricao: "Definem o prazo e a preparação da equipe.",
  campos: [
    { id: "seg_integracao", tipo: "simnao", rotulo: "A equipe da ASP precisa fazer integração de segurança antes de começar?", calculo: true,
      ajuda: "Integração: treinamento de segurança que a sua empresa dá a prestadores de serviço.",
      detalhe: { rotulo: "Quantos dias dura", unidade: "dias", numero: true } },
    { id: "seg_documentos", tipo: "textoLongo", rotulo: "Quais treinamentos, exames ou documentos a equipe precisa apresentar?",
      ajuda: "Ex.: ASO (atestado de saúde), NR-33 (espaço confinado), NR-35 (trabalho em altura), NR-10 (eletricidade). Na dúvida, deixe em branco." },
    { id: "seg_confinado", tipo: "simnao", rotulo: "O trabalho será feito dentro de um espaço confinado?",
      ajuda: "Local fechado, com entrada e saída limitadas e pouca ventilação, como o interior de um tanque (norma NR-33)." },
    { id: "seg_pt_cliente", tipo: "simnao", rotulo: "A sua empresa é quem emite a Permissão de Trabalho (PT)?",
      ajuda: "PT: autorização por escrito, liberada a cada dia ou turno, para começar o serviço." },
    ...(o.semAreaClassificada ? [] : [{ id: "seg_area_classificada", tipo: "simnao", rotulo: "O equipamento fica em área com risco de explosão (área classificada)?",
      ajuda: AREA_CLASSIFICADA_AJUDA, detalhe: { rotulo: "Qual a classificação (ex.: Zona 1)" } } as Campo]),
    { id: "seg_hora_inicio", tipo: "numero", rotulo: "A equipe pode trabalhar a partir de", unidade: "h", hora: true, calculo: true,
      ajuda: "Horário em que a equipe pode estar trabalhando no local." },
    { id: "seg_hora_fim", tipo: "numero", rotulo: "Até", unidade: "h", hora: true, calculo: true },
    { id: "seg_dias_extras", tipo: "escolha", rotulo: "Além de segunda a sexta, a equipe também pode trabalhar:", multipla: true,
      ajuda: "Marque todos os permitidos. Deixe em branco se for só em dias úteis.",
      opcoes: op(["sabado", "Aos sábados"], ["domingo", "Aos domingos"], ["noturno", "À noite"]) },
    { id: "seg_observacoes", tipo: "textoLongo", rotulo: "Alguma outra regra de segurança do local?",
      exemplo: "Ex.: detector de gás obrigatório, acompanhante da empresa…" },
  ],
});

const ESTRUTURA: Secao = {
  titulo: "Estrutura disponível no local",
  descricao: "Se algo não existir no local, a ASP leva (gerador, banheiro químico) e isso entra no orçamento.",
  campos: [
    { id: "seg_energia", tipo: "simnao", rotulo: "Há tomada ou ponto de energia perto do equipamento que a ASP possa usar?", calculo: true, interno: true,
      ajuda: "Respondida pelo Comercial na revisão (não aparece para o cliente). Se não houver, a ASP leva gerador.", detalhe: { rotulo: "Tensão disponível", unidade: "V" } },
    { id: "seg_agua", tipo: "simnao", rotulo: "Há ponto de água (torneira ou mangueira) que a ASP possa usar?", calculo: true },
    { id: "seg_banheiro", tipo: "simnao", rotulo: "A equipe poderá usar banheiro e vestiário do local?", calculo: true,
      ajuda: "Se não, a ASP leva banheiro químico." },
    { id: "seg_apoio", tipo: "simnao", rotulo: "Há um espaço para a ASP deixar e guardar os equipamentos durante o serviço?" },
    { id: "seg_caminhao", tipo: "simnao", rotulo: "Um caminhão consegue chegar perto do equipamento?", ajuda: "Para descarregar bombas, mangueiras e o robô." },
    { id: "seg_guindaste", tipo: "simnao", rotulo: "Será preciso guindaste ou caminhão munck para levar o material até o ponto de trabalho?",
      ajuda: "Ex.: acesso pelo teto do tanque ou por local elevado. Munck é o caminhão com guindaste." },
  ],
};

const COMENTARIOS: Secao = {
  titulo: "Comentários",
  campos: [
    { id: "comentarios", tipo: "textoLongo", rotulo: "Algo mais que devemos saber?",
      exemplo: "Ex.: valores que são estimativa, prazos, restrições de parada…" },
  ],
};

/** Ordem das seções: empresa → quem preenche → serviço → equipamentos →
 *  (fotos e desenhos, na página) → segurança → estrutura → comentários. */
const montar = (servico: Secao[], o?: { semAreaClassificada?: boolean }): Secao[] =>
  [CLIENTE, RESPONSAVEL, ...servico, SEGURANCA(o), ESTRUTURA, COMENTARIOS];

const ORIGEM_AGUA = op(["concessionaria", "Concessionária"], ["poco", "Poço"], ["rio", "Rio"], ["tratamento_interno", "Estação de tratamento própria"]);
const DESCARTE_AGUA = op(["galeria_pluvial", "Pode ir para a rede de água de chuva (galeria pluvial)"],
  ["separacao", "Precisa separar o sedimento: a água é filtrada e volta ao tanque (custo maior)"]);

// ── Os 7 questionários ───────────────────────────────────────────────────────

export const QUESTIONARIOS: Record<TipoQuestionario, DefinicaoQuestionario> = {
  agua: {
    tipo: "agua", titulo: "Serviços em Tanques de Água",
    anexos: ["Desenho do tanque", "Fotos do tanque (geral, boca de visita e acesso)"],
    secoes: montar([
      { titulo: "Serviço", campos: [
        { id: "servicos", tipo: "escolha", rotulo: "Quais serviços você precisa?", ajuda: "Pode marcar mais de um.", multipla: true, calculo: true,
          opcoes: op(["inspecao_visual", "Inspeção visual (avaliar o estado interno)"], ["batimetria", "Batimetria (medir quanto sedimento há no fundo)"],
            ["limpeza", "Limpeza (retirar o sedimento)"], ["ut_fundo", "Medir a espessura da chapa do fundo (ultrassom)"],
            ["inspecao_costado", "Inspeção pontual da parede lateral (costado)"]) },
        { id: "origem_agua", tipo: "escolha", rotulo: "De onde vem a água do tanque?", opcoes: ORIGEM_AGUA, outro: true },
        { id: "consumo_humano", tipo: "simnao", rotulo: "A água é usada para consumo humano (beber, cozinhar, banho)?", calculo: true,
          ajuda: "Se sim, a limpeza segue regras sanitárias específicas." },
        { id: "fora_operacao", tipo: "simnao", rotulo: "O tanque pode ficar parado durante o serviço sem atrapalhar a operação?",
          ajuda: "Se só puder por pouco tempo, diga quanto em Comentários." },
        { id: "descarte", tipo: "escolha", rotulo: "O que fazer com a água suja e o sedimento retirados?", calculo: true, opcoes: DESCARTE_AGUA,
          mostrarSe: [{ campo: "servicos", valor: "limpeza" }] },
      ] },
      { titulo: "Tanques", descricao: "Preencha um bloco para cada tanque. Medidas do tanque em metros (m); sedimento e boca de visita em centímetros (cm). Não sabe um valor exato? Use uma estimativa.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Tanques", item: "tanque", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação do tanque", tipo: "texto", calculo: true, exemplo: "Ex.: TQ-01" },
          { id: "formato", rotulo: "Formato do tanque", tipo: "escolha", opcoes: FORMATO, calculo: true },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 12,5", mostrarSe: SO_CIRCULAR },
          { id: "comprimento", rotulo: "Comprimento interno", tipo: "numero", unidade: "m", exemplo: "Ex.: 20", mostrarSe: SO_RETANGULAR },
          { id: "largura", rotulo: "Largura interna", tipo: "numero", unidade: "m", exemplo: "Ex.: 10", mostrarSe: SO_RETANGULAR },
          { id: "altura", rotulo: "Altura do tanque", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 8" },
          { id: "boca_visita", rotulo: "Abertura de acesso no teto (boca de visita)", tipo: "numero", unidade: "cm", exemplo: "Ex.: 60" },
          { id: "sedimentos", rotulo: "Altura média do sedimento (lodo/areia) no fundo", tipo: "numero", unidade: "cm", calculo: true, exemplo: "Ex.: 15" },
          { id: "ultima_limpeza", rotulo: "Quando foi a última limpeza?", tipo: "texto", exemplo: "Ex.: mar/2023 ou nunca" },
        ] },
      ] },
    ]),
  },
  produto: {
    tipo: "produto", titulo: "Serviços em Tanques de Produto",
    nota: "Importante: para a equipe entrar, o tanque precisa estar vazio, sem gases (descontaminado) e liberado pela segurança da sua empresa.",
    anexos: ["Desenho do tanque", "Fotos do tanque (geral, bocas de visita e costado)"],
    secoes: montar([
      { titulo: "Serviço", campos: [
        { id: "servicos", tipo: "escolha", rotulo: "Quais serviços você precisa?", ajuda: "Pode marcar mais de um.", multipla: true, calculo: true,
          opcoes: op(["inspecao_visual", "Inspeção visual interna (normas API 653 / NR-13)"], ["ut_fundo", "Medir a espessura do fundo por ultrassom (API 653 / NR-13)"],
            ["limpeza_costado", "Limpeza da parede (costado) e/ou do teto"]) },
        { id: "material", tipo: "escolha", rotulo: "De que material são as chapas do tanque?", opcoes: op(["aco_carbono", "Aço carbono"], ["inox", "Inox"]), outro: true },
        { id: "revestimento", tipo: "simnao", rotulo: "O tanque tem pintura ou revestimento por dentro?", detalhe: { rotulo: "Qual (ex.: epóxi)" } },
        { id: "tipo_incrustacao", tipo: "texto", rotulo: "Que tipo de sujeira ou crosta está grudada?", exemplo: "Ex.: borra de óleo, ferrugem, calcário" },
        { id: "faces", tipo: "escolha", rotulo: "O que deve ser limpo?", multipla: true, opcoes: op(["costado", "Parede lateral (costado)"], ["teto", "Teto"]),
          mostrarSe: [{ campo: "servicos", valor: "limpeza_costado" }] },
        { id: "lado", tipo: "escolha", rotulo: "Limpar por fora, por dentro ou os dois?", multipla: true, opcoes: op(["externo", "Por fora"], ["interno", "Por dentro"]),
          mostrarSe: [{ campo: "servicos", valor: "limpeza_costado" }] },
      ] },
      { titulo: "Tanques", descricao: "Um bloco por tanque. Diâmetro e altura em metros (m); bocas de visita e espessura em milímetros (mm); sedimento em centímetros (cm).", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Tanques", item: "tanque", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação do tanque", tipo: "texto", calculo: true, exemplo: "Ex.: TQ-101" },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 18" },
          { id: "altura", rotulo: "Altura", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 12" },
          { id: "produto", rotulo: "Produto armazenado", tipo: "texto", calculo: true, exemplo: "Ex.: diesel, etanol, soda" },
          { id: "bv_teto", rotulo: "Diâmetro da abertura de acesso no teto", tipo: "numero", unidade: "mm", exemplo: "Ex.: 600" },
          { id: "bv_costado", rotulo: "Diâmetro da abertura de acesso na parede lateral", tipo: "numero", unidade: "mm", exemplo: "Ex.: 600" },
          { id: "espessura", rotulo: "Menor espessura da chapa da parede, se souber", tipo: "numero", unidade: "mm", exemplo: "Ex.: 6,3" },
          { id: "sedimentos", rotulo: "Altura média de borra/sedimento no fundo", tipo: "numero", unidade: "cm", exemplo: "Ex.: 20" },
        ] },
      ] },
    ]),
  },
  dutos: {
    tipo: "dutos", titulo: "Serviços em Dutos e Tubulações",
    anexos: ["Desenho da tubulação", "Fotos da tubulação", "Medidas e fotos dos acessos para a entrada do robô"],
    secoes: montar([
      { titulo: "Serviço", campos: [
        { id: "proposito", tipo: "escolha", rotulo: "O que você quer verificar ou fazer na tubulação?", ajuda: "Pode marcar mais de um.", multipla: true, calculo: true,
          opcoes: op(["trinca", "Trincas ou rachaduras"], ["obstrucao", "Entupimento"], ["vazamento", "Vazamento"], ["limpeza", "Limpeza"]) },
      ] },
      { titulo: "Trechos", descricao: "Um bloco para cada trecho. Diâmetro em milímetros (mm); comprimento em metros (m). Envie também o desenho e as fotos dos pontos de entrada do robô.", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Trechos", item: "trecho", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação do trecho", tipo: "texto", calculo: true, exemplo: "Ex.: Linha de recalque L-02" },
          { id: "material", rotulo: "Tipo e material da tubulação", tipo: "texto", exemplo: "Ex.: adutora de aço carbono" },
          { id: "diametro", rotulo: "Diâmetro interno", tipo: "numero", unidade: "mm", calculo: true, exemplo: "Ex.: 300" },
          { id: "comprimento", rotulo: "Comprimento do trecho", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 450" },
          { id: "curvas", rotulo: "Quantidade de curvas", tipo: "numero", unidade: "un.", exemplo: "Ex.: 4" },
          { id: "com_agua", rotulo: "Vai estar com água durante a inspeção?", tipo: "escolha", opcoes: SN },
          { id: "acessos", rotulo: "Pontos de entrada para o robô (bocas de visita, flanges, poços)", tipo: "numero", unidade: "un.", exemplo: "Ex.: 2" },
        ] },
      ] },
    ]),
  },
  pig: {
    tipo: "pig", titulo: "Limpeza e inspeção de dutos com pig",
    nota: "Pig é um equipamento que percorre o duto por dentro, empurrado pelo fluxo, para limpar ou inspecionar.",
    anexos: ["Desenho isométrico / as built", "Fotos da tubulação", "Fotos e desenho do lançador e do recebedor (se houver)", "Relatório de inspeção ou limpeza anterior (se houver)"],
    secoes: montar([
      { titulo: "Serviço", campos: [
        { id: "proposito_limpeza", tipo: "escolha", rotulo: "Por que o duto precisa de limpeza?", ajuda: "Deixe em branco se não precisar de limpeza.", multipla: true,
          opcoes: op(["obstrucao", "Entupimento"], ["sedimento_calcario", "Crosta de calcário"], ["sedimento_ferroso", "Crosta de ferrugem"], ["reducao_secao", "Perda de vazão (passagem reduzida)"]) },
        { id: "proposito_inspecao", tipo: "escolha", rotulo: "O que a inspeção deve procurar?", ajuda: "Deixe em branco se não precisar de inspeção.", multipla: true, outro: true,
          opcoes: op(["corrosao", "Corrosão"], ["sedimento", "Acúmulo de sedimento"], ["trinca", "Trincas"], ["amassamento", "Amassamentos"], ["vazamento", "Vazamentos"]) },
        { id: "liquido", tipo: "texto", rotulo: "Qual líquido passa pelo duto?", exemplo: "Ex.: água bruta, petróleo, esgoto" },
        { id: "controle_fluxo", tipo: "simnao", rotulo: "É possível abrir e fechar o fluxo nas duas pontas do trecho?" },
        { id: "canhao", tipo: "simnao", rotulo: "Existe lançador e recebedor de pig instalados?",
          ajuda: "São as câmaras nas pontas do duto por onde o pig entra e sai. Se houver, envie fotos e desenho." },
        { id: "valvula", tipo: "escolha", rotulo: "Tipo de válvula nas pontas do trecho", opcoes: op(["gaveta", "Gaveta"], ["esfera", "Esfera"]), outro: true },
        { id: "agua_incendio", tipo: "simnao", rotulo: "A ASP pode usar água da rede de incêndio durante o serviço?" },
        { id: "inspecionado_antes", tipo: "simnao", rotulo: "Esse duto já passou por inspeção?" },
        { id: "limpo_antes", tipo: "simnao", rotulo: "Esse duto já passou por limpeza?" },
        { id: "relatorio_anterior", tipo: "simnao", rotulo: "Há relatório dessa inspeção ou limpeza?", ajuda: "Se sim, anexe em Fotos e desenhos.",
          mostrarSe: [{ campo: "inspecionado_antes", valor: "sim" }, { campo: "limpo_antes", valor: "sim" }] },
      ] },
      { titulo: "Trechos", descricao: "Um bloco por trecho. Diâmetro e espessura em milímetros (mm); comprimento e desnível em metros (m).", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Trechos", item: "trecho", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação do trecho", tipo: "texto", calculo: true, exemplo: "Ex.: Adutora A–B" },
          { id: "lancamento", rotulo: "Onde o pig entra", tipo: "texto", exemplo: "Ex.: Estação de bombeamento A" },
          { id: "recebimento", rotulo: "Onde o pig sai", tipo: "texto", exemplo: "Ex.: Reservatório B" },
          { id: "material", rotulo: "Material", tipo: "escolha", opcoes: op(["concreto", "Concreto"], ["aco", "Aço"], ["pead", "PEAD"], ["outro", "Outro"]) },
          { id: "diametro", rotulo: "Diâmetro interno", tipo: "numero", unidade: "mm", calculo: true, exemplo: "Ex.: 500" },
          { id: "comprimento", rotulo: "Comprimento", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 4500" },
          { id: "espessura", rotulo: "Espessura da parede do tubo", tipo: "numero", unidade: "mm", exemplo: "Ex.: 9,5" },
          { id: "classe_pressao", rotulo: "Classe de pressão, se souber", tipo: "texto", exemplo: "Ex.: 150#, PN 16" },
          { id: "curvas", rotulo: "Quantidade de curvas", tipo: "numero", unidade: "un.", exemplo: "Ex.: 6" },
          { id: "raio_curvatura", rotulo: "Raio das curvas (D = diâmetro do tubo)", tipo: "escolha",
            opcoes: op(["1,5D", "1,5 × D (curva fechada)"], ["3D", "3 × D"], ["5D", "5 × D (curva aberta)"]) },
          { id: "tees", rotulo: "Quantidade de derivações em T (tês)", tipo: "numero", unidade: "un.", exemplo: "Ex.: 2" },
          { id: "tee_mesmo_diametro", rotulo: "Algum tê tem o mesmo diâmetro do duto?", tipo: "escolha", opcoes: SN },
          { id: "barras_grades", rotulo: "Os tês têm barras ou grade de proteção?", tipo: "escolha", opcoes: SN },
          { id: "diferenca_nivel", rotulo: "Diferença de altura entre o início e o fim", tipo: "numero", unidade: "m", exemplo: "Ex.: 12" },
        ] },
      ] },
    ]),
  },
  raspador: {
    tipo: "raspador", titulo: "Dimensionamento de Raspadores de Lodo em Decantadores",
    anexos: ["Desenho do decantador", "Fotos do decantador (piso e interferências)"],
    secoes: montar([
      { titulo: "Decantadores", descricao: "Um bloco por decantador. Medidas em metros (m).", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Decantadores", item: "decantador", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação do decantador", tipo: "texto", calculo: true, exemplo: "Ex.: DEC-01" },
          { id: "formato", rotulo: "Formato", tipo: "escolha", opcoes: FORMATO, calculo: true },
          { id: "comprimento", rotulo: "Comprimento", tipo: "numero", unidade: "m", exemplo: "Ex.: 30", mostrarSe: SO_RETANGULAR },
          { id: "largura", rotulo: "Largura", tipo: "numero", unidade: "m", exemplo: "Ex.: 8", mostrarSe: SO_RETANGULAR },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", exemplo: "Ex.: 20", mostrarSe: SO_CIRCULAR },
          { id: "lodo", rotulo: "Quantidade de lodo gerada por dia", tipo: "numero", unidade: "m³/dia", exemplo: "Ex.: 20" },
        ] },
      ] },
      { titulo: "Piso, operação e descarte", campos: [
        { id: "piso_concreto", tipo: "simnao", rotulo: "O fundo do decantador é de concreto?", detalhe: { rotulo: "Qual o material", quando: "nao" } },
        { id: "interferencias", tipo: "simnao", rotulo: "Há obstáculos no fundo (pilares, vigas, tubos)?", detalhe: { rotulo: "Quais" } },
        { id: "distancia_descarte", tipo: "numero", rotulo: "Distância até o ponto de descarte do lodo", unidade: "m", exemplo: "Ex.: 50" },
        { id: "fora_operacao", tipo: "simnao", rotulo: "O decantador pode ficar parado durante a instalação sem atrapalhar a operação?" },
      ] },
    ]),
  },
  torre: {
    tipo: "torre", titulo: "Serviços em Torres de Resfriamento",
    nota: "O serviço tem duas fases: 1) inspeção visual e medição do sedimento (batimetria); 2) limpeza e separação dos resíduos. O poço de sucção (de onde a bomba puxa a água) não faz parte da limpeza.",
    anexos: ["Desenho da torre", "Fotos da torre e das células"],
    secoes: montar([
      { titulo: "Serviço", campos: [
        { id: "servicos", tipo: "escolha", rotulo: "Quais fases você quer contratar?", multipla: true, calculo: true,
          opcoes: op(["visual_batimetria", "Fase 1: inspeção visual e medição do sedimento"], ["limpeza", "Fase 2: limpeza e separação dos resíduos"]) },
        { id: "origem_agua", tipo: "escolha", rotulo: "De onde vem a água da torre?", opcoes: ORIGEM_AGUA, outro: true },
        { id: "ventilador", tipo: "simnao", rotulo: "É possível desligar o ventilador da célula onde a equipe estiver trabalhando?",
          ajuda: "Célula: cada módulo da torre, com seu próprio ventilador e bacia." },
        { id: "celulas_interligadas", tipo: "simnao", rotulo: "A água das bacias das células se comunica?" },
        { id: "descarte", tipo: "escolha", rotulo: "O que fazer com a água suja e o sedimento retirados?", calculo: true,
          opcoes: op(["descarte", "Pode ser descartada direto"], ["separacao", "Precisa separar o sedimento em bolsas filtrantes (geobags): custo maior"]),
          mostrarSe: [{ campo: "servicos", valor: "limpeza" }] },
      ] },
      { titulo: "Torres", descricao: "Um bloco por torre. Medidas da bacia de uma célula em metros (m); sedimento em centímetros (cm).", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Torres", item: "torre", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação da torre", tipo: "texto", calculo: true, exemplo: "Ex.: TR-01" },
          { id: "celulas", rotulo: "Quantidade de células", tipo: "numero", unidade: "un.", calculo: true, exemplo: "Ex.: 4" },
          { id: "comprimento", rotulo: "Comprimento da bacia de uma célula", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 10" },
          { id: "largura", rotulo: "Largura da bacia de uma célula", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 10" },
          { id: "sedimentos", rotulo: "Altura média do sedimento na bacia", tipo: "numero", unidade: "cm", calculo: true, exemplo: "Ex.: 10" },
          { id: "ultima_limpeza", rotulo: "Quando foi a última limpeza?", tipo: "texto", exemplo: "Ex.: jan/2024 ou nunca" },
        ] },
      ] },
    ]),
  },
  costado: {
    tipo: "costado", titulo: "Limpeza de costado (parede do tanque)",
    anexos: ["Desenho do equipamento a ser limpo", "Fotos do equipamento (costado e teto)"],
    secoes: montar([
      { titulo: "Serviço", campos: [
        { id: "material", tipo: "escolha", rotulo: "De que material são as chapas?", opcoes: op(["aco_carbono", "Aço carbono"], ["inox", "Inox"]), outro: true },
        { id: "area_classificada", tipo: "simnao", rotulo: "O tanque fica em área com risco de explosão (área classificada)?", ajuda: AREA_CLASSIFICADA_AJUDA },
        { id: "atex", tipo: "escolha", rotulo: "Qual a classificação da área?", opcoes: op(["atex0", "Zona 0 (ATEX 0)"], ["atex1", "Zona 1 (ATEX 1)"], ["atex2", "Zona 2 (ATEX 2)"]),
          mostrarSe: [{ campo: "area_classificada", valor: "sim" }] },
        { id: "tipo_incrustacao", tipo: "texto", rotulo: "Que tipo de sujeira ou crosta está grudada?", exemplo: "Ex.: tinta solta, ferrugem, borra" },
        { id: "faces", tipo: "escolha", rotulo: "O que deve ser limpo?", multipla: true, calculo: true, opcoes: op(["costado", "Parede lateral (costado)"], ["teto", "Teto"]) },
        { id: "lado", tipo: "escolha", rotulo: "Limpar por fora, por dentro ou os dois?", multipla: true, opcoes: op(["externo", "Por fora"], ["interno", "Por dentro"]) },
      ] },
      { titulo: "Tanques", descricao: "Um bloco por tanque. Diâmetro e altura em metros (m); espessura em milímetros (mm).", campos: [
        { id: "equipamentos", tipo: "tabela", rotulo: "Tanques", item: "tanque", minimo: 1, calculo: true, colunas: [
          { id: "tag", rotulo: "Identificação do tanque", tipo: "texto", calculo: true, exemplo: "Ex.: TQ-111" },
          { id: "diametro", rotulo: "Diâmetro", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 20" },
          { id: "altura", rotulo: "Altura", tipo: "numero", unidade: "m", calculo: true, exemplo: "Ex.: 15" },
          { id: "espessura", rotulo: "Espessura da chapa da parede, se souber", tipo: "numero", unidade: "mm", exemplo: "Ex.: 8" },
        ] },
      ] },
    ], { semAreaClassificada: true }),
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

/** O questionário como o cliente vê no link: sem as perguntas internas
 *  (respondidas pelo Comercial) e sem seções que ficaram vazias. */
export function definicaoDoCliente(d: DefinicaoQuestionario): DefinicaoQuestionario {
  if (!camposDe(d).some((c) => c.interno)) return d;
  return { ...d, secoes: d.secoes.map((s) => ({ ...s, campos: s.campos.filter((c) => !c.interno) })).filter((s) => s.campos.length) };
}
/** Chaves das respostas que pertencem às perguntas internas (com __detalhe e __outro). */
export function chavesInternas(d: DefinicaoQuestionario): Set<string> {
  const k = new Set<string>();
  for (const c of camposDe(d)) if (c.interno) [c.id, `${c.id}__detalhe`, `${c.id}__outro`].forEach((x) => k.add(x));
  return k;
}
/** Só as respostas das perguntas internas (para não se perderem quando o cliente salva). */
export function respostasInternas(d: DefinicaoQuestionario, r: Respostas | null | undefined): Respostas {
  const k = chavesInternas(d), out: Respostas = {};
  for (const [c, v] of Object.entries(r || {})) if (k.has(c)) out[c] = v;
  return out;
}
/** O caminho de uma resposta (campo, campo__detalhe ou tabela.i.coluna) é de pergunta interna? */
export const caminhoInterno = (d: DefinicaoQuestionario, caminho: string) => chavesInternas(d).has(caminho.split(".")[0]);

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

/** "12,5" / "1.234,5" / "12.5" → número; vazio ou inválido → null.
 *  Só dígitos com vírgula ou ponto decimal (sem sinal, hexadecimal ou "1e3"). */
export function numeroDe(v: unknown): number | null {
  if (typeof v !== "string" || !v.trim()) return null;
  let s = v.trim().replace(/\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Hora do dia em horas decimais: "7", "7,5", "07:30", "7h", "7h30" → 7 / 7,5.
 *  Fora de 0 a 24 ou ilegível → null. */
export function horaDe(v: unknown): number | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim().toLowerCase().replace(/\s/g, "");
  const m = /^(\d{1,2})(?:[:h](\d{2})?)?h?$/.exec(s);
  const n = m ? Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0) : numeroDe(s);
  return n != null && n >= 0 && n <= 24 ? n : null;
}

const vazio = (v: Valor | undefined) => v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

export interface Pendencia { campo: string; rotulo: string; texto: string; tipo: "falta" | "verificar" | "custo" }

/** O que conferir (não bloqueia): campos do cálculo em branco, números
 *  inválidos ou incoerentes e respostas que acrescentam custo. Campos e
 *  colunas escondidos (condicionais) não contam. O texto fala com quem
 *  preenche (cliente) e com quem revisa (Comercial). */
export function pendencias(d: DefinicaoQuestionario, r: Respostas): Pendencia[] {
  const p: Pendencia[] = [];
  for (const c of camposDe(d)) {
    if (!campoVisivel(c, r)) continue;
    const v = r[c.id];
    if (c.tipo === "tabela") {
      const linhas = (Array.isArray(v) ? v : []) as Record<string, string>[];
      if (linhas.length < (c.minimo || 0)) p.push({ campo: c.id, rotulo: c.rotulo, tipo: "falta", texto: `Nenhum ${c.item} informado.` });
      linhas.forEach((l, i) => {
        const nome = l.tag?.trim() || `${c.item} ${i + 1}`;
        const circular = l.formato !== "retangular";
        for (const col of c.colunas) {
          if (!colunaVisivel(col, l)) continue;
          const cv = l[col.id] || "";
          const caminho = `${c.id}.${i}.${col.id}`;
          const exigido = col.calculo || (!!col.mostrarSe && !col.mostrarSe.nao && c.colunas.some((x) => x.id === "diametro" && x.calculo));
          if (exigido && !cv.trim()) p.push({ campo: caminho, rotulo: `${nome}: ${col.rotulo}`, tipo: "falta", texto: "Em branco: usado no cálculo." });
          if (col.tipo === "numero" && cv.trim()) {
            const n = numeroDe(cv);
            if (n === null) p.push({ campo: caminho, rotulo: `${nome}: ${col.rotulo}`, tipo: "verificar", texto: `"${cv}" não é um número. Digite só o número, ex.: 12,5.` });
            else if (n === 0 && col.calculo && col.id !== "sedimentos") p.push({ campo: caminho, rotulo: `${nome}: ${col.rotulo}`, tipo: "verificar", texto: "Valor zero: confira." });
          }
        }
        const diam = numeroDe(l.diametro || ""), alt = numeroDe(l.altura || ""), sed = numeroDe(l.sedimentos || "");
        const colDiam = c.colunas.find((x) => x.id === "diametro");
        if (colDiam && colDiam.tipo === "numero" && colDiam.unidade === "m" && diam != null && diam > 150 && circular)
          p.push({ campo: `${c.id}.${i}.diametro`, rotulo: `${nome}: Diâmetro`, tipo: "verificar", texto: `${l.diametro} m parece estar em cm ou mm. O diâmetro é em metros (ex.: 12,5).` });
        if (colDiam && colDiam.tipo === "numero" && colDiam.unidade === "mm" && diam != null && (diam < 25 || diam > 5000))
          p.push({ campo: `${c.id}.${i}.diametro`, rotulo: `${nome}: Diâmetro`, tipo: "verificar", texto: `${l.diametro} mm: confira, o diâmetro do duto é em milímetros (ex.: 300).` });
        if (alt != null && sed != null && sed / 100 > alt)
          p.push({ campo: `${c.id}.${i}.sedimentos`, rotulo: `${nome}: Sedimento`, tipo: "verificar", texto: `O sedimento (${l.sedimentos} cm) está maior que a altura do tanque (${l.altura} m). Confira as unidades.` });
      });
      continue;
    }
    if (c.calculo && vazio(v)) p.push({ campo: c.id, rotulo: c.rotulo, tipo: "falta", texto: "Em branco: usado no cálculo." });
    if (c.tipo === "numero" && typeof v === "string" && v.trim() && (c.hora ? horaDe(v) : numeroDe(v)) === null)
      p.push({ campo: c.id, rotulo: c.rotulo, tipo: "verificar", texto: c.hora ? `"${v}" não é uma hora (0 a 24).` : `"${v}" não é um número.` });
    if (c.tipo === "simnao" && c.detalhe?.numero && v === (c.detalhe.quando || "sim")) {
      const dv = r[`${c.id}__detalhe`];
      if (typeof dv === "string" && dv.trim() && numeroDe(dv) === null)
        p.push({ campo: `${c.id}__detalhe`, rotulo: `${c.rotulo} (${c.detalhe.rotulo})`, tipo: "verificar", texto: `"${dv}" não é um número.` });
    }
  }
  const ini = horaDe(r.seg_hora_inicio), fim = horaDe(r.seg_hora_fim);
  if (ini != null && fim != null && fim <= ini) p.push({ campo: "seg_hora_fim", rotulo: "Horário de trabalho", tipo: "verificar", texto: "O fim precisa ser depois do início." });
  const email = typeof r.resp_email === "string" ? r.resp_email.trim() : "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) p.push({ campo: "resp_email", rotulo: "Seu e-mail", tipo: "verificar", texto: "E-mail incompleto." });
  if (r.seg_energia === "nao" && camposDe(d).some((c) => c.id === "seg_energia")) p.push({ campo: "seg_energia", rotulo: "Energia elétrica", tipo: "custo", texto: "Sem energia no local: entra gerador e combustível." });
  if (r.seg_banheiro === "nao") p.push({ campo: "seg_banheiro", rotulo: "Banheiro e vestiário", tipo: "custo", texto: "Sem banheiro: entra banheiro químico." });
  if (r.descarte === "separacao" && camposDe(d).some((c) => c.id === "descarte" && campoVisivel(c, r)))
    p.push({ campo: "descarte", rotulo: "Descarte", tipo: "custo", texto: "Descarte com separação: entram geobag, floculante e polímero." });
  if (r.seg_integracao === "sim") p.push({ campo: "seg_integracao", rotulo: "Integração", tipo: "custo", texto: `Integração de ${r.seg_integracao__detalhe || "?"} dia(s): entra a fase de integração.` });
  return p;
}

/** Valor legível para listas e histórico de correções. `campo` pode ser o
 *  id ou o complemento ("seg_integracao__detalhe", "material__outro"). */
export function textoDoValor(d: DefinicaoQuestionario, campo: string, v: Valor | undefined): string {
  if (v == null) return "—";
  const base = campo.replace(/__(outro|detalhe)$/, "");
  const c = camposDe(d).find((x) => x.id === base);
  if (base !== campo) {
    if (typeof v !== "string" || !v.trim()) return "—";
    const un = campo.endsWith("__detalhe") && c?.tipo === "simnao" ? c.detalhe?.unidade : undefined;
    return un ? `${v} ${un}` : v;
  }
  const rotuloOp = (ops: Opcao[], x: string) => ops.find((o) => o.valor === x)?.rotulo || (x === "outro" ? "Outro" : x);
  if (Array.isArray(v)) {
    if (v.length && typeof v[0] === "object") return `${v.length} linha(s)`;
    return c && c.tipo === "escolha" ? (v as string[]).map((x) => rotuloOp(c.opcoes, x)).join(", ") || "—" : (v as string[]).join(", ") || "—";
  }
  if (typeof v !== "string" || !v.trim()) return "—";
  if (c?.tipo === "simnao") return v === "sim" ? "Sim" : v === "nao" ? "Não" : "—";
  if (c?.tipo === "escolha") return rotuloOp(c.opcoes, v);
  if (c?.tipo === "numero") return c.hora && horaDe(v) != null ? textoHora(horaDe(v)!) : `${v} ${c.unidade}`;
  return v;
}

/** 7,5 → "07:30". */
export function textoHora(h: number): string {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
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
