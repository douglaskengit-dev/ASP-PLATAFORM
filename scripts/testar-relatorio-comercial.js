// Testes do aviso "relatório diário do Comercial ("Tarefas do dia")
// (lib/asp/relatorio-comercial.ts e validarOportunidade). Sem banco.
//
// Uso: npm run teste:relatorio-comercial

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

const RC = require(path.join(RAIZ, "lib/asp/relatorio-comercial.ts"));
const { validarOportunidade } = require(path.join(RAIZ, "lib/validacao/crm.ts"));

const HOJE = "2026-12-08";
const base = () => ({
  hoje: HOJE,
  usuarios: [
    { id: "ana", nome: "Ana", perfil: "comercial", ativo: true },
    { id: "bia", nome: "Bia", perfil: "comercial", ativo: true },
    { id: "ex", nome: "Ex", perfil: "comercial", ativo: false },
    { id: "ger", nome: "Gê", perfil: "gerencia", ativo: true },
  ],
  clientes: [{ id: "c1", razao_social: "SAAE", contato_a_cada_dias: null, ultimo_contato_em: null }],
  processos: [], atividades: [], versoes: [], propostas: [], questionarios: [], relatorios: [], oss: [],
});
const proc = (o = {}) => ({
  id: "p1", titulo: "Limpeza reservatório", orgao_id: "c1", resultado: "aberta", responsavel_id: "ana",
  proxima_acao: "Ligar", proxima_acao_em: "2026-12-20", contato_a_cada_dias: null,
  criado_dia: "2026-11-01", atualizado_em: "2026-11-01T10:00:00Z", projeto_id: null, ...o,
});
const chaves = (l) => l.map((t) => t.chave).sort();

test("propostas a vencer: janela de 7 dias à frente e 15 de vencida; só a versão mais nova enviada", () => {
  const d = base();
  d.processos = [proc({ id: "p1" }), proc({ id: "p2" }), proc({ id: "p3" }), proc({ id: "p4" }), proc({ id: "p5", resultado: "ganha" })];
  d.versoes = [
    { processo_id: "p1", versao: 1, validade: "2026-12-10", situacao: "enviada" },          // vence em 2 → hoje
    { processo_id: "p2", versao: 1, validade: "2026-12-20", situacao: "enviada" },          // fora da janela
    { processo_id: "p3", versao: 1, validade: "2026-12-01", situacao: "enviada" },          // vencida há 7
    { processo_id: "p4", versao: 1, validade: "2026-12-09", situacao: "enviada" },
    { processo_id: "p4", versao: 2, validade: "2026-12-09", situacao: "aceita" },           // a mais nova foi aceita
    { processo_id: "p5", versao: 1, validade: "2026-12-09", situacao: "enviada" },          // oportunidade fechada
  ];
  d.propostas = [
    { id: "x1", orgao_id: "c1", processo_id: null, titulo: "Calc", situacao: "enviada", numero_revisao: 1, criado_por: "bia",
      aprovado_dia: null, enviada_em: "2026-11-10", validade_dias: 30, processo_versao_id: null, devolvida: null }, // 10/12
    { id: "x2", orgao_id: "c1", processo_id: null, titulo: "Calc 2", situacao: "enviada", numero_revisao: 1, criado_por: "bia",
      aprovado_dia: null, enviada_em: "2026-11-10", validade_dias: 30, processo_versao_id: "v9", devolvida: null }, // já é versão
  ];
  const t = RC.montarTarefas(d).filter((x) => x.secao === "propostas_vencer");
  assert.deepEqual(chaves(t), ["pv:p1", "pv:p3", "pvc:x1"]);
  assert.equal(t.find((x) => x.chave === "pv:p3").prioridade, "atrasada");
  assert.equal(t.find((x) => x.chave === "pv:p1").prioridade, "hoje");
  assert.equal(t.find((x) => x.chave === "pvc:x1").responsavelId, "bia");
});

