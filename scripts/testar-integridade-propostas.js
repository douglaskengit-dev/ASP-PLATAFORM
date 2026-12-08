// Testes do aviso "sincronia Proposta ↔ Follow-up
// (lib/propostas/sincronizar.ts). Sem banco.
//
// Uso: npm run teste:integridade-propostas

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


const { situacaoDaPropostaPelaVersao: s } = require(path.join(RAIZ, "lib/propostas/sincronizar.ts"));

test("versão aceita/recusada no Follow-up: a proposta enviada acompanha", () => {
  assert.equal(s("enviada", "aceita"), "aceita");
  assert.equal(s("enviada", "recusada"), "recusada");
});

test("desfazer no Follow-up volta a proposta respondida para enviada", () => {
  for (const atual of ["aceita", "aceita_parcial", "recusada"]) assert.equal(s(atual, "enviada"), "enviada");
  assert.equal(s("enviada", "enviada"), null);
});

test("proposta já respondida, cancelada ou substituída não é sobrescrita", () => {
  assert.equal(s("aceita_parcial", "aceita"), null);
  assert.equal(s("recusada", "aceita"), null);
  for (const atual of ["cancelada", "substituida", "rascunho", "aprovada"]) {
    assert.equal(s(atual, "aceita"), null);
    assert.equal(s(atual, "recusada"), null);
    assert.equal(s(atual, "enviada"), null);
  }
});
