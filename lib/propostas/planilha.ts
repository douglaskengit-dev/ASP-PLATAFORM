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

export function gerarPlanilhaProposta(d: DadosPlanilha): Buffer {
  const p = d.parametros;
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
  const IMP = "Resumo!$B$7", COM = "Resumo!$B$8", NEG = "Resumo!$B$9";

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
    refs.push({ custo: `Itens!F${rc}`, margem: `Itens!F${rm}`, preco: `Itens!F${rp}`, dias: `Itens!B${linhaDias}` });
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
  R.push(["Prazo (dias)", null, null, null, null, prazo(`,${rng("C")},"Não"`, t.prazoDias)]);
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

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, resumo, "Resumo");
  XLSX.utils.book_append_sheet(wb, folha(I, [16, 52, 10, 10, 15, 15]), "Itens");
  XLSX.utils.book_append_sheet(wb, folha(M, [10, 110]), "Memória");
  XLSX.utils.book_append_sheet(wb, folha(T, [46, 14, 12, 30]), "Tabela de preços");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
