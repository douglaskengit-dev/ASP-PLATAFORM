/** Fechar ganho com a proposta aceita (docs/ESPEC-CALCULO-PROPOSTA.md, 9.8):
 * cada serviço aceito vira uma OS (equipamento × serviço), com o tanque já
 * preenchido pela linha do questionário e as datas encadeadas pelos dias do
 * cálculo. Puro (sem Supabase): a rota lê a proposta e a tela usa o plano. */
import { numeroDe, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";
import { TANQUE_FORM_VAZIO, type TanqueForm } from "@/lib/asp/tanque";
import { MAX_IDENTIFICACAO_OS } from "@/lib/validacao/ordemServico";
import { chavesDasLinhas, type ResultadoCalculo } from "./calculo";
import { somarDias } from "./fluxo";

/** Questionário como está guardado na proposta (respostas revisadas do cálculo). */
export interface QuestionarioDoPlano { id: string; tipo: TipoQuestionario; respostas: Respostas }

export interface OsPlanejada {
  /** Id do item da proposta. */
  itemId: string;
  identificacao: string;
  servico: string;
  /** Título do serviço, como no documento da proposta. */
  titulo: string;
  equipamento: string;
  /** Dias de execução do item (inteiro, mínimo 1). */
  dias: number;
  paralelo: boolean;
  opcional: boolean;
  tanque: TanqueForm;
  /** O que ficou para preencher ou conferir no tanque. */
  avisos: string[];
}

export interface PlanoDeOs {
  oss: OsPlanejada[];
  /** Dias de integração de segurança antes dos serviços (0 se não há). */
  diasIntegracao: number;
}

const linhasDe = (r: Respostas): Record<string, string>[] =>
  (Array.isArray(r.equipamentos) ? r.equipamentos : []).filter((l): l is Record<string, string> => !!l && typeof l === "object" && !Array.isArray(l));
const num = (v: unknown) => numeroDe(typeof v === "string" ? v : undefined);
/** Número para o formulário do tanque (vírgula decimal, até 2 casas). */
const txt = (n: number | null) => (n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));

/** Tipos cujo equipamento não é um tanque (trechos de duto, decantador). */
const SEM_TANQUE: TipoQuestionario[] = ["dutos", "pig", "raspador"];

/** Material do questionário → material do cadastro do tanque (lista de MATERIAIS_TANQUE). */
function materialDe(r: Respostas): { material: string; aviso?: string } {
  const m = typeof r.material === "string" ? r.material : "";
  if (m === "aco_carbono") {
    const det = typeof r.revestimento__detalhe === "string" ? r.revestimento__detalhe.toLowerCase() : "";
    if (r.revestimento === "sim" && /ep[oó]xi/.test(det)) return { material: "Aço carbono com revestimento epóxi" };
    return { material: "Aço carbono" };
  }
  if (m === "inox") return { material: "", aviso: "Material: o cliente informou inox — escolha AISI 304 ou 316." };
  if (m) return { material: "", aviso: `Material: o cliente informou "${typeof r.material__outro === "string" && r.material__outro ? r.material__outro : m}" — escolha o mais próximo.` };
  return { material: "", aviso: "Material: o questionário não pergunta — escolha." };
}

/** Origem da água do questionário → origem do cadastro (concessionária, poço, outra). */
function origemDe(r: Respostas): string {
  const o = typeof r.origem_agua === "string" ? r.origem_agua : "";
  if (!o) return "";
  return o === "concessionaria" || o === "poco" ? o : "outra";
}

/** Tanque da OS a partir da linha do questionário. Capacidade calculada pelas
 *  medidas (o cadastro pede a de placa: a tela avisa para conferir). */
