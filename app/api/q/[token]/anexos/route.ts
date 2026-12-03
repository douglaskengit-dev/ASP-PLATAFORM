import { NextRequest, NextResponse } from "next/server";
import { buscarPorToken, editavelPeloCliente, tokenValido } from "@/lib/questionarios/api";
import { prepararEnvio, registrarAnexo, removerAnexo } from "@/lib/questionarios/anexos";

export const runtime = "nodejs";

/** Anexos pelo link público (sem login; o token é a credencial).
 *  POST { acao: "preparar", nome, tamanho } → { caminho, token } (URL assinada)
 *  POST { acao: "registrar", caminho, nome } → { anexo }
 *  DELETE ?id=<anexo>
 *  Só enquanto a revisão não começou. */
const naoEncontrado = () => NextResponse.json({ erro: "Questionário não encontrado. Confira o link recebido." }, { status: 404 });
const emAnalise = () => NextResponse.json({ erro: "Este questionário já está em análise pela ASP e não aceita mais arquivos." }, { status: 409 });

export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  if (!tokenValido(params.token)) return naoEncontrado();
  const q = await buscarPorToken(params.token);
  if (!q) return naoEncontrado();
  if (!editavelPeloCliente(q.situacao)) return emAnalise();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.acao === "preparar") {
    const r = await prepararEnvio(q.id, b.nome, b.tamanho);
    return "erro" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json({ ok: true, ...r });
  }
  if (b.acao === "registrar") {
    const r = await registrarAnexo(q.id, b.caminho, b.nome, { pelocliente: true });
    return "erro" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json({ ok: true, ...r });
  }
  return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
}

export async function DELETE(req: NextRequest, { params }: { params: { token: string } }) {
  if (!tokenValido(params.token)) return naoEncontrado();
  const q = await buscarPorToken(params.token);
  if (!q) return naoEncontrado();
  if (!editavelPeloCliente(q.situacao)) return emAnalise();
  const ok = await removerAnexo(q.id, req.nextUrl.searchParams.get("id"), { soDoCliente: true });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ erro: "Arquivo não encontrado." }, { status: 404 });
}
