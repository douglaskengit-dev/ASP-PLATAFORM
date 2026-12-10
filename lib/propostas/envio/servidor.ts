/** Proposta de envio no servidor: lê configuração, biblioteca e dados do
 *  banco, reserva o número e monta o documento (Word/PDF). */
import type { SupabaseClient } from "@supabase/supabase-js";
import { recalcular, type QuestionarioDaProposta } from "../api";
import type { Parametros } from "../calculo";
import { BLOCOS_PADRAO } from "./blocos-padrao";
import { montarDocumento } from "./montar";
import { SECOES_BLOCO, type Assinante, type Bloco, type DadosDocumento, type DocumentoProposta, type Elemento, type GrupoCheck, type Imagem } from "./tipos";
import { idDeDocumento, normalizarDocumentos, type DocumentoAsp } from "./documentos-asp";
import { MIMES_IMAGEM_ANEXO, RE_ANEXO } from "./arquivos";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const DIRETOR_PADRAO: Assinante = { nome: "Eng. Paulo Augusto Martinez", cargo: "Diretor", telefone: "11 4025-2139", celular: "11 9 8193-5612" };
export const MSG_MIGRACAO_DOCUMENTO = "A proposta para o cliente (Word/PDF) precisa da migração 20261217100000_asp_proposta_documento no Supabase. Peça ao administrador para rodá-la.";

const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : undefined);

/** Situações em que o documento ainda pode mudar (depois do envio, vale o arquivo enviado). */
export const DOCUMENTO_EDITAVEL = ["rascunho", "em_aprovacao", "aprovada"];

export async function lerConfig(supabase: SupabaseClient): Promise<{ sigla: string; diretor: Assinante }> {
  const { data } = await supabase.from("gp_propostas_config").select("chave, valor");
  const cfg = new Map(((data || []) as { chave: string; valor: any }[]).map((c) => [c.chave, c.valor]));
  const d = cfg.get("diretor") || {};
  return {
    sigla: typeof cfg.get("sigla") === "string" && cfg.get("sigla") ? cfg.get("sigla") : "MG",
    diretor: {
      nome: texto(d.nome) || DIRETOR_PADRAO.nome, cargo: texto(d.cargo) ?? DIRETOR_PADRAO.cargo,
      telefone: texto(d.telefone) ?? DIRETOR_PADRAO.telefone, celular: texto(d.celular) ?? DIRETOR_PADRAO.celular,
    },
  };
}

/** Biblioteca do banco; vazia (ou sem a migração) = textos padrão. */
export async function lerBlocos(supabase: SupabaseClient): Promise<{ blocos: Bloco[]; padrao: boolean }> {
  const { data, error } = await supabase.from("gp_proposta_blocos").select("id, secao, modulos, titulo, conteudo, ordem, ativo").order("ordem");
  if (error || !data?.length) return { blocos: BLOCOS_PADRAO, padrao: true };
  return { blocos: (data as any[]).map((b) => ({ ...b, conteudo: Array.isArray(b.conteudo) ? (b.conteudo as Elemento[]) : [] })), padrao: false };
}

/** Número da proposta (reserva na primeira vez). Sem a migração: sem número. */
export async function reservarNumero(supabase: SupabaseClient, id: string): Promise<{ numero: number | null; ano: number | null }> {
  const { data, error } = await supabase.rpc("gp_proposta_numero", { p_id: id });
  const r = Array.isArray(data) ? data[0] : data;
  if (error || !r) return { numero: null, ano: null };
  return { numero: Number(r.numero) || null, ano: Number(r.numero_ano) || null };
}