test("contato na oportunidade: conta da última atividade (ou criação); registrar atividade zera", () => {
  const d = base();
  d.processos = [proc({ id: "p1", contato_a_cada_dias: 10 }), proc({ id: "p2", contato_a_cada_dias: 10 }), proc({ id: "p3", contato_a_cada_dias: 10, criado_dia: "2026-11-28" })];
  d.atividades = [{ processo_id: "p1", data: "2026-11-20" }, { processo_id: "p2", data: "2026-12-05" }];
  const t = RC.montarTarefas(d).filter((x) => x.secao === "contatos");
  assert.deepEqual(chaves(t), ["co:p1", "co:p3"]);
  assert.equal(t.find((x) => x.chave === "co:p1").prioridade, "atrasada"); // devia em 30/11
  assert.equal(t.find((x) => x.chave === "co:p3").prioridade, "hoje");     // 28/11 + 10 = 08/12
  assert.deepEqual(t[0].acao.tipo, "contato-processo");
});

test("contato no cliente: último contato ou atividade do cliente, o mais recente; sem nenhum, é hoje", () => {
  const d = base();
  d.clientes = [
    { id: "c1", razao_social: "SAAE", contato_a_cada_dias: 30, ultimo_contato_em: "2026-10-01" },
    { id: "c2", razao_social: "DAE", contato_a_cada_dias: 30, ultimo_contato_em: null },
    { id: "c3", razao_social: "Sabesp", contato_a_cada_dias: 30, ultimo_contato_em: "2026-10-01" },
  ];
  d.processos = [proc({ id: "p9", orgao_id: "c3", resultado: "perdida", responsavel_id: "bia" })];
  d.atividades = [{ processo_id: "p9", data: "2026-12-01" }]; // atividade recente no cliente c3
  const t = RC.montarTarefas(d).filter((x) => x.secao === "contatos");
  assert.deepEqual(chaves(t), ["cc:c1", "cc:c2"]);
  assert.equal(t.find((x) => x.chave === "cc:c1").acao.tipo, "contato-cliente");
});

test("relatórios assinados: falta algum envio, nos últimos 60 dias", () => {
  const d = base();
  d.oss = [{ id: "o1", identificacao: "RAP-01", fase: 10, projeto_id: "pr1", cliente_id: "c1", codigo_projeto: "ASP-1", fechada: true, agendamento: null }];
  d.processos = [proc({ id: "p1", projeto_id: "pr1", responsavel_id: "bia" })];
  d.relatorios = [
    { id: "r1", inspecao_id: "o1", versao: 1, assinado_dia: "2026-12-07", enviado_cliente_em: "2026-12-07T10:00:00Z", enviado_impressao_em: null },
    { id: "r2", inspecao_id: "o1", versao: 2, assinado_dia: "2026-12-07", enviado_cliente_em: "x", enviado_impressao_em: "y" },
    { id: "r3", inspecao_id: "o1", versao: 3, assinado_dia: "2026-09-01", enviado_cliente_em: null, enviado_impressao_em: null },
  ];
  const t = RC.montarTarefas(d);
  const rel = t.filter((x) => x.secao === "relatorios");
  assert.deepEqual(chaves(rel), ["re:r1"]);
  assert.match(rel[0].detalhe, /para impressão/);
  assert.equal(rel[0].responsavelId, "bia");
  assert.equal(t.filter((x) => x.secao === "os").length, 0, "OS fechada não entra em OS esperando");
});

