// Testes da proposta de envio (lib/propostas/envio): escolha dos textos pelos
// serviços, número NN/MG/AA, preços, stand-by e o Word gerado (XML válido,
// capa preenchida). Sem banco.
//
// Uso: npm run teste:proposta-envio   (ou node scripts/testar-proposta-envio.js)
// Com SAIDA=pasta, grava os .docx e .pdf de exemplo nessa pasta para conferir.

const path = require("path");
const fs = require("fs");
const Module = require("module");
const ts = require("typescript");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const RAIZ = path.resolve(__dirname, "..");
process.chdir(RAIZ);
const resolverOriginal = Module._resolveFilename;
Module._resolveFilename = function (pedido, ...resto) {
  if (pedido.startsWith("@/")) pedido = path.join(RAIZ, pedido.slice(2));
  return resolverOriginal.call(this, pedido, ...resto);
};
for (const ext of [".ts", ".tsx"]) {
  require.extensions[ext] = (mod, arquivo) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(arquivo, "utf8"), {
      fileName: arquivo,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    mod._compile(outputText, arquivo);
  };
}

const JSZip = require("jszip");
const { calcularProposta } = require(path.join(RAIZ, "lib/propostas/calculo.ts"));
const { montarDocumento, modulosDaProposta, numeroDaProposta, sugestaoStandby } = require(path.join(RAIZ, "lib/propostas/envio/montar.ts"));
const { BLOCOS_PADRAO } = require(path.join(RAIZ, "lib/propostas/envio/blocos-padrao.ts"));
const { gerarDocxProposta } = require(path.join(RAIZ, "lib/propostas/envio/docx.ts"));
const { gerarPdfEnvio } = require(path.join(RAIZ, "lib/propostas/envio/pdf.tsx"));