/** Limpa os dados vindos da tela. */
export function normalizarDados(bruto: unknown): DadosDocumento {
  const b = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const n = (v: unknown) => (v === null || v === "" || v === undefined ? null : Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 1e9 ? Math.round(Number(v) * 100) / 100 : null);
  const out: DadosDocumento = {};
  for (const k of ["titulo", "ref", "att", "attCargo", "tel", "email", "saudacao", "inicio", "prazo", "impostos", "codigoServico"] as const) {
    const v = texto(b[k], k === "titulo" || k === "ref" ? 400 : 200);
    if (v?.trim()) out[k] = v.trim();
  }
  for (const k of ["pagamento", "observacoes"] as const) {
    const v = texto(b[k], 3000);
    if (v?.trim()) out[k] = v.trim();
  }
  for (const k of ["standbyEmOperacao", "standbyForaOperacao", "standbyFase2EmOperacao", "standbyFase2ForaOperacao"] as const) {
    const v = n(b[k]);
    if (v != null) out[k] = v;
  }
  for (const k of ["precoPorM3", "mobDesmobSeparadas", "embutirInspecao", "comCronograma", "comHistorico", "codigoNosTermos"] as const) if (b[k] === true) out[k] = true;
  const dm = n(b.diasMedicao);
  if (dm != null && dm >= 1 && dm <= 365) out.diasMedicao = Math.round(dm);
  const a = (b.assinante && typeof b.assinante === "object" ? b.assinante : {}) as Record<string, unknown>;
  const ass: Partial<Assinante> = {};
  for (const k of ["nome", "cargo", "telefone", "celular"] as const) { const v = texto(a[k], 120); if (v?.trim()) ass[k] = v.trim(); }
  if (Object.keys(ass).length) out.assinante = ass;
  if (Array.isArray(b.checklist)) {
    const grupos: GrupoCheck[] = [];
    for (const g of b.checklist.slice(0, 15) as any[]) {
      const titulo = texto(g?.titulo, 120)?.trim();
      const linhas = (Array.isArray(g?.linhas) ? g.linhas.slice(0, 40) : [])
        .map((l: any) => ({ texto: (texto(l?.texto, 400) || "").trim(), asp: l?.asp === true, cliente: l?.cliente === true }))
        .filter((l: { texto: string }) => l.texto);
      if (titulo && linhas.length) grupos.push({ titulo, linhas });
    }
    if (grupos.length) out.checklist = grupos;
  }
  if (Array.isArray(b.documentosAsp)) {
    const ids = Array.from(new Set((b.documentosAsp as unknown[]).filter(idDeDocumento))).slice(0, 30);
    if (ids.length) out.documentosAsp = ids;
  }
  if (Array.isArray(b.anexos)) {
    const vistos = new Set<string>();
    const lista: { id: string; legenda?: string }[] = [];
    for (const x of b.anexos.slice(0, 12) as any[]) {
      const id = typeof x?.id === "string" ? x.id : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) || vistos.has(id)) continue;
      vistos.add(id);
      const l = texto(x?.legenda, 200)?.trim();
      lista.push({ id, ...(l ? { legenda: l } : {}) });
    }
    if (lista.length) out.anexos = lista;
  }
  if (b.blocos && typeof b.blocos === "object") {
    const bl: Record<string, boolean> = {};
    for (const [id, v] of Object.entries(b.blocos as Record<string, unknown>).slice(0, 300)) if (typeof v === "boolean" && id.length <= 80) bl[id] = v;
    if (Object.keys(bl).length) out.blocos = bl;
  }
  return out;
}

/** Quem gera: nome e cargo do perfil; telefones dos dados desta proposta ou
 *  da última proposta que a pessoa preencheu. */
export async function assinanteDe(supabase: SupabaseClient, profile: any, dados: DadosDocumento): Promise<Assinante> {
  let ultimo: Partial<Assinante> = {};
  if (!dados.assinante?.telefone && !dados.assinante?.celular) {
    const { data } = await supabase.from("gp_propostas").select("documento_dados")
      .eq("atualizado_por", profile.id).not("documento_dados->assinante", "is", null)
      .order("atualizado_em", { ascending: false }).limit(1).maybeSingle();
    ultimo = (data?.documento_dados as DadosDocumento | undefined)?.assinante || {};
  }
  const a = dados.assinante || {};
  return {
    nome: a.nome || profile.nome_completo || "",
    cargo: a.cargo || ultimo.cargo || profile.funcao || "",
    telefone: a.telefone || ultimo.telefone || "",
    celular: a.celular || ultimo.celular || "",
  };
}

/** Documentos da ASP enviados (lista da configuração). */
export async function lerDocumentosAsp(supabase: SupabaseClient): Promise<DocumentoAsp[]> {
  const { data } = await supabase.from("gp_propostas_config").select("valor").eq("chave", "documentos_asp").maybeSingle();
  return normalizarDocumentos(data?.valor);
}

