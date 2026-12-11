/** Monta o documento da proposta (DocumentoProposta) a partir da proposta
 *  salva, do cálculo, da biblioteca de textos e dos dados do Comercial.
 *  Puro (sem banco): testável em scripts/testar-proposta-envio.js. */
import { formatarMoeda } from "@/lib/extenso";
import { QUESTIONARIOS, colunaVisivel, type Coluna, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";
import { FUNCOES, ROTULO_FUNCAO, type ItemCalculado, type ResultadoCalculo } from "../calculo";
import { ROTULO_SECAO, type Assinante, type Bloco, type DadosDocumento, type DocumentoProposta, type Elemento, type GrupoCheck, type Imagem, type Secao, type SecaoBloco } from "./tipos";

export interface QuestionarioMontagem { id: string; tipo: TipoQuestionario; respostas: Respostas }

export interface EntradaMontagem {
  titulo: string;
  cliente: string;
  local: string | null;
  /** AAAA-MM-DD: data do envio ou de hoje. */
  data: string;
  numero: number | null;
  numeroAno: number | null;
  numeroRevisao: number;
  sigla: string;
  validadeDias: number;
  condicoes: string | null;
  rascunho: boolean;
  questionarios: QuestionarioMontagem[];
  resultado: ResultadoCalculo;
  blocos: Bloco[];
  dados: DadosDocumento;
  diretor: Assinante;
  /** Quem gera (nome e cargo do perfil, telefones dos dados). */
  assinante: Assinante;
  /** Desenhos e fotos do questionário escolhidos para o Escopo. */
  imagensCliente?: Imagem[];
  /** Documentos da ASP escolhidos: uma imagem ("doc:…") por página. */
  documentosAsp?: { nome: string; paginas: string[] }[];
}

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const R$ = (n: number) => `R$ ${formatarMoeda(n)}`;
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const linhasDe = (r: Respostas): Record<string, string>[] =>
  (Array.isArray(r.equipamentos) ? r.equipamentos : []).filter((l): l is Record<string, string> => !!l && typeof l === "object" && !Array.isArray(l));
const limpo = (s: string | undefined | null) => (typeof s === "string" ? s.trim() : "");

/** "84/MG/26", "84/MG/26 Rev1" (a 1ª revisão é a Rev1, como nos documentos da ASP). */
export function numeroDaProposta(numero: number | null, ano: number | null, sigla: string, revisao: number): string {
  if (!numero || !ano) return "";
  return `${String(numero).padStart(2, "0")}/${sigla}/${String(ano).slice(-2)}${revisao > 1 ? ` Rev${revisao - 1}` : ""}`;
}

/** Itens que vão para o cliente (sem removidos e sem mobilização/integração zeradas). */
export function itensDoCliente(r: ResultadoCalculo) {
  const vis = r.itens.filter((i) => !i.removido && !(i.tipo !== "servico" && i.preco <= 0));
  return { principais: vis.filter((i) => !i.opcional), opcionais: vis.filter((i) => i.opcional) };
}

/** Prazo de execução: soma dos dias dos serviços contratados, sem contar
 *  mobilização, desmobilização e integração. */
export function prazoDeExecucao(r: ResultadoCalculo): number {
  const n = itensDoCliente(r).principais.filter((i) => i.tipo === "servico").reduce((s, i) => s + (i.dias || 0), 0);
  return Math.round(n * 100) / 100;
}

/** Módulos (serviços) da proposta: escolhem os textos da biblioteca. */
export function modulosDaProposta(qs: QuestionarioMontagem[], itens: ItemCalculado[]): Set<string> {
  const m = new Set<string>(["geral"]);
  const porQ = new Map(qs.map((q) => [q.id, q]));
  for (const i of itens) {
    if (i.removido || i.tipo !== "servico" || !i.questionarioId) continue;
    const q = porQ.get(i.questionarioId);
    if (!q) continue;
    const s = lista(q.respostas.servicos);
    const add = (...x: string[]) => x.forEach((k) => m.add(k));
    switch (q.tipo) {
      case "agua":
        if (i.servico === "inspecao") {
          add("vro", "vro_inspecao", "insp_tanque");
          if (s.includes("batimetria")) add("batimetria");
        }
        if (i.servico === "limpeza") add("vro", "vro_limpeza", "limpeza_tanque");
        if (i.servico === "ut_fundo") add("ut_fundo");
        if ((i.servico === "inspecao" || i.servico === "limpeza") && q.respostas.consumo_humano === "sim") add("sanitizacao");
        break;
      case "produto":
        if (i.servico === "inspecao") {
          if (s.includes("inspecao_visual")) add("insp_produto");
          if (s.includes("ut_fundo")) add("ut_fundo");
        }
        if (i.servico === "limpeza_costado") add("costado");
        break;
      case "costado": add("costado"); break;
      case "torre":
        add("vro", "torre");
        if (i.servico === "visual_batimetria") add("vro_inspecao", "batimetria");
        if (i.servico === "limpeza") add("vro_limpeza", "limpeza_torre");
        break;
      case "dutos": add("duto"); break;
      case "pig":
        add("pig");
        if (i.servico === "pig_limpeza") add("pig_limpeza");
        if (i.servico === "pig_inspecao" || i.servico === "pig_dummy") add("pig_inspecao");
        break;
    }
  }
  return m;
}

/** Serviços por questionário, em texto: "Inspeção Visual, Batimetria e Limpeza em Tanque de Água Potável". */
export function servicosEmTexto(qs: QuestionarioMontagem[], itens: ItemCalculado[]): { texto: string; vro: boolean } {
  const grupos: string[] = [];
  let vro = false;
  for (const q of qs) {
    const serv = new Set(itens.filter((i) => !i.removido && i.tipo === "servico" && i.questionarioId === q.id).map((i) => i.servico || ""));
    if (!serv.size) continue;
    const s = lista(q.respostas.servicos);
    const nomes: string[] = [];
    let objeto = "";
    switch (q.tipo) {
      case "agua":
        if (serv.has("inspecao")) { nomes.push("Inspeção Visual"); if (s.includes("batimetria")) nomes.push("Batimetria"); vro = true; }
        if (serv.has("limpeza")) { nomes.push("Limpeza"); vro = true; }
        if (serv.has("ut_fundo")) nomes.push("Inspeção Ultrassônica de Fundo");
        objeto = q.respostas.consumo_humano === "sim" ? "Tanque de Água Potável" : "Tanque de Água";
        break;
      case "produto":
        if (serv.has("inspecao")) nomes.push(s.includes("inspecao_visual") && s.includes("ut_fundo") ? "Inspeção Visual e Ultrassônica de Fundo" : s.includes("ut_fundo") ? "Inspeção Ultrassônica de Fundo" : "Inspeção Visual");
        if (serv.has("limpeza_costado")) nomes.push("Limpeza Externa de Costado");
        objeto = "Tanque";
        break;
      case "costado": nomes.push("Limpeza Externa de Costado"); objeto = "Tanque"; break;
      case "torre":
        if (serv.has("visual_batimetria")) nomes.push("Inspeção Visual", "Batimetria");
        if (serv.has("limpeza")) nomes.push("Limpeza");
        objeto = "Torre de Resfriamento"; vro = true;
        break;
      case "dutos": nomes.push("Inspeção Visual"); objeto = "Tubulação"; break;
      case "pig":
        if (serv.has("pig_limpeza")) nomes.push("Limpeza");
        if (serv.has("pig_inspecao") || serv.has("pig_dummy")) nomes.push("Inspeção MFL");
        objeto = "Duto";
        break;
      default: continue;
    }
    const lin = linhasDe(q.respostas).length;
    const plural = lin > 1 ? ({ "Tanque de Água Potável": "Tanques de Água Potável", "Tanque de Água": "Tanques de Água", Tanque: "Tanques", "Torre de Resfriamento": "Torres de Resfriamento", Tubulação: "Tubulações", Duto: "Dutos" } as Record<string, string>)[objeto] || objeto : objeto;
    grupos.push(`${juntar(nomes)} em ${plural}`);
  }
  return { texto: juntar(grupos), vro };
}

function juntar(x: string[]): string {
  const u = Array.from(new Set(x.filter(Boolean)));
  return u.length <= 1 ? u.join("") : `${u.slice(0, -1).join(", ")} e ${u[u.length - 1]}`;
}
/** Minúsculas, mas mantém siglas (VRO, MFL, API). */
const minusc = (s: string) => s.split(" ").map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");

/** Rótulos curtos das colunas na tabela dos equipamentos do cliente. */
const ROTULO_CURTO: Record<string, string> = {
  tag: "Identificação", formato: "Formato", diametro: "Diâmetro", comprimento: "Comprimento", largura: "Largura", altura: "Altura",
  boca_visita: "Boca de visita", sedimentos: "Sedimento", material: "Material", area: "Área",
};

/** Tabela com os equipamentos do questionário (só colunas preenchidas). */
export function tabelaEquipamentos(q: QuestionarioMontagem, itens: ItemCalculado[] = []): Elemento | null {
  // Altura de sedimento informada pelo Comercial (a que entrou no cálculo) vale
  // mais que a do questionário: o escopo e o preço mostram o mesmo número.
  const limpezas = itens.filter((i) => !i.removido && i.questionarioId === q.id && i.sedimento);
  const def = QUESTIONARIOS[q.tipo];
  const campo = def?.secoes.flatMap((s) => s.campos).find((c) => c.id === "equipamentos");
  if (!campo || campo.tipo !== "tabela") return null;
  const linhas = linhasDe(q.respostas);
  if (!linhas.length) return null;
  const cols = campo.colunas.filter((c: Coluna) => (c.calculo || ROTULO_CURTO[c.id]) && linhas.some((l) => colunaVisivel(c, l) && limpo(l[c.id])));
  if (!cols.length) return null;
  const usadas = cols.slice(0, 7);
  const valor = (c: Coluna, l: Record<string, string>, k: number) => {
    const sed = c.id === "sedimentos" && limpezas.length === linhas.length ? limpezas[k]?.sedimento : undefined;
    if (sed?.informado.alturaCm && sed.alturaCm != null) return `${sed.alturaCm.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} cm`;
    const v = limpo(l[c.id]);
    if (!v || !colunaVisivel(c, l)) return "—";
    if (c.tipo === "escolha") return c.opcoes.find((o) => o.valor === v)?.rotulo || v;
    if (c.tipo === "numero") return `${v.replace(".", ",")} ${c.unidade}`;
    return v;
  };
  return {
    t: "tabela", titulo: campo.rotulo,
    cab: usadas.map((c) => ROTULO_CURTO[c.id] || c.rotulo),
    linhas: linhas.map((l, k) => usadas.map((c) => valor(c, l, k))),
  };
}

/** Blocos que entram: ativos, do módulo da proposta (ou ligados à mão). */
/** Todos os tanques da proposta são circulares? Torre de resfriamento e
 *  tanque marcado como retangular contam como retangular; sem tanque, não. */
export function tanqueCircular(questionarios: QuestionarioMontagem[]): boolean {
  let tanques = 0;
  for (const q of questionarios) {
    if (q.tipo === "torre") return false;
    if (q.tipo !== "agua" && q.tipo !== "produto") continue;
    const linhas = Array.isArray(q.respostas?.equipamentos) ? (q.respostas.equipamentos as Record<string, unknown>[]) : [];
    for (const l of linhas) { if (l?.formato === "retangular") return false; tanques++; }
  }
  return tanques > 0;
}

export function blocosEscolhidos(blocos: Bloco[], modulos: Set<string>, ligados: Record<string, boolean> = {}): Bloco[] {
  return blocos
    .filter((b) => b.ativo && (ligados[b.id] ?? b.modulos.some((m) => modulos.has(m))))
    .sort((a, b) => a.ordem - b.ordem);
}

/** Aplica f (troca dos marcadores {cliente}, {local}, {servicos}) em todo texto do elemento. */
export function trocar(e: Elemento, f: (s: string) => string): Elemento {
  const op = (s: string | undefined) => (s ? f(s) : s);
  switch (e.t) {
    case "p": case "sub": return { ...e, texto: f(e.texto) };
    case "lista": return { ...e, itens: e.itens.map(f) };
    case "ficha": return { ...e, titulo: op(e.titulo), linhas: e.linhas.map(([a, b]) => [f(a), f(b)] as [string, string]), ...(e.imagens ? { imagens: e.imagens.map((i) => ({ ...i, legenda: op(i.legenda) })) } : {}) };
    case "valores": return { ...e, titulo: op(e.titulo), linhas: e.linhas.map(([a, b]) => [f(a), f(b)] as [string, string]) };
    case "tabela": return { ...e, titulo: op(e.titulo), cab: e.cab.map(f), linhas: e.linhas.map((l) => l.map(f)) };
    case "check": return { ...e, grupos: e.grupos.map((g) => ({ ...g, titulo: f(g.titulo), linhas: g.linhas.map((l) => ({ ...l, texto: f(l.texto) })) })) };
    case "imagens": return { ...e, legenda: op(e.legenda), itens: e.itens.map((i) => ({ ...i, legenda: op(i.legenda) })) };
    case "termo": return { ...e, titulo: f(e.titulo), valor: f(e.valor) };
    default: return e;
  }
}

/** Junta as listas de várias origens numa só (premissas, observações). */
function juntarListas(els: Elemento[]): Elemento[] {
  const outros = els.filter((e) => e.t !== "lista");
  const itens = Array.from(new Set(els.flatMap((e) => (e.t === "lista" ? e.itens : []))));
  return [...outros, ...(itens.length ? [{ t: "lista", itens } as Elemento] : [])];
}

/** Junta os check lists: grupos de mesmo título viram um, sem linha repetida. */
function juntarChecks(els: Elemento[]): Elemento[] {
  const grupos: GrupoCheck[] = [];
  for (const e of els) {
    if (e.t !== "check") continue;
    for (const g of e.grupos) {
      const k = g.titulo.trim().toLowerCase();
      let alvo = grupos.find((x) => x.titulo.trim().toLowerCase() === k);
      if (!alvo) { alvo = { titulo: g.titulo, linhas: [] }; grupos.push(alvo); }
      for (const l of g.linhas) if (!alvo.linhas.some((x) => x.texto === l.texto)) alvo.linhas.push(l);
    }
  }
  // Segurança do trabalho sempre por último.
  grupos.sort((a, b) => Number(/seguran/i.test(a.titulo)) - Number(/seguran/i.test(b.titulo)));
  return grupos.length ? [{ t: "check", grupos }] : [];
}

/** Título sem o "Fase 1:" do questionário (a tabela já diz a fase). */
const semFase = (t: string) => t.replace(/^fase\s*\d+\s*:\s*/i, "");
const maiusc = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Fase do item para o documento (torre e tanque de água com inspeção e limpeza). */
const faseDoItem = (i: ItemCalculado): 1 | 2 => i.fase ?? (i.servico === "limpeza" ? 2 : 1);

function standbyDe(serv: ItemCalculado[]): { em: number; fora: number } {
  const preco = serv.reduce((s, i) => s + i.preco, 0);
  const dias = serv.reduce((s, i) => s + i.dias, 0);
  if (!dias || !preco) return { em: 0, fora: 0 };
  const cem = (n: number) => Math.round(n / 100) * 100;
  const em = cem(preco / dias);
  return { em, fora: cem(em * 0.7) };
}

/** Sugestão de stand-by: preço médio do dia de serviço (em operação) e 70% dele
 *  (fora de operação). Com inspeção (1ª fase) e limpeza (2ª fase), uma por fase:
 *  em/fora = 1ª fase; fase2 = 2ª fase. */
export function sugestaoStandby(r: ResultadoCalculo): { em: number; fora: number; fase2?: { em: number; fora: number }; titulos?: [string, string] } {
  const serv = itensDoCliente(r).principais.filter((i) => i.tipo === "servico" && i.dias > 0);
  if (!r.podePorFase) return standbyDe(serv);
  const f1 = serv.filter((i) => faseDoItem(i) === 1), f2 = serv.filter((i) => faseDoItem(i) === 2);
  if (!f1.length || !f2.length) return standbyDe(serv);
  const nomes = (l: ItemCalculado[]) => maiusc(Array.from(new Set(l.map((i) => semFase(i.titulo)))).join(", "));
  return { ...standbyDe(f1), fase2: standbyDe(f2), titulos: [`1ª Fase – ${nomes(f1)}`, "2ª Fase – Limpeza Robotizada"] };
}

type LinhaPreco = { descricao: string; preco: number; unidade?: string; unitario?: number };

/** Volume de sedimento como aparece no documento: m³ inteiros a partir de
 *  20 m³ (é uma estimativa; o preço por m³ divide por este mesmo número). */
export const volumeDoDocumento = (v: number) => (v >= 20 ? Math.round(v) : v);

/** Linhas da tabela de preços conforme as opções do documento. */
export function linhasDePreco(itens: ItemCalculado[], d: DadosDocumento): { linhas: LinhaPreco[]; volume: number; embutidos: string[] } {
  const usados = new Set<string>();
  const extra = new Map<string, { preco: number; nomes: string[] }>();
  // Inspeção do mesmo equipamento entra no preço da limpeza.
  if (d.embutirInspecao) {
    for (const l of itens.filter((i) => i.tipo === "servico" && i.servico === "limpeza")) {
      const insp = itens.filter((i) => i.tipo === "servico" && i.servico !== "limpeza" && !i.manual && !usados.has(i.id)
        && i.questionarioId === l.questionarioId && (i.equipamento || "") === (l.equipamento || ""));
      if (!insp.length) continue;
      for (const i of insp) usados.add(i.id);
      extra.set(l.id, { preco: insp.reduce((s, i) => s + i.preco, 0), nomes: insp.map((i) => semFase(i.titulo).toLowerCase()) });
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const inicio: LinhaPreco[] = [], meio: LinhaPreco[] = [], fim: LinhaPreco[] = [];
  let volume = 0;
  const embutidos: string[] = [];
  const porM3 = (i: ItemCalculado) => !!d.precoPorM3 && i.tipo === "servico" && (i.sedimento?.volume ?? 0) > 0;
  const variosM3 = itens.filter((i) => !usados.has(i.id) && porM3(i)).length > 1;
  for (const i of itens) {
    if (usados.has(i.id)) continue;
    if (i.tipo !== "servico" && d.mobDesmobSeparadas) {
      const fase = i.fase ? ` (${i.fase}ª fase)` : "";
      const mob = r2(i.preco / 2);
      inicio.push({ descricao: `Mobilização${i.integracao?.dias ? " e integração" : ""}${fase}`, preco: mob, unidade: "R$/unidade", unitario: mob });
      fim.push({ descricao: `Desmobilização${fase}`, preco: r2(i.preco - mob), unidade: "R$/unidade", unitario: r2(i.preco - mob) });
      continue;
    }
    const x = extra.get(i.id);
    const preco = r2(i.preco + (x?.preco ?? 0));
    const inclui = x ? ` (inclui ${x.nomes.join(" e ")})` : "";
    const s = i.sedimento;
    if (porM3(i) && s) {
      const vol = volumeDoDocumento(s.volume);
      volume += vol;
      // Um só serviço por m³: o texto da proposta-modelo, sem o equipamento.
      const equip = variosM3 && i.equipamento ? ` – ${i.equipamento}` : "";
      if (x) embutidos.push(...x.nomes);
      meio.push({ descricao: `Valor total do metro cúbico de lodo${equip}`, preco, unidade: "R$/m³", unitario: r2(preco / vol) });
      continue;
    }
    (i.tipo === "servico" ? meio : inicio).push({ descricao: `${descricaoItem(i)}${inclui}`, preco, unidade: "R$/unidade", unitario: preco });
  }
  return { linhas: [...inicio, ...meio, ...fim], volume, embutidos: Array.from(new Set(embutidos)) };
}

/** Cronograma: etapas com a duração (mobilização, integração, serviços e
 *  desmobilização; por fase quando há uma mobilização por fase) e a mão de obra. */
export function cronograma(principais: ItemCalculado[], total: string): Elemento[] {
  const dias = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${n === 1 ? "dia" : "dias"}`;
  const etapas: [string, number, number][] = [];
  const gente = (i?: ItemCalculado) => FUNCOES.reduce((s, f) => s + (i?.equipe?.[f] || 0), 0);
  const maior = (itens: ItemCalculado[]) => Math.max(0, ...itens.map(gente));
  const mobs = principais.filter((i) => i.tipo !== "servico");
  const servs = principais.filter((i) => i.tipo === "servico" && i.dias > 0);
  const nome = (i: ItemCalculado) => `${maiusc(semFase(i.titulo))}${i.equipamento ? ` – ${i.equipamento}` : ""}`;
  const bloco = (mob: ItemCalculado | undefined, itens: ItemCalculado[], sufixo: string) => {
    const viagem = mob ? (mob.viagem?.dias ?? Math.max(0, mob.dias - (mob.integracao?.dias ?? 0))) : 0;
    // Na viagem e na integração vai a equipe inteira da fase.
    const todos = maior(itens) || gente(mob) || maior(principais);
    if (viagem > 0) etapas.push([`Mobilização e preparação dos equipamentos${sufixo}`, viagem / 2, todos]);
    if (mob?.integracao?.dias) etapas.push([`Integração de segurança${sufixo}`, mob.integracao.dias, todos]);
    for (const i of itens) etapas.push([nome(i), i.dias, gente(i) || todos]);
    if (viagem > 0) etapas.push([`Desmobilização${sufixo}`, viagem / 2, todos]);
  };
  const fases = Array.from(new Set(mobs.map((m) => m.fase).filter((f): f is 1 | 2 => !!f))).sort();
  if (fases.length > 1) for (const f of fases) bloco(mobs.find((m) => m.fase === f), servs.filter((i) => faseDoItem(i) === f), ` (${f}ª fase)`);
  else bloco(mobs[0], servs, "");
  if (!etapas.length) return [];
  const out: Elemento[] = [{
    t: "tabela", cab: ["Etapa", "Atividade", "Duração"], larguras: [1200, 6200, 2400],
    linhas: [...etapas.map(([a, n], k) => [String(k + 1), a, dias(n)]), ["", "Total", total]],
  }];
  const equipe = FUNCOES.map((f) => [f, Math.max(0, ...principais.map((i) => i.equipe?.[f] || 0))] as const).filter(([, n]) => n > 0);
  const pessoas = equipe.reduce((s, [, n]) => s + n, 0);
  if (pessoas) out.push(
    { t: "p", texto: "**Mão de obra:**" },
    { t: "lista", itens: equipe.map(([f, n]) => `${String(n).padStart(2, "0")} ${ROTULO_FUNCAO[f]};`) },
    { t: "p", texto: `Total: ${String(pessoas).padStart(2, "0")} profissionais nas fases do projeto.` },
  );
  // Histograma de mão de obra: pessoas em cada etapa do cronograma.
  const barras = etapas.map(([a, , n]) => ({ rotulo: a.replace(" e preparação dos equipamentos", ""), valor: n })).filter((b) => b.valor > 0);
  if (barras.length) {
    const ns = Array.from(new Set(barras.map((b) => b.valor)));
    out.push({ t: "barras", titulo: "Histograma de Mão de Obra", itens: barras,
      nota: ns.length === 1 ? `Equipe de ${String(ns[0]).padStart(2, "0")} profissionais presente em todas as fases do projeto.` : "Profissionais em cada etapa do projeto." });
  }
  return out;
}

export function dataPorExtenso(iso: string): { cidadeData: string; mesAno: string } {
  const [a, m, d] = iso.split("-").map(Number);
  return { cidadeData: `Itu, ${String(d).padStart(2, "0")} de ${MESES[m - 1]} de ${a}.`, mesAno: `${MESES[m - 1]}/${a}` };
}

const descricaoItem = (i: ItemCalculado) =>
  `${i.titulo}${i.equipamento && i.tipo === "servico" ? ` – ${i.equipamento}` : ""}${i.descricao ? `: ${i.descricao}` : ""}`;

export function montarDocumento(e: EntradaMontagem): DocumentoProposta {
  const d = e.dados || {};
  const { principais, opcionais } = itensDoCliente(e.resultado);
  const modulos = modulosDaProposta(e.questionarios, e.resultado.itens);
  const serv = servicosEmTexto(e.questionarios, e.resultado.itens);
  const servicos = serv.texto || e.titulo;
  const titulo = limpo(d.titulo) || `Proposta Técnica Comercial para ${servicos}${serv.vro ? " com Veículo Remotamente Operado (VRO)" : ""}`;
  const numero = numeroDaProposta(e.numero, e.numeroAno, e.sigla, e.numeroRevisao);
  const quando = dataPorExtenso(e.data);
  const localTxt = [e.cliente, e.local].filter(Boolean).join(" – ");
  const nVol = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const sedimentos = principais.filter((i) => (i.sedimento?.volume ?? 0) > 0);
  const volumeTotal = sedimentos.reduce((s, i) => s + volumeDoDocumento(i.sedimento!.volume), 0);
  const sub = (s: string) => s
    .replace(/\{volume\}/g, volumeTotal > 0 ? `${nVol(volumeTotal)} m³` : "o volume estimado")
    .replace(/\{talhas\}/g, modulos.has("limpeza_torre") ? "02 Talhas" : "01 Talha")
    .replace(/\{cliente\}/g, e.cliente)
    .replace(/\{local\}/g, e.local || "local indicado pelo cliente")
    .replace(/\{servicos\}/g, minusc(servicos));

  // C-Scan de exemplo conforme o formato do tanque (circular ou retangular).
  const circular = tanqueCircular(e.questionarios);
  const cscan = (x: Elemento): Elemento => (circular && x.t === "imagens"
    ? { ...x, itens: x.itens.map((i) => (i.src === "modelo:cscan.jpg" ? { ...i, src: "modelo:cscan-circular.jpg" } : i)) } : x);
  const escolhidos = blocosEscolhidos(e.blocos, modulos, d.blocos).map((b) => ({ ...b, conteudo: b.conteudo.map((x) => cscan(trocar(x, sub))) }));
  const da = (secao: SecaoBloco) => escolhidos.filter((b) => b.secao === secao);
  const els = (secao: SecaoBloco) => da(secao).flatMap((b) => b.conteudo);
  /** A seção só existe se tiver algum bloco além dos gerais. */
  const especificos = (secao: SecaoBloco) => da(secao).some((b) => !b.modulos.includes("geral"));

  const secoes: Secao[] = [];
  const add = (titulo: string, elementos: Elemento[]) => { if (elementos.length) secoes.push({ titulo, elementos }); };

  if (especificos("introducao")) add("INTRODUÇÃO DA TÉCNICA", els("introducao"));
  if (especificos("equipamentos")) add("DADOS DOS EQUIPAMENTOS", els("equipamentos"));

  // Escopo: frase, equipamentos do cliente e textos dos serviços.
  const escopo: Elemento[] = [{ t: "p", texto: `Esta proposta técnica comercial abrange ${minusc(servicos)}. Localização: ${localTxt}.` }];
  for (const q of e.questionarios) {
    if (!e.resultado.itens.some((i) => !i.removido && i.questionarioId === q.id)) continue;
    const tab = tabelaEquipamentos(q, e.resultado.itens);
    if (tab) escopo.push(tab);
    for (const i of e.resultado.itens) {
      const sd = i.sedimento;
      if (i.removido || i.questionarioId !== q.id || !sd?.informado.area || sd.area == null) continue;
      escopo.push({ t: "p", texto: `Área considerada para a limpeza${i.equipamento ? ` – ${i.equipamento}` : ""}: ${nVol(sd.area)} m².` });
    }
  }
  // Desenho e imagens que o cliente disponibilizou (anexos do questionário): 2 por linha.
  const doCliente = e.imagensCliente || [];
  for (let k = 0; k < doCliente.length; k += 2) escopo.push({ t: "imagens", itens: doCliente.slice(k, k + 2) });
  escopo.push(...els("escopo"));
  add("ESCOPO DA PROPOSTA", escopo);

  // Equipe do cálculo: a maior quantidade de pessoas num item.
  const maxEquipe = Math.max(0, ...principais.map((i) => FUNCOES.reduce((s, f) => s + (i.equipe?.[f] || 0), 0)));
  add("PREMISSAS", juntarListas([...els("premissas"),
    ...(maxEquipe > 0 ? [{ t: "lista", itens: [`Equipe de trabalho composta por até ${maxEquipe} ${maxEquipe === 1 ? "profissional" : "profissionais"} (técnicos e engenheiros);`] } as Elemento] : [])]));
  // Check list: o desta proposta (ajustado pelo Comercial) ou o padrão da biblioteca.
  add("CHECK LIST DAS ATIVIDADES", d.checklist?.length ? [{ t: "check", grupos: d.checklist }] : juntarChecks(els("checklist")));
  add("DESMOBILIZAÇÃO DE EQUIPAMENTO E PESSOAL", [
    { t: "p", texto: "Após a conclusão dos serviços, os equipamentos serão embalados e transportados para a nossa oficina em Itu – São Paulo." },
    { t: "p", texto: "A área utilizada para realizar os serviços será limpa, como parte da nossa política de housekeeping." },
  ]);

  // Preços
  const t = e.resultado.totais;
  const precos: Elemento[] = [{ t: "p", texto: "Apresentamos os preços para execução do projeto, conforme abaixo:" }];
  // Estimativa de sedimentos: altura, volume e o equivalente em caminhões de 6 m³.
  const cm = (x: number) => Math.round(x).toLocaleString("pt-BR");
  for (const i of sedimentos) {
    const sd = i.sedimento!;
    precos.push({ t: "p", destaque: true, texto: `**Estimativa de sedimentos${sedimentos.length > 1 && i.equipamento ? ` – ${i.equipamento}` : ""}:** até ${cm(sd.alturaCm ?? 0)} cm – ${nVol(volumeDoDocumento(sd.volume))} m³ (equivalente a ${Math.ceil(volumeDoDocumento(sd.volume) / 6)} caminhões de 6 m³)` });
  }
  const lp = linhasDePreco(principais, d);
  const comUnidade = lp.linhas.some((l) => l.unidade === "R$/m³") || !!d.mobDesmobSeparadas;
  const lc = limpo(d.codigoServico);
  precos.push({
    t: "precos", ...(comUnidade ? {} : { titulo: servicos }), comUnidade, ...(lc ? { comLc: true } : {}),
    itens: lp.linhas.map((l, k) => ({ n: String(k + 1), descricao: l.descricao, preco: R$(comUnidade ? l.unitario ?? l.preco : l.preco), ...(comUnidade ? { unidade: l.unidade } : {}), ...(lc ? { lc } : {}) })),
    total: R$(t.preco), rotuloTotal: lp.volume > 0 ? `Total consolidado para ${nVol(lp.volume)} m³` : "Valor total em Reais",
  });
  if (lp.embutidos.length) precos.push({ t: "p", texto: `O valor do metro cúbico de lodo inclui ${lp.embutidos.join(" e ")}.` });
  if (opcionais.length) {
    precos.push({ t: "p", texto: "**Itens opcionais** (contratados à parte; não estão no valor total acima):" });
    const lo = linhasDePreco(opcionais, { precoPorM3: d.precoPorM3 });
    const u = lo.volume > 0;
    precos.push({
      t: "precos", comUnidade: u,
      itens: lo.linhas.map((l, k) => ({ n: String(k + 1), descricao: `${l.descricao} (opcional)`, preco: R$(u ? l.unitario ?? l.preco : l.preco), ...(u ? { unidade: l.unidade } : {}) })),
    });
  }
  const comIntegracao = e.resultado.itens.some((i) => !i.removido && (i.integracao?.dias ?? 0) > 0);
  const diasExec = prazoDeExecucao(e.resultado);
  const prazoTxt = `${diasExec.toLocaleString("pt-BR")} ${diasExec === 1 ? "dia" : "dias"}`;
  const obs: string[] = [`Considerado o prazo de ${prazoTxt} para a execução dos serviços, sem contar mobilização${comIntegracao ? ", desmobilização e integração" : " e desmobilização"};`];
  // Limpeza: o preço sai do volume de sedimentos considerado.
  for (const i of [...principais, ...opcionais]) {
    const s = i.sedimento;
    if (!s || s.volume <= 0) continue;
    const n = (x: number, c = 2) => x.toLocaleString("pt-BR", { maximumFractionDigits: c });
    obs.push(`${descricaoItem(i)}: considerado o volume de ${n(volumeDoDocumento(s.volume))} m³ de sedimentos (área de ${n(s.area ?? 0)} m² × altura média de ${n(s.alturaCm ?? 0)} cm); volume diferente na execução poderá alterar prazo e preço;`);
  }
  // Com batimetria e limpeza: a altura medida ajusta prazo e preço (no lugar do texto genérico da biblioteca).
  const comBatimetria = modulos.has("batimetria") && sedimentos.length > 0;
  if (comBatimetria) {
    const alt = cm(Math.max(...sedimentos.map((i) => i.sedimento!.alturaCm ?? 0)));
    obs.push(`Durante a batimetria, caso a altura média de sedimento ultrapasse ${alt} cm, a Contratada irá informar o prazo e o preço excedente para a conclusão do projeto. Caso tenha menos que ${alt} cm, o preço reduzirá proporcionalmente;`);
  }
  for (const l of limpo(d.observacoes).split(/\n+/)) if (l.trim()) obs.push(l.trim());
  const obsBiblioteca = els("precos").map((x) => (comBatimetria && x.t === "lista" ? { ...x, itens: x.itens.filter((i) => !/^Após a batimetria, a Contratada irá confirmar/.test(i)) } : x));
  precos.push(...juntarListas([{ t: "lista", itens: obs }, ...obsBiblioteca]));
  add("PREÇOS", precos);

  if (especificos("fornecimentos"))
    add("FORNECIMENTOS", [{ t: "p", texto: "Para o projeto completo, a ASP fornecerá temporariamente os seguintes equipamentos e serviços:" }, ...els("fornecimentos")]);

  if (d.comCronograma) add("CRONOGRAMA E HISTOGRAMA", cronograma(principais, limpo(d.prazo) || `${t.prazoDias.toLocaleString("pt-BR")} dias`));

  // Stand-by
  const sug = sugestaoStandby(e.resultado);
  const tabelaSb = (em: number, fora: number, titulo?: string): Elemento[] => {
    const sb: [string, string][] = [];
    if (em > 0) sb.push(["Diária de equipe e equipamentos em operação", R$(em)]);
    if (fora > 0) sb.push(["Diária de equipe e equipamentos fora de operação", R$(fora)]);
    return sb.length ? [{ t: "valores", linhas: sb, ...(titulo ? { titulo } : {}) }] : [];
  };
  const sbEls = sug.fase2 && sug.titulos
    ? [...tabelaSb(d.standbyEmOperacao ?? sug.em, d.standbyForaOperacao ?? sug.fora, sug.titulos[0]),
       ...tabelaSb(d.standbyFase2EmOperacao ?? sug.fase2.em, d.standbyFase2ForaOperacao ?? sug.fase2.fora, sug.titulos[1])]
    : tabelaSb(d.standbyEmOperacao ?? sug.em, d.standbyForaOperacao ?? sug.fora);
  if (sbEls.length) add("STAND BY / DIÁRIA EXTRA", [
    { t: "p", texto: "Na ocorrência de imprevistos não motivados pela ASP que impossibilitem ou interrompam a continuidade dos serviços, será cobrada diária extra conforme tabela abaixo:" },
    ...sbEls,
  ]);

  // Termos e condições
  const pagamento = (limpo(d.pagamento) || "30 DDL").split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const termos: Elemento[] = [
    { t: "p", texto: "O pagamento pelos serviços deverá ser realizado nas seguintes condições:" },
    { t: "lista", itens: pagamento },
  ];
  const dm = d.diasMedicao && d.diasMedicao > 0 ? Math.round(d.diasMedicao) : 30;
  termos.push({ t: "p", texto: `**Nota:** Para projetos com duração superior a ${dm} dias, a Contratada realizará a medição e o faturamento dos serviços a cada período de ${dm} dias.` });
  termos.push(...els("termos"));
  for (const l of limpo(e.condicoes).split(/\n+/)) if (l.trim()) termos.push({ t: "p", texto: l.trim() });
  termos.push(
    { t: "termo", titulo: "Início dos serviços", valor: limpo(d.inicio) || "A combinar" },
    { t: "termo", titulo: "Prazo de execução", valor: limpo(d.prazo) || prazoTxt },
    { t: "termo", titulo: "Impostos", valor: limpo(d.impostos) || "Inclusos" },
    { t: "termo", titulo: "Validade da proposta", valor: `${e.validadeDias} dias` },
  );
  if (lc && d.codigoNosTermos) termos.push({ t: "termo", titulo: "Código do serviço", valor: lc });
  add("TERMOS E CONDIÇÕES", termos);

  if (d.comHistorico) add("HISTÓRICO E CAPACIDADE DA ASP", els("historico"));
  if (especificos("anexos")) add("EQUIPAMENTOS", els("anexos"));
  const paginasAsp = (e.documentosAsp || []).flatMap((x) => x.paginas);
  if (paginasAsp.length) add("DOCUMENTOS ASP", paginasAsp.map((src) => ({ t: "pagina", src } as Elemento)));

  // Carta
  const att = limpo(d.att);
  const saudacao = limpo(d.saudacao) || (att ? "Prezado(a)," : "Prezados,");
  const carta = {
    cidadeData: quando.cidadeData, cliente: e.cliente, att, saudacao,
    ref: limpo(d.ref) || `REF.: PROPOSTA TÉCNICA COMERCIAL PARA ${servicos.toUpperCase()}.`,
    elementos: els("carta"), fecho: "Cordialmente,",
  };

  const assinantes = [e.diretor];
  if (e.assinante.nome && e.assinante.nome.trim().toLowerCase() !== e.diretor.nome.trim().toLowerCase()) assinantes.push(e.assinante);

  const nomeArquivo = `Proposta ${numero ? numero.replace(/\//g, "") + " " : ""}${e.titulo}`
    .replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").slice(0, 110).trim();

  return {
    capa: {
      titulo, mesAno: quando.mesAno, cliente: e.cliente, numero: numero || "(sem número)",
      att: [att, limpo(d.attCargo)].filter(Boolean).join(" / "), tel: limpo(d.tel), email: limpo(d.email),
    },
    carta, assinantes, secoes, rascunho: e.rascunho, nomeArquivo,
  };
}

/** Exemplo usado na prévia de um texto da biblioteca. */
export const EXEMPLO_PREVIA = { cliente: "Cliente Exemplo Ltda.", local: "Campinas / SP", servicos: "inspeção visual e limpeza em tanque de água potável" };

/** Documento só com o texto em edição (prévia na biblioteca), com os
 *  marcadores trocados pelo exemplo. Sem capa e sem carta. */
export function montarPrevia(b: Pick<Bloco, "secao" | "conteudo">): DocumentoProposta {
  const sub = (s: string) => s.replace(/\{volume\}/g, "254 m³").replace(/\{talhas\}/g, "01 Talha").replace(/\{cliente\}/g, EXEMPLO_PREVIA.cliente).replace(/\{local\}/g, EXEMPLO_PREVIA.local).replace(/\{servicos\}/g, EXEMPLO_PREVIA.servicos);
  return {
    capa: { titulo: "Prévia do texto", mesAno: "", cliente: EXEMPLO_PREVIA.cliente, numero: "", att: "", tel: "", email: "" },
    carta: { cidadeData: "", cliente: "", att: "", saudacao: "", ref: "", elementos: [], fecho: "" },
    assinantes: [],
    secoes: [{ titulo: `${(ROTULO_SECAO[b.secao] || b.secao).toUpperCase()} (PRÉVIA)`, elementos: b.conteudo.map((x) => trocar(x, sub)) }],
    rascunho: false,
    nomeArquivo: "previa-texto",
  };
}