const P = {};
for (const f of ["20261204100000_asp_precificacao_parametros.sql", "20261207100000_asp_propostas.sql"]) {
  const sql = fs.readFileSync(path.join(RAIZ, "supabase/migrations", f), "utf8");
  for (const m of sql.matchAll(/\('([a-z_]+)',\s*'[a-z_]+',\s*'[^']*',\s*([\d.]+),/g)) P[m[1]] = Number(m[2]);
}

const DIRETOR = { nome: "Eng. Paulo Augusto Martinez", cargo: "Diretor", telefone: "11 4025-2139", celular: "11 9 8193-5612" };
const VENDAS = { nome: "Analista de Vendas Teste", cargo: "Analista de Vendas", telefone: "11 4025-2139", celular: "11 9 0000-0000" };

const exemploBase = (...a) => exemplo(...a);
function exemplo(questionarios, extra = {}) {
  const resultado = calcularProposta({ parametros: P, questionarios, distanciaKm: 100, margemPct: 25 });
  return montarDocumento({
    titulo: "Tanque de água potável", cliente: "Cliente Exemplo Ltda.", local: "Hortolândia / SP", data: "2026-12-07",
    numero: 85, numeroAno: 2026, numeroRevisao: 1, sigla: "MG", validadeDias: 30, condicoes: null, rascunho: false,
    questionarios, resultado, blocos: BLOCOS_PADRAO, dados: {}, diretor: DIRETOR, assinante: VENDAS, ...extra,
  });
}

const AGUA = { id: "qa", tipo: "agua", respostas: {
  servicos: ["inspecao_visual", "batimetria", "limpeza"], consumo_humano: "sim",
  equipamentos: [{ tag: "TQ-01", formato: "circular", diametro: "12", altura: "8", sedimentos: "20", boca_visita: "60" }],
} };
const TORRE = { id: "qt", tipo: "torre", respostas: {
  servicos: ["visual_batimetria", "limpeza"], descarte: "separacao", seg_hora_inicio: "8", seg_hora_fim: "17",
  equipamentos: [{ tag: "TR-1", celulas: "4", comprimento: "25", largura: "18", sedimentos: "50" }],
} };
const COSTADO = { id: "qc", tipo: "costado", respostas: { faces: ["costado", "teto"], equipamentos: [{ tag: "TQ-111", diametro: "16", altura: "14,8" }] } };
const PIG = { id: "qp", tipo: "pig", respostas: { proposito_limpeza: ["limpeza"], proposito_inspecao: ["perda_metal"], equipamentos: [{ tag: "Duto 8”", diametro: "203", comprimento: "4500" }] } };
const DUTO = { id: "qd", tipo: "dutos", respostas: { proposito: ["trinca"], equipamentos: [{ tag: "Adutora", diametro: "1000", comprimento: "370", material: "ferro" }] } };

const textoDe = (doc) => JSON.stringify(doc);

test("número da proposta: NN/MG/AA e revisão", () => {
  assert.equal(numeroDaProposta(85, 2026, "MG", 1), "85/MG/26");
  assert.equal(numeroDaProposta(7, 2027, "MG", 1), "07/MG/27");
  assert.equal(numeroDaProposta(28, 2026, "MG", 2), "28/MG/26 Rev1");
  assert.equal(numeroDaProposta(null, null, "MG", 1), "");
});

test("água potável: inspeção, batimetria, limpeza e sanitização", () => {
  const r = calcularProposta({ parametros: P, questionarios: [AGUA], distanciaKm: 100, margemPct: 25 });
  const m = modulosDaProposta([AGUA], r.itens);
  for (const k of ["vro", "vro_inspecao", "insp_tanque", "batimetria", "vro_limpeza", "limpeza_tanque", "sanitizacao"]) assert.ok(m.has(k), k);
  assert.ok(!m.has("costado") && !m.has("pig"));
  const doc = exemplo([AGUA]);
  assert.match(doc.capa.titulo, /Inspeção Visual, Batimetria e Limpeza em Tanque de Água Potável com Veículo Remotamente Operado/);
  assert.equal(doc.capa.numero, "85/MG/26");
  const titulos = doc.secoes.map((s) => s.titulo);
  assert.deepEqual(titulos, ["INTRODUÇÃO DA TÉCNICA", "DADOS DOS EQUIPAMENTOS", "ESCOPO DA PROPOSTA", "PREMISSAS", "CHECK LIST DAS ATIVIDADES",
    "DESMOBILIZAÇÃO DE EQUIPAMENTO E PESSOAL", "PREÇOS", "FORNECIMENTOS", "STAND BY / DIÁRIA EXTRA", "TERMOS E CONDIÇÕES", "EQUIPAMENTOS"]);
  // Nota da medição: sempre presente, com o período informado (padrão 30 dias).
  assert.match(JSON.stringify(doc.secoes.find((s) => s.titulo === "TERMOS E CONDIÇÕES")), /superior a 30 dias, .* a cada período de 30 dias/);
  assert.match(JSON.stringify(exemplo([AGUA], { dados: { diasMedicao: 15 } }).secoes.find((s) => s.titulo === "TERMOS E CONDIÇÕES")), /superior a 15 dias, .* a cada período de 15 dias/);
  const t = textoDe(doc);
  assert.match(t, /ANSI\/AWWA C652-19/);
  assert.match(t, /C-Scan/);
  assert.doesNotMatch(t, /ATEX/, "texto do costado não entra");
  // Check list: Segurança por último, sem grupo repetido.
  const check = doc.secoes.find((s) => s.titulo.startsWith("CHECK")).elementos[0];
  const grupos = check.grupos.map((g) => g.titulo);
  assert.equal(grupos[grupos.length - 1], "Segurança do trabalho");
  assert.equal(new Set(grupos).size, grupos.length);
  // Premissas numa lista só, sem repetição.
  const prem = doc.secoes.find((s) => s.titulo === "PREMISSAS").elementos.filter((e) => e.t === "lista");
  assert.equal(prem.length, 1);
  // Assinaturas: diretor + quem gera.
  assert.deepEqual(doc.assinantes.map((a) => a.nome), [DIRETOR.nome, VENDAS.nome]);
});

test("preços: total do cálculo e stand-by sugerido", () => {
  const r = calcularProposta({ parametros: P, questionarios: [AGUA], distanciaKm: 100, margemPct: 25 });
  const doc = exemplo([AGUA]);
  const precos = doc.secoes.find((s) => s.titulo === "PREÇOS").elementos.find((e) => e.t === "precos");
  assert.equal(precos.total, `R$ ${r.totais.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  const sb = sugestaoStandby(r);
  assert.ok(sb.em > 0 && sb.fora > 0 && sb.fora < sb.em);
  const doc2 = exemplo([AGUA], { dados: { standbyEmOperacao: 5000, standbyForaOperacao: 3000, pagamento: "50% na assinatura;\n50% na entrega." } });
  const t = textoDe(doc2);
  assert.match(t, /R\$ 5\.000,00/);
  assert.match(t, /50% na assinatura/);
});

test("tabela de preços como a 55/MG/26 Rev2: mobilização e desmobilização, R$/m³ com a inspeção dentro", async () => {
  // Limpeza da torre vem opcional (depende da batimetria): aqui o cliente contrata tudo.
  const r0 = calcularProposta({ parametros: P, questionarios: [TORRE], distanciaKm: 100, margemPct: 25, ajustes: { mobilizacao: { fretes: { porFase: false } } } });
  const ajustes = { mobilizacao: { fretes: { porFase: false } }, [r0.itens.find((i) => i.servico === "limpeza").id]: { opcional: false } };
  const r = calcularProposta({ parametros: P, questionarios: [TORRE], distanciaKm: 100, margemPct: 25, ajustes });
  const exemplo = (qs, extra) => exemploBase(qs, { resultado: r, ...extra });
  const mob = r.itens.find((i) => i.id === "mobilizacao");
  const limp = r.itens.find((i) => i.servico === "limpeza");
  const insp = r.itens.filter((i) => i.tipo === "servico" && i.servico !== "limpeza");
  assert.ok(insp.length && limp.sedimento.volume > 0);
  const dados = { mobDesmobSeparadas: true, precoPorM3: true, embutirInspecao: true };
  const doc = exemplo([TORRE], { dados });
  const tab = doc.secoes.find((s) => s.titulo === "PREÇOS").elementos.find((e) => e.t === "precos");
  const moeda = (n) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  assert.equal(tab.comUnidade, true);
  assert.deepEqual(tab.itens.map((i) => i.unidade), ["R$/unidade", "R$/m³", "R$/unidade"]);
  assert.match(tab.itens[0].descricao, /^Mobilização/);
  assert.match(tab.itens[2].descricao, /^Desmobilização/);
  const metade = Math.round(mob.preco / 2 * 100) / 100;
  assert.equal(tab.itens[0].preco, moeda(metade));
  assert.equal(tab.itens[2].preco, moeda(Math.round((mob.preco - metade) * 100) / 100));
  // m³: limpeza + inspeção do mesmo equipamento, dividido pelo volume.
  const precoM3 = Math.round((limp.preco + insp.reduce((s, i) => s + i.preco, 0)) / limp.sedimento.volume * 100) / 100;
  assert.equal(tab.itens[1].preco, moeda(precoM3));
  // Texto e cabeçalho da proposta-modelo: sem linha de título, sem o equipamento; a inspeção vai em nota.
  assert.equal(tab.itens[1].descricao, "Valor total do metro cúbico de lodo");
  assert.equal(tab.titulo, undefined);
  assert.match(JSON.stringify(doc.secoes.find((s) => s.titulo === "PREÇOS").elementos), /O valor do metro cúbico de lodo inclui /);
  assert.match(tab.rotuloTotal, /^Total consolidado para .* m³$/);
  assert.equal(tab.total, moeda(r.totais.preco), "o total não muda");
  // Limpeza opcional: R$/m³ na tabela dos opcionais; a inspeção fica na principal.
  const op = exemploBase([TORRE], { dados, resultado: r0 }).secoes.find((s) => s.titulo === "PREÇOS").elementos.filter((e) => e.t === "precos");
  assert.equal(op.length, 2);
  assert.deepEqual(op[1].itens.map((i) => i.unidade), ["R$/m³"]);
  assert.ok(!op[1].itens[0].descricao.includes("inclui"));
  // Prazo: só os dias dos serviços (sem mobilização, desmobilização e integração).
  const diasServ = r.itens.filter((i) => i.tipo === "servico" && !i.removido && !i.opcional).reduce((s, i) => s + i.dias, 0);
  assert.ok(diasServ < r.totais.prazoDias);
  assert.match(textoDe(doc), new RegExp(`Considerado o prazo de ${diasServ} dias para a execução dos serviços, sem contar mobilização e desmobilização;`));
  assert.ok(doc.secoes.find((s) => s.titulo === "TERMOS E CONDIÇÕES").elementos.some((x) => x.t === "termo" && x.titulo === "Prazo de execução" && x.valor === `${diasServ} dias`));
  // Sem as opções: tabela como antes.
  const antes = exemplo([TORRE]).secoes.find((s) => s.titulo === "PREÇOS").elementos.find((e) => e.t === "precos");
  assert.equal(antes.comUnidade, false);
  assert.equal(antes.itens.length, r.itens.filter((i) => !i.removido && !i.opcional).length);
  // Stand-by por fase.
  const sbEls = doc.secoes.find((s) => s.titulo.startsWith("STAND BY")).elementos.filter((e) => e.t === "valores");
  assert.equal(sbEls.length, 2);
  assert.match(sbEls[0].titulo, /^1ª Fase/);
  assert.match(sbEls[1].titulo, /^2ª Fase/);
  const sb = sugestaoStandby(r);
  assert.ok(sb.fase2.em > 0 && sb.fase2.fora < sb.fase2.em);
  const doc2 = exemplo([TORRE], { dados: { ...dados, standbyFase2EmOperacao: 46200, standbyFase2ForaOperacao: 32400 } });
  assert.match(textoDe(doc2), /R\$ 46\.200,00/);
  // Word e PDF geram com a coluna de unidade.
  const docx = await gerarDocxProposta(doc);
  const xml = await (await JSZip.loadAsync(docx)).file("word/document.xml").async("string");
  assert.match(xml, /Unidade de Medida/);
  assert.match(xml, /R\$\/m³/);
  const pdf = await gerarPdfEnvio(doc);
  assert.ok(pdf.length > 1000);
});

test("documento como a 55/MG/26 Rev2: escopo com o sedimento do cálculo, estimativa, LC, cronograma e histórico", async () => {
  const r0 = calcularProposta({ parametros: P, questionarios: [TORRE], distanciaKm: 1900, margemPct: 25 });
  const idL = r0.itens.find((i) => i.servico === "limpeza").id;
  const ajustes = { mobilizacao: { fretes: { porFase: false } }, [idL]: { opcional: false, sedimento: { area: 996.8, alturaCm: 25.4815, vazao: 1.2 }, justificativa: "batimetria" } };
  const r = calcularProposta({ parametros: P, questionarios: [TORRE], distanciaKm: 1900, margemPct: 25, ajustes });
  const doc = exemploBase([TORRE], { resultado: r, dados: { codigoServico: "7.10", precoPorM3: true, mobDesmobSeparadas: true, embutirInspecao: true, comCronograma: true, comHistorico: true, codigoNosTermos: true } });
  const sec = (t) => doc.secoes.find((s) => s.titulo === t);
  const txt = (t) => JSON.stringify(sec(t));
  // Escopo: a altura de sedimento é a do cálculo (não a do questionário) e a área informada aparece.
  assert.match(txt("ESCOPO DA PROPOSTA"), /25,48 cm/);
  assert.match(txt("ESCOPO DA PROPOSTA"), /Área considerada para a limpeza[^"]*996,8 m²/);
  // Preços: estimativa com caminhões, coluna LC e observações da Rev2.
  assert.match(txt("PREÇOS"), /Estimativa de sedimentos:\*\* até 25 cm – 254 m³ \(equivalente a 43 caminhões de 6 m³\)/);
  const tab = sec("PREÇOS").elementos.find((x) => x.t === "precos");
  assert.ok(tab.comLc && tab.itens.every((i) => i.lc === "7.10"));
  assert.match(txt("PREÇOS"), /ultrapasse 25 cm, a Contratada irá informar o prazo e o preço excedente/);
  assert.doesNotMatch(txt("PREÇOS"), /Após a batimetria, a Contratada irá confirmar/);
  assert.match(txt("PREÇOS"), /segunda a sábado/);
  // Premissas: uma distância de descarte só (50 m na torre).
  assert.doesNotMatch(txt("PREMISSAS"), /30 metros/);
  assert.match(txt("PREMISSAS"), /50 metros/);
  // Torre: 2 sistemas de elevação e poço (sem o texto do tanque); equipe do cálculo; 02 talhas.
  assert.match(txt("PREMISSAS"), /2 \(dois\) sistemas de elevação/);
  assert.doesNotMatch(txt("PREMISSAS"), /irá fornecer o sistema de elevação/);
  assert.match(txt("PREMISSAS"), /poço de 2 m × 2 m × 1,5 m/);
  assert.match(txt("PREMISSAS"), /Equipe de trabalho composta por até \d+ profissionais/);
  assert.match(txt("FORNECIMENTOS"), /02 Talhas para carga de 250 kg/);
  const agua = exemploBase([AGUA]);
  assert.match(JSON.stringify(agua.secoes.find((s) => s.titulo === "PREMISSAS")), /irá fornecer o sistema de elevação/);
  assert.match(JSON.stringify(agua.secoes.find((s) => s.titulo === "FORNECIMENTOS")), /01 Talha para carga de 250 kg/);
  assert.doesNotMatch(JSON.stringify(agua), /\{talhas\}|\{volume\}/);
  // Fornecimentos: bags para o volume do cálculo.
  assert.match(txt("FORNECIMENTOS"), /Bags filtrantes para 254 m³ de resíduos/);
  assert.match(txt("FORNECIMENTOS"), /10 Lances de mangotes/);
  // Cronograma: mobilização, serviços, desmobilização e total = prazo.
  const cr = sec("CRONOGRAMA E HISTOGRAMA").elementos.find((x) => x.t === "tabela");
  assert.deepEqual(cr.cab, ["Etapa", "Atividade", "Duração"]);
  assert.match(cr.linhas[0][1], /^Mobilização/);
  assert.match(cr.linhas[cr.linhas.length - 2][1], /^Desmobilização/);
  assert.deepEqual(cr.linhas[cr.linhas.length - 1].slice(1), ["Total", `${r.totais.prazoDias.toLocaleString("pt-BR")} dias`]);
  assert.match(txt("CRONOGRAMA E HISTOGRAMA"), /Mão de obra/);
  // Histograma: uma barra por etapa do cronograma, com as pessoas da equipe.
  const hg = sec("CRONOGRAMA E HISTOGRAMA").elementos.find((x) => x.t === "barras");
  assert.equal(hg.titulo, "Histograma de Mão de Obra");
  assert.equal(hg.itens.length, cr.linhas.length - 1);
  assert.equal(hg.itens[0].rotulo, "Mobilização");
  assert.ok(hg.itens.every((b) => b.valor > 0));
  // Termos: código do serviço. Histórico e aplicações típicas.
  assert.ok(sec("TERMOS E CONDIÇÕES").elementos.some((x) => x.t === "termo" && x.titulo === "Código do serviço" && x.valor === "7.10"));
  assert.match(txt("HISTÓRICO E CAPACIDADE DA ASP"), /mais de 20 anos/);
  assert.match(txt("INTRODUÇÃO DA TÉCNICA"), /Aplicações típicas da tecnologia/);
  // Sem código e sem cronograma: nada disso aparece. Tanque de água continua com 30 m.
  const sem = exemploBase([TORRE], { resultado: r, dados: { codigoServico: "7.10" } });
  assert.ok(!sem.secoes.some((s) => s.titulo === "CRONOGRAMA E HISTOGRAMA" || s.titulo === "HISTÓRICO E CAPACIDADE DA ASP"), "seções opcionais vêm desligadas");
  assert.ok(!sem.secoes.find((s) => s.titulo === "TERMOS E CONDIÇÕES").elementos.some((x) => x.t === "termo" && x.titulo === "Código do serviço"));
  assert.ok(sem.secoes.find((s) => s.titulo === "PREÇOS").elementos.find((x) => x.t === "precos").comLc, "o código continua na coluna LC");
  // Fotos ao lado das características e imagens da filtragem, decantação e anexos.
  const fichas = sem.secoes.find((s) => s.titulo === "DADOS DOS EQUIPAMENTOS").elementos.filter((x) => x.t === "ficha");
  assert.ok(fichas.length >= 4 && fichas.every((f) => f.imagens && f.imagens.length), "toda ficha de equipamento tem foto ao lado");
  assert.match(JSON.stringify(sem.secoes.find((s) => s.titulo === "ESCOPO DA PROPOSTA")), /torre-filtragem-layout.*decantacao-9/);
  assert.match(JSON.stringify(sem.secoes.find((s) => s.titulo === "EQUIPAMENTOS")), /anexo-pau-de-carga.*unidade-movel/);
  const sem2 = exemploBase([TORRE], { resultado: r, dados: {} });
  assert.ok(!sem2.secoes.find((s) => s.titulo === "PREÇOS").elementos.find((x) => x.t === "precos").comLc);
  assert.match(JSON.stringify(exemploBase([AGUA]).secoes.find((s) => s.titulo === "PREMISSAS")), /30 metros/);
  // Word e PDF com a coluna LC e o cronograma.
  const docx = await gerarDocxProposta(doc);
  const xmlDoc = await (await JSZip.loadAsync(docx)).file("word/document.xml").async("string");
  assert.match(xmlDoc, /Código do serviço/);
  assert.match(xmlDoc, />LC</);
  assert.ok((await gerarPdfEnvio(doc)).length > 10000);
});

test("biblioteca: bloco ligado/desligado à mão", () => {
  const off = exemplo([AGUA], { dados: { blocos: { "padrao:escopo-sanitizacao": false, "padrao:equip-vro-limpeza-compacto": true } } });
  const t = textoDe(off);
  assert.doesNotMatch(t, /ANSI\/AWWA/);
  assert.match(t, /VRO para limpeza \(compacto\)/);
});

test("outros serviços: torre, costado, pig e crawler", () => {
  const torre = textoDe(exemplo([TORRE]));
  assert.match(torre, /Cagebags filtrantes/);
  assert.match(torre, /Torre de Resfriamento/);
  const cost = textoDe(exemplo([COSTADO]));
  assert.match(cost, /ATEX/);
  assert.doesNotMatch(cost, /sala de controle/);
  const pig = textoDe(exemplo([PIG]));
  assert.match(pig, /MFL/);
  const duto = textoDe(exemplo([DUTO]));
  assert.match(duto, /crawler RI 6/);
});

test("Word: XML válido, capa preenchida e imagens registradas", async () => {
  const doc = exemplo([AGUA, COSTADO], { dados: { att: "Fulano", tel: "" } });
  const buf = await gerarDocxProposta(doc);
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("word/document.xml").async("string");
  assert.ok(!xml.includes("{{"), "sobrou marcador");
  assert.ok(xml.includes("85/MG/26"));
  assert.ok(!xml.includes(">Tel.:<"), "linha de telefone vazia sai");
  assert.ok(xml.includes("<w:sectPr"), "seção final (cabeçalho/rodapé) mantida");
  const rels = await zip.file("word/_rels/document.xml.rels").async("string");
  const ids = [...xml.matchAll(/r:embed="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 5);
  for (const id of ids) assert.ok(rels.includes(`Id="${id}"`), id);
  const num = await zip.file("word/numbering.xml").async("string");
  assert.ok(num.indexOf('w:abstractNumId="9001"') < num.indexOf('<w:num w:numId="9001"'));
  if (process.env.SAIDA) fs.writeFileSync(path.join(process.env.SAIDA, "exemplo.docx"), buf);
});

test("PDF: gera o documento", async () => {
  const doc = exemplo([AGUA, TORRE]);
  const pdf = await gerarPdfEnvio(doc);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  if (process.env.SAIDA) fs.writeFileSync(path.join(process.env.SAIDA, "exemplo.pdf"), pdf);
});

// ── Biblioteca de textos (tela da Gerência) ──────────────────────────────
const { normalizarBloco, normalizarConfig, rotuloBloco } = require(path.join(RAIZ, "lib/propostas/envio/biblioteca.ts"));

test("Biblioteca: os textos padrão passam pela validação sem mudar", () => {
  const imagens = new Set(fs.readdirSync(path.join(RAIZ, "lib/propostas/modelo/imagens")));
  const ids = new Set();
  for (const b of BLOCOS_PADRAO) {
    const r = normalizarBloco(b);
    assert.ok(!("erro" in r), `${b.id}: ${r.erro}`);
    assert.deepEqual(r.bloco.conteudo, b.conteudo, b.id);
    assert.deepEqual(r.bloco.modulos, b.modulos, b.id);
    assert.equal(r.bloco.id, b.id);
    assert.ok(/^[A-Za-z0-9:-]{1,80}$/.test(b.id), `id fora do formato do banco: ${b.id}`);
    assert.ok(!ids.has(b.id), `id repetido: ${b.id}`); ids.add(b.id);
    assert.ok(rotuloBloco(b) && rotuloBloco(b) !== b.id, `sem nome na lista: ${b.id}`);
    for (const e of b.conteudo) if (e.t === "imagens") for (const im of e.itens) assert.ok(imagens.has(im.src.replace("modelo:", "")), `foto ausente: ${im.src}`);
  }
});

test("Biblioteca: recusa bloco inválido e limpa o que vem da tela", () => {
  assert.match(normalizarBloco({ secao: "xyz", conteudo: [{ t: "p", texto: "a" }] }).erro, /seção/);
  assert.match(normalizarBloco({ secao: "escopo", conteudo: [] }).erro, /vazio/);
  assert.match(normalizarBloco({ secao: "escopo", conteudo: [{ t: "precos", itens: [] }] }).erro, /tipo inválido/);
  assert.match(normalizarBloco({ secao: "escopo", conteudo: [{ t: "imagens", itens: [{ src: "../../etc/passwd" }] }] }).erro, /foto/);
  assert.match(normalizarBloco({ secao: "escopo", conteudo: [{ t: "p", texto: "  " }] }).erro, /preencha/);
  const r = normalizarBloco({
    id: "b:1", secao: "premissas", modulos: ["vro", "inexistente", "vro"], titulo: "  ", ordem: "15", ativo: false,
    conteudo: [
      { t: "lista", itens: ["um", "", " dois "] },
      { t: "ficha", titulo: "", linhas: [["Peso", "10 kg"], ["", ""]] },
      { t: "tabela", cab: ["A", "B"], linhas: [["1"], ["", ""], ["x", "y", "z"]] },
      { t: "check", grupos: [{ titulo: "Segurança", linhas: [{ texto: "EPI", asp: 1, cliente: 0 }, { texto: "" }] }, { titulo: "Vazio", linhas: [] }] },
    ],
  });
  assert.ok(!("erro" in r), r.erro);
  assert.deepEqual(r.bloco.modulos, ["vro"]);
  assert.equal(r.bloco.titulo, null);
  assert.equal(r.bloco.ordem, 15);
  assert.equal(r.bloco.ativo, false);
  assert.deepEqual(r.bloco.conteudo[0], { t: "lista", itens: ["um", "dois"] });
  assert.deepEqual(r.bloco.conteudo[1], { t: "ficha", linhas: [["Peso", "10 kg"]] });
  assert.deepEqual(r.bloco.conteudo[2], { t: "tabela", cab: ["A", "B"], linhas: [["1", ""], ["x", "y"]] });
  assert.deepEqual(r.bloco.conteudo[3], { t: "check", grupos: [{ titulo: "Segurança", linhas: [{ texto: "EPI", asp: true, cliente: false }] }] });
});

test("Biblioteca: configuração (sigla, diretor, número inicial)", () => {
  const ok = normalizarConfig({ sigla: " mg ", diretor: { nome: "Fulano", cargo: "Diretor" }, numeroInicial: { 2026: "85", 2027: "" } });
  assert.deepEqual(ok.config, { sigla: "MG", diretor: { nome: "Fulano", cargo: "Diretor", telefone: "", celular: "" }, numeroInicial: { 2026: 85 } });
  assert.match(normalizarConfig({ sigla: "M1", diretor: { nome: "x" } }).erro, /Sigla/);
  assert.match(normalizarConfig({ sigla: "MG", diretor: {} }).erro, /diretor/);
  assert.match(normalizarConfig({ sigla: "MG", diretor: { nome: "x" }, numeroInicial: { 2026: "0" } }).erro, /2026/);
  assert.match(normalizarConfig({ sigla: "MG", diretor: { nome: "x" }, numeroInicial: { abc: 1 } }).erro, /Ano/);
});

// ── Fotos enviadas para a biblioteca ─────────────────────────────────────
const { RE_IMAGEM, caminhoFoto } = require(path.join(RAIZ, "lib/propostas/envio/biblioteca.ts"));
const { conferirFoto } = require(path.join(RAIZ, "lib/propostas/envio/arquivos.ts"));
const FOTO_ID = "0b6f1c2e-4a5d-4e6f-8a9b-0c1d2e3f4a5b";
const JPG = fs.readFileSync(path.join(RAIZ, "lib/propostas/modelo/imagens/crawler-1.jpg"));

test("Fotos: nome, caminho no storage e conferência do arquivo", () => {
  assert.ok(RE_IMAGEM.test(`foto:${FOTO_ID}.jpg`));
  assert.ok(RE_IMAGEM.test("modelo:crawler-1.jpg"));
  for (const ruim of ["foto:../x.jpg", `foto:${FOTO_ID}.gif`, "foto:abc.jpg", "http://x/y.jpg", `foto:${FOTO_ID}.jpg/../a`]) assert.ok(!RE_IMAGEM.test(ruim), ruim);
  assert.equal(caminhoFoto(`foto:${FOTO_ID}.jpg`), `propostas/biblioteca/${FOTO_ID}.jpg`);
  assert.equal(caminhoFoto("modelo:crawler-1.jpg"), null);
  assert.equal(conferirFoto(JPG, 4e6).formato, "jpg");
  assert.match(conferirFoto(Buffer.from("GIF89a....................."), 4e6).erro, /JPEG ou PNG/);
  assert.match(conferirFoto(JPG, 10).erro, /grande/);
  assert.match(conferirFoto(Buffer.alloc(0), 4e6).erro, /vazio/);
  const r = normalizarBloco({ secao: "anexos", conteudo: [{ t: "imagens", itens: [{ src: `foto:${FOTO_ID}.jpg`, legenda: "Nova" }] }] });
  assert.ok(!("erro" in r), r.erro);
});

test("Fotos: a foto enviada entra no Word e no PDF (storage simulado)", async () => {
  // Simula lib/processos/arquivos (storage) para o import tardio de lerImagem.
  const alvo = path.join(RAIZ, "lib/processos/arquivos.ts");
  const pedidos = [];
  require.cache[alvo] = { id: alvo, filename: alvo, loaded: true, exports: { baixarArquivo: async (c) => { pedidos.push(c); return JPG; } } };
  const bloco = { id: "b:foto", secao: "anexos", modulos: ["geral"], titulo: null, ordem: 99999, ativo: true,
    conteudo: [{ t: "imagens", itens: [{ src: `foto:${FOTO_ID}.jpg`, legenda: "Foto enviada" }] }] };
  const doc = exemplo([AGUA], { blocos: [...BLOCOS_PADRAO, bloco] });
  const zip = await JSZip.loadAsync(await gerarDocxProposta(doc));
  const xml = await zip.file("word/document.xml").async("string");
  assert.ok(xml.includes("Foto enviada"));
  assert.deepEqual(pedidos, [`propostas/biblioteca/${FOTO_ID}.jpg`]);
  const tamanhos = await Promise.all(Object.values(zip.files).filter((f) => f.name.startsWith("word/media/")).map((f) => f.async("nodebuffer").then((b) => b.length)));
  assert.ok(tamanhos.includes(JPG.length), "a foto foi embutida no Word");
  const pdf = await gerarPdfEnvio(doc);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  delete require.cache[alvo];
});

test("Desenho do cliente: anexo do questionário entra no Escopo, depois da tabela (storage simulado)", async () => {
  const { RE_ANEXO } = require(path.join(RAIZ, "lib/propostas/envio/arquivos.ts"));
  const Q = "11111111-2222-4333-8444-555555555555";
  const src = `anexo:${Q}/${FOTO_ID}.png`;
  assert.ok(RE_ANEXO.test(src));
  for (const ruim of [`anexo:${Q}/../x.png`, `anexo:${Q}/${FOTO_ID}.pdf`, `anexo:${FOTO_ID}.png`, `anexo:${Q}/${FOTO_ID}.png/..`]) assert.ok(!RE_ANEXO.test(ruim), ruim);
  // Um PNG maior que o limite de 1600 px: tem de sair reduzido e em JPEG.
  const sharp = require("sharp");
  const grande = await sharp({ create: { width: 2400, height: 1200, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.5 } } }).png().toBuffer();
  const alvo = path.join(RAIZ, "lib/processos/arquivos.ts");
  const pedidos = [];
  require.cache[alvo] = { id: alvo, filename: alvo, loaded: true, exports: { baixarArquivo: async (c) => { pedidos.push(c); return grande; } } };
  const doc = exemplo([AGUA], { imagensCliente: [{ src, legenda: "Desenho do tanque" }] });
  const escopo = doc.secoes.find((s) => /ESCOPO/.test(s.titulo)).elementos;
  const iTab = escopo.findIndex((e) => e.t === "tabela"), iImg = escopo.findIndex((e) => e.t === "imagens" && e.itens.some((i) => i.src === src));
  assert.ok(iTab >= 0 && iImg > iTab, "o desenho vem depois da tabela do equipamento");
  const { lerImagem } = require(path.join(RAIZ, "lib/propostas/envio/arquivos.ts"));
  const lida = await lerImagem(src);
  assert.deepEqual(pedidos, [`questionarios/${Q}/${FOTO_ID}.png`]);
  assert.equal(lida.formato, "jpg");
  assert.deepEqual([lida.largura, lida.altura], [1600, 800]);
  const xml = await (await JSZip.loadAsync(await gerarDocxProposta(doc))).file("word/document.xml").async("string");
  assert.ok(xml.includes("Desenho do tanque"));
  assert.equal((await gerarPdfEnvio(doc)).subarray(0, 4).toString(), "%PDF");
  // Sem imagens escolhidas, o Escopo não muda.
  assert.ok(!JSON.stringify(exemplo([AGUA]).secoes).includes("anexo:"));
  delete require.cache[alvo];
});

test("C-Scan de exemplo: circular para tanque circular, retangular para torre e tanque retangular", () => {
  const { tanqueCircular } = require(path.join(RAIZ, "lib/propostas/envio/montar.ts"));
  const fontes = (doc) => JSON.stringify(doc.secoes).match(/modelo:cscan[a-z-]*\.jpg/g) || [];
  assert.ok(tanqueCircular([AGUA]));
  assert.deepEqual(fontes(exemplo([AGUA])), ["modelo:cscan-circular.jpg"]);
  const RET = { ...AGUA, respostas: { ...AGUA.respostas, equipamentos: [{ ...AGUA.respostas.equipamentos[0], formato: "retangular", comprimento: "10", largura: "5" }] } };
  assert.ok(!tanqueCircular([RET]));
  assert.deepEqual(fontes(exemplo([RET])), ["modelo:cscan.jpg"]);
  assert.ok(!tanqueCircular([TORRE]) && !tanqueCircular([AGUA, TORRE]) && !tanqueCircular([]));
});

test("C-Scan circular: imagem própria, diferente da retangular", async () => {
  const { lerImagem } = require(path.join(RAIZ, "lib/propostas/envio/arquivos.ts"));
  const circ = await lerImagem("modelo:cscan-circular.jpg");
  const ret = await lerImagem("modelo:cscan.jpg");
  assert.ok(circ && ret && !circ.dados.equals(ret.dados), "o tanque circular tem o seu próprio C-Scan");
});

test("Check list da proposta: o ajuste do Comercial substitui o padrão", () => {
  const padrao = exemplo([AGUA]).secoes.find((s) => s.titulo === "CHECK LIST DAS ATIVIDADES").elementos;
  assert.equal(padrao.length, 1);
  assert.ok(padrao[0].grupos.length > 1, "o padrão vem da biblioteca");
  const meu = [{ titulo: "Aspectos Gerais", linhas: [{ texto: "Fornecimento de andaime.", asp: false, cliente: true }, { texto: "Emissão do relatório.", asp: true, cliente: false }] }];
  const doc = exemplo([AGUA], { dados: { checklist: meu } });
  assert.deepEqual(doc.secoes.find((s) => s.titulo === "CHECK LIST DAS ATIVIDADES").elementos, [{ t: "check", grupos: meu }]);
  // Lista vazia = padrão.
  assert.deepEqual(exemplo([AGUA], { dados: { checklist: [] } }).secoes.find((s) => s.titulo === "CHECK LIST DAS ATIVIDADES").elementos, padrao);
});

test("Documentos da ASP: regras do envio, conversão em páginas e seção no fim (storage simulado)", async () => {
  const D = require(path.join(RAIZ, "lib/propostas/envio/documentos-asp.ts"));
  assert.equal(D.regraDoDocumento("Cartao_CNPJ.PDF", 1000).ext, "pdf");
  assert.equal(D.regraDoDocumento("foto.jpeg", 1000).ext, "jpg");
  assert.match(D.regraDoDocumento("planilha.xlsx", 1000).erro, /PDF, JPG ou PNG/);
  assert.match(D.regraDoDocumento("a.pdf", D.MAX_DOCUMENTO_BYTES + 1).erro, /grande/);
  assert.equal(D.tituloDoArquivo("Cartao_CNPJ.pdf"), "Cartao CNPJ");
  const pg = `${FOTO_ID}.jpg`;
  assert.deepEqual(D.normalizarDocumentos([{ id: FOTO_ID, nome: "CNPJ", paginas: [pg, "../x.jpg"], criado_em: "2026" }, { id: "x", nome: "ruim", paginas: [pg] }, { id: FOTO_ID, nome: "sem página", paginas: [] }]),
    [{ id: FOTO_ID, nome: "CNPJ", paginas: [pg], criado_em: "2026" }]);
  // Imagem: vira uma página JPEG de no máximo 1600 px; conteúdo que não é PDF nem imagem é recusado.
  const sharp = require("sharp");
  const png = await sharp({ create: { width: 2000, height: 2800, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const conv = await D.paginasDoDocumento(png);
  assert.equal(conv.paginas.length, 1);
  assert.equal(conv.paginas[0][0], 0xff);
  assert.match((await D.paginasDoDocumento(Buffer.from("MZ executável"))).erro, /PDF, JPG ou PNG/);

  const alvo = path.join(RAIZ, "lib/processos/arquivos.ts");
  const pedidos = [];
  require.cache[alvo] = { id: alvo, filename: alvo, loaded: true, exports: { baixarArquivo: async (c) => { pedidos.push(c); return conv.paginas[0]; } } };
  const doc = exemplo([AGUA], { documentosAsp: [{ nome: "CNPJ", paginas: [`doc:${pg}`] }] });
  const ultima = doc.secoes[doc.secoes.length - 1];
  assert.equal(ultima.titulo, "DOCUMENTOS ASP");
  assert.deepEqual(ultima.elementos, [{ t: "pagina", src: `doc:${pg}` }]);
  const zip = await JSZip.loadAsync(await gerarDocxProposta(doc));
  assert.ok((await zip.file("word/document.xml").async("string")).includes("DOCUMENTOS ASP"));
  assert.deepEqual(pedidos, [`propostas/documentos/${pg}`]);
  assert.equal((await gerarPdfEnvio(doc)).subarray(0, 4).toString(), "%PDF");
  assert.ok(!exemplo([AGUA]).secoes.some((s) => s.titulo === "DOCUMENTOS ASP"), "sem documento marcado, a seção não existe");
  delete require.cache[alvo];
});

// ── Prévia de um texto da biblioteca ─────────────────────────────────────
const { montarPrevia, trocar } = require(path.join(RAIZ, "lib/propostas/envio/montar.ts"));

test("Prévia: só o texto, com os marcadores trocados em todos os tipos", async () => {
  const doc = montarPrevia({ secao: "termos", conteudo: [
    { t: "p", texto: "Para {cliente}." },
    { t: "tabela", titulo: "Em {local}", cab: ["{servicos}"], linhas: [["{cliente}"]] },
    { t: "valores", linhas: [["{cliente}", "1"]] },
    { t: "termo", titulo: "Local", valor: "{local}" },
  ] });
  const txt = JSON.stringify(doc.secoes);
  assert.ok(!/\{(cliente|local|servicos)\}/.test(txt), txt);
  assert.equal(doc.secoes.length, 1);
  assert.match(doc.secoes[0].titulo, /TERMOS.*PRÉVIA/);
  const f = (s) => s.toUpperCase();
  assert.deepEqual(trocar({ t: "imagens", itens: [{ src: "modelo:a.jpg", legenda: "x" }], legenda: "y" }, f), { t: "imagens", itens: [{ src: "modelo:a.jpg", legenda: "X" }], legenda: "Y" });
  const pdf = await gerarPdfEnvio(montarPrevia(BLOCOS_PADRAO.find((b) => b.conteudo.some((e) => e.t === "imagens"))), { soSecoes: true });
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  // Sem capa e carta: bem menor que o documento inteiro.
  const inteiro = await gerarPdfEnvio(exemplo([AGUA]));
  assert.ok((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length < (inteiro.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length);
});
