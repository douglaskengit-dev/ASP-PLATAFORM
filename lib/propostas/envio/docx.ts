/** Word da proposta: preenche o modelo (capa, cabeçalho e rodapé da 84MG26)
 *  e troca o marcador {{CORPO}} pelo conteúdo gerado em OOXML. */
import JSZip from "jszip";
import { lerImagem, lerModeloDocx } from "./arquivos";
import type { DocumentoProposta, Elemento } from "./tipos";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const LARGURA_UTIL = 10204; // A4 com margens de 851 (twips)
const NUM_MARCADOR = 9001;
const AZUL = "DAEEF3";

interface FormatoTexto { negrito?: boolean; tam?: number; cor?: string; italico?: boolean }
function rPr(f: FormatoTexto = {}): string {
  const tam = f.tam ?? 22;
  return `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${f.negrito ? "<w:b/><w:bCs/>" : ""}${f.italico ? "<w:i/>" : ""}${f.cor ? `<w:color w:val="${f.cor}"/>` : ""}<w:sz w:val="${tam}"/><w:szCs w:val="${tam}"/></w:rPr>`;
}
/** Texto com **negrito** em runs. */
function runs(texto: string, f: FormatoTexto = {}): string {
  return texto.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((parte) => {
    const neg = /^\*\*[^*]+\*\*$/.test(parte);
    const t = neg ? parte.slice(2, -2) : parte;
    return `<w:r>${rPr({ ...f, negrito: f.negrito || neg })}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  }).join("");
}

interface FormatoPar { jc?: "left" | "right" | "center" | "both"; antes?: number; depois?: number; recuo?: number; primeira?: number; manter?: boolean; marcador?: boolean; quebraAntes?: boolean }
function pPr(f: FormatoPar = {}): string {
  return `<w:pPr>${f.manter ? "<w:keepNext/>" : ""}${f.quebraAntes ? "<w:pageBreakBefore/>" : ""}${f.marcador ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${NUM_MARCADOR}"/></w:numPr>` : ""}<w:spacing w:before="${f.antes ?? 0}" w:after="${f.depois ?? 120}" w:line="276" w:lineRule="auto"/>${
    f.marcador ? `<w:ind w:left="${(f.recuo ?? 0) + 720}" w:hanging="360"/>` : f.recuo || f.primeira ? `<w:ind w:left="${f.recuo ?? 0}"${f.primeira ? ` w:firstLine="${f.primeira}"` : ""}/>` : ""
  }<w:jc w:val="${f.jc ?? "both"}"/></w:pPr>`;
}
const par = (conteudo: string, f: FormatoPar = {}) => `<w:p>${pPr(f)}${conteudo}</w:p>`;
const texto = (t: string, fp: FormatoPar = {}, ft: FormatoTexto = {}) => par(runs(t, ft), fp);
const vazio = () => `<w:p>${pPr({ depois: 0 })}</w:p>`;
const quebraPagina = () => `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;

function celula(conteudo: string, larg: number, o: { fundo?: string; span?: number; centro?: boolean; semBorda?: boolean } = {}): string {
  return `<w:tc><w:tcPr><w:tcW w:w="${larg}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ""}${o.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fundo}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${conteudo || par("", { depois: 0 })}</w:tc>`;
}
function tabela(larguras: number[], linhas: string[], o: { bordas?: boolean; espaco?: boolean } = {}): string {
  const borda = (n: string) => `<w:${n} w:val="${o.bordas === false ? "nil" : "single"}" w:sz="4" w:space="0" w:color="000000"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${larguras.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(borda).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${larguras.map((l) => `<w:gridCol w:w="${l}"/>`).join("")}</w:tblGrid>${linhas.join("")}</w:tbl>${o.espaco === false ? "" : par("", { depois: 120 })}`;
}
const linha = (cels: string[], cabecalho = false) => `<w:tr><w:trPr><w:cantSplit/>${cabecalho ? "<w:tblHeader/>" : ""}</w:trPr>${cels.join("")}</w:tr>`;
const tCel = (t: string, f: FormatoTexto = {}, jc: FormatoPar["jc"] = "left", manter = false) => texto(t, { jc, depois: 0, manter }, { tam: 20, ...f });

/** Imagens do corpo: registradas em media, rels e content types no fim. */
class Midia {
  itens: { id: string; nome: string; dados: Buffer; formato: "jpg" | "png" }[] = [];
  private docPr = 5000;
  async desenho(src: string, maxLargTw: number, maxAltTw = 4800): Promise<string> {
    const img = await lerImagem(src);
    if (!img) return "";
    let larg = maxLargTw;
    let alt = (larg * img.altura) / img.largura;
    if (alt > maxAltTw) { alt = maxAltTw; larg = (alt * img.largura) / img.altura; }
    const cx = Math.round(larg * 635), cy = Math.round(alt * 635);
    const n = this.itens.length + 1;
    const id = `rIdProp${n}`;
    const nome = `proposta_${n}.${img.formato}`;
    this.itens.push({ id, nome, dados: img.dados, formato: img.formato });
    const dp = ++this.docPr;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${dp}" name="Imagem ${dp}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${dp}" name="${nome}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
}

async function elemento(e: Elemento, ctx: { sec: number; sub: { n: number }; midia: Midia }): Promise<string> {
  switch (e.t) {
    // Parágrafo todo em negrito (título de lista): fica com o que vem depois.
    case "p": if (e.destaque) return texto(e.texto.replace(/\*\*/g, ""), { jc: "left", manter: true }, { negrito: true, cor: "E00000" });
      return texto(e.texto, { primeira: 567, manter: /^\*\*[^*]+\*\*:?$/.test(e.texto.trim()) || e.texto.trim().endsWith(":") });
    case "lista": return e.itens.map((i) => texto(i, { marcador: true, depois: 60 })).join("");
    case "sub": return texto(`${ctx.sec}.${++ctx.sub.n} ${e.texto}`, { antes: 200, manter: true, jc: "left" }, { negrito: true, tam: 24 });
    case "termo":
      return texto(`${ctx.sec}.${++ctx.sub.n} ${e.titulo}`, { antes: 160, manter: true, jc: "left", depois: 60 }, { negrito: true })
        + texto(e.valor, { marcador: true });
    case "ficha": {
      // Fotos ao lado das características: 3ª coluna mesclada na vertical.
      const fotos = (e.imagens || []).slice(0, 2);
      let lado = "";
      for (const im of fotos) {
        // A foto acompanha a altura das características (ficha curta = foto menor).
        const d = await ctx.midia.desenho(im.src, 3500, fotos.length > 1 ? 2000 : Math.max(1300, Math.min(2900, e.linhas.length * 300)));
        if (d) lado += par(d, { jc: "center", depois: 40 }) + (im.legenda ? texto(im.legenda, { jc: "center", depois: 40 }, { tam: 18, italico: true }) : "");
      }
      const l = lado ? [2500, 3500, 3800] : [3600, 6000];
      const mescla = (k: number) => (lado
        ? [`<w:tc><w:tcPr><w:tcW w:w="${l[2]}" w:type="dxa"/><w:vMerge${k === 0 ? ' w:val="restart"' : ""}/><w:vAlign w:val="center"/></w:tcPr>${k === 0 ? lado : par("", { depois: 0 })}</w:tc>`]
        : []);
      return (e.titulo ? texto(e.titulo, { manter: true, jc: "left", depois: 60 }, { negrito: true }) : "")
        // keepNext em todas as linhas menos a última: a ficha não quebra entre páginas.
        + tabela(l, e.linhas.map(([a, b], k) => {
          const m = k < e.linhas.length - 1;
          // Linha sem valor = subtítulo dentro da ficha.
          if (!b) return linha([celula(tCel(a, { negrito: true }, "left", m), l[0] + l[1], { span: 2 }), ...mescla(k)]);
          return linha([celula(tCel(a + (a.endsWith(":") ? "" : ":"), { negrito: true }, "left", m), l[0]), celula(tCel(b, {}, "left", m), l[1]), ...mescla(k)]);
        }), { bordas: false });
    }
    case "tabela": {
      const n = e.cab.length;
      const l = e.larguras?.length === n ? e.larguras : Array.from({ length: n }, () => Math.floor(9800 / n));
      const tot = l.reduce((a, b) => a + b, 0);
      const linhas: string[] = [];
      if (e.titulo) linhas.push(linha([celula(tCel(e.titulo, { negrito: true }, "center"), tot, { span: n, fundo: AZUL })], true));
      linhas.push(linha(e.cab.map((c, i) => celula(tCel(c, { negrito: true }, "center"), l[i], { fundo: AZUL })), true));
      for (const r of e.linhas) linhas.push(linha(r.map((c, i) => celula(tCel(c, {}, "center"), l[i]))));
      return tabela(l, linhas);
    }
    case "barras": {
      // Gráfico em tabela: uma linha por nível, célula pintada onde a barra chega.
      const max = Math.max(1, ...e.itens.map((b) => b.valor));
      const passo = Math.ceil(max / 8), topo = Math.ceil(max / passo) * passo;
      const n = e.itens.length, EIXO = 500, VAO = n > 6 ? 120 : 300;
      const barra = Math.floor((9400 - EIXO - VAO * (n + 1)) / n);
      const larg = [EIXO, ...e.itens.flatMap(() => [VAO, barra]), VAO];
      const cel = (w: number, c: string, fundo?: string, v = "bottom") => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fundo}"/>` : ""}<w:vAlign w:val="${v}"/></w:tcPr>${c || par("", { depois: 0 })}</w:tc>`;
      const tr = (alt: number, cels: string[]) => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${alt}" w:hRule="${alt ? "exact" : "auto"}"/></w:trPr>${cels.join("")}</w:tr>`;
      const linhas: string[] = [];
      for (let nv = topo; nv >= passo; nv -= passo) linhas.push(tr(Math.round(2800 / (topo / passo)), [
        cel(EIXO, tCel(String(nv), { tam: 14, cor: "666666" }, "left"), "F7F7F7", "top"),
        ...e.itens.flatMap((b) => [cel(VAO, "", "F7F7F7"), cel(barra, "", b.valor > nv - passo ? "5B9EF5" : "F7F7F7")]), cel(VAO, "", "F7F7F7")]));
      linhas.push(tr(0, [cel(EIXO, tCel("0", { tam: 14, cor: "666666" }, "left"), "F7F7F7"),
        ...e.itens.flatMap((b) => [cel(VAO, "", "F7F7F7"), cel(barra, tCel(b.rotulo, { tam: n > 6 ? 12 : 14, cor: "555555" }, "center"), "F7F7F7")]), cel(VAO, "", "F7F7F7")]));
      return texto(e.titulo, { antes: 200, manter: true, jc: "left" }, { negrito: true, tam: 22 })
        + (e.nota ? texto(e.nota, { manter: true, jc: "left", depois: 80 }, { tam: 16, cor: "555555" }) : "")
        + tabela(larg, linhas, { bordas: false });
    }
    case "imagens": {
      const n = Math.max(1, Math.min(3, e.itens.length));
      const larg = Math.floor(LARGURA_UTIL / n);
      const max = n === 1 ? 5600 : larg - 300;
      const cels: string[] = [];
      for (const im of e.itens.slice(0, 3)) {
        const d = await ctx.midia.desenho(im.src, max, n === 1 ? 4300 : 3400);
        cels.push(celula(par(d, { jc: "center", depois: 40 }) + (im.legenda ? texto(im.legenda, { jc: "center", depois: 0 }, { tam: 18, italico: true }) : ""), larg));
      }
      const tab = tabela(Array(n).fill(larg), [linha(cels)], { bordas: false, espaco: !e.legenda });
      return e.legenda ? tab + texto(e.legenda, { jc: "center", depois: 200 }, { tam: 18, italico: true }) : tab;
    }
    case "pagina": {
      const d = await ctx.midia.desenho(e.src, LARGURA_UTIL, 11400);
      return d ? par(d, { jc: "center", depois: 0 }) : "";
    }
    case "check": {
      const l = [7400, 1200, 1200];
      const linhas = [linha([celula(tCel("Item", { negrito: true }, "center"), l[0], { fundo: AZUL }), celula(tCel("Responsabilidade", { negrito: true }, "center"), l[1] + l[2], { fundo: AZUL, span: 2 })], true)];
      for (const g of e.grupos) {
        linhas.push(linha([celula(tCel(g.titulo, { negrito: true }), l[0], { fundo: "F2F2F2" }), celula(tCel("ASP", { negrito: true }, "center"), l[1], { fundo: "F2F2F2" }), celula(tCel("CLIENTE", { negrito: true }, "center"), l[2], { fundo: "F2F2F2" })]));
        for (const r of g.linhas)
          linhas.push(linha([celula(tCel(r.texto), l[0]), celula(tCel(r.asp ? "X" : "-", {}, "center"), l[1]), celula(tCel(r.cliente ? "X" : "-", {}, "center"), l[2])]));
      }
      return tabela(l, linhas);
    }
    case "precos": {
      const u = !!e.comUnidade, lc = !!e.comLc;
      const desc = (u ? 5200 : 6600) - (lc ? 800 : 0);
      const l = [800, ...(lc ? [800] : []), desc, ...(u ? [1400] : []), 2400];
      const cab = ["Item", ...(lc ? ["LC"] : []), u ? "Serviço" : "Descrição", ...(u ? ["Unidade de Medida"] : []), u ? "Preço Unitário por unidade de medida" : "Preço do Item"];
      const linhas: string[] = [];
      // Cores da 55/MG/26: cabeçalho azul com letra branca, LC e preço em âmbar, total em cinza.
      const AZ = "0066FF", AMB = "FFC000", CZ = "D9D9D9", BR = { negrito: true, cor: "FFFFFF" };
      if (e.titulo) linhas.push(linha([celula(tCel(e.titulo, BR, "center"), 9800, { span: l.length, fundo: AZ })], true));
      linhas.push(linha(cab.map((c, k) => celula(tCel(c, BR, "center"), l[k], { fundo: AZ })), true));
      // Tabela curta: não quebra entre páginas (keepNext até a penúltima linha).
      e.itens.forEach((i, k) => {
        const m = !!e.total || k < e.itens.length - 1;
        linhas.push(linha([
          celula(tCel(i.n, {}, "center", m), l[0]),
          ...(lc ? [celula(tCel(i.lc || "", {}, "center", m), l[1], { fundo: AMB })] : []),
          celula(tCel(i.descricao, {}, "left", m), desc),
          ...(u ? [celula(tCel(i.unidade || "", {}, "center", m), 1400)] : []),
          celula(tCel(i.preco, {}, "right", m), l[l.length - 1], { fundo: AMB }),
        ]));
      });
      if (e.total) linhas.push(linha([celula("", l[0], { fundo: CZ }), celula(tCel(e.rotuloTotal || "Total", { negrito: true }, "right"), l.slice(1, -1).reduce((a, b) => a + b, 0), { fundo: CZ, ...(l.length > 3 ? { span: l.length - 2 } : {}) }), celula(tCel(e.total, { negrito: true }, "right"), l[l.length - 1], { fundo: AMB })]));
      return tabela(l, linhas);
    }
    case "valores": {
      const l = [6800, 3000];
      return (e.titulo ? texto(e.titulo, { manter: true, jc: "left" }, { negrito: true }) : "")
        + tabela(l, e.linhas.map(([a, b], k) => {
          const m = k < e.linhas.length - 1;
          return linha([celula(tCel(a, { negrito: true }, "left", m), l[0]), celula(tCel(b, { negrito: true }, "right", m), l[1])]);
        }));
    }
  }
}

async function corpo(d: DocumentoProposta, midia: Midia): Promise<string> {
  const x: string[] = [];
  if (d.rascunho) x.push(texto("RASCUNHO — PROPOSTA AINDA NÃO APROVADA, NÃO ENVIAR AO CLIENTE", { jc: "center", antes: 240 }, { negrito: true, cor: "C00000" }));
  // Carta
  x.push(quebraPagina());
  x.push(texto(d.carta.cidadeData, { jc: "right" }), vazio());
  x.push(texto("À", { jc: "left", depois: 0 }), texto(d.carta.cliente, { jc: "left", depois: 0 }, { negrito: true }));
  if (d.carta.att) x.push(vazio(), texto(`Att. ${d.carta.att}`, { jc: "left", depois: 0 }, { negrito: true }));
  x.push(vazio(), texto(d.carta.saudacao, { jc: "left" }), vazio());
  x.push(texto(d.carta.ref, { jc: "both" }, { negrito: true }), vazio());
  const ctxCarta = { sec: 0, sub: { n: 0 }, midia };
  for (const e of d.carta.elementos) x.push(await elemento(e, ctxCarta));
  x.push(vazio(), texto(d.carta.fecho, { jc: "left" }), vazio(), vazio());
  // Assinaturas
  const n = d.assinantes.length;
  const larg = Math.floor(LARGURA_UTIL / Math.max(1, n));
  // Tabela flutuante presa ao pé da área útil: a assinatura fica sempre no final da página.
  const noPe = (t: string) => t.replace("<w:tblPr>", '<w:tblPr><w:tblpPr w:leftFromText="141" w:rightFromText="141" w:vertAnchor="margin" w:horzAnchor="margin" w:tblpXSpec="center" w:tblpYSpec="bottom"/>');
  x.push(noPe(tabela(Array(n).fill(larg), [linha(d.assinantes.map((a, i) => {
    const jc: FormatoPar["jc"] = n > 1 && i === n - 1 ? "right" : "left";
    const l = [texto(a.nome, { jc, depois: 0 }, { negrito: true })];
    for (const v of [a.cargo, a.telefone, a.celular]) if (v) l.push(texto(v, { jc, depois: 0 }));
    return celula(l.join(""), larg);
  }))], { bordas: false })), vazio());
  // Seções
  for (let k = 0; k < d.secoes.length; k++) {
    const s = d.secoes[k];
    // Documentos da ASP: a seção começa em página nova, com o título junto da primeira página.
    const nova = k === 0 || s.elementos[0]?.t === "pagina";
    x.push(texto(`${k + 1}. ${s.titulo}`, { quebraAntes: nova, antes: nova ? 0 : 360, manter: true, jc: "left" }, { negrito: true, tam: 26 }));
    const ctx = { sec: k + 1, sub: { n: 0 }, midia };
    for (const e of s.elementos) x.push(await elemento(e, ctx));
  }
  return x.join("");
}

const ABSTRACT = `<w:abstractNum w:abstractNumId="${NUM_MARCADOR}"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val=""/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/></w:rPr></w:lvl></w:abstractNum>`;
const NUM = `<w:num w:numId="${NUM_MARCADOR}"><w:abstractNumId w:val="${NUM_MARCADOR}"/></w:num>`;

/** Troca {{CAMPO}}; sem valor, a linha da tabela da capa (Att., Tel., E-mail) sai. */
function preencherCapa(xml: string, campos: Record<string, string>): string {
  let out = xml;
  for (const [k, v] of Object.entries(campos)) {
    const marca = `{{${k}}}`;
    if (!out.includes(marca)) continue;
    if (!v.trim() && ["ATT", "TEL", "EMAIL"].includes(k)) {
      const i = out.indexOf(marca);
      const ini = Math.max(out.lastIndexOf("<w:tr>", i), out.lastIndexOf("<w:tr ", i));
      const fim = out.indexOf("</w:tr>", i) + "</w:tr>".length;
      if (ini >= 0 && fim > i) { out = out.slice(0, ini) + out.slice(fim); continue; }
    }
    out = out.split(marca).join(esc(v));
  }
  return out;
}

export async function gerarDocxProposta(d: DocumentoProposta): Promise<Buffer> {
  const zip = await JSZip.loadAsync(await lerModeloDocx());
  let doc = await zip.file("word/document.xml")!.async("string");
  doc = preencherCapa(doc, {
    TITULO: d.capa.titulo, MES_ANO: d.capa.mesAno, CLIENTE: d.capa.cliente, NUMERO: d.capa.numero,
    ATT: d.capa.att, TEL: d.capa.tel, EMAIL: d.capa.email,
  });
  const midia = new Midia();
  const gerado = await corpo(d, midia);
  const marcador = "<w:p><w:r><w:t>{{CORPO}}</w:t></w:r></w:p>";
  if (!doc.includes(marcador)) throw new Error("Modelo da proposta sem o marcador {{CORPO}}.");
  doc = doc.replace(marcador, () => gerado);
  zip.file("word/document.xml", doc);

  // Marcadores de lista
  let num = await zip.file("word/numbering.xml")!.async("string");
  if (!num.includes(`w:abstractNumId="${NUM_MARCADOR}"`)) {
    const iNum = num.indexOf("<w:num ");
    num = iNum >= 0 ? num.slice(0, iNum) + ABSTRACT + num.slice(iNum) : num.replace("</w:numbering>", ABSTRACT + "</w:numbering>");
    const fimNum = num.lastIndexOf("</w:num>");
    num = fimNum >= 0 ? num.slice(0, fimNum + 8) + NUM + num.slice(fimNum + 8) : num.replace("</w:numbering>", NUM + "</w:numbering>");
    zip.file("word/numbering.xml", num);
  }

  // Imagens
  if (midia.itens.length) {
    let rels = await zip.file("word/_rels/document.xml.rels")!.async("string");
    const novos = midia.itens.map((m) => `<Relationship Id="${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.nome}"/>`).join("");
    rels = rels.replace("</Relationships>", novos + "</Relationships>");
    zip.file("word/_rels/document.xml.rels", rels);
    for (const m of midia.itens) zip.file(`word/media/${m.nome}`, m.dados);
    let ct = await zip.file("[Content_Types].xml")!.async("string");
    for (const [ext, mime] of [["jpg", "image/jpeg"], ["png", "image/png"]] as const)
      if (midia.itens.some((m) => m.formato === ext) && !new RegExp(`Extension="${ext}"`, "i").test(ct))
        ct = ct.replace("</Types>", `<Default Extension="${ext}" ContentType="${mime}"/></Types>`);
    zip.file("[Content_Types].xml", ct);
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
