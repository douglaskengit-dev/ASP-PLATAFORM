/** Planilha de cálculo da proposta (Excel), para a Gerência conferir e
 * simular. As contas ficam em FÓRMULAS, as mesmas do motor
 * (lib/propostas/calculo.ts), com arredondamento a centavos:
 *   total da linha = ROUND(qtd × unitário; 2)
 *   custo do item  = SUM(linhas)
 *   preço do item  = ROUND(custo ÷ (1 − (impostos + comissão + negociação + margem) ÷ 100); 2)
 *   impostos, comissão, negociação = ROUND(preço total × % ÷ 100; 2)
 *   margem = preço − custo − impostos − comissão − negociação
 * Mudar um percentual, uma quantidade ou um unitário recalcula tudo. Cada
 * célula leva também o valor já calculado, para abrir certo mesmo sem
 * recalcular. As células que se pode mudar para simular ficam em amarelo.
 * Gravada com exceljs (cores, bordas, painéis congelados). Puro (sem Supabase). */
import ExcelJS from "exceljs";
import { divisorPreco, ROTULO_FUNCAO, ROTULO_GRUPO, type Ajustes, type Funcao, type ItemCalculado, type Parametros, type ResultadoCalculo } from "./calculo";

export interface DadosPlanilha {
  titulo: string;
  cliente: string | null;
  local: string | null;
  situacao: string;
  revisao: number;
  distanciaKm: number | null;
  /** Data e hora da geração (texto pronto). */
  geradoEm: string;
  geradoPor: string | null;
  parametros: Parametros;
  /** Rótulo e unidade de cada parâmetro (tabela de preços). */
  rotulos: Record<string, { rotulo: string; unidade: string }>;
  ajustes: Ajustes;
  resultado: ResultadoCalculo;
}

// ── Formatos e cores ─────────────────────────────────────────────────────────
const MOEDA = '"R$" #,##0.00';
const PCT = '0.00"%"';
const GERAL = "General";
const r2 = (n: number) => Math.round(n * 100) / 100;
const COR = {
  azul: "FF0F5CAD", azulClaro: "FFE8F0FA", cinza: "FFF2F4F7", borda: "FFC7CDD6", fraco: "FF5B6472",
  alerta: "FFB42318", aviso: "FF7A5A00", entrada: "FFFFF4CC", branco: "FFFFFFFF",
};

/** Célula: valor (ou fórmula com o valor já calculado), formato e se é de entrada (amarela). */
interface Cel { v: string | number; f?: string; z?: string; entrada?: boolean; forte?: boolean }
type V = Cel | string | number | null;
const num = (v: number, z = MOEDA): Cel => ({ v, z });
const ent = (v: number, z = MOEDA): Cel => ({ v, z, entrada: true });
const fx = (f: string, v: number | string, z = MOEDA): Cel => ({ v, f, z });

/** Papel visual da linha. */
type Papel = "titulo" | "sub" | "secao" | "cab" | "dado" | "item" | "info" | "subtotal" | "total" | "nota" | "aviso";
interface Linha { c: V[]; papel?: Papel; ate?: number }

/** Folha em memória; gravada no fim (assim a folha de resumo pode vir primeiro). */
class Folha {
  linhas: Linha[] = [];
  congelar?: { linhas: number; colunas?: number };
  filtro?: string;
  paisagem = false;
  regras: { ref: string; expr: string }[] = [];
  constructor(public nome: string, public larguras: number[]) {}
  /** Acrescenta uma linha e devolve o número dela (1 = primeira). `ate` = até
   *  qual coluna vai a faixa/borda (padrão: todas as da folha). */
  add(c: V[] = [], papel?: Papel, ate?: number): number { this.linhas.push({ c, papel, ate }); return this.linhas.length; }
  get prox() { return this.linhas.length + 1; }
}

const borda = { style: "thin" as const, color: { argb: COR.borda } };
const BORDAS = { top: borda, left: borda, bottom: borda, right: borda };
const fundo = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