export function tanqueDaLinha(q: QuestionarioDoPlano, l: Record<string, string> | null): { tanque: TanqueForm; avisos: string[] } {
  const avisos: string[] = [];
  const t: TanqueForm = { ...TANQUE_FORM_VAZIO };
  if (SEM_TANQUE.includes(q.tipo)) {
    avisos.push("Este equipamento não é um tanque: preencha o cadastro do tanque à mão (a OS exige).");
    return { tanque: t, avisos };
  }
  if (!l) { avisos.push("Linha do equipamento não encontrada no questionário: preencha o tanque."); return { tanque: t, avisos }; }
  const r = q.respostas || {};
  // Torre: a bacia é retangular (medidas da bacia inteira); os outros tipos só têm formato em água.
  const formato = q.tipo === "torre" || l.formato === "retangular" ? "retangular" : "circular";
  t.formato = formato;
  const d = num(l.diametro), c = num(l.comprimento), w = num(l.largura), h = num(l.altura);
  if (formato === "circular") t.diametro = txt(d); else { t.comprimento = txt(c); t.largura = txt(w); }
  t.altura = txt(h);
  const area = formato === "circular" ? (d != null ? Math.PI * (d / 2) ** 2 : null) : (c != null && w != null ? c * w : null);
  if (area != null && h != null) {
    t.capacidade = txt(Math.round(area * h));
    avisos.push("Capacidade calculada pelas medidas: confira com o dado de placa.");
  } else avisos.push(q.tipo === "torre" ? "Torre: informe a altura e a capacidade da bacia." : "Medidas incompletas: informe a capacidade.");
  if (q.tipo === "agua" || q.tipo === "torre") {
    t.origem_agua = origemDe(r);
    avisos.push("Material: o questionário não pergunta — escolha.");
  } else {
    const m = materialDe(r);
    t.material = m.material;
    if (m.aviso) avisos.push(m.aviso);
  }
  return { tanque: t, avisos };
}

/** OSs dos serviços aceitos, na ordem da proposta. Mobilização e integração
 *  não viram OS. Item sem dias conta 1 dia. */
export function planoDeOs(resultado: ResultadoCalculo, aceitosIds: string[], questionarios: QuestionarioDoPlano[]): PlanoDeOs {
  const aceitos = new Set(aceitosIds);
  const itens = resultado.itens.filter((i) => !i.removido && aceitos.has(i.id));
  // Integração: dentro da mobilização (propostas antigas: item próprio).
  const diasIntegracao = itens.reduce((s, i) => s + Math.max(0, Math.ceil(
    i.tipo === "integracao" ? i.dias : i.tipo === "mobilizacao" ? i.integracao?.dias ?? 0 : 0)), 0);
  const porId = new Map(questionarios.map((q) => [q.id, q]));
  const oss = itens.filter((i) => i.tipo === "servico").map((i): OsPlanejada => {
    const q = i.questionarioId ? porId.get(i.questionarioId) : undefined;
    let linha: Record<string, string> | null = null;
    if (q && i.servico) {
      const linhas = linhasDe(q.respostas || {});
      const chave = i.id.slice(`${q.id}:${i.servico}:`.length);
      const k = chavesDasLinhas(linhas).indexOf(chave);
      linha = k >= 0 ? linhas[k] : null;
    }
    const { tanque, avisos } = q ? tanqueDaLinha(q, linha) : { tanque: { ...TANQUE_FORM_VAZIO }, avisos: ["Questionário não encontrado na proposta: preencha o tanque."] };
    const equipamento = i.equipamento || "";
    return {
      itemId: i.id, identificacao: [equipamento, i.titulo].filter(Boolean).join(" — ").slice(0, MAX_IDENTIFICACAO_OS),
      servico: i.servico || "", titulo: i.titulo, equipamento,
      dias: Math.max(1, Math.ceil(i.dias || 0)), paralelo: i.paralelo, opcional: i.opcional, tanque, avisos,
    };
  });
  return { oss, diasIntegracao };
}

/** Datas de execução de cada OS (AAAA-MM-DD, dias corridos): depois da
 *  integração, os itens em sequência um após o outro; os em paralelo começam
 *  junto com o primeiro serviço. `incluir` marca as OSs que serão criadas
 *  (as desmarcadas não ocupam a sequência). */
export function encadearDatas(oss: { dias: number; paralelo: boolean }[], inicio: string, diasIntegracao: number, incluir?: boolean[]):
  ({ inicio: string; fim: string } | null)[] {
  const base = somarDias(inicio, Math.max(0, diasIntegracao));
  let cursor = base;
  return oss.map((o, k) => {
    if (incluir && !incluir[k]) return null;
    const dias = Math.max(1, Math.ceil(o.dias));
    const ini = o.paralelo ? base : cursor;
    const fim = somarDias(ini, dias - 1);
    if (!o.paralelo) cursor = somarDias(fim, 1);
    return { inicio: ini, fim };
  });
}
