// Testes do cálculo da proposta (lib/propostas/calculo.ts e ajustes.ts).
// Os parâmetros são os valores iniciais das migrações de precificação, lidos
// dos próprios arquivos .sql (assim o teste acompanha a tabela de preços).
//
// Uso: npm run teste:proposta   (ou node scripts/testar-calculo-proposta.js)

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

const { calcularProposta, faixaMobilizacao, horasPorDia } = require(path.join(RAIZ, "lib/propostas/calculo.ts"));
const { validarAjustes } = require(path.join(RAIZ, "lib/propostas/ajustes.ts"));

// ('chave', 'grupo', 'rótulo', valor, ...
const P = {};
for (const f of ["20261204100000_asp_precificacao_parametros.sql", "20261207100000_asp_propostas.sql", "20261227100000_asp_diaria_viagem_eng_senior.sql", "20261229100000_asp_relatorio_inspecao.sql"]) {
  const sql = fs.readFileSync(path.join(RAIZ, "supabase/migrations", f), "utf8");
  for (const m of sql.matchAll(/\('([a-z_]+)',\s*'[a-z_]+',\s*'[^']*',\s*([\d.]+),/g)) P[m[1]] = Number(m[2]);
}

const proposta = (questionarios, extra = {}) => calcularProposta({ parametros: P, questionarios, distanciaKm: 100, margemPct: 25, ...extra });
const servicos = (r) => r.itens.filter((i) => i.tipo === "servico");
const perto = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("parâmetros lidos das migrações", () => {
  assert.equal(P.pct_impostos, 21);
  assert.equal(P.custo_robo, 1890);
  assert.equal(P.equipe_limpeza_tecnico, 1);
  assert.equal(P.equipe_pig_vdt, 2);
});

test("costado: área de teto + costado, 15% e preparação", () => {
  const r = proposta([{ id: "q1", tipo: "costado", respostas: { faces: ["costado", "teto"], equipamentos: [{ tag: "TQ-1", diametro: "20", altura: "15" }] } }]);
  const [it] = servicos(r);
  // teto 314,16 + costado 942,48 = 1256,64 m² → ⌈1256,64/400 × 1,15⌉ = ⌈3,61⌉ = 4 + 2 preparação
  assert.equal(it.diasCalculados, 6);
  assert.ok(it.robo, "robô ligado por padrão no costado");
  assert.ok(it.custos.some((c) => c.descricao.startsWith("Bomba de alta pressão")));
  assert.ok(it.custos.some((c) => c.descricao.startsWith("Robô") && c.total === 6 * 1890));
});

test("preço = custo ÷ 0,49 e margem do total = 25%", () => {
  const r = proposta([{ id: "q1", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "TQ-1", diametro: "10", altura: "10" }] } }]);
  for (const i of r.itens) perto(i.preco, i.custo / 0.49);
  perto(r.totais.margemPct, 25, 0.05);
  assert.equal(r.totais.abaixoMinimo, false);
  perto(r.totais.impostos + r.totais.comissao + r.totais.negociacao + r.totais.margem + r.totais.custo, r.totais.preco, 0.05);
});

test("margem abaixo da mínima é sinalizada", () => {
  const r = proposta([{ id: "q1", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "TQ-1", diametro: "10", altura: "10" }] } }], { margemPct: 20 });
  assert.equal(r.totais.abaixoMinimo, true);
});

test("torre: sedimentos pela bacia inteira, montagem e separação com geobag", () => {
  const r = proposta([{ id: "t", tipo: "torre", respostas: {
    servicos: ["visual_batimetria", "limpeza"], descarte: "separacao", seg_hora_inicio: "8", seg_hora_fim: "17",
    equipamentos: [{ tag: "TR-1", celulas: "12", comprimento: "40", largura: "30", sedimentos: "10" }],
  } }]);
  const [fase1, fase2] = servicos(r);
  // Comprimento e largura são da bacia inteira: as células não multiplicam a área.
  assert.equal(fase2.sedimento.area, 1200);
  assert.equal(fase1.diasCalculados, 4);
  // 1200 m² × 0,1 = 120 m³; 1,5 × 6 h = 9 m³/dia → ⌈13,33 × 1,15⌉ = 16 + 2 montagem
  assert.equal(fase2.diasCalculados, 18);
  assert.ok(fase2.opcional, "limpeza depende da batimetria: opcional");
  assert.match(fase2.nota, /batimetria/);
  const bag = fase2.custos.find((c) => c.descricao.startsWith("Cage bag"));
  assert.equal(bag.qtd, 240);
  perto(bag.unitario, 65);
  // bacia de contenção vai para o primeiro item obrigatório que usa separação; como a fase 2 é opcional, fica nela
  assert.ok(fase2.custos.some((c) => c.descricao.startsWith("Bacia")));
  // rádios e relatório no primeiro item obrigatório (fase 1)
  assert.ok(fase1.custos.some((c) => c.descricao.startsWith("Rádios")));
  // opcional fica fora do total principal
  assert.ok(r.totais.precoComOpcionais > r.totais.preco);
  assert.equal(r.totais.prazoDias, r.itens[0].dias + 4);
});

test("horas por dia: horário curto reduz, longo fica no padrão", () => {
  assert.equal(horasPorDia(P, { seg_hora_inicio: "8", seg_hora_fim: "12" }).horas, 4);
  assert.equal(horasPorDia(P, { seg_hora_inicio: "7", seg_hora_fim: "17" }).horas, 6);
  assert.equal(horasPorDia(P, {}).horas, 6);
});

test("mobilização por faixa de distância", () => {
  assert.deepEqual([faixaMobilizacao(P, 100).dias, faixaMobilizacao(P, 100).aereo], [1, false]);
  assert.deepEqual([faixaMobilizacao(P, 450).dias, faixaMobilizacao(P, 450).aereo], [2, false]);
  assert.equal(faixaMobilizacao(P, 1200).aereo, true);
  assert.equal(faixaMobilizacao(P, null).estimado, true);
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }] } }];
  const aereo = calcularProposta({ parametros: P, questionarios: q, distanciaKm: 2000, margemPct: 25 });
  const mob = aereo.itens.find((i) => i.id === "mobilizacao");
  assert.ok(mob.custos.some((c) => c.descricao.startsWith("Aéreo") && c.qtd === 3));
});

test("fretes do Comercial: pendentes até informar; entram na mobilização; aéreo substitui a estimativa", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }] } }];
  const mobDe = (r) => r.itens.find((i) => i.id === "mobilizacao");
  const sem = calcularProposta({ parametros: P, questionarios: q, distanciaKm: 2000, margemPct: 25 });
  assert.deepEqual(sem.fretesPendentes, ["Frete de caminhão", "Caminhão munck", "Empilhadeira", "Frete aéreo"]);
  assert.ok(mobDe(sem).custos.some((c) => c.descricao.startsWith("Aéreo ida e volta, estimativa")));
  const fretes = { caminhao: 3000, munck: 0, empilhadeira: 0, aereo: 5000 };
  const com = calcularProposta({ parametros: P, questionarios: q, distanciaKm: 2000, margemPct: 25, ajustes: { mobilizacao: { fretes } } });
  assert.deepEqual(com.fretesPendentes, []);
  const mob = mobDe(com);
  assert.ok(!mob.custos.some((c) => c.descricao.includes("estimativa")));
  // Uma mobilização: valores ida e volta, uma vez.
  assert.equal(mob.custos.find((c) => c.descricao.startsWith("Frete aéreo")).total, 5000);
  assert.equal(mob.custos.find((c) => c.descricao.startsWith("Frete de caminhão")).total, 3000);
  // Costado não tem fases: o antigo "2 mobilizações" não muda nada.
  const dois = calcularProposta({ parametros: P, questionarios: q, distanciaKm: 2000, margemPct: 25, ajustes: { mobilizacao: { fretes: { ...fretes, mobilizacoes: 2 } } } });
  assert.deepEqual([dois.podePorFase, dois.porFase, dois.itens.filter((i) => i.tipo === "mobilizacao").length], [false, false, 1]);
  perto(mobDe(dois).custo, mob.custo);
  assert.ok("erro" in validarAjustes({ mobilizacao: { fretes: { mobilizacoes: 0 } } }, new Set(["mobilizacao"])));
  assert.ok(!mob.custos.some((c) => c.descricao === "Caminhão munck"), "munck 0 não vira linha");
  assert.equal(mob.ajustado, false, "frete não conta como ajuste");
  // Ajuste válido sem justificativa; negativo é recusado; só na mobilização.
  const ids = new Set(com.itens.map((i) => i.id));
  const v = validarAjustes({ mobilizacao: { fretes } }, ids);
  assert.deepEqual(v.ajustes.mobilizacao.fretes, fretes);
  assert.ok("erro" in validarAjustes({ mobilizacao: { fretes: { caminhao: -1 } } }, ids));
  const outro = servicos(com)[0].id;
  assert.equal(validarAjustes({ [outro]: { fretes } }, ids).ajustes[outro], undefined);
});