/** Documentos marcados nesta proposta, na ordem da lista, com as páginas como imagem. */
export async function documentosDaProposta(supabase: SupabaseClient, dados: DadosDocumento): Promise<{ nome: string; paginas: string[] }[]> {
  if (!dados.documentosAsp?.length) return [];
  const marcados = new Set(dados.documentosAsp);
  return (await lerDocumentosAsp(supabase)).filter((x) => marcados.has(x.id)).map((x) => ({ nome: x.nome, paginas: x.paginas.map((p) => `doc:${p}`) }));
}

export interface AnexoDisponivel { id: string; nome: string; tamanho: number; questionarioId: string; doCliente: boolean }

/** Desenhos e fotos (JPEG, PNG, WebP) anexados aos questionários da proposta. */
export async function anexosDaProposta(questionarios: QuestionarioDaProposta[]): Promise<(AnexoDisponivel & { caminho: string })[]> {
  const ids = questionarios.map((q) => q.id).filter(Boolean);
  if (!ids.length) return [];
  const { data } = await getSupabaseAdmin().from("gp_questionario_anexos")
    .select("id, nome, mime, tamanho, caminho, questionario_id, enviado_pelo_cliente, criado_em")
    .in("questionario_id", ids).in("mime", MIMES_IMAGEM_ANEXO).order("criado_em");
  return ((data || []) as any[]).map((a) => ({
    id: a.id, nome: a.nome, tamanho: Number(a.tamanho), questionarioId: a.questionario_id, doCliente: !!a.enviado_pelo_cliente, caminho: a.caminho,
  }));
}

/** Imagens escolhidas em "Dados do documento": só as que são mesmo dos
 *  questionários desta proposta, na ordem escolhida. */
export async function imagensDoCliente(questionarios: QuestionarioDaProposta[], dados: DadosDocumento): Promise<Imagem[]> {
  if (!dados.anexos?.length) return [];
  const porId = new Map((await anexosDaProposta(questionarios)).map((a) => [a.id, a]));
  const out: Imagem[] = [];
  for (const x of dados.anexos) {
    const a = porId.get(x.id);
    const src = a ? `anexo:${a.caminho.replace(/^questionarios\//, "")}` : "";
    if (a && RE_ANEXO.test(src)) out.push({ src, ...(x.legenda ? { legenda: x.legenda } : {}) });
  }
  return out;
}

/** Monta o documento da proposta salva (p = linha de gp_propostas). */
export async function documentoDaProposta(supabase: SupabaseClient, p: any, o: { profile: any; data: string; reservar: boolean; dados?: DadosDocumento }): Promise<DocumentoProposta> {
  const [{ data: orgao }, cfg, { blocos }] = await Promise.all([
    supabase.from("gp_orgaos").select("razao_social").eq("id", p.orgao_id).maybeSingle(),
    lerConfig(supabase),
    lerBlocos(supabase),
  ]);
  let numero = p.numero ?? null, ano = p.numero_ano ?? null;
  if (o.reservar && !numero && p.numero !== undefined) ({ numero, ano } = await reservarNumero(supabase, p.id));
  const dados = o.dados ?? ((p.documento_dados || {}) as DadosDocumento);
  const questionarios = (p.questionarios || []) as QuestionarioDaProposta[];
  const resultado = recalcular({
    parametros: p.parametros as Parametros, questionarios,
    distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
  });
  return montarDocumento({
    titulo: p.titulo, cliente: orgao?.razao_social || "Cliente", local: p.local, data: o.data,
    numero, numeroAno: ano, numeroRevisao: p.numero_revisao ?? 1, sigla: cfg.sigla,
    validadeDias: p.validade_dias ?? 30, condicoes: p.condicoes ?? null,
    rascunho: !["aprovada", "enviada", "aceita", "aceita_parcial"].includes(p.situacao),
    questionarios, resultado, blocos, dados, diretor: cfg.diretor, assinante: await assinanteDe(supabase, o.profile, dados),
    imagensCliente: await imagensDoCliente(questionarios, dados),
    documentosAsp: await documentosDaProposta(supabase, dados),
  });
}

export { SECOES_BLOCO };
