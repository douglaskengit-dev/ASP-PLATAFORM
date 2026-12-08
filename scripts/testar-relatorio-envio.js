// Testes do aviso "relatório de execução pronto" e das marcações de envio
// (lib/asp/relatorio-envio.ts). Sem banco.
//
// Uso: npm run teste:relatorio-envio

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

const {
  destinatariosRelatorioPronto, erroMarcarEnvio, envioCompleto, COLUNAS_MARCA,
} = require(path.join(RAIZ, "lib/asp/relatorio-envio.ts"));

const P = (id, perfil = "comercial", ativo = true) => ({ id, perfil, ativo });

test("aviso: vai para o responsável pela oportunidade", () => {
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: P("r"), comerciais: [P("a"), P("b")], autorId: "x" }), ["r"]);
  // Responsável da Gerência (ex.: quem assinou): o aviso vai para o Comercial.
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: P("g", "gerencia"), comerciais: [P("a")], autorId: "g" }), ["a"]);
});

test("aviso: sem responsável que possa receber, vai para todo o Comercial ativo", () => {
  const comerciais = [P("a"), P("b"), P("c", "comercial", false), P("d", "operacoes")];
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: null, comerciais, autorId: null }), ["a", "b"]);
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: P("r", "comercial", false), comerciais, autorId: null }), ["a", "b"]);
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: P("r", "operacoes"), comerciais, autorId: null }), ["a", "b"]);
});

test("aviso: quem enviou a versão assinada não avisa a si mesmo", () => {
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: P("r"), comerciais: [], autorId: "r" }), []);
  assert.deepEqual(destinatariosRelatorioPronto({ responsavel: null, comerciais: [P("a"), P("b")], autorId: "a" }), ["b"]);
});

test("marcações: quem pode e quando", () => {
  assert.equal(erroMarcarEnvio({ perfil: "comercial", tipo: "execucao", status: "assinado" }), null);
  assert.equal(erroMarcarEnvio({ perfil: "gerencia", tipo: "execucao", status: "assinado" }), null);
  assert.match(erroMarcarEnvio({ perfil: "operacoes", tipo: "execucao", status: "assinado" }), /Comercial/);
  assert.match(erroMarcarEnvio({ perfil: "comercial", tipo: "inspecao", status: "assinado" }), /execução/);
  assert.match(erroMarcarEnvio({ perfil: "comercial", tipo: "execucao", status: "aprovado" }), /assinada/);
  assert.equal(envioCompleto({ enviado_cliente_em: "2026-12-08", enviado_impressao_em: null }), false);
  assert.equal(envioCompleto({ enviado_cliente_em: "2026-12-08", enviado_impressao_em: "2026-12-08" }), true);
  assert.deepEqual(Object.keys(COLUNAS_MARCA), ["cliente", "impressao"]);
});

test("migração cria as colunas usadas", () => {
  const sql = fs.readFileSync(path.join(RAIZ, "supabase/migrations/20261219100000_asp_relatorio_envio.sql"), "utf8");
  for (const { em, por } of Object.values(COLUNAS_MARCA)) { assert.ok(sql.includes(em)); assert.ok(sql.includes(por)); }
});