test("sedimento informado pelo Comercial reproduz a planilha 55MG26 (Mataripe)", () => {
  // Questionário: 12 células de 20 × 50 m, 10 cm (o cliente). Planilha: só 996,8 m²
  // (20 × 49,84), 25,49 cm medidos, bomba de 1,2 m³/h, 6 h/dia.
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["limpeza"], descarte: "separacao",
    equipamentos: [{ tag: "TR-5902", celulas: "12", comprimento: "50", largura: "20", sedimentos: "10" }] } }];
  const semAjuste = servicos(proposta(q))[0];
  assert.equal(semAjuste.sedimento.volume, 100);
  const id = semAjuste.id;
  const aj = { [id]: { sedimento: { area: 996.8, alturaCm: 25.49, vazao: 1.2 }, justificativa: "batimetria" } };
  const it = servicos(proposta(q, { ajustes: aj }))[0];
  perto(it.sedimento.volume, 254.08);
  assert.equal(it.sedimento.vazao, 1.2);
  // Planilha: 35,29 d × 1,15 = 40,58 d + 2 de montagem = 42,58. Prazo: arredondado para cima (41 + 2).
  // Custo: dias sem arredondar, como na planilha.
  assert.equal(it.sedimento.diasBombeamento, 41);
  assert.equal(it.dias, 43);
  perto(it.diasCusto, 42.58);
  assert.equal(it.sedimento.margem, 15);
  assert.equal(it.sedimento.informado.margem, false);
  perto(it.sedimento.diasSemMargem, 35.29);
  // Margem de dias informada na proposta: 30% em vez dos 15% da tabela; 0 tira a margem.
  const com = (m) => servicos(proposta(q, { ajustes: { [id]: { sedimento: { ...aj[id].sedimento, margem: m }, justificativa: "x" } } }))[0];
  const m30 = com(30);
  assert.equal(m30.sedimento.margem, 30);
  assert.equal(m30.sedimento.margemPadrao, 15);
  assert.equal(m30.sedimento.informado.margem, true);
  assert.equal(m30.sedimento.diasBombeamento, 46);
  perto(m30.diasCusto, 47.88);
  assert.ok(m30.memoria.some((l) => /margem de dias de 30% informada pelo Comercial/.test(l)));
  assert.equal(com(0).sedimento.diasBombeamento, 36);
  assert.ok(m30.custo > it.custo);
  perto(it.custos.find((c) => c.descricao.startsWith("Cage bag")).qtd, 508.17);
  perto(it.custos.find((c) => c.descricao.startsWith("Cage bag")).total, 33030.96);
  perto(it.custos.find((c) => c.descricao.startsWith("Floculante")).total, 16618.70);
  perto(it.custos.find((c) => c.descricao.startsWith("Polímero")).total, 791.37);
  perto(it.custos.find((c) => c.descricao.startsWith("Engenheiro sênior")).total, 85165.83);
  // Dias mudados pelo Comercial: o custo usa os dias informados.
  const it45 = servicos(proposta(q, { ajustes: { [id]: { ...aj[id], dias: 45 } } }))[0];
  assert.equal(it45.diasCusto, undefined);
  assert.equal(it45.custos.find((c) => c.descricao.startsWith("Engenheiro sênior")).qtd, 45);
  assert.ok(it.ajustado);
  assert.ok(it.memoria.some((m) => m.includes("informada pelo Comercial")));
  // Validação: exige justificativa; só em itens de limpeza; limites.
  const ids = new Set([id, "mobilizacao"]);
  assert.ok("erro" in validarAjustes({ [id]: { sedimento: { alturaCm: 25 } } }, ids));
  assert.deepEqual(validarAjustes(aj, ids).ajustes[id].sedimento, { area: 996.8, alturaCm: 25.49, vazao: 1.2 });
  assert.ok("erro" in validarAjustes({ [id]: { sedimento: { vazao: 0 }, justificativa: "x" } }, ids));
  assert.ok("erro" in validarAjustes({ [id]: { sedimento: { margem: 250 }, justificativa: "x" } }, ids));
  assert.ok("erro" in validarAjustes({ [id]: { sedimento: { margem: 20 } } }, ids));
  assert.deepEqual(validarAjustes({ [id]: { sedimento: { margem: 0 }, justificativa: "x" } }, ids).ajustes[id].sedimento, { margem: 0 });
  assert.equal(validarAjustes({ mobilizacao: { sedimento: { area: 1 }, justificativa: "x" } }, ids).ajustes.mobilizacao.sedimento, undefined);
});

test("engenheiro sênior em viagem tem diária própria (sem ela, a do engenheiro)", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }] } }];
  const linhaSr = (par) => calcularProposta({ parametros: par, questionarios: q, distanciaKm: 100, margemPct: 25, ajustes: {} })
    .itens.find((i) => i.id === "mobilizacao").custos.find((c) => c.descricao.startsWith("Engenheiro sênior (dia de viagem)"));
  assert.equal(P.diaria_mob_engenheiro_senior, 1600);
  assert.equal(linhaSr(P).unitario, 1600);
  const antigo = { ...P }; delete antigo.diaria_mob_engenheiro_senior;
  assert.equal(linhaSr(antigo).unitario, P.diaria_mob_engenheiro);
});

test("mobilização reproduz a coluna MOB./DESMOB. da planilha 55MG26", () => {
  // Planilha: 4 pessoas, 2 dias, aérea. Equipe: diárias 1.600/1.000/600/350, aéreo 8.000,
  // translado 500 × 2, veículo 500 × 2, hotel 300 × 4 × 2, comunicação 30 × 4 × 2,
  // refeições 180 × 4 × 2 = 21.180. Equipamentos: carreta 40.000 + munck 2.000 + empilhadeira 1.800.
  const par = { ...P, diaria_mob_engenheiro_senior: 1600, diaria_mob_engenheiro: 1000, diaria_mob_tecnico: 600, diaria_mob_auxiliar: 350,
    custo_translado: 500, custo_veiculo: 500, custo_hotel: 300, custo_comunicacao: 30, custo_refeicao: 180,
    equipe_limpeza_eng_senior: 1, equipe_limpeza_engenheiro: 1, equipe_limpeza_tecnico: 1, equipe_limpeza_auxiliar: 1, mob_dias_aereo: 2 };
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["limpeza"], equipamentos: [{ tag: "TR", celulas: "1", comprimento: "10", largura: "10", sedimentos: "10" }] } }];
  const fretes = { caminhao: 40000, munck: 2000, empilhadeira: 1800, aereo: 8000 };
  const r = calcularProposta({ parametros: par, questionarios: q, distanciaKm: 1900, margemPct: 25, ajustes: { mobilizacao: { fretes } } });
  perto(r.itens.find((i) => i.id === "mobilizacao").custo, 21180 + 43800);
  assert.equal(r.podePorFase, false, "só limpeza: uma fase");
});

test("torre com inspeção e limpeza: uma mobilização por fase, cada uma com equipe e fretes da fase", () => {
  const par = { ...P, diaria_mob_engenheiro_senior: 1600, diaria_mob_engenheiro: 1000, diaria_mob_tecnico: 600, diaria_mob_auxiliar: 350,
    custo_translado: 500, custo_veiculo: 500, custo_hotel: 300, custo_comunicacao: 30, custo_refeicao: 180,
    equipe_limpeza_eng_senior: 1, equipe_limpeza_engenheiro: 1, equipe_limpeza_tecnico: 1, equipe_limpeza_auxiliar: 1, mob_dias_aereo: 2 };
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], seg_integracao: "sim", seg_integracao__detalhe: "2",
    equipamentos: [{ tag: "TR", celulas: "1", comprimento: "10", largura: "10", sedimentos: "10" }] } }];
  const f1 = { caminhao: 0, munck: 0, empilhadeira: 0, aereo: 8000 };
  const f2 = { caminhao: 40000, munck: 2000, empilhadeira: 1800, aereo: 8000 };
  const calc = (aj) => calcularProposta({ parametros: par, questionarios: q, distanciaKm: 1900, margemPct: 25, ajustes: aj });
  const uma = calc({ mobilizacao: { fretes: f2 } });
  assert.deepEqual([uma.podePorFase, uma.porFase, uma.itens.filter((i) => i.tipo === "mobilizacao").length], [true, false, 1]);
  const r = calc({ mobilizacao: { fretes: { ...f1, porFase: true } }, mobilizacao_f2: { fretes: f2 } });
  assert.equal(r.porFase, true);
  // Ordem: mobilização da fase antes dos serviços da fase.
  assert.deepEqual(r.itens.map((i) => i.fase), [1, ...servicos(r).filter((s) => s.fase === 1).map(() => 1), 2, ...servicos(r).filter((s) => s.fase === 2).map(() => 2)]);
  const m1 = r.itens.find((i) => i.id === "mobilizacao"), m2 = r.itens.find((i) => i.id === "mobilizacao_f2");
  assert.equal(m1.titulo, "Fase 1: mobilização, desmobilização e integração");
  assert.equal(m2.titulo, "Fase 2: mobilização e desmobilização");
  assert.equal(m1.integracao.dias, 2);
  assert.ok(!m2.custos.some((c) => c.descricao.startsWith("Integração")), "integração só na Fase 1");
  // Fase 2 = coluna MOB./DESMOB. da planilha com a equipe da limpeza (4 pessoas).
  perto(m2.custo, 21180 + 43800);
  assert.ok(!m1.custos.some((c) => c.descricao.startsWith("Frete de caminhão")), "caminhão 0 na Fase 1");
  assert.deepEqual(r.fretesPendentes, []);
  // Fretes da Fase 2 pendentes aparecem com o nome da fase.
  const pend = calc({ mobilizacao: { fretes: { ...f1, porFase: true } } });
  assert.deepEqual(pend.fretesPendentes, ["Fase 2: Frete de caminhão", "Fase 2: Caminhão munck", "Fase 2: Empilhadeira", "Fase 2: Frete aéreo"]);
  // Antigo "2 mobilizações" vira uma por fase.
  assert.equal(calc({ mobilizacao: { fretes: { ...f1, mobilizacoes: 2 } } }).porFase, true);
  // Validação: mobilizacao_f2 aceita mesmo sem existir no cálculo padrão; porFase só na primeira.
  const ids = new Set(uma.itens.map((i) => i.id));
  const v = validarAjustes({ mobilizacao: { fretes: { ...f1, porFase: true } }, mobilizacao_f2: { fretes: f2 } }, ids);
  assert.deepEqual([v.ajustes.mobilizacao.fretes.porFase, v.ajustes.mobilizacao_f2.fretes.caminhao], [true, 40000]);
  assert.equal(validarAjustes({ mobilizacao: { fretes: { mobilizacoes: 2 } } }, ids).ajustes.mobilizacao.fretes.porFase, true);
  // Limpeza opcional: a mobilização da Fase 2 vai junto, opcional.
  const idLimpeza = servicos(r).find((s) => s.fase === 2).id;
  const op = calc({ mobilizacao: { fretes: { ...f1, porFase: true } }, mobilizacao_f2: { fretes: f2 }, [idLimpeza]: { opcional: true } });
  const op2 = op.itens.find((i) => i.id === "mobilizacao_f2");
  assert.equal(op2.opcional, true);
  perto(op2.custo, m2.custo);
  assert.ok(!servicos(op).find((s) => s.id === idLimpeza).custos.some((c) => c.descricao.includes("deste item")), "sem viagem dobrada no item");
  // Resposta do cliente: só a Fase 1 aceita = sem a mobilização da Fase 2.
  const so1 = fluxo.resultadoDaResposta(op.itens, servicos(op).filter((s) => s.fase === 1).map((s) => s.id));
  assert.ok(so1.aceitos.includes("mobilizacao") && !so1.aceitos.includes("mobilizacao_f2"));
  const ambas = fluxo.resultadoDaResposta(op.itens, servicos(op).map((s) => s.id));
  assert.ok(ambas.aceitos.includes("mobilizacao_f2"));
  // Limpeza removida: volta a uma mobilização só.
  assert.equal(calc({ mobilizacao: { fretes: { ...f1, porFase: true } }, [idLimpeza]: { removido: true } }).porFase, false);
});