test("próximas ações, questionários, propostas paradas e OS esperando", () => {
  const d = base();
  d.processos = [proc({ id: "p1", proxima_acao_em: "2026-12-08" }), proc({ id: "p2", proxima_acao_em: "2026-12-01" }),
    proc({ id: "p3", proxima_acao: null, proxima_acao_em: null }), proc({ id: "p4" })];
  d.questionarios = [
    { id: "q1", orgao_id: "c1", processo_id: null, tipo: "agua", situacao: "respondido", criado_por: "bia", criado_dia: "2026-12-01", respondido_dia: "2026-12-08" },
    { id: "q2", orgao_id: "c1", processo_id: null, tipo: "agua", situacao: "enviado", criado_por: "bia", criado_dia: "2026-11-30" },
    { id: "q3", orgao_id: "c1", processo_id: null, tipo: "agua", situacao: "enviado", criado_por: "bia", criado_dia: "2026-12-03" },
  ];
  d.propostas = [
    { id: "a1", orgao_id: "c1", processo_id: null, titulo: "A", situacao: "aprovada", numero_revisao: 1, criado_por: "bia", aprovado_dia: "2026-12-04", enviada_em: null, validade_dias: 30, processo_versao_id: null, devolvida: null },
    { id: "a2", orgao_id: "c1", processo_id: null, titulo: "B", situacao: "rascunho", numero_revisao: 2, criado_por: "bia", aprovado_dia: null, enviada_em: null, validade_dias: 30, processo_versao_id: null, devolvida: { dia: "2026-12-07", motivo: "Margem baixa" } },
    { id: "a3", orgao_id: "c1", processo_id: null, titulo: "C", situacao: "rascunho", numero_revisao: 1, criado_por: "bia", aprovado_dia: null, enviada_em: null, validade_dias: 30, processo_versao_id: null, devolvida: null },
  ];
  d.oss = [
    { id: "o1", identificacao: "R1", fase: 2, projeto_id: "pr", cliente_id: "c1", codigo_projeto: null, fechada: false, agendamento: null },
    { id: "o2", identificacao: "R2", fase: 6, projeto_id: "pr", cliente_id: "c1", codigo_projeto: null, fechada: false, agendamento: { a_definir: true, lembrar_em: "2026-12-05" } },
    { id: "o3", identificacao: "R3", fase: 6, projeto_id: "pr", cliente_id: "c1", codigo_projeto: null, fechada: false, agendamento: { a_definir: true, lembrar_em: "2026-12-20" } },
    { id: "o4", identificacao: "R4", fase: 6, projeto_id: "pr", cliente_id: "c1", codigo_projeto: null, fechada: false, agendamento: { a_definir: false, lembrar_em: null } },
    { id: "o5", identificacao: "R5", fase: 10, projeto_id: "pr", cliente_id: "c1", codigo_projeto: null, fechada: false, agendamento: null },
  ];
  const t = RC.montarTarefas(d);
  const de = (sec) => chaves(t.filter((x) => x.secao === sec));
  assert.deepEqual(de("proximas_acoes"), ["pa:p1", "pa:p2", "sa:p3"]);
  assert.equal(t.find((x) => x.chave === "pa:p2").prioridade, "atrasada");
  assert.deepEqual(de("questionarios"), ["qe:q2", "qr:q1"]);
  assert.deepEqual(de("propostas_paradas"), ["pd:a2", "pp:a1"]);
  assert.match(t.find((x) => x.chave === "pd:a2").detalhe, /Margem baixa/);
  assert.deepEqual(de("os"), ["oa:o1", "oa:o2", "oe:o5"]);
  assert.equal(t.find((x) => x.chave === "oa:o2").prioridade, "atrasada");
});

test("quem vê: Comercial vê as suas e as sem dono (ou de inativo); Gerência vê todas", () => {
  const d = base();
  d.processos = [proc({ id: "p1", responsavel_id: "ana", proxima_acao_em: HOJE }), proc({ id: "p2", responsavel_id: "bia", proxima_acao_em: HOJE }),
    proc({ id: "p3", responsavel_id: null, proxima_acao_em: HOJE }), proc({ id: "p4", responsavel_id: "ex", proxima_acao_em: HOJE })];
  const ana = RC.montarRelatorioComercial(d, { id: "ana", perfil: "comercial" });
  const todas = ana.secoes.flatMap((s) => s.tarefas);
  assert.deepEqual(chaves(todas), ["pa:p1", "pa:p3", "pa:p4"]);
  assert.equal(ana.todas, false);
  const ger = RC.montarRelatorioComercial(d, { id: "ger", perfil: "gerencia" });
  assert.equal(ger.total, 4);
  assert.equal(ger.todas, true);
  assert.equal(ger.secoes.map((s) => s.id).join(","), RC.SECOES.map((s) => s.id).join(","));
});

