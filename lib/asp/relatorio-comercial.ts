/** Relatório diário do Comercial ("Tarefas do dia"): o que cada pessoa do
 *  Comercial precisa fazer hoje. Puro — o carregamento fica em
 *  relatorio-comercial-api.ts.
 *
 *  Seções:
 *   1. Propostas a vencer — versão mais nova enviada no Follow-up (ou proposta
 *      calculada enviada) com validade nos próximos 7 dias ou vencida há até 15.
 *   2. Entrar em contato — oportunidade com "contato a cada N dias" (conta da
 *      última atividade) e cliente com frequência de relacionamento.
 *   3. Relatórios de execução assinados (nos últimos 60 dias) sem "Enviado
 *      ao cliente" ou "Enviado para impressão".
 *   4. Próximas ações do Follow-up — hoje, atrasadas e oportunidade aberta
 *      sem próxima ação.
 *   5. Questionários — respondidos para revisar e enviados sem resposta há
 *      mais de 7 dias.
 *   6. Propostas paradas — aprovadas sem envio e devolvidas pela Gerência.
 *   7. OS esperando o Comercial — agendamento a definir/sem agendamento
 *      (fases 2 e 6) e OS no Encerramento (fase 10).
 *
 *  Dono de cada tarefa: o responsável pela oportunidade ligada (direto, pelo
 *  cliente ou pelo projeto); sem oportunidade, quem criou a proposta ou o
 *  questionário. Comercial vê as suas e as sem dono (ou de quem está
 *  inativo); Gerência e Admin veem todas. */
import { TIPOS_QUESTIONARIO } from "../questionarios/definicoes";
export { validarFrequenciaContato, CONTATO_MIN_DIAS, CONTATO_MAX_DIAS } from "../validacao/crm";

export const DIAS_AVISO_VALIDADE = 7;
export const DIAS_VENCIDA_RECENTE = 15;
export const DIAS_COBRAR_QUESTIONARIO = 7;
/** Relatório assinado há mais que isso sai da lista (os antigos, de antes da
 *  marcação de envio existir, não inundam o relatório). */
export const DIAS_RELATORIO_PENDENTE = 60;
export const LINK_TAREFAS = "/dashboard/comercial#tarefas";
export const TIPO_AVISO_TAREFAS = "tarefas_comercial";

export type SecaoId = "propostas_vencer" | "contatos" | "relatorios" | "proximas_acoes" | "questionarios" | "propostas_paradas" | "os";
export const SECOES: { id: SecaoId; titulo: string; vazio: string }[] = [
  { id: "propostas_vencer", titulo: "Propostas a vencer", vazio: "Nenhuma proposta vencendo." },
  { id: "contatos", titulo: "Entrar em contato", vazio: "Nenhum contato pendente." },
  { id: "relatorios", titulo: "Relatórios de execução a enviar", vazio: "Nenhum relatório pendente." },
  { id: "proximas_acoes", titulo: "Próximas ações do Follow-up", vazio: "Nenhuma próxima ação para hoje." },
  { id: "questionarios", titulo: "Questionários", vazio: "Nenhum questionário pendente." },
  { id: "propostas_paradas", titulo: "Propostas paradas", vazio: "Nenhuma proposta parada." },
  { id: "os", titulo: "OS esperando o Comercial", vazio: "Nenhuma OS esperando." },
];

export type Prioridade = "atrasada" | "hoje" | "normal";
export type AcaoRapida = { tipo: "contato-processo"; id: string } | { tipo: "contato-cliente"; id: string };

export interface Tarefa {
  secao: SecaoId;
  chave: string;
  titulo: string;
  detalhe: string;
  cliente: string | null;
  link: string;
  prioridade: Prioridade;
  responsavelId: string | null;
  responsavelNome: string | null;
  acao?: AcaoRapida;
}

