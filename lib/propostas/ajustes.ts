/** Validação do que o Comercial envia ao salvar a proposta (ajustes por item,
 * distância, margem). Pura: usada na API e na tela. */
import { FRETES, FUNCOES, LIMITE_MANUAIS, LIMITE_MOBILIZACOES, PREFIXO_MANUAL, type AjusteItem, type AjusteLinha, type Ajustes, type Equipe, type Fretes, type SedimentoAjuste } from "./calculo";

export const LIMITE_DIAS = 365;
export const LIMITE_EXTRAS = 20;
export const LIMITE_LINHAS = 60;
const ID_MANUAL = /^manual:[A-Za-z0-9_-]{1,40}$/;

const bool = (v: unknown) => (typeof v === "boolean" ? v : undefined);
const numOuNull = (v: unknown): number | null | undefined => {
  if (v === null) return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return undefined;
};

/** Um ajuste muda o cálculo (e por isso exige justificativa)? */
export const ajusteMudaCalculo = (a: AjusteItem) =>
  a.dias != null || a.diasIntegracao != null || a.margem != null || a.margemValor != null || !!a.extras?.length || (!!a.equipe && Object.keys(a.equipe).length > 0)
  || (!!a.sedimento && Object.keys(a.sedimento).length > 0)
  || (!!a.custos && Object.keys(a.custos).length > 0) || a.preco != null;

/** Limites dos dados de sedimento informados pelo Comercial. */
export const LIMITES_SEDIMENTO: Record<keyof SedimentoAjuste, { rotulo: string; min: number; max: number }> = {
  area: { rotulo: "Área a limpar (m²)", min: 0.01, max: 1e6 },
  alturaCm: { rotulo: "Altura do sedimento (cm)", min: 0, max: 2000 },
  vazao: { rotulo: "Vazão da bomba (m³/h)", min: 0.01, max: 500 },
  margem: { rotulo: "Margem de dias (%)", min: 0, max: 200 },
};

