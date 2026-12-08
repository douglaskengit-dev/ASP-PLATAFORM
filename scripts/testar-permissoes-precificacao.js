// Testes da precificação por perfil e por função (lib/asp/permissoes.ts).
// Sem banco.
//
// Uso: npm run teste:permissoes-precificacao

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


const P = require(path.join(RAIZ, "lib/asp/permissoes.ts"));
const { semPermissoes } = require(path.join(RAIZ, "lib/validacao/funcao.ts"));
const marcas = (m) => ({ ...semPermissoes(), ...m });

test("por perfil: Admin, Gerência e Comercial veem e alteram", () => {
  for (const perfil of ["admin", "gerencia", "comercial"]) assert.equal(P.podeVerPrecificacaoUsuario({ perfil }), true, perfil);
  for (const perfil of ["operacoes", "editor", "visualizador"]) assert.equal(P.podeVerPrecificacaoUsuario({ perfil }), false, perfil);
  for (const perfil of ["admin", "gerencia", "comercial"]) assert.equal(P.podeEditarPrecificacaoUsuario({ perfil }), true, perfil);
  for (const perfil of ["operacoes", "editor", "visualizador"]) assert.equal(P.podeEditarPrecificacaoUsuario({ perfil }), false, perfil);
  assert.equal(P.podeVerPrecificacaoUsuario(null), false);
});

test("pela função: ver e alterar somam ao perfil", () => {
  const ver = { perfil: "operacoes", funcao: "Coordenador", permissoesFuncao: marcas({ pode_ver_precificacao: true }) };
  assert.equal(P.podeVerPrecificacaoUsuario(ver), true);
  assert.equal(P.podeEditarPrecificacaoUsuario(ver), false);
  const alt = { perfil: "operacoes", funcao: "Coordenador", permissoesFuncao: marcas({ pode_editar_precificacao: true }) };
  assert.equal(P.podeEditarPrecificacaoUsuario(alt), true);
  assert.equal(P.podeVerPrecificacaoUsuario({ ...alt, perfil: "operacoes" }), true, "quem altera também vê");
});

test("sem função ou sem marcas carregadas: nada pela função (falha fechada)", () => {
  assert.equal(P.podeVerPrecificacaoUsuario({ perfil: "operacoes", funcao: null, permissoesFuncao: marcas({ pode_ver_precificacao: true }) }), false);
  assert.equal(P.podeVerPrecificacaoUsuario({ perfil: "operacoes", funcao: "Técnico", permissoesFuncao: null }), false);
});