test("integração: dias do questionário entram uma vez, dentro da mobilização", () => {
  const resp = { seg_integracao: "sim", seg_integracao__detalhe: "2", faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }, { tag: "B", diametro: "10", altura: "10" }] };
  const r = proposta([{ id: "q", tipo: "costado", respostas: resp }]);
  assert.equal(r.itens.filter((i) => i.tipo === "integracao").length, 0, "sem item próprio");
  const mob = r.itens.find((i) => i.id === "mobilizacao");
  assert.equal(mob.integracao.dias, 2);
  assert.equal(mob.dias, mob.viagem.dias + 2);
  assert.equal(mob.titulo, "Mobilização, desmobilização e integração");
  assert.ok(mob.custos.some((c) => c.descricao.startsWith("Integração: Hotel")));
  // Duas mobilizações: a integração entra uma vez (como na planilha).
  const custoInt = (it) => it.custos.filter((c) => c.descricao.startsWith("Integração")).reduce((s, c) => s + c.total, 0);
  const r2 = proposta([{ id: "q", tipo: "costado", respostas: resp }], { ajustes: { mobilizacao: { fretes: { mobilizacoes: 2 } } } });
  perto(custoInt(r2.itens.find((i) => i.id === "mobilizacao")), custoInt(mob));
  // bomba de alta pressão só uma vez, mesmo com dois tanques
  assert.equal(r.itens.flatMap((i) => i.custos).filter((c) => c.descricao.startsWith("Bomba")).length, 1);
});

test("pig: limpeza, dummy e inspeção com VDT", () => {
  const r = proposta([{ id: "p", tipo: "pig", respostas: { proposito_limpeza: ["obstrucao"], proposito_inspecao: ["corrosao"], equipamentos: [{ tag: "D-1", comprimento: "4500", diametro: "200" }] } }]);
  const s = servicos(r);
  assert.deepEqual(s.map((i) => i.dias), [2, 1, 1]);
  assert.equal(s[2].equipe.tecnico_vdt, 2);
  assert.ok(s[2].custos.some((c) => c.descricao.startsWith("Técnico de VDT")));
});

test("dutos: metros por dia com 15%", () => {
  const r = proposta([{ id: "d", tipo: "dutos", respostas: { proposito: ["trinca"], equipamentos: [{ tag: "L-1", comprimento: "370", diametro: "1000" }] } }]);
  assert.equal(servicos(r)[0].diasCalculados, 6); // ⌈370/75 × 1,15⌉ = ⌈5,67⌉
});

test("dados em branco marcam a proposta como estimada", () => {
  const r = proposta([{ id: "a", tipo: "agua", respostas: { servicos: ["limpeza"], equipamentos: [{ tag: "TQ", formato: "circular", diametro: "18" }] } }]);
  assert.equal(r.estimado, true);
  assert.ok(servicos(r)[0].avisos.some((a) => /sedimentos/.test(a)));
});

test("ajustes: dias, remover, paralelo e extras", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }, { tag: "B", diametro: "10", altura: "10" }] } }];
  const base = proposta(q);
  const [a, b] = servicos(base);
  const r = proposta(q, { ajustes: {
    [a.id]: { dias: 10, justificativa: "acesso difícil", extras: [{ descricao: "Andaime", valor: 1000 }] },
    [b.id]: { paralelo: true },
  } });
  const [a2, b2] = servicos(r);
  assert.equal(a2.dias, 10);
  assert.ok(a2.ajustado);
  assert.ok(a2.custos.some((c) => c.descricao === "Andaime" && c.total === 1000));
  assert.equal(r.totais.prazoDias, r.itens[0].dias + 10); // B em paralelo não soma
  // B em paralelo: equipe extra viaja
  assert.equal(r.itens[0].equipe.tecnico, 2);
  const sem = proposta(q, { ajustes: { [b.id]: { removido: true } } });
  assert.ok(sem.totais.preco < base.totais.preco);
});

test("raspador não gera itens", () => {
  const r = proposta([{ id: "r", tipo: "raspador", respostas: { equipamentos: [{ tag: "D" }] } }]);
  assert.equal(r.itens.length, 0);
  assert.ok(r.avisos.some((a) => /Raspador/.test(a)));
});

test("validarAjustes exige justificativa e descarta itens que não existem", () => {
  const ids = new Set(["x"]);
  assert.ok("erro" in validarAjustes({ x: { dias: 3 } }, ids));
  const ok = validarAjustes({ x: { dias: 3, justificativa: "ok" }, y: { dias: 1 } }, ids);
  assert.deepEqual(ok, { ajustes: { x: { dias: 3, justificativa: "ok" } } });
  assert.deepEqual(validarAjustes({ x: { opcional: true } }, ids), { ajustes: { x: { opcional: true } } });
  assert.ok("erro" in validarAjustes({ x: { dias: 999, justificativa: "a" } }, ids));
});

// ── Correções da revisão de QA ───────────────────────────────────────────────
const { horaDe, numeroDe, pendencias, QUESTIONARIOS, textoDoValor } = require(path.join(RAIZ, "lib/questionarios/definicoes.ts"));

test("mobilização por fase é o padrão; a já ajustada sem a escolha gravada continua única", () => {
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], descarte: "separacao",
    equipamentos: [{ tag: "TR", celulas: "1", comprimento: "10", largura: "10", sedimentos: "10" }] } }];
  const padrao = proposta(q);
  assert.equal(padrao.porFase, true);
  assert.deepEqual(padrao.itens.map((i) => i.titulo.split(" – ")[0]), ["Fase 1: mobilização e desmobilização", "Fase 1: inspeção visual e batimetria",
    "Fase 2: mobilização e desmobilização", "Fase 2: limpeza e separação dos resíduos"]);
  assert.equal(proposta(q, { ajustes: { mobilizacao: { fretes: { porFase: false } } } }).porFase, false, "desmarcada: uma só");
  assert.equal(proposta(q, { ajustes: { mobilizacao: { fretes: { caminhao: 100 } } } }).porFase, false, "já ajustada antes do padrão: não muda");
  assert.equal(proposta(q, { ajustes: { mobilizacao: { preco: 1000, justificativa: "x" } } }).porFase, false);
  const { validarAjustes } = require(path.join(RAIZ, "lib/propostas/ajustes.ts"));
  assert.equal(validarAjustes({ mobilizacao: { fretes: { porFase: false } } }, new Set(["mobilizacao"])).ajustes.mobilizacao.fretes.porFase, false);
});

test("item opcional não encarece a mobilização nem a integração do total", () => {
  const resp = { servicos: ["inspecao_visual", "limpeza"], seg_integracao: "sim", seg_integracao__detalhe: "2",
    equipamentos: [{ tag: "TQ", formato: "circular", diametro: "10", altura: "5", sedimentos: "10" }] };
  const q = [{ id: "a", tipo: "agua", respostas: resp }];
  // Uma mobilização só (o padrão, com inspeção e limpeza, é uma por fase).
  const limp = servicos(proposta(q)).find((i) => i.servico === "limpeza");
  const so = proposta([{ id: "a", tipo: "agua", respostas: { ...resp, servicos: ["inspecao_visual"] } }]);
  const opc = proposta(q, { ajustes: { mobilizacao: { fretes: { porFase: false } }, [limp.id]: { opcional: true, paralelo: true } } });
  perto(opc.totais.preco, so.totais.preco, 0.05);
  // a viagem da equipe do opcional fica no próprio item
  assert.ok(servicos(opc).find((i) => i.servico === "limpeza").custos.some((c) => c.descricao.includes("dia de viagem")));
});