export function validarAjustes(bruto: unknown, idsValidos: Set<string>): { ajustes: Ajustes } | { erro: string } {
  if (bruto == null) return { ajustes: {} };
  if (typeof bruto !== "object" || Array.isArray(bruto)) return { erro: "Ajustes inválidos." };
  bruto = integracaoNaMobilizacao(bruto as Record<string, unknown>, idsValidos);
  // A mobilização da Fase 2 só existe quando o Comercial escolhe uma por fase:
  // vale sempre que a proposta tem mobilização (o cálculo ignora se não couber).
  const ids = idsValidos.has("mobilizacao") ? new Set([...Array.from(idsValidos), "mobilizacao_f2"]) : idsValidos;
  const out: Ajustes = {};
  let manuais = 0;
  for (const [id, v] of Object.entries(bruto as Record<string, unknown>)) {
    const manual = id.startsWith(PREFIXO_MANUAL);
    if (manual ? !ID_MANUAL.test(id) : !ids.has(id)) continue; // item que deixou de existir (respostas atualizadas): descarta
    if (!v || typeof v !== "object") continue;
    const a = v as Record<string, unknown>;
    const r: AjusteItem = {};
    // Item incluído à mão: título e dias obrigatórios.
    if (manual) {
      const m = a.manual as Record<string, unknown> | undefined;
      const titulo = typeof m?.titulo === "string" ? m.titulo.trim().slice(0, 200) : "";
      const dias = m?.dias;
      if (!titulo) return { erro: "Item manual: informe o título." };
      if (typeof dias !== "number" || !Number.isFinite(dias) || dias < 0 || dias > LIMITE_DIAS) return { erro: `Item manual "${titulo}": dias de 0 a ${LIMITE_DIAS}.` };
      if (++manuais > LIMITE_MANUAIS) return { erro: `Até ${LIMITE_MANUAIS} itens manuais por proposta.` };
      r.manual = { titulo, dias: Math.round(dias * 10) / 10, ...(m?.fase === 2 ? { fase: 2 as const } : {}) };
    }
    const dias = numOuNull(a.dias);
    if (dias != null) {
      if (dias < 0 || dias > LIMITE_DIAS) return { erro: `Dias devem ficar entre 0 e ${LIMITE_DIAS}.` };
      r.dias = Math.round(dias * 10) / 10;
    }
    const dInt = numOuNull(a.diasIntegracao);
    if (dInt != null && id === "mobilizacao") {
      if (dInt < 0 || dInt > LIMITE_DIAS) return { erro: `Dias de integração devem ficar entre 0 e ${LIMITE_DIAS}.` };
      r.diasIntegracao = Math.round(dInt * 10) / 10;
    }
    const margem = numOuNull(a.margem);
    if (margem != null) {
      if (margem < 0 || margem >= 70) return { erro: "Margem do item deve ficar entre 0% e 70%." };
      r.margem = Math.round(margem * 100) / 100;
    }
    const margemValor = numOuNull(a.margemValor);
    if (margemValor != null) {
      if (margemValor < 0 || margemValor > 1e9) return { erro: "Margem em R$ do item: informe um valor de 0 para cima." };
      r.margemValor = Math.round(margemValor * 100) / 100;
    }
    if (a.equipe && typeof a.equipe === "object") {
      const e: Partial<Equipe> = {};
      for (const f of FUNCOES) {
        const n = (a.equipe as Record<string, unknown>)[f];
        if (typeof n === "number" && Number.isFinite(n)) {
          if (n < 0 || n > 50) return { erro: "Equipe: de 0 a 50 pessoas por função." };
          e[f] = Math.round(n);
        }
      }
      if (Object.keys(e).length) r.equipe = e;
    }
    if (Array.isArray(a.extras)) {
      if (a.extras.length > LIMITE_EXTRAS) return { erro: `Até ${LIMITE_EXTRAS} custos extras por item.` };
      const ex = [];
      for (const x of a.extras as any[]) {
        const descricao = typeof x?.descricao === "string" ? x.descricao.trim().slice(0, 200) : "";
        const valor = typeof x?.valor === "number" && Number.isFinite(x.valor) ? Math.round(x.valor * 100) / 100 : NaN;
        if (!descricao || Number.isNaN(valor)) return { erro: "Custo extra: informe a descrição e o valor." };
        if (Math.abs(valor) > 1e8) return { erro: "Custo extra grande demais." };
        ex.push({ descricao, valor });
      }
      if (ex.length) r.extras = ex;
    }
    // Sedimento (itens de limpeza): área, altura, vazão e margem de dias informadas.
    if (a.sedimento && typeof a.sedimento === "object" && !Array.isArray(a.sedimento) && /:limpeza:/.test(id)) {
      const s: SedimentoAjuste = {};
      for (const [k, lim] of Object.entries(LIMITES_SEDIMENTO) as [keyof SedimentoAjuste, (typeof LIMITES_SEDIMENTO)[keyof SedimentoAjuste]][]) {
        const n = (a.sedimento as Record<string, unknown>)[k];
        if (n == null) continue;
        if (typeof n !== "number" || !Number.isFinite(n) || n < lim.min || n > lim.max) return { erro: `${lim.rotulo}: valor fora do limite.` };
        s[k] = Math.round(n * 10000) / 10000;
      }
      if (Object.keys(s).length) r.sedimento = s;
    }
    // Montagem de andaime (itens de limpeza): dado da obra, sem justificativa.
    const andaime = numOuNull(a.andaime);
    if (andaime != null && /:limpeza/.test(id)) {
      if (andaime < 0 || andaime > 1e8) return { erro: "Montagem de andaime: informe um valor em R$." };
      if (andaime > 0) r.andaime = Math.round(andaime * 100) / 100;
    }
    // Fretes: só nas mobilizações (R$ total; 0 = não há).
    if ((id === "mobilizacao" || id === "mobilizacao_f2") && a.fretes && typeof a.fretes === "object" && !Array.isArray(a.fretes)) {
      const f: Fretes = {};
      for (const { chave, rotulo } of FRETES) {
        const n = (a.fretes as Record<string, unknown>)[chave];
        if (n == null) continue;
        if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1e8) return { erro: `${rotulo}: informe um valor em R$ (0 se não houver).` };
        f[chave] = Math.round(n * 100) / 100;
      }
      if (id === "mobilizacao") {
        // Uma mobilização por fase (o antigo "nº de mobilizações" > 1 vira isso).
        const porFase = (a.fretes as Record<string, unknown>).porFase;
        if (porFase != null && typeof porFase !== "boolean") return { erro: "Mobilização por fase inválida." };
        const nMob = (a.fretes as Record<string, unknown>).mobilizacoes;
        if (nMob != null && (typeof nMob !== "number" || !Number.isInteger(nMob) || nMob < 1 || nMob > LIMITE_MOBILIZACOES))
          return { erro: `Nº de mobilizações: de 1 a ${LIMITE_MOBILIZACOES}.` };
        if (porFase === true || (porFase == null && typeof nMob === "number" && nMob > 1)) f.porFase = true;
        else if (porFase === false || (porFase == null && nMob === 1)) f.porFase = false;
      }
      if (Object.keys(f).length) r.fretes = f;
    }
    // Linhas de custo editadas (quantidade e valor unitário).
    if (a.custos && typeof a.custos === "object" && !Array.isArray(a.custos)) {
      const c: Record<string, AjusteLinha> = {};
      const entradas = Object.entries(a.custos as Record<string, unknown>);
      if (entradas.length > LIMITE_LINHAS) return { erro: "Linhas de custo editadas demais." };
      for (const [chave, l] of entradas) {
        if (!chave || chave.length > 300 || !l || typeof l !== "object") continue;
        const e: AjusteLinha = {};
        for (const k of ["qtd", "unitario"] as const) {
          const n = (l as Record<string, unknown>)[k];
          if (n == null) continue;
          if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1e8) return { erro: "Linha de custo: quantidade e valor de 0 a 100 milhões." };
          e[k] = k === "qtd" ? Math.round(n * 10000) / 10000 : Math.round(n * 100) / 100;
        }
        if (Object.keys(e).length) c[chave] = e;
      }
      if (Object.keys(c).length) r.custos = c;
    }
    const preco = numOuNull(a.preco);
    if (preco != null) {
      if (preco <= 0 || preco > 1e9) return { erro: "Preço do item: informe um valor maior que zero." };
      r.preco = Math.round(preco * 100) / 100;
    }
    for (const k of ["titulo", "descricao"] as const) {
      const s = typeof a[k] === "string" ? (a[k] as string).trim().slice(0, k === "titulo" ? 200 : 500) : "";
      if (s && !manual) r[k] = s;
      else if (s && k === "descricao") r[k] = s;
    }
    for (const k of ["opcional", "paralelo", "robo", "removido"] as const) {
      const b = bool(a[k]);
      if (b !== undefined) r[k] = b;
    }
    const just = typeof a.justificativa === "string" ? a.justificativa.trim().slice(0, 500) : "";
    if (just) r.justificativa = just;
    if (!manual && ajusteMudaCalculo(r) && !r.justificativa) return { erro: "Informe a justificativa dos ajustes de dias, equipe, margem, sedimento ou custos extras." };
    if (Object.keys(r).length) out[id] = r;
  }
  return { ajustes: out };
}

