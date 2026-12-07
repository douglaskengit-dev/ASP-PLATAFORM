// Testes da pré-venda nos Dashboards (lib/asp/dashboard-pre-venda.ts):
// questionários, propostas calculadas e clientes em pré-cadastro. Sem banco.
//
// Uso: npm run teste:pre-venda   (ou node scripts/testar-dashboard-pre-venda.js)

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

const { montarPreVenda, LIMITE_COBRAR_QUESTIONARIO_DIAS } = require(path.join(RAIZ, "lib/asp/dashboard-pre-venda.ts"));

const HOJE = "2026-11-23";
const NOVEMBRO = { periodo: "personalizado", de: "2026-11-01", ate: "2026-11-30", cliente: null };
const CLIENTES = [
  { id: "c1", razao_social: "Prefeitura Alfa", pre_cadastro: false },
  { id: "c2", razao_social: "Possível Beta", pre_cadastro: true },
  { id: "c3", razao_social: "Possível Gama", pre_cadastro: true },
];
const q = (id, orgao, situacao, criado, respondido = null, revisado = null) => ({
  id, orgao_id: orgao, tipo: "agua", situacao, criado_em: `${criado}T12:00:00Z`,
  respondido_em: respondido && `${respondido}T12:00:00Z`, revisado_em: revisado && `${revisado}T12:00:00Z`,
});
const p = (id, orgao, situacao, extra = {}) => ({
  id, orgao_id: orgao, titulo: `Proposta ${id}`, situacao, numero_revisao: 1, criado_em: "2026-11-01T12:00:00Z",
  aprovacao_pedida_em: null, aprovado_em: null, enviada_em: null, resposta_em: null,
  preco_total: 1000, valor_aceito: null, margem_total_pct: 25, abaixo_minimo: false, ...extra,
});

test("vazio não quebra e não inventa taxa", () => {
  const v = montarPreVenda({ questionarios: [], propostas: [], clientes: [] }, NOVEMBRO, HOJE);
  assert.equal(v.questionarios.taxaResposta, null);
  assert.equal(v.questionarios.tempoResposta, null);
  assert.equal(v.propostas.taxaAceite, null);
  assert.equal(v.propostas.margemMedia, null);
  assert.equal(v.preCadastro.clientes, 0);
});

test("questionários: período, taxa de resposta, tempo e quem cobrar", () => {
  const v = montarPreVenda({ clientes: CLIENTES, propostas: [], questionarios: [
    q("q1", "c1", "enviado", "2026-11-20"),                                // com o cliente, 3 dias
    q("q2", "c2", "enviado", "2026-11-05"),                                // 18 dias → cobrar
    q("q3", "c1", "respondido", "2026-11-02", "2026-11-04"),               // para revisar; 2 dias para responder
    q("q4", "c1", "revisado", "2026-10-20", "2026-11-10", "2026-11-12"),  // criado fora; respondido e revisado dentro
    q("q5", "c3", "em_revisao", "2026-11-10", "2026-11-11"),              // para revisar
  ] }, NOVEMBRO, HOJE);
  const k = v.questionarios;
  assert.equal(k.criados, 4);
  assert.equal(k.respondidos, 3);
  assert.equal(k.revisados, 1);
  assert.equal(k.respondidosDosCriados, 2);
  assert.equal(k.taxaResposta, 0.5);
  assert.equal(k.tempoResposta.n, 3);
  assert.equal(k.tempoResposta.mediana, 2);
  assert.equal(k.aguardandoCliente, 2);
  assert.equal(k.paraRevisar, 2);
  assert.equal(k.atrasados, 1);
  assert.ok(18 > LIMITE_COBRAR_QUESTIONARIO_DIAS);
  // Para revisar vem antes; depois quem cobrar, do mais antigo.
  assert.deepEqual(v.questionariosAcao.map((x) => x.id), ["q3", "q5", "q2", "q1"]);
  assert.equal(v.questionariosAcao.find((x) => x.id === "q2").cliente, "Possível Beta");
});