test("opcional com margem abaixo do mínimo também pede aprovação da Gerência", () => {
  const resp = { servicos: ["inspecao_visual", "limpeza"], equipamentos: [{ tag: "TQ", formato: "circular", diametro: "10", altura: "5", sedimentos: "10" }] };
  const q = [{ id: "a", tipo: "agua", respostas: resp }];
  const limp = servicos(proposta(q)).find((i) => i.servico === "limpeza");
  const ok = proposta(q, { ajustes: { [limp.id]: { opcional: true } } });
  assert.equal(ok.totais.abaixoMinimo, false);
  assert.equal(ok.totais.opcionalAbaixoMinimo, false);
  const baixo = proposta(q, { ajustes: { [limp.id]: { opcional: true, margem: 5, justificativa: "teste" } } });
  perto(baixo.totais.margemPct, 25, 0.05); // o total principal não muda
  assert.equal(baixo.totais.opcionalAbaixoMinimo, true);
  assert.equal(baixo.totais.abaixoMinimo, true);
  // removido não conta
  const removido = proposta(q, { ajustes: { [limp.id]: { opcional: true, removido: true, margem: 5, justificativa: "teste" } } });
  assert.equal(removido.totais.abaixoMinimo, false);
});

test("ajuste fica com o equipamento (TAG), não com a posição da linha", () => {
  const linhas = [{ tag: "A", diametro: "10", altura: "10" }, { tag: "B", diametro: "10", altura: "10" }];
  const r1 = proposta([{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: linhas } }]);
  const idA = servicos(r1)[0].id;
  const r2 = proposta([{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [linhas[1]] } }],
    { ajustes: { [idA]: { dias: 20, justificativa: "acesso" } } });
  assert.notEqual(servicos(r2)[0].dias, 20);
});

test("prazo considera item em paralelo mais longo que a sequência", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "5", altura: "5" }, { tag: "B", diametro: "40", altura: "20" }] } }];
  const [, b] = servicos(proposta(q));
  const r = proposta(q, { ajustes: { [b.id]: { paralelo: true } } });
  assert.equal(r.totais.prazoDias, r.itens[0].dias + b.dias);
  // Dias da proposta: operação = serviços (paralelo não soma); sem fases no costado.
  const d = r.totais.dias;
  assert.equal(d.operacao, b.dias);
  assert.deepEqual(d.fases, []);
  assert.equal(d.operacao + d.mobilizacao + d.integracao, r.totais.prazoDias);
});

test("dias da proposta: operação por fase, mobilização por fase e integração somam o prazo", () => {
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], seg_integracao: "sim", seg_integracao__detalhe: "2",
    equipamentos: [{ tag: "TR", celulas: "1", comprimento: "10", largura: "10", sedimentos: "10" }] } }];
  // A limpeza depois da batimetria nasce opcional; aqui entra no total.
  const lim = servicos(proposta(q)).find((i) => i.servico === "limpeza");
  const firme = { [lim.id]: { opcional: false } };
  const r = proposta(q, { ajustes: firme });
  const s = servicos(r), d = r.totais.dias;
  const f1 = s.filter((i) => i.fase === 1).reduce((a, i) => a + i.dias, 0), f2 = s.filter((i) => i.fase === 2).reduce((a, i) => a + i.dias, 0);
  assert.ok(f1 > 0 && f2 > 0);
  assert.deepEqual(d.fases, [{ fase: 1, dias: f1, comOpcionais: f1 }, { fase: 2, dias: f2, comOpcionais: f2 }]);
  assert.equal(d.operacao, f1 + f2);
  assert.equal(d.integracao, 2);
  assert.deepEqual(d.mobilizacoes.map((m) => m.fase), [1, 2]);
  assert.equal(d.mobilizacao, d.mobilizacoes[0].dias + d.mobilizacoes[1].dias);
  assert.equal(d.operacao + d.mobilizacao + d.integracao, r.totais.prazoDias);
  // Uma mobilização só: as fases da operação continuam aparecendo.
  const uma = proposta(q, { ajustes: { ...firme, mobilizacao: { fretes: { porFase: false } } } }).totais.dias;
  assert.deepEqual(uma.fases, d.fases);
  assert.equal(uma.mobilizacoes.length, 1);
  assert.equal(uma.mobilizacoes[0].fase, undefined);
  // Limpeza opcional: sai da operação principal e aparece no total com opcionais.
  const op = proposta(q).totais.dias;
  assert.equal(op.operacao, f1);
  assert.equal(op.operacaoComOpcionais, f1 + f2);
  assert.deepEqual(op.fases, [{ fase: 1, dias: f1, comOpcionais: f1 }, { fase: 2, dias: 0, comOpcionais: f2 }]);
  assert.deepEqual(op.mobilizacoes.map((m) => m.opcional), [false, true]);
  assert.equal(op.mobilizacaoComOpcionais, d.mobilizacao);
  assert.ok(op.mobilizacao < op.mobilizacaoComOpcionais);
});

test("integração aceita dias quando o cliente não pediu; ajuste antigo do item integração passa para a mobilização", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }] } }];
  const mob = (r) => r.itens.find((i) => i.id === "mobilizacao");
  assert.equal(mob(proposta(q)).integracao.dias, 0);
  assert.equal(mob(proposta(q)).titulo, "Mobilização e desmobilização");
  const r = proposta(q, { ajustes: { mobilizacao: { diasIntegracao: 2, justificativa: "exigência verbal" } } });
  assert.equal(mob(r).integracao.dias, 2);
  // Proposta salva antes: ajuste no item "integracao".
  const antigo = { integracao: { dias: 3, extras: [{ descricao: "Exame", valor: 100 }], justificativa: "exigência verbal" } };
  assert.equal(mob(proposta(q, { ajustes: antigo })).integracao.dias, 3);
  const v = validarAjustes(antigo, new Set(proposta(q).itens.map((i) => i.id)));
  assert.equal(v.ajustes.integracao, undefined);
  assert.deepEqual([v.ajustes.mobilizacao.diasIntegracao, v.ajustes.mobilizacao.extras.length, v.ajustes.mobilizacao.justificativa], [3, 1, "exigência verbal"]);
});

test("torre completa não fica estimada só por depender da batimetria", () => {
  const r = proposta([{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], descarte: "descarte",
    equipamentos: [{ tag: "T", celulas: "2", comprimento: "5", largura: "5", sedimentos: "10" }] } }], { distanciaKm: 50 });
  assert.equal(r.estimado, false);
});

test("leitura de números e horas", () => {
  assert.equal(numeroDe("-10"), null);
  assert.equal(numeroDe("1e3"), null);
  assert.equal(numeroDe("1.234,5"), 1234.5);
  assert.equal(horaDe("07:30"), 7.5);
  assert.equal(horaDe("7h"), 7);
  assert.equal(horaDe("17,5"), 17.5);
  assert.equal(horaDe("25"), null);
});

test("pendências ignoram campos escondidos e apontam e-mail e diâmetro de duto", () => {
  const ret = pendencias(QUESTIONARIOS.agua, { servicos: ["inspecao_visual"], equipamentos: [{ tag: "T", formato: "retangular", altura: "3", sedimentos: "5" }] });
  assert.ok(!ret.some((x) => x.campo === "equipamentos.0.diametro"));
  assert.ok(ret.some((x) => x.campo === "equipamentos.0.comprimento"));
  assert.ok(!ret.some((x) => x.campo === "descarte"), "descarte só aparece com limpeza");
  const d = pendencias(QUESTIONARIOS.dutos, { resp_email: "fulano@", equipamentos: [{ tag: "L", diametro: "0,3", comprimento: "100" }] });
  assert.ok(d.some((x) => x.campo === "resp_email"));
  assert.ok(d.some((x) => x.campo === "equipamentos.0.diametro" && x.tipo === "verificar"));
});

test("textoDoValor mostra complementos (detalhe e outro)", () => {
  assert.equal(textoDoValor(QUESTIONARIOS.agua, "seg_integracao__detalhe", "3"), "3 dias");
  assert.equal(textoDoValor(QUESTIONARIOS.agua, "origem_agua__outro", "Represa"), "Represa");
  assert.equal(textoDoValor(QUESTIONARIOS.agua, "seg_hora_inicio", "7,5"), "07:30");
});

// ── Fluxo: aprovação e envio ─────────────────────────────────────────────────
const fluxo = require(path.join(RAIZ, "lib/propostas/fluxo.ts"));

test("margem ok: o Comercial aprova direto; abaixo do mínimo vai para a Gerência", () => {
  const ok = { situacao: "rascunho", perfil: "comercial", abaixoMinimo: false };
  assert.deepEqual(fluxo.transicao("aprovar", ok), { para: "aprovada" });
  assert.ok("erro" in fluxo.transicao("pedir_aprovacao", ok));
  const baixa = { ...ok, abaixoMinimo: true };
  assert.ok("erro" in fluxo.transicao("aprovar", baixa));
  assert.deepEqual(fluxo.transicao("pedir_aprovacao", baixa), { para: "em_aprovacao" });
  assert.deepEqual(fluxo.transicao("aprovar", { ...baixa, perfil: "gerencia" }), { para: "aprovada" });
});

