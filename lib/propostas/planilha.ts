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
 * recalcular. Puro (sem Supabase). */
import * as XLSX from "xlsx";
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

const MOEDA = '#,##0.00';
const PCT = '0.00';
const r2 = (n: number) => Math.round(n * 100) / 100;

type Celula = XLSX.CellObject;
const txt = (v: string): Celula => ({ t: "s", v });
const num = (v: number, z = MOEDA): Celula => ({ t: "n", v, z });
const fx = (f: string, v: number, z = MOEDA): Celula => ({ t: "n", f, v, z });
const col = (c: number) => XLSX.utils.encode_col(c);

/** Folha a partir de linhas (células, texto, número ou vazio). */
function folha(linhas: (Celula | string | number | null)[][], larguras: number[]): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maxC = 0;
  linhas.forEach((l, r) => l.forEach((c, k) => {
    if (c == null || c === "") return;
    ws[XLSX.utils.encode_cell({ r, c: k })] = typeof c === "string" ? txt(c) : typeof c === "number" ? num(c, "General") : c;
    maxC = Math.max(maxC, k);
  }));
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, linhas.length - 1), c: maxC } });
  ws["!cols"] = larguras.map((wch) => ({ wch }));
  return ws;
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

export function gerarPlanilhaProposta(d: DadosPlanilha): Buffer {
  const wb = XLSX.utils.book_new();
  adicionarProposta(wb, d, NOMES_PADRAO);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

/** Acrescenta ao arquivo as folhas de cálculo de uma proposta e devolve as
 *  células dos totais. */
export function adicionarProposta(wb: XLSX.WorkBook, d: DadosPlanilha, nomes: NomesFolhas): RefsTotais {
  const p = d.parametros;
  const RS = refFolha(nomes.resumo), IT = refFolha(nomes.itens);
  const itens = itensDaPlanilha(d.resultado);

  // ── Resumo: cabeçalho e parâmetros (linhas 1 a 10) ─────────────────────────
  const R: (Celula | string | number | null)[][] = [];
  R.push([`Cálculo da proposta — ${d.titulo}${d.revisao > 1 ? ` (Rev. ${d.revisao})` : ""}`]);
  R.push([`Cliente: ${d.cliente || "—"}`, null, null, `Local: ${d.local || "—"}`]);
  R.push([`Situação: ${d.situacao}`, null, null, `Distância da base: ${d.distanciaKm == null ? "não informada" : `${d.distanciaKm} km`}`]);
  R.push([`Gerado em ${d.geradoEm}${d.geradoPor ? ` por ${d.geradoPor}` : ""} · uso interno, não enviar ao cliente`]);
  R.push([]);
  R.push(["Percentuais sobre o preço (mude aqui para simular)"]);
  // Linhas 7 a 10 (B7..B10): referências fixas usadas nas fórmulas.
  R.push(["Impostos (%)", num(p.pct_impostos ?? 0, PCT)]);
  R.push(["Comissão (%)", num(p.pct_comissao ?? 0, PCT)]);
  R.push(["Negociação (%)", num(p.pct_negociacao ?? 0, PCT)]);
  R.push(["Margem mínima (%)", num(p.pct_margem_minima ?? 25, PCT)]);
  const IMP = `${RS}!$B$7`, COM = `${RS}!$B$8`, NEG = `${RS}!$B$9`;

  // ── Itens: um bloco por item ───────────────────────────────────────────────
  const I: (Celula | string | number | null)[][] = [];
  I.push(["Custos por item: total = qtd × unitário; preço = custo ÷ (1 − (impostos + comissão + negociação + margem) ÷ 100)"]);
  I.push([]);
  const refs: { custo: string; margem: string; preco: string; dias: string }[] = [];
  itens.forEach((it, n) => {
    I.push([`${n + 1}. ${nomeItem(it)}`, null, null, null, tipoTexto(it), it.opcional ? "Opcional" : it.paralelo ? "Em paralelo" : ""]);
    const linhaDias = I.length + 1;
    I.push(["Dias", num(it.dias, "General"), "Equipe", equipeTexto(it) || "—"]);
    I.push(["Grupo", "Descrição", "Qtd", "Unidade", "Unitário (R$)", "Total (R$)"]);
    const ini = I.length + 1;
    for (const c of it.custos) {
      const r = I.length + 1;
      I.push([ROTULO_GRUPO[c.grupo] || c.grupo, c.descricao, num(c.qtd, "General"), c.unidade, num(c.unitario), fx(`ROUND(C${r}*E${r},2)`, r2(c.qtd * c.unitario))]);
    }
    const fim = I.length;
    const rc = I.length + 1;
    I.push([null, "Custo do item", null, null, null, fx(fim >= ini ? `SUM(F${ini}:F${fim})` : "0", it.custo)]);
    const rm = I.length + 1;
    I.push([null, "Margem do item (%)", null, null, null, num(it.margemPct, PCT)]);
    const rd = I.length + 1;
    I.push([null, "Divisor do preço", null, null, null, fx(`1-(${IMP}+${COM}+${NEG}+F${rm})/100`, divisorPreco(p, it.margemPct), "0.0000")]);
    const rp = I.length + 1;
    I.push([null, "Preço do item", null, null, null, fx(`IF(F${rd}>0,ROUND(F${rc}/F${rd},2),0)`, it.preco)]);
    I.push([]);
    refs.push({ custo: `${IT}!F${rc}`, margem: `${IT}!F${rm}`, preco: `${IT}!F${rp}`, dias: `${IT}!B${linhaDias}` });
  });

  // ── Resumo: tabela de itens (a partir da linha 12) ─────────────────────────
  R.push([]);
  R.push(["Item", "Tipo", "Opcional", "Em paralelo", "Dias", "Custo (R$)", "Margem (%)", "Preço (R$)"]);
  const t0 = R.length + 1;
  itens.forEach((it, k) => {
    const ref = refs[k];
    R.push([nomeItem(it), tipoTexto(it), it.opcional ? "Sim" : "Não", it.paralelo ? "Sim" : "Não",
      fx(ref.dias, it.dias, "General"), fx(ref.custo, it.custo), fx(ref.margem, it.margemPct, PCT), fx(ref.preco, it.preco)]);
  });
  const t1 = Math.max(t0, R.length);
  const rng = (c: string) => `${c}${t0}:${c}${t1}`;
  const t = d.resultado.totais;
  R.push([]);
  R.push(["Total (sem opcionais)"]);
  const lc = R.length + 1; R.push(["Custo", null, null, null, null, fx(`SUMIFS(${rng("F")},${rng("C")},"Não")`, t.custo)]);
  const lp = R.length + 1; R.push(["Preço", null, null, null, null, fx(`SUMIFS(${rng("H")},${rng("C")},"Não")`, t.preco)]);
  const li = R.length + 1; R.push(["Impostos", null, null, null, null, fx(`ROUND(F${lp}*$B$7/100,2)`, t.impostos)]);
  const lo = R.length + 1; R.push(["Comissão", null, null, null, null, fx(`ROUND(F${lp}*$B$8/100,2)`, t.comissao)]);
  const ln = R.length + 1; R.push(["Negociação", null, null, null, null, fx(`ROUND(F${lp}*$B$9/100,2)`, t.negociacao)]);
  const lm = R.length + 1; R.push(["Margem (R$)", null, null, null, null, fx(`F${lp}-F${lc}-F${li}-F${lo}-F${ln}`, t.margem)]);
  const lpct = R.length + 1;
  R.push(["Margem (%)", null, null, null, null, fx(`IF(F${lp}>0,ROUND(F${lm}/F${lp}*100,2),0)`, t.margemPct, PCT)]);
  // Prazo = mobilização + integração + o maior entre a sequência e cada item em paralelo.
  const prazo = (opc: string, v: number) => fx(
    `SUMIFS(${rng("E")},${rng("B")},"<>Serviço"${opc})+MAX(SUMIFS(${rng("E")},${rng("B")},"Serviço",${rng("D")},"Não"${opc}),`
    + `MAXIFS(${rng("E")},${rng("B")},"Serviço",${rng("D")},"Sim"${opc}))`, v, "General");
  const lz = R.length + 1; R.push(["Prazo (dias)", null, null, null, null, prazo(`,${rng("C")},"Não"`, t.prazoDias)]);
  R.push([]);
  R.push(["Com os opcionais"]);
  R.push(["Custo", null, null, null, null, fx(`SUM(${rng("F")})`, t.custoComOpcionais)]);
  R.push(["Preço", null, null, null, null, fx(`SUM(${rng("H")})`, t.precoComOpcionais)]);
  R.push(["Prazo (dias)", null, null, null, null, prazo("", t.prazoComOpcionais)]);
  const resumo = folha(R, [48, 13, 10, 11, 8, 16, 12, 16]);
  // Ao lado da margem %: confere com a mínima (fórmula de texto).
  resumo[`G${lpct}`] = { t: "s", f: `IF(F${lpct}<$B$10,"abaixo do mínimo","ok")`, v: t.abaixoMinimo ? "abaixo do mínimo" : "ok" };

  // ── Memória e ajustes ──────────────────────────────────────────────────────
  const M: (Celula | string | number | null)[][] = [["Memória de cálculo, avisos e ajustes de cada item"], []];
  itens.forEach((it, n) => {
    M.push([`${n + 1}. ${nomeItem(it)}`]);
    for (const m of it.memoria) M.push(["", m]);
    for (const a of it.avisos) M.push(["Aviso", a]);
    if (it.nota) M.push(["Nota", it.nota]);
    const aj = d.ajustes[it.id];
    if (aj?.justificativa) M.push(["Ajuste", aj.justificativa]);
    if (it.ajustado && it.diasCalculados !== it.dias) M.push(["Dias", `calculados ${it.diasCalculados}, usados ${it.dias}`]);
    M.push([]);
  });
  if (d.resultado.avisos.length) { M.push(["Avisos da proposta"]); for (const a of d.resultado.avisos) M.push(["", a]); }

  // ── Tabela de preços usada ─────────────────────────────────────────────────
  const T: (Celula | string | number | null)[][] = [["Tabela de preços usada no cálculo (valores do momento do cálculo)"], [], ["Parâmetro", "Valor", "Unidade", "Chave"]];
  for (const k of Object.keys(p).sort((a, b) => (d.rotulos[a]?.rotulo || a).localeCompare(d.rotulos[b]?.rotulo || b, "pt-BR")))
    T.push([d.rotulos[k]?.rotulo || k, num(p[k], "#,##0.####"), d.rotulos[k]?.unidade || "", k]);

  XLSX.utils.book_append_sheet(wb, resumo, nomes.resumo);
  XLSX.utils.book_append_sheet(wb, folha(I, [16, 52, 10, 10, 15, 15]), nomes.itens);
  XLSX.utils.book_append_sheet(wb, folha(M, [10, 110]), nomes.memoria);
  XLSX.utils.book_append_sheet(wb, folha(T, [46, 14, 12, 30]), nomes.precos);
  const c = (l: number) => `${RS}!$F$${l}`;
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
export function gerarPlanilhaConsolidada(c: DadosConsolidado): Buffer {
  const wb = XLSX.utils.book_new();
  const L: (Celula | string | number | null)[][] = [];
  L.push([`Cálculo das propostas — ${c.titulo}`]);
  L.push([`${c.filtro} · ${c.propostas.length} proposta(s)`]);
  L.push([`Gerado em ${c.geradoEm}${c.geradoPor ? ` por ${c.geradoPor}` : ""} · uso interno, não enviar ao cliente`]);
  L.push([]);
  L.push(["Nº", "Proposta", "Rev.", "Cliente", "Situação", "Enviada em", "Custo (R$)", "Impostos (R$)", "Comissão (R$)", "Negociação (R$)",
    "Margem (R$)", "Margem (%)", "Preço (R$)", "Prazo (dias)", "Valor aceito (R$)", "Folha"]);
  wb.SheetNames.push("Propostas"); // primeira folha; o conteúdo entra no fim
  const ini = L.length + 1;
  c.propostas.forEach((d, k) => {
    const pre = `P${String(k + 1).padStart(2, "0")}_`;
    const nomes: NomesFolhas = { resumo: `${pre}Resumo`, itens: `${pre}Itens`, memoria: `${pre}Memoria`, precos: `${pre}Precos` };
    const ref = adicionarProposta(wb, d, nomes);
    const t = d.resultado.totais;
    const r = L.length + 1;
    L.push([k + 1, `${d.titulo}`, d.revisao, d.cliente || "—", d.situacao, d.enviadaEm || "—",
      fx(ref.custo, t.custo), fx(ref.impostos, t.impostos), fx(ref.comissao, t.comissao), fx(ref.negociacao, t.negociacao),
      fx(ref.margem, t.margem), fx(`IF(M${r}>0,ROUND(K${r}/M${r}*100,2),0)`, t.margemPct, PCT), fx(ref.preco, t.preco),
      fx(ref.prazo, t.prazoDias, "General"), d.valorAceito == null ? null : num(d.valorAceito), nomes.resumo]);
  });
  const fim = Math.max(ini, L.length);
  const tot = (f: (d: PropostaConsolidada) => number) => r2(c.propostas.reduce((a, d) => a + f(d), 0));
  const soma = (cl: string, v: number) => fx(`SUM(${cl}${ini}:${cl}${fim})`, v);
  const T = { preco: tot((d) => d.resultado.totais.preco), margem: tot((d) => d.resultado.totais.margem) };
  const rt = L.length + 1;
  L.push(["Total", null, null, null, null, null, soma("G", tot((d) => d.resultado.totais.custo)), soma("H", tot((d) => d.resultado.totais.impostos)),
    soma("I", tot((d) => d.resultado.totais.comissao)), soma("J", tot((d) => d.resultado.totais.negociacao)), soma("K", T.margem),
    fx(`IF(M${rt}>0,ROUND(K${rt}/M${rt}*100,2),0)`, T.preco > 0 ? r2((T.margem / T.preco) * 100) : 0, PCT), soma("M", T.preco), null,
    soma("O", tot((d) => d.valorAceito || 0))]);
  L.push([]);
  L.push(["Valores sem os opcionais. Cada linha aponta para o Resumo da proposta (coluna Folha): mude lá um percentual, uma quantidade ou um unitário e o total recalcula."]);
  L.push(["As revisões substituídas também aparecem: filtre a coluna Situação para somar só as que valem."]);
  wb.Sheets["Propostas"] = folha(L, [5, 40, 6, 32, 14, 11, 14, 13, 13, 14, 14, 10, 14, 11, 15, 12]);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