function gravarFolha(wb: ExcelJS.Workbook, f: Folha) {
  const ws = wb.addWorksheet(f.nome, {
    views: [{ state: f.congelar ? "frozen" : "normal", ySplit: f.congelar?.linhas ?? 0, xSplit: f.congelar?.colunas ?? 0, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: f.paisagem ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } },
  });
  ws.columns = f.larguras.map((width) => ({ width }));
  const nCols = f.larguras.length;
  f.linhas.forEach((l, i) => {
    const row = ws.getRow(i + 1);
    const ate = l.ate ?? nCols;
    // Faixa e bordas da linha inteira (até `ate`), mesmo nas células vazias.
    for (let k = 1; k <= ate; k++) {
      const cell = row.getCell(k);
      switch (l.papel) {
        case "cab": cell.fill = fundo(COR.azul); cell.font = { bold: true, color: { argb: COR.branco } }; cell.border = BORDAS;
          cell.alignment = { vertical: "middle", wrapText: true }; break;
        case "item": cell.fill = fundo(COR.azulClaro); cell.font = { bold: true, color: { argb: COR.azul } }; cell.border = { top: borda, bottom: borda }; break;
        case "dado": cell.border = BORDAS; break;
        case "subtotal": cell.border = BORDAS; cell.font = { bold: true }; break;
        case "total": cell.fill = fundo(COR.cinza); cell.font = { bold: true }; cell.border = { ...BORDAS, top: { style: "medium", color: { argb: COR.fraco } } }; break;
      }
    }
    if (l.papel === "cab") row.height = 30;
    l.c.forEach((c, k) => {
      if (c == null || c === "") return;
      const cell = row.getCell(k + 1);
      const o: Cel = typeof c === "object" ? c : typeof c === "number" ? { v: c, z: GERAL } : { v: c };
      cell.value = o.f ? ({ formula: o.f, result: o.v } as ExcelJS.CellFormulaValue) : o.v;
      if (o.z) cell.numFmt = o.z;
      switch (l.papel) {
        case "titulo": cell.font = { bold: true, size: 15, color: { argb: COR.azul } }; break;
        case "sub": cell.font = { color: { argb: COR.fraco } }; break;
        case "secao": cell.font = { bold: true, size: 12, color: { argb: COR.azul } }; break;
        case "info": cell.font = { color: { argb: COR.fraco } }; break;
        case "nota": cell.font = { italic: true, size: 9, color: { argb: COR.fraco } }; break;
        case "aviso": cell.font = { color: { argb: COR.aviso } }; break;
      }
      if (o.forte) cell.font = { ...(cell.font || {}), bold: true };
      if (o.entrada) { cell.fill = fundo(COR.entrada); cell.border = BORDAS; }
      if (typeof o.v === "string" && o.v.length > 60 && (l.papel === "dado" || !l.papel)) cell.alignment = { wrapText: true, vertical: "top" };
    });
    if (l.papel === "titulo") row.height = 24;
  });
  for (const r of f.regras)
    ws.addConditionalFormatting({ ref: r.ref, rules: [{ type: "expression", priority: 1, formulae: [r.expr], style: { font: { bold: true, color: { argb: COR.alerta } } } }] });
  if (f.filtro) ws.autoFilter = f.filtro;
}

