/** Cálculo da proposta a partir dos questionários revisados
 * (docs/ESPEC-CALCULO-PROPOSTA.md, seções 2 a 9). Puro: roda igual no
 * servidor (que grava) e no navegador (que recalcula enquanto o Comercial
 * ajusta). Todos os números vêm de `parametros` (gp_precificacao_parametros,
 * guardados na proposta no momento do cálculo); nada fica fixo aqui.
 *
 * Proposta = mobilização + integração (uma vez) + itens serviço × equipamento.
 * Preço de cada item = custo ÷ (1 − impostos − comissão − negociação − margem). */
import { horaDe, numeroDe, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";

export type Parametros = Record<string, number>;

export interface QuestionarioCalculo { id: string; tipo: TipoQuestionario; respostas: Respostas }

export const FUNCOES = ["eng_senior", "engenheiro", "tecnico", "auxiliar", "tecnico_vdt"] as const;
export type Funcao = (typeof FUNCOES)[number];
export type Equipe = Record<Funcao, number>;
export const ROTULO_FUNCAO: Record<Funcao, string> = {
  eng_senior: "Engenheiro sênior", engenheiro: "Engenheiro", tecnico: "Técnico", auxiliar: "Auxiliar", tecnico_vdt: "Técnico de VDT",
};

export interface CustoExtra { descricao: string; valor: number }

/** Valores que o Comercial informa em cada proposta (R$ total, ida e volta),
 *  guardados no ajuste da mobilização, e o número de mobilizações.
 *  Fretes obrigatórios para pedir aprovação, aprovar e enviar: 0 quando não
 *  houver; null/ausente = não informado.
 *  Mobilizações: a 1ª cobra tudo; cada uma a mais cobra de novo só a equipe
 *  (dias de viagem, transporte da equipe — inclusive o frete aéreo — e
 *  estadia/alimentação). Frete de caminhão e munck entram uma vez. */
export interface Fretes {
  caminhao?: number | null; munck?: number | null; empilhadeira?: number | null; aereo?: number | null;
  /** Só no ajuste "mobilizacao": uma mobilização por fase (torre e tanque de água). */
  porFase?: boolean;
  /** Antigo (nº de mobilizações): mais de 1 = uma por fase. */
  mobilizacoes?: number;
}
export type ChaveFrete = "caminhao" | "munck" | "empilhadeira" | "aereo";
export const FRETES: { chave: ChaveFrete; rotulo: string; ajuda: string }[] = [
  { chave: "caminhao", rotulo: "Frete de caminhão", ajuda: "Transporte dos equipamentos, ida e volta" },
  { chave: "munck", rotulo: "Caminhão munck", ajuda: "Carga/descarga dos equipamentos, ida e volta" },
  { chave: "empilhadeira", rotulo: "Empilhadeira", ajuda: "Movimentação dos equipamentos, ida e volta" },
  { chave: "aereo", rotulo: "Frete aéreo", ajuda: "Passagens da equipe, ida e volta" },
];
/** Limite do antigo "nº de mobilizações" (propostas salvas antes das fases). */
export const LIMITE_MOBILIZACOES = 10;
/** Valor informado de um frete (null = não informado). */
export function valorFrete(f: Fretes | undefined, k: ChaveFrete): number | null {
  const v = f?.[k];
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
}

/** Dados do cálculo de sedimentos que o Comercial informa num item de
 *  limpeza (vazio = o que veio do questionário / da tabela de preços).
 *  Ex.: altura medida na batimetria, só as células que a ASP limpa. */
export interface SedimentoAjuste { area?: number | null; alturaCm?: number | null; vazao?: number | null;
  /** Margem de dias do bombeamento, em % (vazio = a da tabela de preços). */
  margem?: number | null }
/** Cálculo de sedimentos de um item de limpeza (para a tela e o documento). */
export interface SedimentoCalculado {
  area: number | null; alturaCm: number | null; volume: number; vazao: number; horas: number; diasBombeamento: number;
  /** Margem de dias usada no bombeamento (%), a da tabela de preços e os dias sem ela. */
  margem: number; margemPadrao: number; diasSemMargem: number;
  /** O que veio do Comercial (e não do questionário/tabela). */
  informado: { area: boolean; alturaCm: boolean; vazao: boolean; margem: boolean };
  /** Área calculada pelo questionário (antes do ajuste). */
  areaQuestionario: number | null; alturaQuestionario: number | null; vazaoPadrao: number;
}

/** O que o Comercial muda num item (vazio = como calculado). */
export interface AjusteItem {
  dias?: number | null;
  equipe?: Partial<Equipe> | null;
  opcional?: boolean;
  paralelo?: boolean;
  robo?: boolean;
  removido?: boolean;
  margem?: number | null;
  /** Margem do item em R$ (como a linha MARGEM da planilha): preço = (custo + margem) ÷ (1 − impostos − comissão − negociação). Vale mais que a margem em %. */
  margemValor?: number | null;
  extras?: CustoExtra[];
  justificativa?: string;
  /** Só na mobilização. */
  fretes?: Fretes;
  /** Só na mobilização: dias de integração de segurança (null = do questionário). */
  diasIntegracao?: number | null;
  /** Só em itens de limpeza de sedimentos. */
  sedimento?: SedimentoAjuste;
  /** Itens de limpeza: montagem de andaime (R$ por obra, informado pelo Comercial). */
  andaime?: number | null;
  /** Linhas de custo editadas, pela chave da linha ("grupo|descrição"). */
  custos?: Record<string, AjusteLinha>;
  /** Preço de venda digitado (a margem passa a ser a que resulta dele). */
  preco?: number | null;
  /** Texto do item no documento do cliente. */
  titulo?: string;
  descricao?: string;
  /** Item incluído à mão pelo Comercial (id "manual:…"). */
  manual?: ItemManual;
}
export type Ajustes = Record<string, AjusteItem>;
export interface AjusteLinha { qtd?: number | null; unitario?: number | null }
export interface ItemManual { titulo: string; dias: number; fase?: 1 | 2 }
export const PREFIXO_MANUAL = "manual:";
export const LIMITE_MANUAIS = 30;

export interface EntradaCalculo {
  parametros: Parametros;
  questionarios: QuestionarioCalculo[];
  distanciaKm: number | null;
  margemPct: number;
  ajustes?: Ajustes;
}

export type GrupoCusto = "equipe" | "estadia" | "transporte" | "equipamentos" | "consumo" | "outros";
export const ROTULO_GRUPO: Record<GrupoCusto, string> = {
  equipe: "Equipe", estadia: "Estadia", transporte: "Transporte", equipamentos: "Equipamentos", consumo: "Consumo", outros: "Outros",
};
export interface LinhaCusto {
  grupo: GrupoCusto; descricao: string; qtd: number; unidade: string; unitario: number; total: number;
  /** Linhas calculadas (não os custos extras): chave para editar. */
  chave?: string;
  /** Linha editada pelo Comercial: os valores calculados. */
  calculada?: { qtd: number; unitario: number };
}

export interface ItemCalculado {
  id: string;
  tipo: "mobilizacao" | "integracao" | "servico";
  questionarioId?: string;
  servico?: string;
  titulo: string;
  equipamento?: string;
  diasCalculados: number;
  /** Dias usados no custo quando diferem do prazo (limpeza: sem arredondar, como na planilha). */
  diasCusto?: number;
  /** Margem em R$ informada pelo Comercial. */
  margemValor?: number;
  dias: number;
  memoria: string[];
  avisos: string[];
  estimado: boolean;
  opcional: boolean;
  paralelo: boolean;
  removido: boolean;
  robo: boolean;
  /** O robô faz sentido neste serviço (mostra a opção na tela). */
  usaRobo: boolean;
  equipe: Equipe;
  /** Equipe antes do ajuste (para a tela saber quando voltou ao padrão). */
  equipeCalculada: Equipe;
  custos: LinhaCusto[];
  custo: number;
  margemPct: number;
  preco: number;
  ajustado: boolean;
  nota?: string;
  /** Itens de limpeza de sedimentos. */
  sedimento?: SedimentoCalculado;
  /** Mobilização: dias de viagem e de integração (o item soma os dois). */
  viagem?: { diasCalculados: number; dias: number };
  integracao?: { diasCalculados: number; dias: number; estimada: boolean };
  /** Com uma mobilização por fase: 1 = inspeção, 2 = limpeza. */
  fase?: 1 | 2;
  /** Título calculado (quando o Comercial trocou o texto do item). */
  tituloCalculado?: string;
  /** Descrição do item no documento do cliente. */
  descricao?: string;
  /** Preço digitado pelo Comercial (margem resultante). */
  precoInformado?: boolean;
  /** Preço com a margem da proposta (para comparar com o digitado). */
  precoCalculado?: number;
  /** Item incluído à mão. */
  manual?: boolean;
}

/** Dias da proposta (itens principais): operação (serviços, no total e por
 *  fase), viagem de mobilização e desmobilização e integração de segurança.
 *  Operação + mobilização + integração = prazo. */
export interface ResumoDias {
  operacao: number; operacaoComOpcionais: number;
  /** Fase 1 (inspeção) e Fase 2 (limpeza); vazio quando a proposta não tem fases.
   *  `dias` = itens principais; `comOpcionais` inclui os opcionais. */
  fases: { fase: 1 | 2; dias: number; comOpcionais: number }[];
  mobilizacao: number; mobilizacaoComOpcionais: number;
  /** Uma linha por mobilização (com a fase, quando há uma por fase). */
  mobilizacoes: { fase?: 1 | 2; dias: number; opcional: boolean }[];
  integracao: number;
}

export interface Totais {
  custo: number; preco: number; impostos: number; comissao: number; negociacao: number; margem: number; margemPct: number;
  custoComOpcionais: number; precoComOpcionais: number;
  prazoDias: number; prazoComOpcionais: number;
  /** Dias do prazo abertos para a apresentação ao cliente. */
  dias: ResumoDias;
  /** Margem total abaixo do mínimo, ou algum opcional abaixo do mínimo
   *  (se o cliente aceitar o opcional, ele entra no valor aceito). */
  abaixoMinimo: boolean; margemMinima: number;
  /** Algum item opcional com margem abaixo do mínimo. */
  opcionalAbaixoMinimo?: boolean;
}
export interface ResultadoCalculo {
  itens: ItemCalculado[]; totais: Totais; avisos: string[]; estimado: boolean;
  /** Rótulos dos fretes ainda não informados (bloqueiam aprovação e envio). */
  fretesPendentes: string[];
  /** A proposta tem Fase 1 (inspeção) e Fase 2 (limpeza) de torre/tanque de água. */
  podePorFase: boolean;
  /** Uma mobilização por fase (itens "mobilizacao" e "mobilizacao_f2"). */
  porFase: boolean;
}

// ── Utilidades ────────────────────────────────────────────────────────────────

const r2 = (n: number) => Math.round(n * 100) / 100;
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
const fmt = (n: number, casas = 2) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const linhasDe = (r: Respostas): Record<string, string>[] =>
  (Array.isArray(r.equipamentos) ? r.equipamentos : []).filter((l): l is Record<string, string> => !!l && typeof l === "object" && !Array.isArray(l));
const num = (v: unknown) => numeroDe(typeof v === "string" ? v : undefined);
const equipeVazia = (): Equipe => ({ eng_senior: 0, engenheiro: 0, tecnico: 0, auxiliar: 0, tecnico_vdt: 0 });
export const pessoas = (e: Equipe) => FUNCOES.reduce((s, f) => s + (e[f] || 0), 0);

const DIARIA: Record<Funcao, string> = {
  eng_senior: "diaria_engenheiro_senior", engenheiro: "diaria_engenheiro", tecnico: "diaria_tecnico",
  auxiliar: "diaria_auxiliar", tecnico_vdt: "diaria_tecnico_vdt",
};
const DIARIA_MOB: Record<Funcao, string> = {
  eng_senior: "diaria_mob_engenheiro_senior", engenheiro: "diaria_mob_engenheiro", tecnico: "diaria_mob_tecnico",
  auxiliar: "diaria_mob_auxiliar", tecnico_vdt: "diaria_mob_tecnico",
};

type TipoEquipe = "inspecao" | "limpeza" | "pig";
function equipePadrao(p: Parametros, t: TipoEquipe): Equipe {
  const e = equipeVazia();
  for (const f of FUNCOES) e[f] = Math.max(0, Math.round(p[`equipe_${t}_${f}`] ?? 0));
  return e;
}

/** Divisor do preço: 1 − (impostos + comissão + negociação + margem). */
export function divisorPreco(p: Parametros, margemPct: number) {
  return 1 - ((p.pct_impostos ?? 0) + (p.pct_comissao ?? 0) + (p.pct_negociacao ?? 0) + margemPct) / 100;
}

/** Horas de trabalho por dia: o horário do cliente, limitado ao padrão
 *  (horário longo não aumenta o rendimento da bomba; curto diminui). */
export function horasPorDia(p: Parametros, r: Respostas): { horas: number; texto: string } {
  const padrao = p.horas_dia || 6;
  const ini = horaDe(r.seg_hora_inicio), fim = horaDe(r.seg_hora_fim);
  if (ini != null && fim != null && fim > ini && ini >= 0 && fim <= 24) {
    const janela = fim - ini;
    return janela < padrao
      ? { horas: janela, texto: `${fmt(janela)} h/dia (horário do cliente: ${fmt(ini)} às ${fmt(fim)} h)` }
      : { horas: padrao, texto: `${fmt(padrao)} h/dia (padrão; o cliente permite ${fmt(ini)} às ${fmt(fim)} h)` };
  }
  return { horas: padrao, texto: `${fmt(padrao)} h/dia (padrão: horário não informado)` };
}

// ── Itens de serviço gerados pelos questionários ─────────────────────────────

interface Base {
  id: string; questionarioId: string; servico: string; titulo: string; equipamento: string;
  dias: number; memoria: string[]; avisos: string[]; estimado: boolean;
  /** Dias sem arredondar, usados no custo (limpeza de sedimentos); o prazo usa `dias`. */
  diasCusto?: number;
  equipeTipo: TipoEquipe; vdt?: boolean; usaRobo: boolean; roboPadrao: boolean; opcional?: boolean; nota?: string;
  /** Custos que dependem só deste item. */
  consumo?: LinhaCusto[];
  fixos?: ("costado" | "separacao")[];
  sedimento?: SedimentoCalculado;
  manual?: boolean;
}

const ROTULO_SERV: Record<string, string> = {
  inspecao_visual: "inspeção visual", batimetria: "batimetria", inspecao_costado: "inspeção pontual de costado",
};

/** Chave estável de cada linha da tabela: a identificação (TAG) do
 *  equipamento, para o ajuste continuar no mesmo equipamento se a revisão
 *  tirar ou reordenar linhas. Sem TAG ou com TAG repetida: a posição. */
export function chavesDasLinhas(linhas: Record<string, string>[]): string[] {
  const norm = linhas.map((l) => (l.tag || "").trim().toLowerCase().replace(/\s+/g, " "));
  return norm.map((t, i) => (t && norm.indexOf(t) === norm.lastIndexOf(t) ? `tag=${t}` : `#${i}`));
}

function tagDe(l: Record<string, string>, item: string, i: number) { return l.tag?.trim() || `${item} ${i + 1}`; }

/** Dias de limpeza de sedimentos (seção 4.2) e insumos de separação (4.3). */
const valido = (v: number | null | undefined, min = 0): v is number => typeof v === "number" && Number.isFinite(v) && v > min - 1e-9;

function limpezaSedimentos(
  p: Parametros, r: Respostas, areaQ: number | null, areaTextoQ: string, sedQ: number | null, montagem: number, montagemTexto: string,
  aj?: SedimentoAjuste,
): { dias: number; diasCusto: number; memoria: string[]; avisos: string[]; estimado: boolean; consumo: LinhaCusto[]; separacao: boolean; sedimento: SedimentoCalculado } {
  const memoria: string[] = [], avisos: string[] = [];
  let estimado = false;
  const margemPadrao = p.pct_seguranca_dias ?? 15;
  const { horas, texto: horasTexto } = horasPorDia(p, r);
  const vazaoPadrao = p.vazao_bomba || 1.5;
  // O que o Comercial informou vale mais que o questionário e a tabela.
  const inf = { area: valido(aj?.area) && aj!.area! > 0, alturaCm: valido(aj?.alturaCm), vazao: valido(aj?.vazao) && aj!.vazao! > 0, margem: valido(aj?.margem) };
  const margem = inf.margem ? aj!.margem! : margemPadrao;
  const seg = margem / 100;
  const area = inf.area ? aj!.area! : areaQ;
  const sedCm = inf.alturaCm ? aj!.alturaCm! : sedQ;
  const vazao = inf.vazao ? aj!.vazao! : vazaoPadrao;
  const areaTexto = inf.area ? `Área a limpar = ${fmt(area!)} m² (informada pelo Comercial; questionário: ${areaQ != null ? `${fmt(areaQ)} m²` : "em branco"})` : areaTextoQ;
  if (area == null) { avisos.push("Medidas em branco: dias de bombeamento não calculados (informe a área a limpar)."); estimado = true; }
  if (sedCm == null) { avisos.push("Altura de sedimentos em branco: considerado 0 (informe a altura)."); estimado = true; }
  const vol = (area ?? 0) * ((sedCm ?? 0) / 100);
  const rend = vazao * horas;
  // Prazo: dias inteiros (arredondados para cima). Custo: dias sem arredondar, como na planilha.
  const bombExato = vol > 0 ? (vol / rend) * (1 + seg) : 0;
  const bomb = Math.ceil(bombExato);
  memoria.push(areaTexto);
  memoria.push(`Volume = ${fmt(area ?? 0)} m² × ${fmt((sedCm ?? 0) / 100, 4)} m = ${fmt(vol)} m³${inf.alturaCm ? ` (altura de ${fmt(sedCm!)} cm informada pelo Comercial; questionário: ${sedQ != null ? `${fmt(sedQ)} cm` : "em branco"})` : ""}`);
  memoria.push(`Rendimento = ${fmt(vazao)} m³/h${inf.vazao ? " (vazão informada pelo Comercial)" : ""} × ${horasTexto} = ${fmt(rend)} m³/dia`);
  memoria.push(`Bombeamento = ⌈ ${fmt(vol)} ÷ ${fmt(rend)} × ${fmt(1 + seg)} ⌉ = ${bomb} dia(s)${inf.margem ? ` (margem de dias de ${fmt(margem)}% informada pelo Comercial; tabela de preços: ${fmt(margemPadrao)}%)` : ` (margem de dias de ${fmt(margem)}%)`}`);
  memoria.push(`${montagemTexto}: ${montagem} dia(s)`);
  const consumo: LinhaCusto[] = [];
  const separacao = r.descarte === "separacao";
  if (separacao && vol > 0) {
    const sob = 1 + (p.pct_sobretaxa_insumos ?? 30) / 100;
    const util = p.cage_bag_util || 0.5;
    const bags = r6(vol / util);
    const litros = r6(bombExato * horas * (p.floculante_l_h ?? 0));
    const kg = r6(bombExato * horas * (p.polimero_kg_h ?? 0));
    consumo.push({ grupo: "consumo", descricao: `Cage bag (${fmt(vol)} ÷ ${fmt(util)}, +${fmt((sob - 1) * 100)}%)`, qtd: bags, unidade: "un.", unitario: r2((p.custo_cage_bag ?? 0) * sob), total: 0 });
    consumo.push({ grupo: "consumo", descricao: `Floculante (${fmt(bombExato)} d × ${fmt(horas)} h × ${fmt(p.floculante_l_h ?? 0)} L/h, +${fmt((sob - 1) * 100)}%)`, qtd: litros, unidade: "L", unitario: r2((p.custo_floculante ?? 0) * sob), total: 0 });
    consumo.push({ grupo: "consumo", descricao: `Polímero (${fmt(bombExato)} d × ${fmt(horas)} h × ${fmt(p.polimero_kg_h ?? 0, 4)} kg/h, +${fmt((sob - 1) * 100)}%)`, qtd: kg, unidade: "kg", unitario: r2((p.custo_polimero ?? 0) * sob), total: 0 });
    memoria.push(`Descarte com separação: ${fmt(bags)} cage bag(s), ${fmt(litros)} L de floculante, ${fmt(kg, 3)} kg de polímero`);
  }
  const sedimento: SedimentoCalculado = {
    area, alturaCm: sedCm, volume: r2(vol), vazao, horas, diasBombeamento: bomb, informado: inf,
    margem, margemPadrao, diasSemMargem: vol > 0 ? r2(vol / rend) : 0,
    areaQuestionario: areaQ, alturaQuestionario: sedQ, vazaoPadrao,
  };
  const diasCusto = r6(bombExato + montagem);
  if (diasCusto !== bomb + montagem) memoria.push(`Custo calculado com ${fmt(diasCusto)} dia(s), sem arredondar (como na planilha); o prazo usa ${bomb + montagem} dia(s)`);
  return { dias: bomb + montagem, diasCusto, memoria, avisos, estimado, consumo, separacao, sedimento };
}

function areaFundo(l: Record<string, string>): { area: number | null; texto: string } {
  if (l.formato === "retangular") {
    const c = num(l.comprimento), w = num(l.largura);
    if (c == null || w == null) return { area: null, texto: "Área do fundo: comprimento ou largura em branco" };
    return { area: c * w, texto: `Área do fundo = ${fmt(c)} × ${fmt(w)} = ${fmt(c * w)} m²` };
  }
  const d = num(l.diametro);
  if (d == null) return { area: null, texto: "Área do fundo: diâmetro em branco" };
  const a = Math.PI * (d / 2) ** 2;
  return { area: a, texto: `Área do fundo = π × (${fmt(d)}/2)² = ${fmt(a)} m²` };
}

function itensDoQuestionario(p: Parametros, q: QuestionarioCalculo, aj: Ajustes = {}): { itens: Base[]; avisos: string[] } {
  const r = q.respostas || {};
  const linhas = linhasDe(r);
  const avisos: string[] = [];
  const itens: Base[] = [];
  const seg = (p.pct_seguranca_dias ?? 15) / 100;
  const chaves = chavesDasLinhas(linhas);
  const id = (serv: string, i: number) => `${q.id}:${serv}:${chaves[i]}`;
  const base = (serv: string, i: number, l: Record<string, string>, item: string, titulo: string): Pick<Base, "id" | "questionarioId" | "servico" | "titulo" | "equipamento"> =>
    ({ id: id(serv, i), questionarioId: q.id, servico: serv, titulo, equipamento: tagDe(l, item, i) });
  if (!linhas.length) avisos.push("Questionário sem equipamentos na tabela: nenhum item gerado.");

  switch (q.tipo) {
    case "agua": {
      const s = lista(r.servicos);
      if (!s.length) avisos.push("Tanques de água: nenhum serviço marcado.");
      linhas.forEach((l, i) => {
        const insp = ["inspecao_visual", "batimetria", "inspecao_costado"].filter((x) => s.includes(x));
        if (insp.length) {
          const bat = s.includes("batimetria");
          const dias = bat ? p.dias_visual_batimetria_tanque : p.dias_visual_tanque;
          const t = insp.map((x) => ROTULO_SERV[x]).join(" + ");
          itens.push({
            ...base("inspecao", i, l, "tanque", t.charAt(0).toUpperCase() + t.slice(1)),
            dias: dias ?? 1, memoria: [`${bat ? "Visual + batimetria de tanque" : "Inspeção visual de tanque"}: ${fmt(dias ?? 1)} dia(s) por tanque (parâmetro)`],
            avisos: s.includes("inspecao_costado") ? ["Inspeção pontual de costado sem dias padrão: confira os dias."] : [],
            estimado: false, equipeTipo: "inspecao", usaRobo: true, roboPadrao: false,
          });
        }
        if (s.includes("limpeza")) {
          const a = areaFundo(l);
          const lp = limpezaSedimentos(p, r, a.area, a.texto, num(l.sedimentos), p.dias_montagem_tanque ?? 4, "Montagem/desmontagem no tanque", aj[id("limpeza", i)]?.sedimento);
          itens.push({
            ...base("limpeza", i, l, "tanque", "Limpeza de sedimentos"),
            dias: lp.dias, diasCusto: lp.diasCusto, memoria: lp.memoria, avisos: lp.avisos, estimado: lp.estimado, equipeTipo: "limpeza",
            usaRobo: true, roboPadrao: false, consumo: lp.consumo, fixos: lp.separacao ? ["separacao"] : [], sedimento: lp.sedimento,
          });
        }
        if (s.includes("ut_fundo")) {
          itens.push({
            ...base("ut_fundo", i, l, "tanque", "Inspeção ultrassônica da chapa do fundo"),
            dias: p.dias_visual_ut_tanque ?? 1, memoria: [`UT de fundo: ${fmt(p.dias_visual_ut_tanque ?? 1)} dia(s) por tanque (parâmetro)`],
            avisos: [], estimado: false, equipeTipo: "inspecao", usaRobo: true, roboPadrao: false,
          });
        }
      });
      break;
    }
    case "produto": {
      const s = lista(r.servicos);
      if (!s.length) avisos.push("Tanques de produto: nenhum serviço marcado.");
      linhas.forEach((l, i) => {
        const vis = s.includes("inspecao_visual"), ut = s.includes("ut_fundo");
        if (vis || ut) {
          const dias = ut ? p.dias_visual_ut_tanque : p.dias_visual_tanque;
          itens.push({
            ...base("inspecao", i, l, "tanque", vis && ut ? "Inspeção visual + UT de fundo (API 653/NR-13)" : vis ? "Inspeção visual (API 653/NR-13)" : "Inspeção ultrassônica de fundo (API 653/NR-13)"),
            dias: dias ?? 1, memoria: [`${ut ? "Inspeção visual + UT de fundo" : "Inspeção visual de tanque"}: ${fmt(dias ?? 1)} dia(s) por tanque (parâmetro)`],
            avisos: [], estimado: false, equipeTipo: "inspecao", usaRobo: false, roboPadrao: false,
          });
        }
        if (s.includes("limpeza_costado")) itens.push(costado(p, r, q.id, l, i, "limpeza_costado", chaves[i]));
      });
      break;
    }
    case "costado":
      linhas.forEach((l, i) => itens.push(costado(p, r, q.id, l, i, "limpeza_costado", chaves[i])));
      break;
    case "torre": {
      const s = lista(r.servicos);
      if (!s.length) avisos.push("Torre: nenhuma fase marcada.");
      linhas.forEach((l, i) => {
        if (s.includes("visual_batimetria")) {
          itens.push({
            ...base("visual_batimetria", i, l, "torre", "Fase 1: inspeção visual e batimetria"),
            dias: p.dias_visual_batimetria_torre ?? 4, memoria: [`Visual + batimetria de torre: ${fmt(p.dias_visual_batimetria_torre ?? 4)} dia(s) por torre (parâmetro)`],
            avisos: [], estimado: false, equipeTipo: "inspecao", usaRobo: true, roboPadrao: false,
          });
        }
        if (s.includes("limpeza")) {
          // Comprimento e largura são da bacia inteira da torre (não de uma célula).
          const c = num(l.comprimento), w = num(l.largura);
          const area = c != null && w != null ? c * w : null;
          const texto = area != null ? `Área do fundo = ${fmt(c!)} × ${fmt(w!)} = ${fmt(area)} m²` : "Área do fundo: medidas da bacia em branco";
          const lp = limpezaSedimentos(p, r, area, texto, num(l.sedimentos), p.dias_montagem_torre ?? 2, "Montagem/desmontagem na torre", aj[id("limpeza", i)]?.sedimento);
          const depende = s.includes("visual_batimetria");
          itens.push({
            ...base("limpeza", i, l, "torre", "Fase 2: limpeza e separação dos resíduos"),
            dias: lp.dias, diasCusto: lp.diasCusto, memoria: lp.memoria, avisos: lp.avisos, estimado: lp.estimado, equipeTipo: "limpeza",
            usaRobo: true, roboPadrao: false, consumo: lp.consumo, fixos: lp.separacao ? ["separacao"] : [], sedimento: lp.sedimento,
            opcional: depende, nota: depende ? "Valor revisado após a batimetria." : undefined,
          });
        }
      });
      break;
    }
    case "dutos": {
      const prop = lista(r.proposito);
      const mpd = p.metros_dia_inspecao_duto || 75;
      linhas.forEach((l, i) => {
        const comp = num(l.comprimento);
        const dias = comp != null ? Math.max(1, Math.ceil((comp / mpd) * (1 + seg))) : 1;
        const finalidade = prop.length ? ` (${prop.map((x) => ({ trinca: "trinca", obstrucao: "obstrução", vazamento: "vazamento", limpeza: "limpeza" } as Record<string, string>)[x] || x).join(", ")})` : "";
        itens.push({
          ...base("inspecao_duto", i, l, "trecho", `Inspeção de duto com robô${finalidade}`),
          dias,
          memoria: comp != null
            ? [`Dias = ⌈ ${fmt(comp)} m ÷ ${fmt(mpd)} m/dia × ${fmt(1 + seg)} ⌉ = ${dias} dia(s)`]
            : ["Comprimento em branco: 1 dia (estimado)"],
          avisos: [
            ...(comp == null ? ["Comprimento do trecho em branco."] : []),
            ...(prop.includes("limpeza") ? ["Limpeza de duto sem regra de dias: confira os dias."] : []),
          ],
          estimado: comp == null, equipeTipo: "inspecao", usaRobo: true, roboPadrao: true,
        });
      });
      break;
    }
    case "pig": {
      const limp = lista(r.proposito_limpeza).length > 0;
      let insp = lista(r.proposito_inspecao).length > 0;
      const semProposito = !limp && !insp;
      if (semProposito) { insp = true; avisos.push("Pig: nenhum propósito marcado; considerada a inspeção."); }
      linhas.forEach((l, i) => {
        if (limp) itens.push({
          ...base("pig_limpeza", i, l, "trecho", "Limpeza com pig"), dias: p.dias_pig_limpeza ?? 2,
          memoria: [`Limpeza com pig: ${fmt(p.dias_pig_limpeza ?? 2)} dia(s) por trecho (parâmetro)`], avisos: [], estimado: false,
          equipeTipo: "pig", usaRobo: false, roboPadrao: false,
        });
        if (insp) {
          itens.push({
            ...base("pig_dummy", i, l, "trecho", "Passagem de pig dummy (calibração)"), dias: p.dias_pig_dummy ?? 1,
            memoria: [`Pig dummy: ${fmt(p.dias_pig_dummy ?? 1)} dia(s) por trecho (parâmetro)`], avisos: [], estimado: semProposito,
            equipeTipo: "pig", usaRobo: false, roboPadrao: false,
          });
          itens.push({
            ...base("pig_inspecao", i, l, "trecho", "Inspeção com pig instrumentado (VDT)"), dias: p.dias_pig_inspecao ?? 1,
            memoria: [`Inspeção VDT: ${fmt(p.dias_pig_inspecao ?? 1)} dia(s) por trecho (parâmetro)`], avisos: [], estimado: semProposito,
            equipeTipo: "pig", vdt: true, usaRobo: false, roboPadrao: false,
          });
        }
      });
      break;
    }
    case "raspador":
      avisos.push("Raspador de lodo é venda de equipamento: fora do cálculo de serviço (seção 4.5).");
      return { itens: [], avisos };
  }
  return { itens, avisos };
}

/** Limpeza de costado com robô (seção 4.1). */
function costado(p: Parametros, r: Respostas, qid: string, l: Record<string, string>, i: number, serv: string, chave: string): Base {
  const faces = lista(r.faces);
  const avisos: string[] = [];
  let estimado = false;
  const usar = faces.length ? faces : ["costado"];
  if (!faces.length) { avisos.push("Faces a limpar em branco: considerado só o costado."); estimado = true; }
  const d = num(l.diametro), h = num(l.altura);
  const memoria: string[] = [];
  let area = 0;
  if (d == null) { avisos.push("Diâmetro em branco."); estimado = true; }
  if (usar.includes("teto") && d != null) { const a = Math.PI * (d / 2) ** 2; area += a; memoria.push(`Teto = π × (${fmt(d)}/2)² = ${fmt(a)} m²`); }
  if (usar.includes("costado")) {
    if (h == null) { avisos.push("Altura em branco."); estimado = true; }
    if (d != null && h != null) { const a = Math.PI * d * h; area += a; memoria.push(`Costado = π × ${fmt(d)} × ${fmt(h)} = ${fmt(a)} m²`); }
  }
  const prod = p.produtividade_costado || 400;
  const seg = (p.pct_seguranca_dias ?? 15) / 100;
  const prep = p.dias_preparo_costado ?? 2;
  const lav = area > 0 ? Math.ceil((area / prod) * (1 + seg)) : 0;
  memoria.push(`Limpeza = ⌈ ${fmt(area)} m² ÷ ${fmt(prod)} m²/dia × ${fmt(1 + seg)} ⌉ = ${lav} dia(s)`);
  memoria.push(`Preparação: ${fmt(prep)} dia(s)`);
  const lado = lista(r.lado);
  return {
    id: `${qid}:${serv}:${chave}`, questionarioId: qid, servico: serv,
    titulo: `Limpeza de ${usar.map((x) => (x === "teto" ? "teto" : "costado")).join(" e ")}${lado.length ? ` (${lado.join(" e ")})` : ""} com robô`,
    equipamento: tagDe(l, "tanque", i), dias: lav + prep, memoria, avisos, estimado,
    equipeTipo: "limpeza", usaRobo: true, roboPadrao: true, fixos: ["costado"],
  };
}

// ── Custos e preço ────────────────────────────────────────────────────────────

function linha(grupo: GrupoCusto, descricao: string, qtd: number, unidade: string, unitario: number): LinhaCusto {
  return { grupo, descricao, qtd, unidade, unitario, total: r2(qtd * unitario) };
}

function custosEquipe(p: Parametros, e: Equipe, dias: number, mob = false): LinhaCusto[] {
  return FUNCOES.filter((f) => e[f] > 0).map((f) =>
    linha("equipe", `${ROTULO_FUNCAO[f]}${mob ? " (dia de viagem)" : ""} × ${e[f]}`, e[f] * dias, "dia",
      // Proposta calculada antes da diária de viagem do sênior: usa a do engenheiro.
      p[(mob ? DIARIA_MOB : DIARIA)[f]] ?? (mob && f === "eng_senior" ? p.diaria_mob_engenheiro : undefined) ?? 0));
}
const veiculos = (n: number) => Math.max(1, Math.ceil(n / 4));

function custosCampo(p: Parametros, e: Equipe, dias: number): LinhaCusto[] {
  const n = pessoas(e);
  if (!dias || !n) return [];
  const v = veiculos(n);
  return [
    ...custosEquipe(p, e, dias),
    linha("estadia", `Hotel (${n} pessoa(s))`, n * dias, "diária", p.custo_hotel ?? 0),
    linha("estadia", `Refeições (${n} pessoa(s))`, n * dias, "dia", p.custo_refeicao ?? 0),
    linha("estadia", `Comunicação (${n} pessoa(s))`, n * dias, "dia", p.custo_comunicacao ?? 0),
    linha("transporte", `Veículo (${v})`, v * dias, "dia", p.custo_veiculo ?? 0),
    linha("transporte", "Combustível na obra", v * dias, "dia", p.custo_combustivel_obra ?? 0),
  ];
}

function precificar(p: Parametros, custos: LinhaCusto[], margemPct: number) {
  const custo = r2(custos.reduce((s, c) => s + c.total, 0));
  const div = divisorPreco(p, margemPct);
  return { custo, preco: div > 0 ? r2(custo / div) : 0 };
}

/** Fecha o custo e o preço de um item: aplica as linhas editadas pelo
 *  Comercial, soma os custos extras e calcula o preço pela margem — ou, com o
 *  preço digitado, a margem que resulta dele. */
function fecharItem(p: Parametros, calculadas: LinhaCusto[], a: AjusteItem, extras: CustoExtra[], margemPadrao: number) {
  const usadas = new Map<string, number>();
  let editadas = 0;
  const custos: LinhaCusto[] = calculadas.map((c) => {
    const base = `${c.grupo}|${c.descricao}`;
    const n = (usadas.get(base) || 0) + 1;
    usadas.set(base, n);
    const chave = n > 1 ? `${base}#${n}` : base;
    const e = a.custos?.[chave];
    const qtd = e?.qtd != null && Number.isFinite(e.qtd) ? Math.max(0, e.qtd) : c.qtd;
    const unitario = e?.unitario != null && Number.isFinite(e.unitario) ? Math.max(0, e.unitario) : c.unitario;
    if (qtd === c.qtd && unitario === c.unitario) return { ...c, chave };
    editadas++;
    return { ...c, chave, qtd, unitario, total: r2(qtd * unitario), calculada: { qtd: c.qtd, unitario: c.unitario } };
  });
  for (const e of extras) custos.push(linha("outros", e.descricao, 1, "un.", e.valor));
  const margemCalc = a.margem != null && Number.isFinite(a.margem) ? a.margem : margemPadrao;
  const calc = precificar(p, custos, margemCalc);
  const digitado = a.preco != null && Number.isFinite(a.preco) && a.preco > 0 ? r2(a.preco) : null;
  const mv = digitado == null && a.margemValor != null && Number.isFinite(a.margemValor) && a.margemValor >= 0 ? r2(a.margemValor) : null;
  if (mv != null) {
    // Como na planilha: preço = (custo + margem em R$) ÷ (1 − impostos − comissão − negociação).
    const div0 = divisorPreco(p, 0);
    const preco = div0 > 0 ? r2((calc.custo + mv) / div0) : 0;
    const margemPct = preco > 0 ? (div0 - calc.custo / preco) * 100 : 0;
    return { custos, custo: calc.custo, preco, margemPct, editadas, precoInformado: false, precoCalculado: calc.preco, margemValor: mv };
  }
  if (digitado == null) return { custos, custo: calc.custo, preco: calc.preco, margemPct: margemCalc, editadas, precoInformado: false, precoCalculado: calc.preco };
  // preço = custo / (1 − (impostos + comissão + negociação + margem)/100)
  // Sem arredondar: a planilha refaz custo / divisor e precisa chegar no preço digitado.
  const margemPct = (divisorPreco(p, 0) - calc.custo / digitado) * 100;
  return { custos, custo: calc.custo, preco: digitado, margemPct, editadas, precoInformado: true, precoCalculado: calc.preco };
}

/** Itens incluídos à mão (ajustes "manual:…"), na ordem em que foram criados. */
function itensManuais(aj: Ajustes): Base[] {
  const out: Base[] = [];
  for (const [id, a] of Object.entries(aj)) {
    const m = a?.manual;
    if (!id.startsWith(PREFIXO_MANUAL) || !m || typeof m.titulo !== "string" || !m.titulo.trim()) continue;
    const dias = typeof m.dias === "number" && Number.isFinite(m.dias) ? Math.max(0, m.dias) : 0;
    out.push({
      id, questionarioId: "", servico: "manual", titulo: m.titulo.trim(), equipamento: "", dias,
      memoria: ["Item incluído pelo Comercial", `${fmt(dias)} dia(s) informado(s)`], avisos: [], estimado: false,
      equipeTipo: "inspecao", usaRobo: false, roboPadrao: false, manual: true,
    });
  }
  return out;
}

/** Faixa de mobilização pela distância (seção 3). */
export function faixaMobilizacao(p: Parametros, km: number | null): { dias: number; aereo: boolean; texto: string; estimado: boolean } {
  const curta = p.mob_km_curta ?? 300, aereo = p.mob_km_aereo ?? 600;
  if (km == null) return { dias: p.mob_dias_media ?? 2, aereo: false, estimado: true, texto: `Distância não informada: faixa rodoviária (${fmt(curta)} a ${fmt(aereo)} km)` };
  if (km <= curta) return { dias: p.mob_dias_curta ?? 1, aereo: false, estimado: false, texto: `${fmt(km)} km: até ${fmt(curta)} km` };
  if (km > aereo) return { dias: p.mob_dias_aereo ?? 2, aereo: true, estimado: false, texto: `${fmt(km)} km: acima de ${fmt(aereo)} km, viagem aérea` };
  return { dias: p.mob_dias_media ?? 2, aereo: false, estimado: false, texto: `${fmt(km)} km: de ${fmt(curta)} a ${fmt(aereo)} km, rodoviária` };
}

function aplicarAjuste(a: AjusteItem | undefined) {
  return {
    dias: a?.dias != null && Number.isFinite(a.dias) ? Math.max(0, a.dias) : null,
    extras: (a?.extras || []).filter((x) => x && x.descricao && Number.isFinite(x.valor)),
  };
}

function memoriaDoFechamento(f: ReturnType<typeof fecharItem>, memoria: string[], a: AjusteItem) {
  const just = a.justificativa ? `: ${a.justificativa}` : "";
  if (f.editadas) memoria.push(`${f.editadas} linha(s) de custo editada(s) pelo Comercial${just}`);
  if (f.margemValor != null) memoria.push(`Margem de ${fmt(f.margemValor)} em R$ informada pelo Comercial: preço = (custo + margem) ÷ ${fmt(f.custo + f.margemValor > 0 ? (f.custo + f.margemValor) / f.preco : 0, 4)}; margem resultante ${fmt(f.margemPct)}%${just}`);
  if (f.precoInformado) memoria.push(`Preço digitado pelo Comercial (calculado: ${fmt(f.precoCalculado)}); margem resultante ${fmt(f.margemPct)}%${just}`);
}

/** Calcula a proposta inteira. */
export function calcularProposta(ent: EntradaCalculo): ResultadoCalculo {
  const p = ent.parametros;
  const aj = ent.ajustes || {};
  const avisos: string[] = [];
  const margemPadrao = ent.margemPct;

  // 1. Itens de serviço com equipe e dias (antes dos custos compartilhados).
  const bases: Base[] = [];
  for (const q of ent.questionarios) {
    const g = itensDoQuestionario(p, q, aj);
    bases.push(...g.itens);
    avisos.push(...g.avisos);
  }
  bases.push(...itensManuais(aj));

  type Prep = { b: Base; a: AjusteItem; equipe: Equipe; equipeCalculada: Equipe; dias: number; ajustado: boolean; opcional: boolean; paralelo: boolean; removido: boolean; robo: boolean };
  const preps: Prep[] = bases.map((b) => {
    const a = aj[b.id] || {};
    // Item manual: a equipe é só a informada pelo Comercial.
    const eq = b.manual ? equipeVazia() : equipePadrao(p, b.equipeTipo);
    if (b.vdt) eq.tecnico_vdt = Math.max(0, Math.round(p.equipe_pig_vdt ?? 2));
    const equipeCalculada = { ...eq };
    let ajEq = false;
    if (a.equipe) for (const f of FUNCOES) {
      const v = a.equipe[f];
      if (v != null && Number.isFinite(v) && Math.round(v) !== eq[f]) { eq[f] = Math.max(0, Math.round(v)); ajEq = true; }
    }
    const { dias } = aplicarAjuste(a);
    return {
      b, a, equipe: eq, equipeCalculada, dias: dias ?? b.dias, ajustado: (dias != null && dias !== b.dias) || ajEq || !!a.extras?.length || !!b.sedimento && !!a.sedimento && Object.values(b.sedimento.informado).some(Boolean),
      opcional: a.opcional ?? !!b.opcional, paralelo: !!a.paralelo, removido: !!a.removido,
      robo: b.usaRobo ? (a.robo ?? b.roboPadrao) : false,
    };
  });
  const ativos = preps.filter((x) => !x.removido);

  // 2. Custos fixos por obra: no primeiro item obrigatório que os usa.
  const alvo = (f: (x: Prep) => boolean) => ativos.find((x) => f(x) && !x.opcional) || ativos.find(f);
  const qPorId = new Map(ent.questionarios.map((q) => [q.id, q]));
  const resp = (x: Prep) => qPorId.get(x.b.questionarioId)?.respostas || {};
  const fixos = new Map<Prep, LinhaCusto[]>();
  const add = (x: Prep | undefined, l: LinhaCusto) => { if (x) fixos.set(x, [...(fixos.get(x) || []), l]); };
  // 3. Mobilizações. Padrão: uma só para a proposta. Torre e tanque de água
  //    com inspeção (Fase 1) e limpeza (Fase 2) podem ter uma mobilização por
  //    fase, cada uma com a equipe, os fretes e os dias de viagem da fase; a
  //    integração fica na Fase 1. A mobilização da fase acompanha a fase:
  //    fase toda opcional = mobilização opcional.
  //    Equipe que viaja: a maior equipe em sequência + as equipes em paralelo,
  //    dos itens obrigatórios do grupo. A equipe a mais de um item opcional
  //    tem a viagem cobrada no próprio item.
  //    Item manual: na fase escolhida (Fase 1 se não escolher).
  const faseDe = (x: Prep): 1 | 2 | null => {
    if (x.b.manual) return x.a.manual?.fase === 2 ? 2 : 1;
    const tipo = qPorId.get(x.b.questionarioId)?.tipo;
    return tipo === "torre" || tipo === "agua" ? (x.b.servico === "limpeza" ? 2 : 1) : null;
  };
  const fasesAtivas = new Set(ativos.filter((x) => !x.b.manual).map(faseDe));
  const podePorFase = fasesAtivas.size > 0 && !fasesAtivas.has(null) && fasesAtivas.has(1) && fasesAtivas.has(2);
  const fretes0 = aj.mobilizacao?.fretes;
  // Padrão: uma mobilização por fase. Proposta em que a mobilização já foi
  // ajustada sem essa escolha gravada (anterior ao padrão) continua com uma só.
  const intocada = !aj.mobilizacao || Object.keys(aj.mobilizacao).every((k) => k === "fretes" && Object.keys(fretes0 || {}).every((c) => c === "porFase"));
  const porFase = podePorFase && (typeof fretes0?.porFase === "boolean" ? fretes0.porFase
    : (typeof fretes0?.mobilizacoes === "number" ? fretes0.mobilizacoes > 1 : intocada));
  const fx = faixaMobilizacao(p, ent.distanciaKm);
  interface Grupo { id: string; fase: 1 | 2 | null; itens: Prep[]; base: Set<Prep>; opcional: boolean; equipe: Equipe; n: number; diasMob: number }
  const grupoDe = (id: string, fase: 1 | 2 | null, itensG: Prep[]): Grupo => {
    const obrig = itensG.filter((y) => !y.opcional);
    // Fase toda opcional (ex.: limpeza revisada após a batimetria): a
    // mobilização dela vai junto, com a equipe da fase.
    const opcional = fase != null && porFase && !obrig.length;
    const base = opcional ? itensG : obrig;
    const equipe = equipeVazia();
    for (const x of base.filter((y) => !y.paralelo)) for (const f of FUNCOES) equipe[f] = Math.max(equipe[f], x.equipe[f]);
    for (const x of base.filter((y) => y.paralelo)) for (const f of FUNCOES) equipe[f] += x.equipe[f];
    return { id, fase, itens: itensG, base: new Set(base), opcional, equipe, n: pessoas(equipe), diasMob: aplicarAjuste(aj[id]).dias ?? fx.dias };
  };
  const grupos: Grupo[] = porFase
    ? [grupoDe("mobilizacao", 1, ativos.filter((x) => faseDe(x) === 1)), grupoDe("mobilizacao_f2", 2, ativos.filter((x) => faseDe(x) === 2))]
    : [grupoDe("mobilizacao", null, ativos)];
  const grupoDoItem = (x: Prep) => grupos.find((g) => g.itens.includes(x)) || grupos[0];

  // Custos fixos por obra (no primeiro item obrigatório que os usa). Com uma
  // mobilização por fase, rádios e banheiro químico entram uma vez por fase.
  // Relatório: um da inspeção e um da limpeza, cada um com o seu valor.
  const ehLimpeza = (x: Prep) => /limpeza/.test(x.b.servico);
  for (const g of grupos) {
    const daFase = (f: (x: Prep) => boolean) => g.itens.find((x) => f(x) && !x.opcional) || g.itens.find(f);
    add(daFase(() => true), linha("equipamentos", "Rádios (por obra)", 1, "obra", p.custo_radios ?? 0));
    add(daFase((x) => resp(x).seg_banheiro === "nao"), linha("equipamentos", "Banheiro químico (sem banheiro no local)", 1, "obra", p.custo_banheiro ?? 0));
  }
  add(alvo((x) => !x.b.manual && !ehLimpeza(x)), linha("outros", "Relatório da inspeção impresso + mídia (por obra)", 1, "obra", p.custo_relatorio_inspecao ?? p.custo_relatorio ?? 0));
  add(alvo((x) => ehLimpeza(x)), linha("outros", "Relatório da limpeza impresso + mídia (por obra)", 1, "obra", p.custo_relatorio ?? 0));
  add(alvo((x) => !!x.b.fixos?.includes("separacao")), linha("equipamentos", "Bacia de contenção (separação)", 1, "obra", p.custo_bacia ?? 0));
  const cost = alvo((x) => !!x.b.fixos?.includes("costado"));
  add(cost, linha("equipamentos", "Bomba de alta pressão (por obra)", 1, "obra", p.custo_bomba_alta_pressao ?? 0));
  add(cost, linha("consumo", "Produtos de limpeza do costado (por obra)", 1, "obra", p.custo_produtos_limpeza ?? 0));
  // Sem energia no local: o gerador vai nos itens de limpeza do questionário
  // (a inspeção usa o mesmo); sem limpeza, em todos os itens.
  const qComLimpeza = new Set(ativos.filter(ehLimpeza).map((x) => x.b.questionarioId));
  const usaGerador = (x: Prep) => resp(x).seg_energia === "nao" && (!qComLimpeza.has(x.b.questionarioId) || ehLimpeza(x));

  // 4. Itens de serviço com custo e preço.
  const servicos: ItemCalculado[] = preps.map((x) => {
    const { b, a, equipe, dias } = x;
    const r = resp(x);
    // Custo com os dias sem arredondar (limpeza), a não ser que o Comercial tenha mudado os dias.
    const diasC = dias === b.dias && b.diasCusto != null ? b.diasCusto : dias;
    const custos: LinhaCusto[] = [...custosCampo(p, equipe, diasC)];
    if (x.robo && diasC) custos.push(linha("equipamentos", "Robô (diária de uso)", diasC, "dia", p.custo_robo ?? 0));
    if (usaGerador(x) && diasC) {
      custos.push(linha("equipamentos", "Gerador (sem energia no local)", diasC, "dia", p.custo_gerador ?? 0));
      custos.push(linha("consumo", `Combustível do gerador (${fmt(p.consumo_gerador ?? 0)} L/dia)`, r6(diasC * (p.consumo_gerador ?? 0)), "L", p.custo_combustivel_gerador ?? 0));
    }
    const g = grupoDoItem(x);
    if (x.opcional && !x.removido && !g.base.has(x)) {
      const extra = equipeVazia();
      for (const f of FUNCOES) extra[f] = x.paralelo ? equipe[f] : Math.max(0, equipe[f] - g.equipe[f]);
      const n = pessoas(extra);
      if (n && g.diasMob) {
        custos.push(...custosEquipe(p, extra, g.diasMob, true));
        custos.push(fx.aereo
          ? linha("transporte", `Aéreo da equipe deste item (${n} pessoa(s))`, n, "pessoa", p.custo_aereo ?? 0)
          : linha("transporte", "Veículo da equipe deste item (viagem)", veiculos(n) * g.diasMob, "dia", (p.custo_veiculo ?? 0) + (p.custo_combustivel_viagem ?? 0)));
      }
    }
    for (const c of b.consumo || []) custos.push({ ...c, total: r2(c.qtd * c.unitario) });
    const andaime = ehLimpeza(x) && a.andaime != null && Number.isFinite(a.andaime) && a.andaime > 0 ? a.andaime : 0;
    if (andaime) custos.push(linha("equipamentos", "Montagem de andaime", 1, "obra", andaime));
    custos.push(...(fixos.get(x) || []));
    const f = fecharItem(p, custos, a, aplicarAjuste(a).extras, margemPadrao);
    const { custo, preco, margemPct } = f;
    const memoria = [...b.memoria, `Total: ${b.dias} dia(s) de serviço`];
    const avisosItem = [...b.avisos];
    if (!f.precoInformado && divisorPreco(p, margemPct) <= 0.05) avisosItem.push("Margem alta demais para os impostos e comissões atuais: preço impossível.");
    if (b.manual && !pessoas(equipe) && !f.custos.length) avisosItem.push("Item manual sem equipe e sem custos: informe a equipe ou os custos extras.");
    if (dias !== b.dias) memoria.push(`Ajustado pelo Comercial para ${fmt(dias)} dia(s)${a.justificativa ? `: ${a.justificativa}` : ""}`);
    memoriaDoFechamento(f, memoria, a);
    return {
      id: b.id, tipo: "servico", questionarioId: b.questionarioId, servico: b.servico, titulo: b.titulo, equipamento: b.equipamento,
      diasCalculados: b.dias, dias, memoria, avisos: avisosItem, estimado: b.estimado, opcional: x.opcional, paralelo: x.paralelo,
      removido: x.removido, robo: x.robo, usaRobo: b.usaRobo, equipe, equipeCalculada: x.equipeCalculada, custos: f.custos, custo, margemPct, preco,
      ajustado: x.ajustado || f.editadas > 0 || f.precoInformado || f.margemValor != null, nota: b.nota, sedimento: b.sedimento,
      precoInformado: f.precoInformado || undefined, precoCalculado: f.precoCalculado, ...(b.manual ? { manual: true } : {}),
      ...(diasC !== dias ? { diasCusto: diasC } : {}), ...(f.margemValor != null ? { margemValor: f.margemValor } : {}),
      ...(porFase ? { fase: faseDe(x) ?? undefined } : {}),
    };
  });

  // Integração de segurança: o maior prazo pedido entre os questionários.
  let dInt = 0, intEstimada = false;
  for (const q of ent.questionarios) {
    if (q.respostas?.seg_integracao !== "sim") continue;
    const n = num(q.respostas.seg_integracao__detalhe) ?? num(String(q.respostas.seg_integracao__detalhe || "").replace(/[^\d,.]/g, ""));
    if (n == null || n <= 0) { intEstimada = true; dInt = Math.max(dInt, 1); } else dInt = Math.max(dInt, Math.ceil(n));
  }

  // 5. Mobilização e desmobilização de cada grupo (a primeira com a integração).
  const fretesPendentes: string[] = [];
  const mobItens: ItemCalculado[] = grupos.filter((g) => g.itens.length).map((g, gi) => {
    const a = aj[g.id] || {};
    const comIntegracao = gi === 0;
    // Propostas salvas antes da integração entrar na mobilização: o ajuste
    // antigo (item "integracao") ainda vale até a proposta ser salva de novo.
    const legado = comIntegracao ? aj.integracao || {} : {};
    const { dias: dAj } = aplicarAjuste(a);
    const extras = [...aplicarAjuste(a).extras, ...aplicarAjuste(legado).extras];
    const dias = g.diasMob, nViagem = g.n;
    const prefixo = g.fase ? `Fase ${g.fase}: ` : "";
    const custos: LinhaCusto[] = [...custosEquipe(p, g.equipe, dias, true)];
    const avisosMob: string[] = [];
    const vAereo = valorFrete(a.fretes, "aereo"), vCaminhao = valorFrete(a.fretes, "caminhao"), vMunck = valorFrete(a.fretes, "munck");
    const vEmpilhadeira = valorFrete(a.fretes, "empilhadeira");
    // Como na planilha (coluna MOB./DESMOB.): nos dias de viagem a equipe tem
    // veículo, hotel, comunicação e refeições; na aérea, translado ida e volta.
    if (nViagem) {
      const v = veiculos(nViagem);
      if (fx.aereo) {
        // Sem o frete aéreo informado, estima pela tabela até o Comercial preencher.
        if (vAereo == null) custos.push(linha("transporte", `Aéreo ida e volta, estimativa (${nViagem} pessoa(s))`, nViagem, "pessoa", p.custo_aereo ?? 0));
        if (vAereo === 0) avisosMob.push("Distância acima do limite aéreo, mas o frete aéreo está R$ 0: confira.");
        custos.push(linha("transporte", "Translado aeroporto (ida e volta)", 2, "trecho", p.custo_translado ?? 0));
        custos.push(linha("transporte", `Veículo no destino (${v})`, v * dias, "dia", p.custo_veiculo ?? 0));
      } else {
        custos.push(linha("transporte", `Veículo (${v})`, v * dias, "dia", p.custo_veiculo ?? 0));
        custos.push(linha("transporte", "Combustível de viagem", v * dias, "dia", p.custo_combustivel_viagem ?? 0));
      }
      custos.push(linha("estadia", `Hotel em viagem (${nViagem} pessoa(s))`, nViagem * dias, "diária", p.custo_hotel ?? 0));
      custos.push(linha("estadia", `Comunicação em viagem (${nViagem} pessoa(s))`, nViagem * dias, "dia", p.custo_comunicacao ?? 0));
      custos.push(linha("estadia", `Refeições em viagem (${nViagem} pessoa(s))`, nViagem * dias, "dia", p.custo_refeicao ?? 0));
    }
    if (vAereo) {
      custos.push(linha("transporte", `Frete aéreo: passagens da equipe, ida e volta (${nViagem} pessoa(s))`, 1, "viagem", vAereo));
      if (!fx.aereo) avisosMob.push("Frete aéreo informado, mas a distância indica viagem rodoviária (o veículo continua no custo): confira.");
    }
    // Integração: só na primeira mobilização, com a equipe dela em campo.
    let diAj: number | null = null, diasI = 0;
    if (comIntegracao) {
      const diAjNovo = a.diasIntegracao != null && Number.isFinite(a.diasIntegracao) ? Math.max(0, a.diasIntegracao) : null;
      diAj = diAjNovo ?? aplicarAjuste(legado).dias;
      diasI = diAj ?? dInt;
      if (intEstimada) avisosMob.push("Duração da integração não informada: considerado 1 dia.");
      for (const c of custosCampo(p, g.equipe, diasI)) custos.push({ ...c, descricao: `Integração: ${c.descricao}` });
    }
    // Transporte dos equipamentos.
    if (vCaminhao) custos.push(linha("transporte", "Frete de caminhão (equipamentos, ida e volta)", 1, "viagem", vCaminhao));
    if (vMunck) custos.push(linha("equipamentos", "Caminhão munck (ida e volta)", 1, "viagem", vMunck));
    if (vEmpilhadeira) custos.push(linha("equipamentos", "Empilhadeira (ida e volta)", 1, "viagem", vEmpilhadeira));
    for (const f of FRETES) if (valorFrete(a.fretes, f.chave) == null) {
      avisosMob.push(`Informe o valor de "${f.rotulo}" (0 se não houver).`);
      fretesPendentes.push(`${prefixo}${f.rotulo}`);
    }
    const f = fecharItem(p, custos, a, extras, margemPadrao);
    const { custo, preco, margemPct } = f;
    const memoria = [fx.texto, `Mobilização e desmobilização: ${fmt(fx.dias)} dia(s) de viagem`, `Equipe que viaja: ${nViagem} pessoa(s)`];
    if (g.fase) memoria.push(`Mobilização da Fase ${g.fase} (${g.fase === 1 ? "inspeção" : "limpeza"}), com a equipe e os fretes da fase${g.opcional ? "; opcional junto com a fase" : ""}`);
    if (comIntegracao) memoria.push(dInt ? `Integração de segurança exigida pelo cliente: ${dInt} dia(s)${intEstimada ? " (duração não informada: 1 dia)" : ""}` : "O cliente não exige integração (informe os dias se for preciso)");
    const just = a.justificativa || legado.justificativa;
    if (dAj != null && dAj !== fx.dias) memoria.push(`Viagem ajustada pelo Comercial para ${fmt(dAj)} dia(s)${just ? `: ${just}` : ""}`);
    if (comIntegracao && diAj != null && diAj !== dInt) memoria.push(`Integração ajustada pelo Comercial para ${fmt(diAj)} dia(s)${just ? `: ${just}` : ""}`);
    memoriaDoFechamento(f, memoria, a);
    const titulo = `${prefixo}${diasI > 0 ? (g.fase ? "mobilização, desmobilização e integração" : "Mobilização, desmobilização e integração") : (g.fase ? "mobilização e desmobilização" : "Mobilização e desmobilização")}`;
    return {
      id: g.id, tipo: "mobilizacao", titulo,
      diasCalculados: fx.dias + (comIntegracao ? dInt : 0), dias: dias + diasI, memoria,
      avisos: [...(fx.estimado ? ["Informe a distância da base até o local."] : []), ...avisosMob], estimado: fx.estimado || (comIntegracao && intEstimada), opcional: g.opcional, paralelo: false,
      removido: false, robo: false, usaRobo: false, equipe: g.equipe, equipeCalculada: g.equipe, custos: f.custos, custo, margemPct, preco,
      precoInformado: f.precoInformado || undefined, precoCalculado: f.precoCalculado, ...(f.margemValor != null ? { margemValor: f.margemValor } : {}),
      ajustado: (dAj != null && dAj !== fx.dias) || (diAj != null && diAj !== dInt) || extras.length > 0 || f.editadas > 0 || f.precoInformado || f.margemValor != null,
      viagem: { diasCalculados: fx.dias, dias },
      ...(comIntegracao ? { integracao: { diasCalculados: dInt, dias: diasI, estimada: intEstimada } } : {}),
      ...(g.fase ? { fase: g.fase } : {}),
    } as ItemCalculado;
  });

  // Ordem: com fases, cada mobilização antes dos serviços da sua fase.
  const ordem = porFase
    ? [1, 2].flatMap((f) => [...mobItens.filter((m) => m.fase === f), ...servicos.filter((s) => s.fase === f)])
    : [...mobItens, ...servicos];
  // Texto do item trocado pelo Comercial (título e descrição no documento).
  const itens = ordem.map((i) => {
    const a = aj[i.id];
    const titulo = !i.manual && typeof a?.titulo === "string" ? a.titulo.trim() : "";
    const descricao = typeof a?.descricao === "string" ? a.descricao.trim() : "";
    if (!titulo && !descricao) return i;
    return { ...i, ...(titulo && titulo !== i.titulo ? { titulo, tituloCalculado: i.titulo } : {}), ...(descricao ? { descricao } : {}) };
  });
  const validos = itens.filter((i) => !i.removido);
  const principais = validos.filter((i) => !i.opcional);
  const soma = (l: ItemCalculado[], k: "custo" | "preco") => r2(l.reduce((s, i) => s + i[k], 0));
  /** Mobilização (com a integração) + o maior entre a sequência e cada item em paralelo. */
  const prazo = (l: ItemCalculado[]) => {
    const fixo = l.filter((i) => i.tipo !== "servico").reduce((s, i) => s + i.dias, 0);
    const serv = l.filter((i) => i.tipo === "servico");
    const seq = serv.filter((i) => !i.paralelo).reduce((s, i) => s + i.dias, 0);
    return fixo + Math.max(seq, ...serv.filter((i) => i.paralelo).map((i) => i.dias));
  };
  // Dias para a apresentação ao cliente: operação = serviços (mesma regra do prazo).
  const operacaoDe = (l: ItemCalculado[]) => prazo(l.filter((i) => i.tipo === "servico"));
  const fasePorId = new Map(ativos.map((x) => [x.b.id, faseDe(x)]));
  const servValidos = validos.filter((i) => i.tipo === "servico");
  const comFases = servValidos.length > 0 && servValidos.every((i) => fasePorId.get(i.id) != null);
  const mobsValidas = validos.filter((i) => i.tipo !== "servico"), mobsPrincipais = mobsValidas.filter((i) => !i.opcional);
  const daFase = (l: ItemCalculado[], fase: 1 | 2) => operacaoDe(l.filter((i) => fasePorId.get(i.id) === fase));
  const viagemDe = (i: ItemCalculado) => i.viagem?.dias ?? Math.max(0, i.dias - (i.integracao?.dias ?? 0));
  const resumoDias: ResumoDias = {
    operacao: operacaoDe(principais), operacaoComOpcionais: operacaoDe(validos),
    fases: comFases ? ([1, 2] as const).map((fase) => ({ fase, dias: daFase(principais, fase), comOpcionais: daFase(validos, fase) })).filter((f) => f.comOpcionais > 0) : [],
    mobilizacao: mobsPrincipais.reduce((s, i) => s + viagemDe(i), 0), mobilizacaoComOpcionais: mobsValidas.reduce((s, i) => s + viagemDe(i), 0),
    mobilizacoes: mobsValidas.map((i) => ({ ...(i.fase ? { fase: i.fase } : {}), dias: viagemDe(i), opcional: i.opcional })),
    integracao: mobsPrincipais.reduce((s, i) => s + (i.integracao?.dias ?? 0), 0),
  };
  const preco = soma(principais, "preco"), custo = soma(principais, "custo");
  const pc = (k: string) => (p[k] ?? 0) / 100;
  const impostos = r2(preco * pc("pct_impostos")), comissao = r2(preco * pc("pct_comissao")), negociacao = r2(preco * pc("pct_negociacao"));
  const margem = r2(preco - custo - impostos - comissao - negociacao);
  const margemPct = preco > 0 ? r2((margem / preco) * 100) : 0;
  const margemMinima = p.pct_margem_minima ?? 25;

  if (divisorPreco(p, margemPadrao) <= 0) avisos.push("Impostos, comissão, negociação e margem somam 100% ou mais: preço impossível.");
  if (!servicos.length) avisos.push("Nenhum item de serviço: confira os serviços marcados e a tabela de equipamentos.");
  else if (!principais.some((i) => i.tipo === "servico")) avisos.push("Todos os itens estão opcionais ou removidos: o total principal fica só com mobilização e integração.");
  const estimado = principais.some((i) => i.estimado);
  const opcionalAbaixoMinimo = validos.some((i) => i.opcional && i.preco > 0 && i.margemPct < margemMinima - 0.005);

  return {
    itens,
    totais: {
      custo, preco, impostos, comissao, negociacao, margem, margemPct,
      custoComOpcionais: soma(validos, "custo"), precoComOpcionais: soma(validos, "preco"),
      prazoDias: prazo(principais), prazoComOpcionais: prazo(validos), dias: resumoDias,
      abaixoMinimo: (preco > 0 && margemPct < margemMinima - 0.005) || opcionalAbaixoMinimo, margemMinima, opcionalAbaixoMinimo,
    },
    avisos,
    estimado,
    fretesPendentes,
    podePorFase,
    porFase,
  };
}
