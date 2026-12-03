/** Anexos dos questionários — regras (puras) e operações no storage (servidor).
 *
 * Fluxo: o navegador pede uma URL assinada (preparar), manda o arquivo direto
 * ao storage (fugindo do limite de ~4,5 MB das funções da Vercel) e pede o
 * registro (registrar), que confere no storage se o arquivo existe, o tamanho
 * e o tipo antes de gravar. Caminho: questionarios/<questionario>/<uuid>.<ext>. */
import { randomUUID } from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { BUCKET, removerArquivos } from "@/lib/processos/arquivos";
import { regraDoArquivo, LIMITE_ARQUIVOS, LIMITE_BYTES } from "./anexos-regras";

export interface Anexo { id: string; nome: string; mime: string; tamanho: number; enviado_pelo_cliente: boolean; criado_em: string }

const pasta = (questionarioId: string) => `questionarios/${questionarioId}/`;

/** soDoCliente: no link público, o cliente vê e remove só o que ele enviou. */
export async function listarAnexos(questionarioId: string, opts: { soDoCliente?: boolean } = {}): Promise<Anexo[]> {
  let q = getSupabaseAdmin().from("gp_questionario_anexos")
    .select("id, nome, mime, tamanho, enviado_pelo_cliente, criado_em").eq("questionario_id", questionarioId);
  if (opts.soDoCliente) q = q.eq("enviado_pelo_cliente", true);
  const { data } = await q.order("criado_em");
  return ((data || []) as any[]).map((a) => ({ ...a, tamanho: Number(a.tamanho) }));
}

/** URL assinada para o navegador enviar um arquivo. Erro em texto, ou { caminho, token }. */
export async function prepararEnvio(questionarioId: string, nome: unknown, tamanho: unknown): Promise<{ erro: string } | { caminho: string; token: string }> {
  const r = regraDoArquivo(nome, tamanho);
  if ("erro" in r) return r;
  const admin = getSupabaseAdmin();
  // Conta o que está na pasta do storage (inclui envios não registrados), não só os registros.
  const { data: naPasta } = await admin.storage.from(BUCKET).list(pasta(questionarioId).slice(0, -1), { limit: LIMITE_ARQUIVOS + 1 });
  if ((naPasta || []).length >= LIMITE_ARQUIVOS) return { erro: `Limite de ${LIMITE_ARQUIVOS} arquivos por questionário.` };
  const caminho = `${pasta(questionarioId)}${randomUUID()}.${r.ext}`;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(caminho);
  if (error || !data) return { erro: "Falha ao preparar o envio. Tente de novo." };
  return { caminho, token: data.token };
}

/** Registra o arquivo já enviado, conferindo no storage. */
export async function registrarAnexo(
  questionarioId: string, caminho: unknown, nome: unknown, opts: { pelocliente: boolean; criadoPor?: string | null },
): Promise<{ erro: string } | { anexo: Anexo }> {
  if (typeof caminho !== "string" || !caminho.startsWith(pasta(questionarioId)) || caminho.includes("..")) return { erro: "Arquivo inválido." };
  const arquivo = caminho.slice(pasta(questionarioId).length);
  if (!/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(arquivo)) return { erro: "Arquivo inválido." };
  const admin = getSupabaseAdmin();
  const { data: lista } = await admin.storage.from(BUCKET).list(pasta(questionarioId).slice(0, -1), { search: arquivo, limit: 5 });
  const obj = (lista || []).find((o) => o.name === arquivo);
  const tamanho = Number((obj?.metadata as any)?.size || 0);
  if (!obj || !tamanho) return { erro: "O arquivo não chegou ao servidor. Envie de novo." };
  const r = regraDoArquivo(typeof nome === "string" ? nome : arquivo, tamanho);
  if ("erro" in r) { await removerArquivos([caminho]); return r; }
  const { data, error } = await admin.from("gp_questionario_anexos")
    .insert({ questionario_id: questionarioId, caminho, nome: r.nome, mime: r.mime, tamanho, enviado_pelo_cliente: opts.pelocliente, criado_por: opts.criadoPor || null })
    .select("id, nome, mime, tamanho, enviado_pelo_cliente, criado_em").single();
  if (error) { await removerArquivos([caminho]); return { erro: "Falha ao registrar o arquivo." }; }
  return { anexo: { ...(data as any), tamanho: Number((data as any).tamanho) } };
}

/** Remove um anexo (registro e arquivo). */
export async function removerAnexo(questionarioId: string, anexoId: unknown, opts: { soDoCliente?: boolean } = {}): Promise<boolean> {
  if (typeof anexoId !== "string") return false;
  let q = getSupabaseAdmin().from("gp_questionario_anexos").delete().eq("id", anexoId).eq("questionario_id", questionarioId);
  if (opts.soDoCliente) q = q.eq("enviado_pelo_cliente", true);
  const { data } = await q.select("caminho");
  const caminhos = ((data || []) as any[]).map((x) => x.caminho);
  await removerArquivos(caminhos);
  return caminhos.length > 0;
}

export { LIMITE_ARQUIVOS, LIMITE_BYTES };