/** A integração virou parte da mobilização: o ajuste antigo do item
 *  "integracao" (dias, custos extras, justificativa) passa para a mobilização. */
function integracaoNaMobilizacao(b: Record<string, unknown>, ids: Set<string>): Record<string, unknown> {
  const old = b.integracao as Record<string, unknown> | undefined;
  if (!old || typeof old !== "object" || ids.has("integracao") || !ids.has("mobilizacao")) return b;
  const mob = { ...((b.mobilizacao as Record<string, unknown>) || {}) };
  if (mob.diasIntegracao == null && typeof old.dias === "number") mob.diasIntegracao = old.dias;
  if (Array.isArray(old.extras) && old.extras.length) mob.extras = [...(Array.isArray(mob.extras) ? mob.extras : []), ...old.extras];
  if (!mob.justificativa && typeof old.justificativa === "string") mob.justificativa = old.justificativa;
  const out: Record<string, unknown> = { ...b, mobilizacao: mob };
  delete out.integracao;
  return out;
}

/** Distância em km (vazio = não informada). */
export function validarDistancia(v: unknown): { km: number | null } | { erro: string } {
  if (v === null || v === undefined || v === "") return { km: null };
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 10000) return { erro: "Distância deve ficar entre 0 e 10.000 km." };
  return { km: Math.round(v) };
}

/** Margem da proposta: não pode ficar abaixo de 0 nem passar de 70%. Abaixo
 *  da mínima é permitido (vai para aprovação da Gerência). */
export function validarMargem(v: unknown): { margem: number } | { erro: string } {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v >= 70) return { erro: "Margem deve ficar entre 0% e 70%." };
  return { margem: Math.round(v * 100) / 100 };
}
