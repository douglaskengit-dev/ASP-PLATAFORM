// Testes das regras de status do Follow-up de Propostas
// (lib/processos/regras-status.ts). Sem banco.
//
// Uso: npm run teste:regras-status   (ou node scripts/testar-regras-status.js)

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

const { conferirMudanca, erroDasRegras } = require(path.join(RAIZ, "lib/processos/regras-status.ts"));

const op = (x = {}) => ({ etapa: 1, resultado: "aberta", valor: 10000, projetoId: null, propostaSituacao: null, ...x });
const tipos = (rs) => rs.map((r) => r.tipo);

test("avançar uma etapa não pede nada; pular pede justificativa", () => {
  assert.deepEqual(conferirMudanca(op(), { etapa: 2 }), []);
  const rs = conferirMudanca(op({ etapa: 0 }), { etapa: 3 });
  assert.deepEqual(tipos(rs), ["justificar"]);
  assert.match(rs[0].texto, /Qualificação, Visita técnica/);
  assert.deepEqual(conferirMudanca(op({ etapa: 4, propostaSituacao: "enviada" }), { etapa: 1 }), []); // voltar é livre
});

test("Negociação exige proposta registrada; recusada pede justificativa", () => {
  assert.deepEqual(tipos(conferirMudanca(op({ etapa: 3 }), { etapa: 4 })), ["bloqueio"]);
  assert.deepEqual(conferirMudanca(op({ etapa: 3, propostaSituacao: "enviada" }), { etapa: 4 }), []);
  assert.deepEqual(tipos(conferirMudanca(op({ etapa: 3, propostaSituacao: "recusada" }), { etapa: 4 })), ["justificar"]);
});

test("ganho: proposta não recusada e valor; antes de Proposta pede justificativa", () => {
  assert.deepEqual(conferirMudanca(op({ etapa: 4, propostaSituacao: "enviada" }), { resultado: "ganha" }), []);
  assert.deepEqual(tipos(conferirMudanca(op({ etapa: 4 }), { resultado: "ganha" })), ["bloqueio"]);
  assert.deepEqual(tipos(conferirMudanca(op({ etapa: 4, propostaSituacao: "recusada" }), { resultado: "ganha" })), ["bloqueio"]);
  assert.deepEqual(tipos(conferirMudanca(op({ etapa: 4, propostaSituacao: "aceita", valor: null }), { resultado: "ganha" })), ["bloqueio"]);
  assert.deepEqual(tipos(conferirMudanca(op({ etapa: 1, propostaSituacao: "aceita" }), { resultado: "ganha" })), ["justificar"]);
});

test("ganha com projeto: reabrir, perder ou mover etapa é bloqueio", () => {
  const g = op({ resultado: "ganha", projetoId: "p1", propostaSituacao: "aceita" });
  assert.deepEqual(tipos(conferirMudanca(g, { resultado: "aberta" })), ["bloqueio"]);
  assert.deepEqual(tipos(conferirMudanca(g, { resultado: "perdida" })), ["bloqueio"]);
  assert.deepEqual(tipos(conferirMudanca(g, { etapa: 4 })), ["bloqueio"]);
  assert.deepEqual(conferirMudanca(op({ resultado: "perdida" }), { resultado: "aberta" }), []);
});

test("quem libera: justificativa para todos; bloqueio só Gerência/Admin", () => {
  const just = [{ tipo: "justificar", texto: "Pula a etapa X." }];
  const bloq = [{ tipo: "bloqueio", texto: "Sem proposta." }];
  assert.equal(erroDasRegras([], "comercial", ""), null);
  assert.match(erroDasRegras(just, "comercial", "curta"), /justificativa/);
  assert.equal(erroDasRegras(just, "comercial", "cliente pediu urgência"), null);
  assert.match(erroDasRegras(bloq, "comercial", "cliente pediu urgência"), /Gerência/);
  assert.match(erroDasRegras(bloq, "gerencia", ""), /justificativa/);
  assert.equal(erroDasRegras(bloq, "gerencia", "aprovado por telefone"), null);
  assert.equal(erroDasRegras(bloq, "admin", "aprovado por telefone"), null);
});