test("em aprovação: só Gerência/Admin aprova ou devolve; quem pediu pode retirar", () => {
  const c = { situacao: "em_aprovacao", perfil: "comercial", abaixoMinimo: true };
  assert.ok("erro" in fluxo.transicao("aprovar", c));
  assert.ok("erro" in fluxo.transicao("devolver", c));
  assert.deepEqual(fluxo.transicao("reabrir", c), { para: "rascunho" });
  assert.deepEqual(fluxo.transicao("devolver", { ...c, perfil: "admin" }), { para: "rascunho" });
  assert.deepEqual(fluxo.acoesPossiveis({ ...c, perfil: "gerencia" }).sort(), ["aprovar", "cancelar", "devolver", "reabrir"]);
});

test("envio só de aprovada; encerrada não muda; validade e datas", () => {
  assert.ok("erro" in fluxo.transicao("enviar", { situacao: "rascunho", perfil: "admin", abaixoMinimo: false }));
  assert.deepEqual(fluxo.transicao("enviar", { situacao: "aprovada", perfil: "comercial", abaixoMinimo: true }), { para: "enviada" });
  assert.deepEqual(fluxo.acoesPossiveis({ situacao: "cancelada", perfil: "admin", abaixoMinimo: false }), []);
  assert.deepEqual(fluxo.validarValidadeDias(""), { dias: 30 });
  assert.ok("erro" in fluxo.validarValidadeDias("0"));
  assert.ok("erro" in fluxo.validarValidadeDias("2,5"));
  assert.equal(fluxo.somarDias("2026-12-20", 30), "2027-01-19");
});

test("planilha 55MG26: visual sem robô e sem gerador; relatório, rádios e banheiro por fase; andaime na limpeza", () => {
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], descarte: "separacao", seg_energia: "nao", seg_banheiro: "nao",
    equipamentos: [{ tag: "TR-5902", celulas: "12", comprimento: "50", largura: "20", sedimentos: "10" }] } }];
  const r0 = proposta(q, { distanciaKm: 1900, ajustes: { mobilizacao: { fretes: { porFase: false } } } });
  const vis = r0.itens.find((i) => i.servico === "visual_batimetria"), limp = r0.itens.find((i) => i.servico === "limpeza");
  const tem = (i, d) => i.custos.some((c) => c.descricao.startsWith(d));
  assert.equal(vis.robo, false, "robô desligado por padrão na visual");
  assert.ok(!tem(vis, "Gerador") && tem(limp, "Gerador"), "gerador só na limpeza");
  assert.equal(vis.custos.find((c) => c.descricao.startsWith("Relatório da inspeção")).total, 1000);
  assert.equal(limp.custos.find((c) => c.descricao.startsWith("Relatório da limpeza")).total, 1500);
  // Uma mobilização: rádios e banheiro uma vez (no primeiro item obrigatório).
  const n = (r, d) => r.itens.flatMap((i) => i.custos).filter((c) => c.descricao.startsWith(d)).length;
  assert.deepEqual([n(r0, "Rádios"), n(r0, "Banheiro")], [1, 1]);
  // Uma por fase: uma vez em cada fase. Visual igual à coluna VISUAL E BATIMETRIA da planilha (30.460).
  const eq4 = { eng_senior: 1, engenheiro: 1, tecnico: 1, auxiliar: 1 };
  const aj = { mobilizacao: { fretes: { porFase: true } }, [vis.id]: { equipe: eq4, dias: 4, justificativa: "planilha" },
    [limp.id]: { equipe: eq4, andaime: 25000, justificativa: "planilha" } };
  const r = proposta(q, { distanciaKm: 1900, ajustes: aj });
  assert.deepEqual([n(r, "Rádios"), n(r, "Banheiro")], [2, 2]);
  perto(r.itens.find((i) => i.id === vis.id).custo, 30460);
  const l2 = r.itens.find((i) => i.id === limp.id);
  assert.equal(l2.custos.find((c) => c.descricao === "Montagem de andaime").total, 25000);
  // Sem limpeza no questionário: o gerador fica na inspeção.
  const so = proposta([{ ...q[0], respostas: { ...q[0].respostas, servicos: ["visual_batimetria"] } }]);
  assert.ok(tem(so.itens.find((i) => i.servico === "visual_batimetria"), "Gerador"));
  // Validação: andaime só em limpeza, sem justificativa.
  const ids = new Set(r0.itens.map((i) => i.id));
  assert.equal(validarAjustes({ [limp.id]: { andaime: 25000 } }, ids).ajustes[limp.id].andaime, 25000);
  assert.equal(validarAjustes({ [vis.id]: { andaime: 25000 } }, ids).ajustes[vis.id], undefined);
  assert.ok("erro" in validarAjustes({ [limp.id]: { andaime: -1 } }, ids));
});

test("planilha 55MG26 completa: custos por coluna e preço com margem em R$ (negociação 3%)", () => {
  const par = { ...P, diaria_mob_engenheiro: 1000, diaria_mob_auxiliar: 350, custo_translado: 500, pct_negociacao: 3 };
  const q = [{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], descarte: "separacao", seg_energia: "nao", seg_banheiro: "nao",
    seg_integracao: "sim", seg_integracao__detalhe: "1", seg_hora_inicio: "7", seg_hora_fim: "17",
    equipamentos: [{ tag: "TR-5902", celulas: "12", comprimento: "50", largura: "20", sedimentos: "10" }] } }];
  const calc = (aj) => calcularProposta({ parametros: par, questionarios: q, distanciaKm: 1900, margemPct: 25, ajustes: aj });
  const r0 = calc({});
  const idV = r0.itens.find((i) => i.servico === "visual_batimetria").id, idL = r0.itens.find((i) => i.servico === "limpeza").id;
  const eq4 = { eng_senior: 1, engenheiro: 1, tecnico: 1, auxiliar: 1 };
  const aj = {
    mobilizacao: { fretes: { porFase: true, caminhao: 0, munck: 0, empilhadeira: 0, aereo: 8000 } },
    mobilizacao_f2: { fretes: { caminhao: 40000, munck: 2000, empilhadeira: 1800, aereo: 8000 }, margemValor: 65000, justificativa: "planilha" },
    [idV]: { equipe: eq4, dias: 4, margemValor: 60000, justificativa: "planilha" },
    [idL]: { equipe: eq4, opcional: false, andaime: 25000, sedimento: { area: 996.8, alturaCm: 25.49, vazao: 1.2 }, margemValor: 659000, justificativa: "planilha" },
  };
  const v = validarAjustes(aj, new Set(r0.itens.map((i) => i.id).concat("mobilizacao_f2")));
  assert.ok(!("erro" in v), v.erro);
  assert.ok("erro" in validarAjustes({ [idV]: { margemValor: 1000 } }, new Set([idV])), "margem em R$ exige justificativa");
  const r = calc(v.ajustes);
  const it = (id) => r.itens.find((i) => i.id === id);
  // Custos: colunas da planilha (centavos de diferença pelo arredondamento por linha).
  perto(it("mobilizacao").custo, 28070);          // 21.180 + integração 6.890
  perto(it(idV).custo, 30460);
  perto(it("mobilizacao_f2").custo, 64980);
  assert.ok(Math.abs(it(idL).custo - 405212.87) < 0.5, String(it(idL).custo));
  assert.equal(it(idL).dias, 43);
  // Preço de venda: (custo + margem) ÷ 0,73.
  perto(it("mobilizacao_f2").preco, 178054.79);
  perto(it(idV).preco, 123917.81);
  assert.ok(Math.abs(it(idL).preco - 1457825.85) < 1, String(it(idL).preco));
  assert.equal(it(idV).margemValor, 60000);
  perto(it(idV).margemPct, 48.42);
  // Preço digitado vale mais que a margem em R$.
  const rp = calc({ ...v.ajustes, [idV]: { ...v.ajustes[idV], preco: 100000 } });
  assert.equal(rp.itens.find((i) => i.id === idV).preco, 100000);
});