test("ordenação: atrasadas primeiro; aviso das 8h resume por seção", () => {
  const d = base();
  d.processos = [proc({ id: "p1", proxima_acao_em: HOJE, titulo: "A" }), proc({ id: "p2", proxima_acao_em: "2026-12-01", titulo: "B" })];
  const r = RC.montarRelatorioComercial(d, { id: "ana", perfil: "comercial" });
  const pa = r.secoes.find((s) => s.id === "proximas_acoes").tarefas;
  assert.equal(pa[0].chave, "pa:p2");
  const m = RC.mensagemAvisoTarefas(r);
  assert.equal(m.titulo, "Tarefas do dia — 2 tarefas (1 atrasada)");
  assert.equal(m.mensagem, "Próximas ações do Follow-up: 2");
});

test("devolvida pela Gerência: última passagem em_aprovacao → rascunho", () => {
  const h = [
    { de: "rascunho", para: "em_aprovacao", motivo: null, em: "2026-12-01T12:00:00Z" },
    { de: "em_aprovacao", para: "rascunho", motivo: "Rever horas", em: "2026-12-02T12:00:00Z" },
  ];
  assert.deepEqual(RC.devolucaoDaProposta("rascunho", h), { dia: "2026-12-02", motivo: "Rever horas" });
  assert.equal(RC.devolucaoDaProposta("em_aprovacao", h), null);
  assert.equal(RC.devolucaoDaProposta("rascunho", [...h, { de: "em_aprovacao", para: "rascunho", motivo: null, em: "2026-11-01T00:00:00Z" }]).motivo, "Rever horas");
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0]]), null);
  // "Voltar para rascunho" pelo próprio Comercial (sem motivo, ou feito por quem não é gestor) não é devolução.
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0], { ...h[1], motivo: null }]), null);
  const gestor = (por) => por === "ger";
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0], { ...h[1], por: "ana" }], undefined, gestor), null);
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0], { ...h[1], por: "ger" }], undefined, gestor).motivo, "Rever horas");
  // Com a ação gravada: só "devolver" conta, mesmo que um gestor tenha retirado o pedido.
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0], { ...h[1], por: "ger", acao: "reabrir" }], undefined, gestor), null);
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0], { ...h[1], por: "ana", acao: "devolver" }], undefined, gestor).motivo, "Rever horas");
  assert.equal(RC.devolucaoDaProposta("rascunho", [h[0], { ...h[1], motivo: null, acao: "devolver" }]), null);
});

test("frequência de contato: validação e na oportunidade", () => {
  assert.deepEqual(RC.validarFrequenciaContato(""), { valor: null });
  assert.deepEqual(RC.validarFrequenciaContato(null), { valor: null });
  assert.deepEqual(RC.validarFrequenciaContato("15"), { valor: 15 });
  assert.ok("erro" in RC.validarFrequenciaContato("0"));
  assert.ok("erro" in RC.validarFrequenciaContato("366"));
  assert.ok("erro" in RC.validarFrequenciaContato("2.5"));
  assert.ok("erro" in RC.validarFrequenciaContato("abc"));
  assert.deepEqual(validarOportunidade({ contatoACadaDias: "30" }, HOJE), { colunas: { contato_a_cada_dias: 30 } });
  assert.deepEqual(validarOportunidade({ contatoACadaDias: "" }, HOJE), { colunas: { contato_a_cada_dias: null } });
  assert.ok("erro" in validarOportunidade({ contatoACadaDias: 400 }, HOJE));
  assert.equal(RC.proximoContato(null, 10, HOJE), HOJE);
  assert.equal(RC.proximoContato("2026-11-30", 10, HOJE), "2026-12-10");
});
