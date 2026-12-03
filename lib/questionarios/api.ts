/** Questionários — lado servidor (não é rota). */
export const MSG_MIGRACAO_QUESTIONARIOS =
  "Os questionários precisam da migração 20261205100000_asp_questionarios no Supabase. Peça ao administrador para rodá-la.";

/** Token do link público: 24 a 64 caracteres base64url. */
export const tokenValido = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(t);

/** Questionário pelo token do link público (chave de serviço; só servidor). */
export async function buscarPorToken(token: string): Promise<any | null> {
  const { getSupabaseAdmin } = await import("@/lib/supabase/server");
  const { data } = await getSupabaseAdmin().from("gp_questionarios")
    .select("id, tipo, situacao, respostas, criado_por, respondido_em, atualizado_em, orgao:gp_orgaos(razao_social)")
    .eq("token", token).maybeSingle();
  return data;
}

/** O cliente ainda pode mexer (antes de a revisão começar). */
export const editavelPeloCliente = (situacao: string) => situacao === "enviado" || situacao === "respondido";