test("edição item a item: linhas de custo, preço final e texto do item", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }] } }];
  const base = servicos(proposta(q))[0];
  const hotel = base.custos.find((c) => c.descricao.startsWith("Hotel"));
  assert.ok(hotel.chave, "linha calculada tem chave");
  // Linha de custo: novo valor unitário; o total do item muda só pela diferença.
  const aj = { [base.id]: { custos: { [hotel.chave]: { unitario: hotel.unitario + 100 } }, justificativa: "hotel mais caro na região" } };
  const it = servicos(proposta(q, { ajustes: aj }))[0];
  const h2 = it.custos.find((c) => c.chave === hotel.chave);
  assert.deepEqual(h2.calculada, { qtd: hotel.qtd, unitario: hotel.unitario });
  perto(it.custo, base.custo + 100 * hotel.qtd);
  assert.equal(it.ajustado, true);
  // Chave que não existe mais é ignorada.
  perto(servicos(proposta(q, { ajustes: { [base.id]: { custos: { "estadia|Não existe": { qtd: 9 } }, justificativa: "x" } } }))[0].custo, base.custo);
  // Preço final digitado: a margem é a que resulta dele (abaixo do mínimo vai para a Gerência).
  const caro = servicos(proposta(q, { ajustes: { [base.id]: { preco: 100000, justificativa: "preço fechado" } } }))[0];
  assert.equal(caro.preco, 100000);
  assert.equal(caro.precoInformado, true);
  perto(caro.precoCalculado, base.preco);
  const pcts = (P.pct_impostos + P.pct_comissao + P.pct_negociacao) / 100;
  perto(caro.margemPct, Math.round((1 - pcts - caro.custo / 100000) * 10000) / 100);
  const barato = proposta(q, { ajustes: { [base.id]: { preco: base.custo, justificativa: "concorrência" } } });
  assert.equal(barato.totais.abaixoMinimo, true);
  // Texto do item: título e descrição no documento do cliente.
  const t = proposta(q, { ajustes: { [base.id]: { titulo: "Inspeção do costado", descricao: "com relatório fotográfico" } } });
  const ti = servicos(t)[0];
  assert.deepEqual([ti.titulo, ti.tituloCalculado, ti.descricao, ti.ajustado], ["Inspeção do costado", base.titulo, "com relatório fotográfico", false]);
  // Validação: justificativa para linha e preço; texto não precisa.
  const ids = new Set(proposta(q).itens.map((i) => i.id));
  assert.ok("erro" in validarAjustes({ [base.id]: { preco: 5000 } }, ids));
  assert.ok("erro" in validarAjustes({ [base.id]: { custos: { [hotel.chave]: { qtd: 1 } } } }, ids));
  assert.ok("erro" in validarAjustes({ [base.id]: { preco: -1, justificativa: "x" } }, ids));
  assert.equal(validarAjustes({ [base.id]: { titulo: " Novo " } }, ids).ajustes[base.id].titulo, "Novo");
  // Linha da mobilização também é editável.
  const mob = proposta(q).itens.find((i) => i.id === "mobilizacao");
  const l = mob.custos.find((c) => c.chave);
  const mob2 = proposta(q, { ajustes: { mobilizacao: { custos: { [l.chave]: { qtd: 0 } }, justificativa: "sem" } } }).itens.find((i) => i.id === "mobilizacao");
  perto(mob2.custo, mob.custo - l.total);
});

test("item manual: título, dias, equipe e custos do Comercial; entra no total e na mobilização", () => {
  const q = [{ id: "q", tipo: "costado", respostas: { faces: ["costado"], equipamentos: [{ tag: "A", diametro: "10", altura: "10" }] } }];
  const sem = proposta(q);
  const aj = { "manual:abc": { manual: { titulo: "Pintura do teto", dias: 3 }, equipe: { tecnico: 2 }, extras: [{ descricao: "Tinta", valor: 1500 }] } };
  const r = proposta(q, { ajustes: aj });
  const m = r.itens.find((i) => i.id === "manual:abc");
  assert.deepEqual([m.tipo, m.manual, m.titulo, m.dias, m.equipe.tecnico, m.equipe.engenheiro], ["servico", true, "Pintura do teto", 3, 2, 0]);
  assert.ok(m.custos.some((c) => c.descricao.startsWith("Técnico")) && m.custos.some((c) => c.descricao === "Tinta"));
  // A equipe do item manual entra na equipe que viaja (2 técnicos): mobilização sobe.
  const mobDe = (x) => x.itens.find((i) => i.id === "mobilizacao");
  assert.ok(mobDe(r).custo > mobDe(sem).custo);
  perto(r.totais.preco, servicos(sem).reduce((s, i) => s + i.preco, 0) + mobDe(r).preco + m.preco, 1);
  assert.ok(r.totais.prazoDias >= sem.totais.prazoDias + 3);
  // Validação: aceito sem justificativa e sem estar entre os itens calculados; título e dias obrigatórios.
  const ids = new Set(sem.itens.map((i) => i.id));
  const v = validarAjustes(aj, ids);
  assert.deepEqual(v.ajustes["manual:abc"].manual, { titulo: "Pintura do teto", dias: 3 });
  assert.ok("erro" in validarAjustes({ "manual:x": { manual: { titulo: "", dias: 1 } } }, ids));
  assert.ok("erro" in validarAjustes({ "manual:x": { manual: { titulo: "A", dias: -1 } } }, ids));
  assert.equal(validarAjustes({ "manual:../x": { manual: { titulo: "A", dias: 1 } } }, ids).ajustes["manual:../x"], undefined);
  // Opcional e removido valem como em qualquer item.
  assert.equal(proposta(q, { ajustes: { "manual:abc": { ...aj["manual:abc"], opcional: true } } }).totais.preco, sem.totais.preco);
  // Com uma mobilização por fase, o item manual não tira a opção e vai para a fase escolhida.
  const t = [{ id: "t", tipo: "torre", respostas: { servicos: ["visual_batimetria", "limpeza"], equipamentos: [{ tag: "TR", celulas: "1", comprimento: "10", largura: "10", sedimentos: "10" }] } }];
  const rf = proposta(t, { ajustes: { mobilizacao: { fretes: { porFase: true } }, "manual:z": { manual: { titulo: "Extra", dias: 1, fase: 2 }, equipe: { auxiliar: 1 } } } });
  assert.equal(rf.porFase, true);
  assert.equal(rf.itens.find((i) => i.id === "manual:z").fase, 2);
});

test("documento: sem removidos, opcionais à parte", () => {
  const { itensDoDocumento } = require(path.join(RAIZ, "lib/propostas/documento.tsx"));
  const r = { itens: [{ id: "a", removido: false, opcional: false }, { id: "b", removido: true, opcional: false }, { id: "c", removido: false, opcional: true }] };
  const d = itensDoDocumento(r);
  assert.deepEqual(d.principais.map((i) => i.id), ["a"]);
  assert.deepEqual(d.opcionais.map((i) => i.id), ["c"]);
});

test("documento: gera o PDF", async () => {
  const { gerarPdfProposta } = require(path.join(RAIZ, "lib/propostas/documento.tsx"));
  const r = proposta([{ id: "a", tipo: "agua", respostas: { servicos: ["inspecao_visual", "limpeza"], equipamentos: [{ tag: "TQ-01", formato: "circular", diametro: "18", altura: "8", sedimentos: "20" }] } }]);
  const pdf = await gerarPdfProposta({
    id: "12345678-aaaa", titulo: "Limpeza do TQ-01", cliente: "Cliente Teste", local: "Itu / SP", data: "2026-12-03", validadeDias: 30,
    condicoes: "Pagamento em 30 dias.\nÁgua e energia fornecidas pelo cliente.", rascunho: true, resultado: r,
    logo: fs.readFileSync(path.join(RAIZ, "public/assets/header-logo.png")),
  });
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  if (process.env.SALVAR_PDF) fs.writeFileSync(process.env.SALVAR_PDF, pdf);
});

test("resposta do cliente: total, parcial, recusa; mobilização e integração entram sozinhas", () => {
  const itens = [
    { id: "mobilizacao", tipo: "mobilizacao", preco: 1000, opcional: false, removido: false },
    { id: "integracao", tipo: "integracao", preco: 500, opcional: false, removido: false },
    { id: "s1", tipo: "servico", preco: 10000, opcional: false, removido: false },
    { id: "s2", tipo: "servico", preco: 20000, opcional: false, removido: false },
    { id: "s3", tipo: "servico", preco: 5000, opcional: true, removido: false },
    { id: "s4", tipo: "servico", preco: 7000, opcional: false, removido: true },
  ];
  const tudo = fluxo.resultadoDaResposta(itens, ["s1", "s2"]);
  assert.equal(tudo.situacao, "aceita");
  assert.equal(tudo.valor, 31500);
  assert.deepEqual(tudo.aceitos.sort(), ["integracao", "mobilizacao", "s1", "s2"]);
  assert.equal(fluxo.resultadoDaResposta(itens, ["s1", "s2", "s3"]).valor, 36500);
  const parte = fluxo.resultadoDaResposta(itens, ["s2", "s4", "xx"]);
  assert.equal(parte.situacao, "aceita_parcial");
  assert.equal(parte.valor, 21500, "removido e id desconhecido não contam");
  assert.deepEqual(fluxo.resultadoDaResposta(itens, []), { situacao: "recusada", aceitos: [], valor: 0 });
  assert.deepEqual(fluxo.transicao("responder", { situacao: "aprovada", perfil: "admin", abaixoMinimo: false }).erro ? 1 : 0, 1);
  assert.deepEqual(fluxo.transicao("desfazer_resposta", { situacao: "aceita_parcial", perfil: "comercial", abaixoMinimo: false }), { para: "enviada" });
  assert.deepEqual(fluxo.acoesPossiveis({ situacao: "enviada", perfil: "comercial", abaixoMinimo: false }).sort(), ["cancelar", "responder"]);
});

const plano = require(path.join(RAIZ, "lib/propostas/plano-os.ts"));

