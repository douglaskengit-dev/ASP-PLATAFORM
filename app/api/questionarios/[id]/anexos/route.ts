import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { baixarArquivo, respostaArquivo } from "@/lib/processos/arquivos";
import { podeUsarCrm } from "@/lib/validacao";
import { prepararEnvio, registrarAnexo, removerAnexo } from "@/lib/questionarios/anexos";

export const runtime = "nodejs";

/** Anexos na tela interna (Comercial, Gerência, Administração).
 *  GET ?anexo=<id>  baixa o arquivo
 *  POST { acao: "preparar" | "registrar", ... } anexa (ex.: fotos recebidas por e-mail)
 *  DELETE ?id=<anexo> */
async function acesso(id: string) {
  const profile = await getProfileAtual();
  if (!profile) return { resp: NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 }) };
  if (!podeUsarCrm(profile.perfil)) return { resp: NextResponse.json({ erro: "Sem acesso aos questionários." }, { status: 403 }) };
  // Confere pelo RLS que o questionário existe e é visível para este perfil.
  const { data: q } = await getSupabaseRouteClient().from("gp_questionarios").select("id, situacao").eq("id", id).maybeSingle();
  if (!q) return { resp: NextResponse.json({ erro: "Questionário não encontrado." }, { status: 404 }) };
  return { profile, q };
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await acesso(params.id);
  if (a.resp) return a.resp;
  const anexoId = req.nextUrl.searchParams.get("anexo");
  const { data: an } = await getSupabaseRouteClient().from("gp_questionario_anexos")
    .select("caminho, nome, mime").eq("id", anexoId || "").eq("questionario_id", params.id).maybeSingle();
  if (!an) return NextResponse.json({ erro: "Arquivo não encontrado." }, { status: 404 });
  try { return respostaArquivo(await baixarArquivo(an.caminho), an.nome, an.mime); }
  catch { return NextResponse.json({ erro: "Arquivo não encontrado no armazenamento." }, { status: 404 }); }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await acesso(params.id);
  if (a.resp) return a.resp;
  if (a.q!.situacao === "revisado") return NextResponse.json({ erro: "Reabra a revisão para mudar os anexos." }, { status: 409 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.acao === "preparar") {
    const r = await prepararEnvio(params.id, b.nome, b.tamanho);
    return "erro" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json({ ok: true, ...r });
  }
  if (b.acao === "registrar") {
    const r = await registrarAnexo(params.id, b.caminho, b.nome, { pelocliente: false, criadoPor: a.profile!.id });
    return "erro" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json({ ok: true, ...r });
  }
  return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await acesso(params.id);
  if (a.resp) return a.resp;
  if (a.q!.situacao === "revisado") return NextResponse.json({ erro: "Reabra a revisão para mudar os anexos." }, { status: 409 });
  const ok = await removerAnexo(params.id, req.nextUrl.searchParams.get("id"));
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ erro: "Arquivo não encontrado." }, { status: 404 });
}