export interface UsuarioRel { id: string; nome: string; perfil: string; ativo: boolean }
export interface ClienteRel { id: string; razao_social: string; contato_a_cada_dias: number | null; ultimo_contato_em: string | null }
export interface ProcessoRel {
  id: string; titulo: string; orgao_id: string | null; resultado: string; responsavel_id: string | null;
  proxima_acao: string | null; proxima_acao_em: string | null; contato_a_cada_dias: number | null;
  /** Dia (Brasília) em que a oportunidade foi criada. */
  criado_dia: string; atualizado_em: string; projeto_id: string | null;
}
export interface AtividadeRel { processo_id: string; data: string }
export interface VersaoRel { processo_id: string; versao: number; validade: string | null; situacao: string }
export interface PropostaRel {
  id: string; orgao_id: string; processo_id: string | null; titulo: string; situacao: string; numero_revisao: number;
  criado_por: string | null; aprovado_dia: string | null; enviada_em: string | null; validade_dias: number | null;
  processo_versao_id: string | null;
  /** Devolvida pela Gerência (em aprovação → rascunho): dia e motivo. */
  devolvida: { dia: string; motivo: string | null } | null;
}
export interface QuestionarioRel {
  id: string; orgao_id: string; processo_id: string | null; tipo: string; situacao: string;
  criado_por: string | null; criado_dia: string; respondido_dia: string | null;
}
export interface RelatorioRel {
  id: string; inspecao_id: string; versao: number; assinado_dia: string | null;
  enviado_cliente_em: string | null; enviado_impressao_em: string | null;
}
export interface OsRel {
  id: string; identificacao: string; fase: number; projeto_id: string; cliente_id: string | null; codigo_projeto: string | null;
  /** Encerrada ou na lixeira (só entra para nomear o relatório). */
  fechada: boolean;
  /** Agendamento ativo do tipo da fase (inspeção na 2, execução na 6). */
  agendamento: { a_definir: boolean; lembrar_em: string | null } | null;
}

export interface DadosRelatorioComercial {
  hoje: string;
  usuarios: UsuarioRel[];
  clientes: ClienteRel[];
  processos: ProcessoRel[];
  atividades: AtividadeRel[];
  versoes: VersaoRel[];
  propostas: PropostaRel[];
  questionarios: QuestionarioRel[];
  relatorios: RelatorioRel[];
  oss: OsRel[];
}

export interface SecaoRelatorio { id: SecaoId; titulo: string; vazio: string; tarefas: Tarefa[] }
export interface RelatorioComercial {
  hoje: string;
  usuarioId: string | null;
  todas: boolean;
  total: number;
  atrasadas: number;
  secoes: SecaoRelatorio[];
}