test("fechar ganho: uma OS por equipamento × serviço aceito, tanque do questionário", () => {
  const qs = [
    { id: "a", tipo: "agua", respostas: { servicos: ["inspecao_visual", "limpeza"], origem_agua: "rio", seg_integracao: "sim", seg_integracao__detalhe: "2",
      equipamentos: [{ tag: "TQ-01", formato: "circular", diametro: "10", altura: "5", sedimentos: "20" }, { tag: "TQ-02", formato: "retangular", comprimento: "4", largura: "3", altura: "2,5", sedimentos: "10" }] } },
    { id: "c", tipo: "costado", respostas: { material: "aco_carbono", faces: ["costado"], equipamentos: [{ tag: "TQ-9", diametro: "20", altura: "15" }] } },
    { id: "d", tipo: "dutos", respostas: { proposito: ["inspecao"], equipamentos: [{ tag: "L-02", diametro: "300", comprimento: "450" }] } },
  ];
  const r = proposta(qs);
  const serv = servicos(r);
  const limpezaTq2 = serv.find((i) => i.equipamento === "TQ-02" && /impeza/.test(i.titulo));
  const aceitos = r.itens.filter((i) => i.tipo !== "servico" || i.id !== limpezaTq2.id).map((i) => i.id);
  const { oss, diasIntegracao } = plano.planoDeOs(r, aceitos, qs);
  assert.equal(oss.length, serv.length - 1, "uma OS por serviço aceito, sem mobilização/integração");
  assert.ok(!oss.some((o) => o.itemId === limpezaTq2.id), "serviço não aceito não vira OS");
  assert.equal(diasIntegracao, 2);
  assert.equal(diasIntegracao, r.itens.find((i) => i.tipo === "mobilizacao").integracao.dias);
  const tq1 = oss.find((o) => o.equipamento === "TQ-01");
  assert.match(tq1.identificacao, /^TQ-01 — /);
  assert.deepEqual([tq1.tanque.formato, tq1.tanque.diametro, tq1.tanque.altura, tq1.tanque.capacidade, tq1.tanque.origem_agua], ["circular", "10", "5", "393", "outra"]);
  const tq2 = oss.find((o) => o.equipamento === "TQ-02");
  assert.deepEqual([tq2.tanque.formato, tq2.tanque.comprimento, tq2.tanque.largura, tq2.tanque.altura, tq2.tanque.capacidade], ["retangular", "4", "3", "2,5", "30"]);
  const tq9 = oss.find((o) => o.equipamento === "TQ-9");
  assert.equal(tq9.tanque.material, "Aço carbono");
  assert.ok(tq9.avisos.some((a) => /placa/.test(a)));
  const duto = oss.find((o) => o.equipamento === "L-02");
  assert.equal(duto.tanque.diametro, "", "duto não preenche o tanque");
  assert.ok(duto.avisos.some((a) => /não é um tanque/.test(a)));
  assert.equal(plano.tanqueDaLinha({ id: "p", tipo: "produto", respostas: { material: "inox" } }, { diametro: "18", altura: "12" }).tanque.material, "");
  assert.equal(plano.tanqueDaLinha({ id: "p", tipo: "produto", respostas: { material: "aco_carbono", revestimento: "sim", revestimento__detalhe: "Epóxi" } }, {}).tanque.material,
    "Aço carbono com revestimento epóxi");
});

test("fechar ganho: datas encadeadas pelos dias, paralelos juntos, desmarcados fora", () => {
  const oss = [{ dias: 3, paralelo: false }, { dias: 2, paralelo: true }, { dias: 1, paralelo: false }, { dias: 4, paralelo: false }];
  assert.deepEqual(plano.encadearDatas(oss, "2026-12-28", 2), [
    { inicio: "2026-12-30", fim: "2027-01-01" },
    { inicio: "2026-12-30", fim: "2026-12-31" },
    { inicio: "2027-01-02", fim: "2027-01-02" },
    { inicio: "2027-01-03", fim: "2027-01-06" },
  ]);
  assert.deepEqual(plano.encadearDatas(oss, "2026-12-28", 0, [true, true, false, true]), [
    { inicio: "2026-12-28", fim: "2026-12-30" },
    { inicio: "2026-12-28", fim: "2026-12-29" },
    null,
    { inicio: "2026-12-31", fim: "2027-01-03" },
  ]);
});

test("revisão: só de proposta que já saiu, uma por proposta; substituída não muda mais", () => {
  for (const s of ["enviada", "aceita", "aceita_parcial", "recusada", "cancelada"]) assert.ok("ok" in fluxo.podeRevisar({ situacao: s }), s);
  for (const s of ["rascunho", "em_aprovacao", "aprovada", "substituida"]) assert.ok("erro" in fluxo.podeRevisar({ situacao: s }), s);
  assert.ok("erro" in fluxo.podeRevisar({ situacao: "enviada", substituida_por: "x" }));
  assert.deepEqual(fluxo.acoesPossiveis({ situacao: "substituida", perfil: "admin", abaixoMinimo: false }), []);
});

