// Testes do Follow-up de Projetos (lib/asp/followup-projetos.ts): coluna do
// card, tempo na fase, saída ao chegar à execução e resumo. Sem banco.
//
// Uso: npm run teste:followup-projetos   (ou node scripts/testar-followup-projetos.js)

const path = require("path");
const fs = require("fs");
const Module = require("module");
const ts = require("typescript");
const { test } = require("node:test");
const assert = require("node:assert/strict");

const RAIZ = path.resolve(__dirname, "..");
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

const { montarQuadroProjetos, resumoQuadroProjetos } = require(path.join(RAIZ, "lib/asp/followup-projetos.ts"));

const HOJE = "2026-12-07";
const os_ = (id, fase, criado, extra = {}) => ({ id, identificacao: `TQ-${id}`, fase, com_inspecao: true, criado_em: `${criado}T12:00:00Z`, ...extra });
const proj = (id, inspecoes, extra = {}) => ({
  id, codigo_projeto: `P-${id}`, pedido_compra: null, responsavel_projeto: "Ana", data_abertura: "2026-11-20",
  criado_em: "2026-11-20T12:00:00Z", cliente: { id: "c1", razao_social: "Cliente Alfa" }, inspecoes, ...extra,
});

test("card fica na fase da OS mais atrasada e conta as OSs por fase", () => {
  const [c] = montarQuadroProjetos([proj("a", [os_("1", 4, "2026-11-25"), os_("2", 2, "2026-11-25"), os_("3", 7, "2026-11-25")])], [], [], HOJE);
  assert.equal(c.fase, 2);
  assert.deepEqual(c.porFase, { 2: 1, 4: 1, 7: 1 });
  assert.equal(c.pendentes.length, 2);
  assert.equal(c.dias, 12);
  assert.equal(c.parado, true);
});

test("tempo na fase vem do histórico só se a entrada for para a fase atual", () => {
  const hist = [
    { inspecao_id: "1", fase_para: 3, data_autenticacao: "2026-12-01T10:00:00Z" },
    { inspecao_id: "1", fase_para: 2, data_autenticacao: "2026-11-26T10:00:00Z" },
    { inspecao_id: "2", fase_para: 5, data_autenticacao: "2026-12-05T10:00:00Z" }, // reprovado depois, voltou à 4
  ];
  const [c] = montarQuadroProjetos([proj("a", [os_("1", 3, "2026-11-20")]), ], hist, [], HOJE);
  assert.equal(c.desde, "2026-12-01");
  assert.equal(c.dias, 6);
  assert.equal(c.parado, false);
  const [d] = montarQuadroProjetos([proj("b", [os_("2", 4, "2026-11-20")])], hist, [], HOJE);
  assert.equal(d.desde, "2026-11-20");
});

test("sai do quadro: tudo em execução, concluído, excluído ou com todas as OSs encerradas", () => {
  const cards = montarQuadroProjetos([
    proj("exec", [os_("1", 7, "2026-11-25"), os_("2", 9, "2026-11-25")]),
    proj("concl", [os_("3", 2, "2026-11-25")], { concluido_em: "2026-12-01T00:00:00Z" }),
    proj("lixo", [os_("4", 2, "2026-11-25")], { excluido_em: "2026-12-01T00:00:00Z" }),
    proj("enc", [os_("5", 3, "2026-11-25", { encerrada_em: "2026-12-01" })]),
    proj("semos", []),
  ], [], [], HOJE);
  assert.deepEqual(cards.map((c) => c.id), ["semos"]);
  assert.equal(cards[0].fase, 1);
  assert.equal(cards[0].desde, "2026-11-20");
});

test("fase 6: execução agendada (data futura) e resumo", () => {
  const cards = montarQuadroProjetos([
    proj("a", [os_("1", 6, "2026-12-06"), os_("2", 6, "2026-12-06")]),
    proj("b", [os_("3", 6, "2026-12-06")]),
    proj("c", [os_("4", 2, "2026-12-06")]),
  ], [], [
    { inspecao_id: "1", data_visita: "2026-12-20" },
    { inspecao_id: "2", data_visita: "2026-12-15" },
    { inspecao_id: "3", data_visita: "2026-12-01" }, // já passou: não conta
  ], HOJE);
  const a = cards.find((c) => c.id === "a");
  assert.equal(a.osNaColuna, 2);
  assert.equal(a.execucaoAgendada, 2);
  assert.equal(a.proximaExecucao, "2026-12-15");
  assert.equal(cards.find((c) => c.id === "b").execucaoAgendada, 0);
  assert.deepEqual(resumoQuadroProjetos(cards), { total: 3, parados: 0, semOs: 0, paraAgendarVisita: 1, paraAgendarExecucao: 1 });
});

test("fase 6 com parte das OSs sem data conta como 'agendar execução'", () => {
  const cards = montarQuadroProjetos([proj("a", [os_("1", 6, "2026-12-06"), os_("2", 6, "2026-12-06")])], [], [{ inspecao_id: "1", data_visita: "2026-12-20" }], HOJE);
  assert.equal(cards[0].execucaoAgendada, 1);
  assert.equal(resumoQuadroProjetos(cards).paraAgendarExecucao, 1);
});