// ── Datas (ISO YYYY-MM-DD) ─────────────────────────────────────────────────────
export function somarDiasIso(iso: string, dias: number): string {
  const d = new Date(iso.slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export const diasEntreIso = (a: string, b: string) =>
  Math.round((Date.parse(b.slice(0, 10) + "T00:00:00Z") - Date.parse(a.slice(0, 10) + "T00:00:00Z")) / 86400000);
export const dataBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const maior = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

/** Próximo contato: base (último contato) + N dias. Sem base, é hoje. */
export function proximoContato(base: string | null, cadaDias: number, hoje: string): string {
  return base ? somarDiasIso(base, cadaDias) : hoje;
}

const prioridadePorData = (data: string, hoje: string): Prioridade => (data < hoje ? "atrasada" : data === hoje ? "hoje" : "normal");
const ORDEM: Record<Prioridade, number> = { atrasada: 0, hoje: 1, normal: 2 };
const rotTipo = new Map<string, string>(TIPOS_QUESTIONARIO.map((t) => [t.valor, t.rotulo]));

/** Monta todas as tarefas (de todos). O filtro por pessoa é filtrarRelatorio. */
export function montarTarefas(d: DadosRelatorioComercial): Tarefa[] {
  const hoje = d.hoje;
  const nomes = new Map(d.usuarios.map((u) => [u.id, u.nome] as const));
  const clientes = new Map(d.clientes.map((c) => [c.id, c] as const));
  const nomeCliente = (id: string | null) => (id ? clientes.get(id)?.razao_social || null : null);
  const processos = new Map(d.processos.map((p) => [p.id, p] as const));
  const abertas = d.processos.filter((p) => p.resultado === "aberta");

  // Última atividade por oportunidade.
  const ultimaAtividade = new Map<string, string>();
  for (const a of d.atividades) ultimaAtividade.set(a.processo_id, maior(ultimaAtividade.get(a.processo_id) || null, a.data.slice(0, 10))!);

  // Dono por cliente e por projeto: a oportunidade com responsável mais
  // recente (abertas antes).
  const porAtualizacao = d.processos.filter((p) => p.responsavel_id)
    .sort((a, b) => (a.resultado === "aberta") === (b.resultado === "aberta") ? (b.atualizado_em > a.atualizado_em ? 1 : -1) : a.resultado === "aberta" ? -1 : 1);
  const donoCliente = new Map<string, string>(), donoProjeto = new Map<string, string>();
  for (const p of porAtualizacao) {
    if (p.orgao_id && !donoCliente.has(p.orgao_id)) donoCliente.set(p.orgao_id, p.responsavel_id!);
    if (p.projeto_id && !donoProjeto.has(p.projeto_id)) donoProjeto.set(p.projeto_id, p.responsavel_id!);
  }
  const dono = (o: { processoId?: string | null; projetoId?: string | null; clienteId?: string | null; criadoPor?: string | null }) => {
    const id = (o.processoId && processos.get(o.processoId)?.responsavel_id)
      || (o.projetoId && donoProjeto.get(o.projetoId))
      || o.criadoPor
      || (o.clienteId && donoCliente.get(o.clienteId))
      || null;
    return { responsavelId: id, responsavelNome: id ? nomes.get(id) || null : null };
  };

  const out: Tarefa[] = [];

  // 1. Propostas a vencer ──────────────────────────────────────────────────────
  const limiteFuturo = somarDiasIso(hoje, DIAS_AVISO_VALIDADE), limitePassado = somarDiasIso(hoje, -DIAS_VENCIDA_RECENTE);
  const maisNova = new Map<string, VersaoRel>();
  for (const v of d.versoes) { const a = maisNova.get(v.processo_id); if (!a || v.versao > a.versao) maisNova.set(v.processo_id, v); }
  const avisarValidade = (validade: string) => validade <= limiteFuturo && validade >= limitePassado;
  const textoValidade = (validade: string) => {
    const n = diasEntreIso(hoje, validade);
    return n < 0 ? `Vencida há ${plural(-n, "dia", "dias")} (${dataBr(validade)})` : n === 0 ? "Vence hoje" : `Vence em ${plural(n, "dia", "dias")} (${dataBr(validade)})`;
  };
  for (const p of abertas) {
    const v = maisNova.get(p.id);
    if (!v || v.situacao !== "enviada" || !v.validade) continue;
    const validade = v.validade.slice(0, 10);
    if (!avisarValidade(validade)) continue;
    const n = diasEntreIso(hoje, validade);
    out.push({
      secao: "propostas_vencer", chave: `pv:${p.id}`, titulo: `${p.titulo} — proposta v${v.versao}`,
      detalhe: `${textoValidade(validade)}. Cobre a resposta do cliente ou renove a validade.`,
      cliente: nomeCliente(p.orgao_id), link: `/followup?processo=${p.id}`,
      prioridade: n < 0 ? "atrasada" : n <= 2 ? "hoje" : "normal", ...dono({ processoId: p.id }),
    });
  }
  // Propostas calculadas enviadas que não viraram versão no Follow-up.
  for (const pr of d.propostas) {
    if (pr.situacao !== "enviada" || pr.processo_versao_id || !pr.enviada_em || !pr.validade_dias) continue;
    const validade = somarDiasIso(pr.enviada_em, pr.validade_dias);
    if (!avisarValidade(validade)) continue;
    const n = diasEntreIso(hoje, validade);
    out.push({
      secao: "propostas_vencer", chave: `pvc:${pr.id}`, titulo: `${pr.titulo}${pr.numero_revisao > 1 ? ` (Rev. ${pr.numero_revisao})` : ""}`,
      detalhe: `${textoValidade(validade)}. Cobre a resposta do cliente ou revise a proposta.`,
      cliente: nomeCliente(pr.orgao_id), link: `/propostas/${pr.id}`,
      prioridade: n < 0 ? "atrasada" : n <= 2 ? "hoje" : "normal",
      ...dono({ processoId: pr.processo_id, criadoPor: pr.criado_por, clienteId: pr.orgao_id }),
    });
  }

  // 2. Entrar em contato ───────────────────────────────────────────────────────
  for (const p of abertas) {
    if (!p.contato_a_cada_dias) continue;
    const base = maior(ultimaAtividade.get(p.id) || null, p.criado_dia);
    const prox = proximoContato(base, p.contato_a_cada_dias, hoje);
    if (prox > hoje) continue;
    const atraso = diasEntreIso(prox, hoje);
    out.push({
      secao: "contatos", chave: `co:${p.id}`, titulo: p.titulo,
      detalhe: `Contato a cada ${plural(p.contato_a_cada_dias, "dia", "dias")}; último registro em ${dataBr(base)}`
        + (atraso > 0 ? ` — atrasado ${plural(atraso, "dia", "dias")}.` : " — é hoje."),
      cliente: nomeCliente(p.orgao_id), link: `/followup?processo=${p.id}`,
      prioridade: atraso > 0 ? "atrasada" : "hoje", acao: { tipo: "contato-processo", id: p.id }, ...dono({ processoId: p.id }),
    });
  }
  const ultimaDoCliente = new Map<string, string>();
  for (const p of d.processos) {
    const u = ultimaAtividade.get(p.id);
    if (p.orgao_id && u) ultimaDoCliente.set(p.orgao_id, maior(ultimaDoCliente.get(p.orgao_id) || null, u)!);
  }
  for (const c of d.clientes) {
    if (!c.contato_a_cada_dias) continue;
    const base = maior(c.ultimo_contato_em, ultimaDoCliente.get(c.id) || null);
    const prox = proximoContato(base, c.contato_a_cada_dias, hoje);
    if (prox > hoje) continue;
    const atraso = diasEntreIso(prox, hoje);
    out.push({
      secao: "contatos", chave: `cc:${c.id}`, titulo: `${c.razao_social} — relacionamento`,
      detalhe: `Contato a cada ${plural(c.contato_a_cada_dias, "dia", "dias")}; `
        + (base ? `último em ${dataBr(base)}` : "nenhum contato registrado")
        + (base && atraso > 0 ? ` — atrasado ${plural(atraso, "dia", "dias")}.` : "."),
      cliente: c.razao_social, link: `/orgaos/${c.id}`,
      prioridade: !base || atraso === 0 ? "hoje" : "atrasada", acao: { tipo: "contato-cliente", id: c.id }, ...dono({ clienteId: c.id }),
    });
  }

  // 3. Relatórios de execução assinados sem envio ──────────────────────────────
  const osPorId = new Map(d.oss.map((o) => [o.id, o] as const));
  for (const r of d.relatorios) {
    const falta = [!r.enviado_cliente_em && "ao cliente", !r.enviado_impressao_em && "para impressão"].filter(Boolean) as string[];
    if (!falta.length) continue;
    const dias = r.assinado_dia ? diasEntreIso(r.assinado_dia, hoje) : 0;
    if (dias > DIAS_RELATORIO_PENDENTE) continue;
    const os = osPorId.get(r.inspecao_id);
    out.push({
      secao: "relatorios", chave: `re:${r.id}`,
      titulo: `${os?.identificacao || "OS"}${os?.codigo_projeto ? ` (${os.codigo_projeto})` : ""} — relatório v${r.versao}`,
      detalhe: `Falta enviar ${falta.join(" e ")}${r.assinado_dia ? `; assinado em ${dataBr(r.assinado_dia)}` : ""}.`,
      cliente: nomeCliente(os?.cliente_id || null), link: `/inspecoes/${r.inspecao_id}#relatorios`,
      prioridade: dias >= 2 ? "atrasada" : "hoje", ...dono({ projetoId: os?.projeto_id, clienteId: os?.cliente_id }),
    });
  }

  // 4. Próximas ações do Follow-up ─────────────────────────────────────────────
  for (const p of abertas) {
    if (p.proxima_acao_em) {
      const dia = p.proxima_acao_em.slice(0, 10);
      if (dia > hoje) continue;
      const atraso = diasEntreIso(dia, hoje);
      out.push({
        secao: "proximas_acoes", chave: `pa:${p.id}`, titulo: p.titulo,
        detalhe: `${p.proxima_acao || "Próxima ação"} — ${atraso > 0 ? `atrasada desde ${dataBr(dia)}` : "hoje"}.`,
        cliente: nomeCliente(p.orgao_id), link: `/followup?processo=${p.id}`,
        prioridade: atraso > 0 ? "atrasada" : "hoje", ...dono({ processoId: p.id }),
      });
    } else {
      out.push({
        secao: "proximas_acoes", chave: `sa:${p.id}`, titulo: p.titulo,
        detalhe: "Oportunidade aberta sem próxima ação — defina o próximo passo e a data.",
        cliente: nomeCliente(p.orgao_id), link: `/followup?processo=${p.id}`, prioridade: "normal", ...dono({ processoId: p.id }),
      });
    }
  }

  // 5. Questionários ──────────────────────────────────────────────────────────
  for (const q of d.questionarios) {
    const tipo = rotTipo.get(q.tipo) || q.tipo;
    if (q.situacao === "respondido" || q.situacao === "em_revisao") {
      const desde = q.respondido_dia || q.criado_dia;
      out.push({
        secao: "questionarios", chave: `qr:${q.id}`, titulo: `Questionário ${tipo}`,
        detalhe: `${q.situacao === "em_revisao" ? "Revisão em andamento" : "Respondido pelo cliente"} em ${dataBr(desde)} — revisar.`,
        cliente: nomeCliente(q.orgao_id), link: `/questionarios/${q.id}`,
        prioridade: diasEntreIso(desde, hoje) >= 2 ? "atrasada" : "hoje",
        ...dono({ processoId: q.processo_id, criadoPor: q.criado_por, clienteId: q.orgao_id }),
      });
    } else if (q.situacao === "enviado") {
      const dias = diasEntreIso(q.criado_dia, hoje);
      if (dias <= DIAS_COBRAR_QUESTIONARIO) continue;
      out.push({
        secao: "questionarios", chave: `qe:${q.id}`, titulo: `Questionário ${tipo}`,
        detalhe: `Enviado em ${dataBr(q.criado_dia)}, sem resposta há ${plural(dias, "dia", "dias")} — cobrar o cliente.`,
        cliente: nomeCliente(q.orgao_id), link: `/questionarios/${q.id}`, prioridade: "atrasada",
        ...dono({ processoId: q.processo_id, criadoPor: q.criado_por, clienteId: q.orgao_id }),
      });
    }
  }

  // 6. Propostas paradas ──────────────────────────────────────────────────────
  for (const pr of d.propostas) {
    const titulo = `${pr.titulo}${pr.numero_revisao > 1 ? ` (Rev. ${pr.numero_revisao})` : ""}`;
    const quem = dono({ processoId: pr.processo_id, criadoPor: pr.criado_por, clienteId: pr.orgao_id });
    if (pr.situacao === "aprovada") {
      const dias = pr.aprovado_dia ? diasEntreIso(pr.aprovado_dia, hoje) : 0;
      out.push({
        secao: "propostas_paradas", chave: `pp:${pr.id}`, titulo,
        detalhe: `Aprovada${pr.aprovado_dia ? ` em ${dataBr(pr.aprovado_dia)}` : ""} e ainda não enviada ao cliente.`,
        cliente: nomeCliente(pr.orgao_id), link: `/propostas/${pr.id}`, prioridade: dias >= 2 ? "atrasada" : "hoje", ...quem,
      });
    } else if (pr.situacao === "rascunho" && pr.devolvida) {
      out.push({
        secao: "propostas_paradas", chave: `pd:${pr.id}`, titulo,
        detalhe: `Devolvida pela Gerência em ${dataBr(pr.devolvida.dia)}${pr.devolvida.motivo ? `: “${pr.devolvida.motivo}”` : ""} — ajustar e pedir aprovação de novo.`,
        cliente: nomeCliente(pr.orgao_id), link: `/propostas/${pr.id}`, prioridade: "hoje", ...quem,
      });
    }
  }

  // 7. OS esperando o Comercial ───────────────────────────────────────────────
  for (const o of d.oss) {
    if (o.fechada) continue;
    const nomeOs = `${o.identificacao || "OS"}${o.codigo_projeto ? ` (${o.codigo_projeto})` : ""}`;
    const quem = dono({ projetoId: o.projeto_id, clienteId: o.cliente_id });
    if (o.fase === 2 || o.fase === 6) {
      const qual = o.fase === 2 ? "inspeção" : "execução";
      if (o.agendamento && !o.agendamento.a_definir) continue;
      const lembrar = o.agendamento?.lembrar_em?.slice(0, 10) || null;
      if (lembrar && lembrar > hoje) continue;
      out.push({
        secao: "os", chave: `oa:${o.id}`, titulo: nomeOs,
        detalhe: o.agendamento
          ? `Agendamento da ${qual} com data a definir${lembrar ? ` (lembrar em ${dataBr(lembrar)})` : ""} — confirmar a data com o cliente.`
          : `Sem agendamento da ${qual} — combinar a data com o cliente.`,
        cliente: nomeCliente(o.cliente_id), link: `/inspecoes/${o.id}`,
        prioridade: lembrar ? prioridadePorData(lembrar, hoje) : "normal", ...quem,
      });
    } else if (o.fase === 10) {
      out.push({
        secao: "os", chave: `oe:${o.id}`, titulo: nomeOs,
        detalhe: "No Encerramento — confirmar a entrega ao cliente e encerrar a OS.",
        cliente: nomeCliente(o.cliente_id), link: `/inspecoes/${o.id}`, prioridade: "normal", ...quem,
      });
    }
  }

  return out;
}

/** Tarefas que a pessoa vê: Gerência/Admin, todas; Comercial, as suas e as
 *  sem dono ativo. */
export function tarefasDoUsuario(tarefas: Tarefa[], usuario: { id: string; perfil: string }, usuarios: UsuarioRel[]): Tarefa[] {
  if (usuario.perfil === "admin" || usuario.perfil === "gerencia") return tarefas;
  const ativos = new Set(usuarios.filter((u) => u.ativo).map((u) => u.id));
  return tarefas.filter((t) => t.responsavelId === usuario.id || !t.responsavelId || !ativos.has(t.responsavelId));
}

/** Agrupa nas seções (ordem fixa), atrasadas primeiro. */
export function agruparTarefas(tarefas: Tarefa[], o: { hoje: string; usuarioId: string | null; todas: boolean }): RelatorioComercial {
  const secoes = SECOES.map((s) => ({
    ...s,
    tarefas: tarefas.filter((t) => t.secao === s.id)
      .sort((a, b) => ORDEM[a.prioridade] - ORDEM[b.prioridade] || (a.cliente || "").localeCompare(b.cliente || "", "pt-BR") || a.titulo.localeCompare(b.titulo, "pt-BR")),
  }));
  return {
    hoje: o.hoje, usuarioId: o.usuarioId, todas: o.todas,
    total: tarefas.length, atrasadas: tarefas.filter((t) => t.prioridade === "atrasada").length, secoes,
  };
}

/** Relatório de uma pessoa. */
export function montarRelatorioComercial(d: DadosRelatorioComercial, usuario: { id: string; perfil: string }): RelatorioComercial {
  const minhas = tarefasDoUsuario(montarTarefas(d), usuario, d.usuarios);
  return agruparTarefas(minhas, { hoje: d.hoje, usuarioId: usuario.id, todas: usuario.perfil === "admin" || usuario.perfil === "gerencia" });
}

/** Texto do aviso das 8h. */
export function mensagemAvisoTarefas(r: RelatorioComercial): { titulo: string; mensagem: string } {
  const partes = r.secoes.filter((s) => s.tarefas.length).map((s) => `${s.titulo}: ${s.tarefas.length}`);
  return {
    titulo: `Tarefas do dia — ${plural(r.total, "tarefa", "tarefas")}${r.atrasadas ? ` (${plural(r.atrasadas, "atrasada", "atrasadas")})` : ""}`,
    mensagem: partes.join(" · "),
  };
}

/** Devolvida pela Gerência: a última passagem do histórico foi
 *  em_aprovacao → rascunho, com motivo (devolver exige) e feita por Gerência
 *  ou Admin — "Voltar para rascunho" pelo próprio Comercial não conta. */
export function devolucaoDaProposta(situacao: string, historico: { de: string | null; para: string; motivo: string | null; em: string; por?: string | null; acao?: string | null }[],
  paraDia: (ts: string) => string = (ts) => ts.slice(0, 10), ehGestor: (por: string | null | undefined) => boolean = () => true): { dia: string; motivo: string | null } | null {
  if (situacao !== "rascunho" || !historico.length) return null;
  const ult = [...historico].sort((a, b) => (a.em < b.em ? 1 : -1))[0];
  // Com a ação gravada (migração 20261222100000), só "devolver" conta; nas
  // linhas antigas, sem ação, vale o motivo + quem fez ser da Gerência.
  if (ult.acao) { if (ult.acao !== "devolver" || !ult.motivo) return null; }
  else if (ult.de !== "em_aprovacao" || ult.para !== "rascunho" || !ult.motivo || !ehGestor(ult.por)) return null;
  return { dia: paraDia(ult.em), motivo: ult.motivo };
}