async function gravar(folhas: Folha[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Plataforma ASP";
  wb.calcProperties = { fullCalcOnLoad: true };
  for (const f of folhas) gravarFolha(wb, f);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const equipeTexto = (i: ItemCalculado) =>
  (Object.entries(i.equipe) as [Funcao, number][]).filter(([, n]) => n > 0).map(([f, n]) => `${n} ${ROTULO_FUNCAO[f]}`).join(", ");
const tipoTexto = (i: ItemCalculado) => (i.tipo === "mobilizacao" ? "Mobilização" : i.tipo === "integracao" ? "Integração" : "Serviço");
const nomeItem = (i: ItemCalculado) => `${i.titulo}${i.equipamento ? ` — ${i.equipamento}` : ""}`;

/** Itens que entram na planilha: sem os removidos. */
export const itensDaPlanilha = (r: ResultadoCalculo) => r.itens.filter((i) => !i.removido);

/** Nomes das folhas de uma proposta no arquivo. */
export interface NomesFolhas { resumo: string; itens: string; memoria: string; precos: string }
const NOMES_PADRAO: NomesFolhas = { resumo: "Resumo", itens: "Itens", memoria: "Memória", precos: "Tabela de preços" };
/** Referência a uma folha em fórmula (com aspas se tiver espaço ou acento). */
const refFolha = (n: string) => (/^[A-Za-z0-9_]+$/.test(n) ? n : `'${n.replace(/'/g, "''")}'`);

/** Células dos totais (sem opcionais) do Resumo de uma proposta, para o consolidado. */
export interface RefsTotais { custo: string; preco: string; impostos: string; comissao: string; negociacao: string; margem: string; prazo: string }

export async function gerarPlanilhaProposta(d: DadosPlanilha): Promise<Buffer> {
  const folhas: Folha[] = [];
  adicionarProposta(folhas, d, NOMES_PADRAO);
  return gravar(folhas);
}

/** Acrescenta as folhas de cálculo de uma proposta e devolve as células dos totais.
 *  Resumo: percentuais em B7..B10; totais na coluna B. */
function adicionarProposta(folhas: Folha[], d: DadosPlanilha, nomes: NomesFolhas): RefsTotais {
  const p = d.parametros;
  const RS = refFolha(nomes.resumo), IT = refFolha(nomes.itens);
  const itens = itensDaPlanilha(d.resultado);

  // ── Resumo: cabeçalho e parâmetros (linhas 1 a 10) ─────────────────────────
  const R = new Folha(nomes.resumo, [50, 17, 12, 12, 8, 17, 12, 17]);
  R.add([`Cálculo da proposta — ${d.titulo}${d.revisao > 1 ? ` (Rev. ${d.revisao})` : ""}`], "titulo");
  R.add([`Cliente: ${d.cliente || "—"}`, null, null, `Local: ${d.local || "—"}`], "sub");
  R.add([`Situação: ${d.situacao}`, null, null, `Distância da base: ${d.distanciaKm == null ? "não informada" : `${d.distanciaKm} km`}`], "sub");
  R.add([`Gerado em ${d.geradoEm}${d.geradoPor ? ` por ${d.geradoPor}` : ""} · uso interno, não enviar ao cliente`], "nota");
  R.add();
  R.add(["Percentuais sobre o preço (amarelo: mude para simular)"], "secao");
  // Linhas 7 a 10 (B7..B10): referências fixas usadas nas fórmulas.
  R.add(["Impostos (%)", ent(p.pct_impostos ?? 0, PCT)], "dado", 2);
  R.add(["Comissão (%)", ent(p.pct_comissao ?? 0, PCT)], "dado", 2);
  R.add(["Negociação (%)", ent(p.pct_negociacao ?? 0, PCT)], "dado", 2);
  R.add(["Margem mínima (%)", ent(p.pct_margem_minima ?? 25, PCT)], "dado", 2);
  const IMP = `${RS}!$B$7`, COM = `${RS}!$B$8`, NEG = `${RS}!$B$9`;

  // ── Itens: um bloco por item ───────────────────────────────────────────────
  const I = new Folha(nomes.itens, [18, 54, 11, 11, 16, 16]);
  I.add(["Custos por item"], "titulo");
  I.add(["Total = qtd × unitário; preço = custo ÷ (1 − (impostos + comissão + negociação + margem) ÷ 100). Amarelo: quantidades, unitários e margem podem ser mudados para simular."], "nota");
  I.add();
  const refs: { custo: string; margem: string; preco: string; dias: string }[] = [];
  itens.forEach((it, n) => {
    I.add([`${n + 1}. ${nomeItem(it)}`, null, null, null, tipoTexto(it), it.opcional ? "Opcional" : it.paralelo ? "Em paralelo" : ""], "item");
    const linhaDias = I.add(["Dias", num(it.dias, GERAL), "Equipe", equipeTexto(it) || "—"], "info");
    I.add(["Grupo", "Descrição", "Qtd", "Unidade", "Unitário (R$)", "Total (R$)"], "cab");
    const ini = I.prox;
    for (const c of it.custos) {
      const r = I.prox;
      I.add([ROTULO_GRUPO[c.grupo] || c.grupo, c.descricao, ent(c.qtd, GERAL), c.unidade, ent(c.unitario), fx(`ROUND(C${r}*E${r},2)`, r2(c.qtd * c.unitario))], "dado");
    }
    const fim = I.prox - 1;
    const rc = I.add([null, "Custo do item", null, null, null, fx(fim >= ini ? `SUM(F${ini}:F${fim})` : "0", it.custo)], "subtotal");
    const rm = I.add([null, "Margem do item (%)", null, null, null, ent(it.margemPct, PCT)], "dado");
    const rd = I.add([null, "Divisor do preço", null, null, null, fx(`1-(${IMP}+${COM}+${NEG}+F${rm})/100`, divisorPreco(p, it.margemPct), "0.0000")], "dado");
    const rp = I.add([null, "Preço do item", null, null, null, fx(`IF(F${rd}>0,ROUND(F${rc}/F${rd},2),0)`, it.preco)], "total");
    I.add();
    refs.push({ custo: `${IT}!F${rc}`, margem: `${IT}!F${rm}`, preco: `${IT}!F${rp}`, dias: `${IT}!B${linhaDias}` });
  });

  // ── Resumo: tabela de itens (a partir da linha 12) ─────────────────────────
  R.add();
  R.add(["Item", "Tipo", "Opcional", "Em paralelo", "Dias", "Custo (R$)", "Margem (%)", "Preço (R$)"], "cab");
  const t0 = R.prox;
  itens.forEach((it, k) => {
    const ref = refs[k];
    R.add([nomeItem(it), tipoTexto(it), it.opcional ? "Sim" : "Não", it.paralelo ? "Sim" : "Não",
      fx(ref.dias, it.dias, GERAL), fx(ref.custo, it.custo), fx(ref.margem, it.margemPct, PCT), fx(ref.preco, it.preco)], "dado");
  });
  const t1 = Math.max(t0, R.prox - 1);
  const rng = (c: string) => `${c}${t0}:${c}${t1}`;
  const t = d.resultado.totais;
  R.add();
  R.add(["Total (sem opcionais)"], "secao");
  const lc = R.add(["Custo", fx(`SUMIFS(${rng("F")},${rng("C")},"Não")`, t.custo)], "dado", 2);
  const li = R.prox + 1, lo = R.prox + 2, ln = R.prox + 3;
  const lp = R.add(["Preço", fx(`SUMIFS(${rng("H")},${rng("C")},"Não")`, t.preco)], "subtotal", 2);
  R.add(["Impostos", fx(`ROUND(B${lp}*$B$7/100,2)`, t.impostos)], "dado", 2);
  R.add(["Comissão", fx(`ROUND(B${lp}*$B$8/100,2)`, t.comissao)], "dado", 2);
  R.add(["Negociação", fx(`ROUND(B${lp}*$B$9/100,2)`, t.negociacao)], "dado", 2);
  const lm = R.add(["Margem (R$)", fx(`B${lp}-B${lc}-B${li}-B${lo}-B${ln}`, t.margem)], "total", 2);
  const lpct = R.add(["Margem (%)", fx(`IF(B${lp}>0,ROUND(B${lm}/B${lp}*100,2),0)`, t.margemPct, PCT),
    fx(`IF(B${R.prox}<$B$10,"abaixo do mínimo","ok")`, t.abaixoMinimo ? "abaixo do mínimo" : "ok", GERAL)], "total", 2);
  R.regras.push({ ref: `B${lpct}:C${lpct}`, expr: `$B$${lpct}<$B$10` });
  // Prazo = mobilização + integração + o maior entre a sequência e cada item em paralelo.
  const prazo = (opc: string, v: number) => fx(
    `SUMIFS(${rng("E")},${rng("B")},"<>Serviço"${opc})+MAX(SUMIFS(${rng("E")},${rng("B")},"Serviço",${rng("D")},"Não"${opc}),`
    + `MAXIFS(${rng("E")},${rng("B")},"Serviço",${rng("D")},"Sim"${opc}))`, v, GERAL);
  const lz = R.add(["Prazo (dias)", prazo(`,${rng("C")},"Não"`, t.prazoDias)], "dado", 2);
  R.add();
  R.add(["Com os opcionais"], "secao");
  R.add(["Custo", fx(`SUM(${rng("F")})`, t.custoComOpcionais)], "dado", 2);
  R.add(["Preço", fx(`SUM(${rng("H")})`, t.precoComOpcionais)], "subtotal", 2);
  R.add(["Prazo (dias)", prazo("", t.prazoComOpcionais)], "dado", 2);

  // ── Memória e ajustes ──────────────────────────────────────────────────────
  const M = new Folha(nomes.memoria, [12, 110]);
  M.add(["Memória de cálculo, avisos e ajustes de cada item"], "titulo");
  M.add();
  itens.forEach((it, n) => {
    M.add([`${n + 1}. ${nomeItem(it)}`], "item");
    for (const m of it.memoria) M.add(["", m]);
    for (const a of it.avisos) M.add(["Aviso", a], "aviso");
    if (it.nota) M.add(["Nota", it.nota]);
    const aj = d.ajustes[it.id];
    if (aj?.justificativa) M.add([{ v: "Ajuste", forte: true }, { v: aj.justificativa, forte: true }]);
    if (it.ajustado && it.diasCalculados !== it.dias) M.add(["Dias", `calculados ${it.diasCalculados.toLocaleString("pt-BR")}, usados ${it.dias.toLocaleString("pt-BR")}`]);
    M.add();
  });
  if (d.resultado.avisos.length) { M.add(["Avisos da proposta"], "item"); for (const a of d.resultado.avisos) M.add(["", a], "aviso"); }

  // ── Tabela de preços usada ─────────────────────────────────────────────────
  const T = new Folha(nomes.precos, [46, 14, 14, 32]);
  T.add(["Tabela de preços usada no cálculo"], "titulo");
  T.add(["Valores do momento do cálculo."], "nota");
  T.add();
  T.add(["Parâmetro", "Valor", "Unidade", "Chave"], "cab");
  T.congelar = { linhas: 4 };
  for (const k of Object.keys(p).sort((a, b) => (d.rotulos[a]?.rotulo || a).localeCompare(d.rotulos[b]?.rotulo || b, "pt-BR")))
    T.add([d.rotulos[k]?.rotulo || k, num(p[k], GERAL), d.rotulos[k]?.unidade || "", { v: k }], "dado");

  folhas.push(R, I, M, T);
  const c = (l: number) => `${RS}!$B$${l}`;
  return { custo: c(lc), preco: c(lp), impostos: c(li), comissao: c(lo), negociacao: c(ln), margem: c(lm), prazo: c(lz) };
}

/** Uma proposta no consolidado: os dados do cálculo e o que a lista mostra. */
export interface PropostaConsolidada extends DadosPlanilha {
  enviadaEm: string | null;
  /** Valor aceito pelo cliente (aceita ou aceita em parte); null nas outras. */
  valorAceito: number | null;
}

export interface DadosConsolidado {
  /** "Projeto ASP-2026-001", "Ano 2026", "Novembro de 2026"… */
  titulo: string;
  /** Explica o filtro (ex.: "Propostas enviadas em novembro de 2026"). */
  filtro: string;
  geradoEm: string;
  geradoPor: string | null;
  propostas: PropostaConsolidada[];
}

/** Planilha de várias propostas (por projeto, ano ou mês): a folha
 *  "Propostas" com uma linha por proposta e os totais em fórmula, que
 *  apontam para as folhas de cálculo de cada uma (P01_Resumo, P01_Itens…). */
export async function gerarPlanilhaConsolidada(c: DadosConsolidado): Promise<Buffer> {
  const L = new Folha("Propostas", [5, 40, 6, 32, 15, 11, 16, 15, 15, 15, 16, 11, 17, 9, 17, 12]);
  const folhas: Folha[] = [L];
  L.paisagem = true;
  L.add([`Cálculo das propostas — ${c.titulo}`], "titulo");
  L.add([`${c.filtro} · ${c.propostas.length} proposta(s)`], "sub");
  L.add([`Gerado em ${c.geradoEm}${c.geradoPor ? ` por ${c.geradoPor}` : ""} · uso interno, não enviar ao cliente`], "nota");
  L.add();
  const cab = L.add(["Nº", "Proposta", "Rev.", "Cliente", "Situação", "Enviada em", "Custo (R$)", "Impostos (R$)", "Comissão (R$)", "Negociação (R$)",
    "Margem (R$)", "Margem (%)", "Preço (R$)", "Prazo (dias)", "Valor aceito (R$)", "Folha"], "cab");
  L.congelar = { linhas: cab, colunas: 2 };
  const ini = L.prox;
  c.propostas.forEach((d, k) => {
    const pre = `P${String(k + 1).padStart(2, "0")}_`;
    const nomes: NomesFolhas = { resumo: `${pre}Resumo`, itens: `${pre}Itens`, memoria: `${pre}Memoria`, precos: `${pre}Precos` };
    const ref = adicionarProposta(folhas, d, nomes);
    const t = d.resultado.totais;
    const r = L.prox;
    L.add([k + 1, `${d.titulo}`, d.revisao, d.cliente || "—", d.situacao, d.enviadaEm || "—",
      fx(ref.custo, t.custo), fx(ref.impostos, t.impostos), fx(ref.comissao, t.comissao), fx(ref.negociacao, t.negociacao),
      fx(ref.margem, t.margem), fx(`IF(M${r}>0,ROUND(K${r}/M${r}*100,2),0)`, t.margemPct, PCT), fx(ref.preco, t.preco),
      fx(ref.prazo, t.prazoDias, GERAL), d.valorAceito == null ? null : num(d.valorAceito), nomes.resumo], "dado");
    // Margem abaixo da mínima da própria proposta em vermelho.
    L.regras.push({ ref: `L${r}`, expr: `L${r}<${nomes.resumo}!$B$10` });
  });
  const fim = Math.max(ini, L.prox - 1);
  L.filtro = `A${cab}:P${fim}`;
  const tot = (f: (d: PropostaConsolidada) => number) => r2(c.propostas.reduce((a, d) => a + f(d), 0));
  const soma = (cl: string, v: number) => fx(`SUM(${cl}${ini}:${cl}${fim})`, v);
  const T = { preco: tot((d) => d.resultado.totais.preco), margem: tot((d) => d.resultado.totais.margem) };
  const rt = L.prox;
  L.add(["", "Total", null, null, null, null, soma("G", tot((d) => d.resultado.totais.custo)), soma("H", tot((d) => d.resultado.totais.impostos)),
    soma("I", tot((d) => d.resultado.totais.comissao)), soma("J", tot((d) => d.resultado.totais.negociacao)), soma("K", T.margem),
    fx(`IF(M${rt}>0,ROUND(K${rt}/M${rt}*100,2),0)`, T.preco > 0 ? r2((T.margem / T.preco) * 100) : 0, PCT), soma("M", T.preco), null,
    soma("O", tot((d) => d.valorAceito || 0))], "total");
  L.add();
  L.add(["", "Valores sem os opcionais. Cada linha aponta para o Resumo da proposta (coluna Folha): mude lá um percentual, uma quantidade ou um unitário e o total recalcula."], "nota");
  L.add(["", "As revisões substituídas também aparecem: filtre a coluna Situação para somar só as que valem. Margem em vermelho: abaixo da mínima."], "nota");
  return gravar(folhas);
}