test("propostas: agora, período, aceite, margem e revisões substituídas", () => {
  const v = montarPreVenda({ clientes: CLIENTES, questionarios: [], propostas: [
    p("p1", "c1", "rascunho"),
    p("p2", "c1", "em_aprovacao", { aprovacao_pedida_em: "2026-11-18T12:00:00Z", margem_total_pct: 18, abaixo_minimo: true }),
    p("p3", "c1", "aprovada", { aprovado_em: "2026-11-22T12:00:00Z" }),
    p("p4", "c2", "enviada", { enviada_em: "2026-11-01", preco_total: 5000, margem_total_pct: 20, abaixo_minimo: true }),
    p("p5", "c1", "aceita_parcial", { enviada_em: "2026-11-03", resposta_em: "2026-11-10", preco_total: 4000, valor_aceito: 2500, margem_total_pct: 30 }),
    p("p6", "c1", "recusada", { enviada_em: "2026-10-15", resposta_em: "2026-11-05", margem_total_pct: 40 }),
    p("p7", "c2", "substituida", { enviada_em: "2026-11-02", preco_total: 9999 }),
    p("p8", "c1", "cancelada", { enviada_em: "2026-11-02" }),
  ] }, NOVEMBRO, HOJE);
  const k = v.propostas;
  assert.equal(k.rascunhos, 1);
  assert.equal(k.emAprovacao, 1);
  assert.equal(k.aprovacaoAtrasada, 1); // 5 dias > 2
  assert.equal(k.aprovadasSemEnvio, 1);
  assert.equal(k.aguardandoResposta, 1);
  assert.equal(k.valorAguardando, 5000);
  assert.equal(k.respostaAtrasada, 1); // 22 dias > 15
  assert.equal(k.enviadas, 2); // p4 e p5 (p6 fora do período; p7 substituída; p8 cancelada)
  assert.equal(k.valorEnviado, 9000);
  assert.equal(k.aceitas, 1);
  assert.equal(k.valorAceito, 2500); // aceita em parte: só o valor aceito
  assert.equal(k.recusadas, 1);
  assert.equal(k.taxaAceite, 0.5);
  assert.equal(k.margemMedia, 25); // (20 + 30) / 2
  assert.equal(k.abaixoMinimo, 1);
  assert.deepEqual(v.filaAprovacao.map((x) => [x.id, x.dias, x.abaixoMinimo]), [["p2", 5, true]]);
  assert.deepEqual(v.propostasAcao.map((x) => x.id), ["p3", "p4"]);
  assert.deepEqual(v.enviadasPeriodo.map((x) => x.id), ["p4", "p5"]); // menor margem primeiro
});

test("pré-cadastro: conta, ordena e marca o Fechar ganho travado", () => {
  const v = montarPreVenda({ clientes: CLIENTES,
    questionarios: [q("q1", "c3", "enviado", "2026-11-20")],
    propostas: [p("p1", "c2", "aceita", { resposta_em: "2026-11-10" }), p("p2", "c2", "enviada", { enviada_em: "2026-11-01" })],
  }, NOVEMBRO, HOJE);
  assert.equal(v.preCadastro.clientes, 2);
  assert.equal(v.preCadastro.travados, 1);
  assert.deepEqual(v.preCadastro.lista.map((c) => [c.clienteId, c.questionarios, c.propostas, c.aceitas]), [["c2", 0, 2, 1], ["c3", 1, 0, 0]]);
});

test("filtro de cliente vale para tudo", () => {
  const v = montarPreVenda({ clientes: CLIENTES,
    questionarios: [q("q1", "c1", "enviado", "2026-11-20"), q("q2", "c2", "enviado", "2026-11-20")],
    propostas: [p("p1", "c1", "rascunho"), p("p2", "c2", "rascunho")],
  }, { ...NOVEMBRO, cliente: "c2" }, HOJE);
  assert.equal(v.questionarios.aguardandoCliente, 1);
  assert.equal(v.propostas.rascunhos, 1);
  assert.deepEqual(v.preCadastro.lista.map((c) => c.clienteId), ["c2"]);
});
