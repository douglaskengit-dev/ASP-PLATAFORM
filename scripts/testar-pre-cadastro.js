// Testes do pré-cadastro de cliente (lib/validacao/cliente.ts e projeto.ts).
// Uso: npm run teste:pre-cadastro   (ou node scripts/testar-pre-cadastro.js)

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
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
    });
    mod._compile(outputText, arquivo);
  };
}

const V = require(path.join(RAIZ, "lib/validacao/index.ts"));
const CLIENTES = [
  { id: "1", razao_social: "Indústria Exemplo S.A.", cnpj: "11222333000181" },
  { id: "2", razao_social: "Química Beta Ltda", cnpj: null },
];
const erros = (r) => Object.values(r.erros).flat();
const avisos = (r) => Object.values(r.avisos).flat();

test("pré-cadastro: só o nome é obrigatório", () => {
  assert.deepEqual(erros(V.validarPreCadastro({ razaoSocial: "Nova Cliente" }, { clientes: CLIENTES })), []);
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "  " }))[0], /nome da empresa/);
});

test("pré-cadastro: nome igual bloqueia, parecido só avisa", () => {
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "industria exemplo s.a." }, { clientes: CLIENTES }))[0], /Já existe/);
  // Sufixo (Ltda, S.A.) não conta: é o mesmo nome.
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "Química Beta" }, { clientes: CLIENTES }))[0], /Química Beta Ltda/);
  const r = V.validarPreCadastro({ razaoSocial: "Química Beta Paulínia" }, { clientes: CLIENTES });
  assert.deepEqual(erros(r), []);
  assert.ok(avisos(r).some((a) => /Parecido/.test(a)));
});

test("pré-cadastro: cidade pede UF; UF inválida; contato com nome e e-mail ou telefone", () => {
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "X", cidade: "Itu" }))[0], /UF/);
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "X", uf: "ZZ" }))[0], /UF inválida/);
  assert.deepEqual(erros(V.validarPreCadastro({ razaoSocial: "X", cidade: "Itu", uf: "sp" })), []);
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "X", contato: { nomeCompleto: "Ana" } }))[0], /e-mail ou o telefone/);
  assert.match(erros(V.validarPreCadastro({ razaoSocial: "X", contato: { email: "a@b.com" } }))[0], /nome do contato/);
  assert.deepEqual(erros(V.validarPreCadastro({ razaoSocial: "X", contato: { nomeCompleto: "Ana", telefone: "(11) 98888-7777" } })), []);
  assert.deepEqual(erros(V.validarPreCadastro({ razaoSocial: "X", contato: { nomeCompleto: "", email: "", telefone: "" } })), []);
});

test("cadastro completo: só o pré-cadastro trava; faltas", () => {
  assert.equal(V.cadastroCompleto({ pre_cadastro: true }), false);
  assert.equal(V.cadastroCompleto({ pre_cadastro: false, cnpj: null }), true); // cliente antigo sem CNPJ segue valendo
  assert.equal(V.cadastroCompleto(null), true);
  assert.deepEqual(V.faltasDoCadastro({ razao_social: "X", cidade: "Itu" }), ["CNPJ", "UF"]);
  assert.equal(V.temDadosCompletos({ razao_social: "X", cnpj: "11222333000181", cidade: "Itu", uf: "SP" }), true);
  assert.equal(V.cidadeUf({ cidade: "Itu", uf: null }), "Itu");
  assert.equal(V.cidadeUf({}), "—");
});

test("cidade e UF do questionário", () => {
  assert.deepEqual(V.separarCidadeUf("Paulínia / SP"), { cidade: "Paulínia", uf: "SP" });
  assert.deepEqual(V.separarCidadeUf("são josé dos campos-sp"), { cidade: "São José dos Campos", uf: "SP" });
  assert.deepEqual(V.separarCidadeUf("Itu, sp"), { cidade: "Itu", uf: "SP" });
  assert.deepEqual(V.separarCidadeUf("Itu SP"), { cidade: "Itu", uf: "SP" });
  assert.deepEqual(V.separarCidadeUf("Itu"), { cidade: "Itu", uf: "" });
  assert.deepEqual(V.separarCidadeUf(""), { cidade: "", uf: "" });
});

test("sugestões do questionário: só o que muda; em branco vem marcado; CNPJ conferido; contato novo", () => {
  const atual = { razao_social: "Exemplo Paulínia", cnpj: null, cidade: null, uf: null, endereco: null, pre_cadastro: true };
  const resp = { empresa: "Exemplo Química S.A.", cnpj: "11.444.777/0001-61", cidade_uf: "Paulínia / SP", endereco: "Av. A, 1",
    resp_nome: "Ana Souza", resp_cargo: "Supervisora", resp_email: "ana@exemplo.com.br", resp_telefone: "(19) 98888-7777" };
  const s = V.sugestoesDoQuestionario(atual, resp, { clientes: CLIENTES, excluirId: "9", contatos: [] });
  const por = Object.fromEntries(s.campos.map((c) => [c.campo, c]));
  assert.equal(por.razaoSocial.marcado, false); // já tem nome: não troca sem marcar
  assert.equal(por.cnpj.marcado, true);
  assert.equal(por.cnpj.novo, "11444777000161");
  assert.equal(por.cidade.novo, "Paulínia");
  assert.equal(por.uf.novo, "SP");
  assert.equal(por.endereco.marcado, true);
  assert.equal(s.contato.nomeCompleto, "Ana Souza");
  assert.equal(s.contatoErro, undefined);

  // CNPJ inválido ou de outro cliente: erro, desmarcado.
  const inv = V.sugestoesDoQuestionario(atual, { cnpj: "11.111.111/1111-11" }, { clientes: CLIENTES });
  assert.match(inv.campos[0].erro, /inválido/); assert.equal(inv.campos[0].marcado, false);
  const rep = V.sugestoesDoQuestionario(atual, { cnpj: "11.222.333/0001-81" }, { clientes: CLIENTES, excluirId: "9" });
  assert.match(rep.campos[0].erro, /Indústria Exemplo/);

  // Igual ao cadastro: não aparece. Responsável que já é contato: não sugere.
  const igual = V.sugestoesDoQuestionario({ ...atual, cidade: "Paulínia", uf: "SP" }, { cidade_uf: "paulínia/sp", resp_nome: "ana souza" },
    { contatos: [{ id: "c", nome_completo: "Ana Souza", email: null }] });
  assert.deepEqual(igual.campos, []);
  assert.equal(igual.contato, null);
});

test("projeto novo com cliente em pré-cadastro: bloqueado", () => {
  const d = { clienteId: "x", dataAbertura: "2026-12-07", codigoProjeto: "", pedidoCompra: "" };
  const r = V.validarProjeto(d, { hoje: "2026-12-07", clienteValido: true, clientePreCadastro: true });
  assert.ok((r.erros.clienteId || []).some((m) => /pré-cadastro/.test(m)));
  const ed = V.validarProjeto(d, { hoje: "2026-12-07", clienteValido: true, clientePreCadastro: true, excluirId: "p1" });
  assert.ok(!(ed.erros.clienteId || []).some((m) => /pré-cadastro/.test(m)));
});