// Avaliador mínimo das fórmulas da planilha (ROUND, SUM, SUMIFS, MAXIFS, MAX, IF):
// recalcula tudo a partir das fórmulas, sem usar os valores gravados.
function avaliar(wb) {
  const XLSX = require("xlsx");
  const memo = new Map();
  const V = (sh, a) => {
    const k = `${sh}!${a}`;
    if (memo.has(k)) return memo.get(k);
    const c = wb.Sheets[sh][a];
    let v = !c ? 0 : c.f ? calc(sh, c.f) : c.v;
    memo.set(k, v); return v;
  };
  const R = (sh, a, b) => {
    const r = XLSX.utils.decode_range(`${a}:${b}`); const out = [];
    for (let i = r.s.r; i <= r.e.r; i++) for (let j = r.s.c; j <= r.e.c; j++) out.push(V(sh, XLSX.utils.encode_cell({ r: i, c: j })));
    return out;
  };
  const casa = (v, crit) => (typeof crit === "string" && crit.startsWith("<>") ? v !== crit.slice(2) : v === crit);
  const filtrar = (vals, pares) => vals.filter((_, i) => { for (let k = 0; k < pares.length; k += 2) if (!casa(pares[k][i], pares[k + 1])) return false; return true; });
  const F = {
    ROUND: (x, n) => Math.round(x * 10 ** n) / 10 ** n, SUM: (a) => a.reduce((s, x) => s + (+x || 0), 0), MAX: (...a) => Math.max(...a.flat()),
    IF: (c, a, b) => (c ? a : b), SUMIFS: (a, ...p) => filtrar(a, p).reduce((s, x) => s + x, 0), MAXIFS: (a, ...p) => Math.max(0, ...filtrar(a, p)),
  };
  function calc(sh, f) {
    const js = f.replace(/\$/g, "")
      .replace(/(?:('?[^'!(),+\-*/<>"]+'?)!)?([A-Z]+\d+):([A-Z]+\d+)/g, (_, s, a, b) => `R(${JSON.stringify(s ? s.replace(/'/g, "") : sh)},"${a}","${b}")`)
      .replace(/(?:('?[^'!(),+\-*/<>"]+'?)!)?\b([A-Z]+\d+)\b(?![(\"])/g, (m, s, a, off, str) => `V(${JSON.stringify(s ? s.replace(/'/g, "") : sh)},"${a}")`);
    return Function("R", "V", "F", `with (F) { return (${js}); }`)(R, V, F);
  }
  return { V, limpar: () => memo.clear() };
}

test("planilha: fórmulas reproduzem o cálculo e simulam outro percentual", async () => {
  const XLSX = require("xlsx");
  const { gerarPlanilhaProposta } = require(path.join(RAIZ, "lib/propostas/planilha.ts"));
  const qs = [
    { id: "a", tipo: "agua", respostas: { servicos: ["inspecao_visual", "limpeza"], seg_integracao: "sim", seg_integracao__detalhe: "2", descarte: "separacao",
      equipamentos: [{ tag: "TQ-01", formato: "circular", diametro: "10", altura: "5", sedimentos: "20" }, { tag: "TQ-02", formato: "circular", diametro: "6", altura: "4", sedimentos: "30" }] } },
    { id: "c", tipo: "costado", respostas: { faces: ["costado", "teto"], equipamentos: [{ tag: "TQ-9", diametro: "20", altura: "15" }] } },
  ];
  const base = proposta(qs, { margemPct: 27 });
  const lim = servicos(base).find((i) => i.equipamento === "TQ-02" && /impeza/.test(i.titulo));
  const ajustes = { [lim.id]: { opcional: true }, [servicos(base)[0].id]: { margem: 31, extras: [{ descricao: "Andaime", valor: 1234.56 }], justificativa: "teste" },
    [servicos(base).find((i) => i.equipamento === "TQ-9").id]: { paralelo: true } };
  const r = proposta(qs, { margemPct: 27, ajustes });
  const buf = await gerarPlanilhaProposta({ titulo: "Teste", cliente: "C", local: "Itu / SP", situacao: "Rascunho", revisao: 2, distanciaKm: 100,
    geradoEm: "03/12/2026", geradoPor: "G", parametros: P, rotulos: {}, ajustes, resultado: r });
  if (process.env.SALVAR_PLANILHA) fs.writeFileSync(process.env.SALVAR_PLANILHA, buf);
  const wb = XLSX.read(buf, { type: "buffer", cellFormula: true });
  assert.deepEqual(wb.SheetNames, ["Resumo", "Itens", "Memória", "Tabela de preços"]);
  const ws = wb.Sheets.Resumo;
  const rot = (t) => Object.keys(ws).filter((a) => a.startsWith("A") && ws[a].v === t).map((a) => +a.slice(1));
  const [lCusto] = rot("Custo"), [lPreco] = rot("Preço"), [lMargem] = rot("Margem (R$)"), [lPct] = rot("Margem (%)"), [lPrazo, lPrazoOpc] = rot("Prazo (dias)");
  const ev = avaliar(wb);
  const t = r.totais;
  perto(ev.V("Resumo", `B${lCusto}`), t.custo, 0.001);
  perto(ev.V("Resumo", `B${lPreco}`), t.preco, 0.001);
  perto(ev.V("Resumo", `B${lMargem}`), t.margem, 0.011);
  perto(ev.V("Resumo", `B${lPct}`), t.margemPct, 0.001);
  assert.equal(ev.V("Resumo", `B${lPrazo}`), t.prazoDias);
  assert.equal(ev.V("Resumo", `B${lPrazoOpc}`), t.prazoComOpcionais);
  const [lCustoOpc] = rot("Custo").slice(1), [lPrecoOpc] = rot("Preço").slice(1);
  perto(ev.V("Resumo", `B${lPrecoOpc}`), t.precoComOpcionais, 0.001);
  perto(ev.V("Resumo", `B${lCustoOpc}`), t.custoComOpcionais, 0.001);
  // Valores gravados = calculados pelas fórmulas.
  for (const a of Object.keys(wb.Sheets.Itens)) { const c = wb.Sheets.Itens[a]; if (c.f) perto(ev.V("Itens", a), c.v, 0.001); }
  // Simulação: impostos 25% → preço igual ao do motor com 25%.
  ws.B7.v = 25; ev.limpar();
  const r25 = calcularProposta({ parametros: { ...P, pct_impostos: 25 }, questionarios: qs, distanciaKm: 100, margemPct: 27, ajustes });
  perto(ev.V("Resumo", `B${lPreco}`), r25.totais.preco, 0.001);
  perto(ev.V("Resumo", `B${lMargem}`), r25.totais.margem, 0.011);
});

test("planilha consolidada: uma linha por proposta, totais em fórmula ligados a cada cálculo", async () => {
  const XLSX = require("xlsx");
  const { gerarPlanilhaConsolidada } = require(path.join(RAIZ, "lib/propostas/planilha.ts"));
  const { gerarRelatorioConsolidado } = require(path.join(RAIZ, "lib/propostas/relatorio.tsx"));
  const q1 = [{ id: "a", tipo: "agua", respostas: { servicos: ["inspecao_visual", "limpeza"], equipamentos: [{ tag: "TQ-01", formato: "circular", diametro: "10", altura: "5", sedimentos: "20" }] } }];
  const q2 = [{ id: "c", tipo: "costado", respostas: { faces: ["costado", "teto"], equipamentos: [{ tag: "TQ-9", diametro: "20", altura: "15" }] } }];
  const r1 = proposta(q1, { margemPct: 27 }), r2 = proposta(q2, { margemPct: 30 });
  const base = { cliente: "C", local: "Itu / SP", distanciaKm: 100, geradoEm: "03/12/2026", geradoPor: "G", parametros: P, rotulos: {}, ajustes: {} };
  const dados = { titulo: "Novembro de 2026", filtro: "Propostas enviadas em novembro de 2026", geradoEm: "03/12/2026", geradoPor: "G", propostas: [
    { ...base, titulo: "Limpeza", situacao: "Aceita", revisao: 1, resultado: r1, enviadaEm: "05/11/2026", valorAceito: 1000 },
    { ...base, titulo: "Costado", situacao: "Enviada", revisao: 2, resultado: r2, enviadaEm: "20/11/2026", valorAceito: null },
  ] };
  const bufC = await gerarPlanilhaConsolidada(dados);
  if (process.env.SALVAR_PLANILHA_CONSOLIDADA) fs.writeFileSync(process.env.SALVAR_PLANILHA_CONSOLIDADA, bufC);
  const wb = XLSX.read(bufC, { type: "buffer", cellFormula: true });
  assert.equal(wb.SheetNames[0], "Propostas");
  assert.deepEqual(wb.SheetNames.slice(1, 5), ["P01_Resumo", "P01_Itens", "P01_Memoria", "P01_Precos"]);
  assert.equal(wb.SheetNames.length, 9);
  const ws = wb.Sheets.Propostas;
  const ev = avaliar(wb);
  const linha = Object.keys(ws).filter((a) => a.startsWith("B") && ws[a].v === "Total").map((a) => +a.slice(1))[0];
  perto(ev.V("Propostas", "G6"), r1.totais.custo, 0.001);
  perto(ev.V("Propostas", "M7"), r2.totais.preco, 0.001);
  perto(ev.V("Propostas", "L7"), r2.totais.margemPct, 0.011);
  perto(ev.V("Propostas", `M${linha}`), r1.totais.preco + r2.totais.preco, 0.001);
  perto(ev.V("Propostas", `K${linha}`), r1.totais.margem + r2.totais.margem, 0.02);
  perto(ev.V("Propostas", `O${linha}`), 1000, 0.001);
  // Valores gravados = calculados pelas fórmulas em todas as folhas.
  for (const n of wb.SheetNames) for (const a of Object.keys(wb.Sheets[n])) { const c = wb.Sheets[n][a]; if (c.f && c.t === "n") perto(ev.V(n, a), c.v, 0.011); }
  // Mudar os impostos da 2ª proposta muda só ela no consolidado.
  wb.Sheets.P02_Resumo.B7.v = 25; ev.limpar();
  const r25 = calcularProposta({ parametros: { ...P, pct_impostos: 25 }, questionarios: q2, distanciaKm: 100, margemPct: 30, ajustes: {} });
  perto(ev.V("Propostas", "M7"), r25.totais.preco, 0.001);
  perto(ev.V("Propostas", "M6"), r1.totais.preco, 0.001);
  const pdf = await gerarRelatorioConsolidado(dados);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  if (process.env.SALVAR_CONSOLIDADO) fs.writeFileSync(process.env.SALVAR_CONSOLIDADO, pdf);
});

test("relatório interno: gera o PDF e troca os símbolos que a fonte não tem", async () => {
  const { gerarRelatorioInterno, textoPdf } = require(path.join(RAIZ, "lib/propostas/relatorio.tsx"));
  assert.equal(textoPdf("Dias = ⌈ 3,6 × 1,15 ⌉ = 5 · π × 2² — ok"), "Dias = arred. p/ cima(3,6 × 1,15) = 5 · pi × 2² — ok");
  const qs = [{ id: "a", tipo: "agua", respostas: { servicos: ["inspecao_visual", "limpeza"], seg_integracao: "sim", equipamentos: [{ tag: "TQ-01", formato: "circular", diametro: "10", altura: "5", sedimentos: "20" }] } },
    { id: "c", tipo: "costado", respostas: { faces: ["costado", "teto"], equipamentos: [{ tag: "TQ-9", diametro: "20", altura: "15" }] } }];
  const r = proposta(qs);
  const pdf = await gerarRelatorioInterno({ titulo: "Limpeza dos tanques", cliente: "Indústria Exemplo S.A.", local: "Itu / SP", situacao: "Aprovada", revisao: 2,
    distanciaKm: 100, geradoEm: "03/12/2026 10:00", geradoPor: "Gerência", parametros: P, rotulos: { pct_impostos: { rotulo: "Impostos", unidade: "%" } },
    ajustes: { [servicos(r)[0].id]: { justificativa: "Cliente pediu equipe reduzida." } }, resultado: r });
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  if (process.env.SALVAR_RELATORIO) fs.writeFileSync(process.env.SALVAR_RELATORIO, pdf);
});

test("download: nome com travessão e acento vira header válido", () => {
  const { nomeDownload, respostaArquivo } = require(path.join(RAIZ, "lib/processos/arquivos.ts"));
  const nome = "Cálculo ASP - Indústria Exemplo S.A. — Itu / SP “x” ✓.xlsx";
  assert.equal(nomeDownload(nome), "Calculo ASP - Industria Exemplo S.A. - Itu SP x .xlsx");
  const r = respostaArquivo(Buffer.from("x"), nome, "text/plain");
  const h = r.headers.get("content-disposition");
  assert.match(h, /filename="Calculo ASP - Industria Exemplo S\.A\. - Itu SP x \.xlsx"/);
  assert.match(h, /filename\*=UTF-8''C%C3%A1lculo/);
});

test("ponto de energia: pergunta do Comercial, fora do link do cliente", () => {
  const { definicaoDoCliente, respostasInternas, caminhoInterno, normalizarRespostas, camposDe } = require(path.join(RAIZ, "lib/questionarios/definicoes.ts"));
  for (const [tipo, def] of Object.entries(QUESTIONARIOS)) {
    const todos = camposDe(def).map((c) => c.id);
    assert.ok(todos.includes("seg_energia"), `${tipo}: tem a pergunta`);
    const cli = definicaoDoCliente(def);
    assert.ok(!camposDe(cli).some((c) => c.id === "seg_energia"), `${tipo}: fora do link do cliente`);
    assert.equal(camposDe(cli).length, todos.length - 1, `${tipo}: só ela sai`);
    assert.ok(cli.secoes.every((s) => s.campos.length), `${tipo}: sem seção vazia`);
    // O cliente não vê a falta da pergunta interna; o Comercial vê.
    assert.ok(!pendencias(cli, {}).some((p) => p.campo === "seg_energia"));
    assert.ok(pendencias(def, {}).some((p) => p.campo === "seg_energia" && p.tipo === "falta"));
    assert.ok(caminhoInterno(def, "seg_energia") && caminhoInterno(def, "seg_energia__detalhe") && !caminhoInterno(def, "seg_agua"));
  }
  // Ao salvar pelo link, o cliente não muda nem apaga a resposta do Comercial.
  const def = QUESTIONARIOS.agua;
  const antes = { seg_energia: "sim", seg_energia__detalhe: "220", seg_agua: "nao" };
  const doCliente = normalizarRespostas(definicaoDoCliente(def), { seg_energia: "nao", seg_agua: "sim" });
  assert.equal(doCliente.seg_energia, undefined);
  const gravado = { ...doCliente, ...respostasInternas(def, antes) };
  assert.equal(gravado.seg_energia, "sim");
  assert.equal(gravado.seg_energia__detalhe, "220");
  assert.equal(gravado.seg_agua, "sim");
});
