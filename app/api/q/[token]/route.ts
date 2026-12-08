import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { enviarPushParaUsuarios } from "@/lib/push/send";
import { buscarPorToken as buscar, editavelPeloCliente, tokenValido } from "@/lib/questionarios/api";
import { listarAnexos } from "@/lib/questionarios/anexos";
import { definicaoDoCliente, normalizarRespostas, QUESTIONARIOS, respostasInternas, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";

export const runtime = "nodejs";

/** Página pública do questionário (sem login). O token do link é a única
 *  credencial: a API usa a chave de serviço e só toca no questionário do token.
 *  O cliente pode salvar e enviar enquanto a revisão não começou. */

const naoEncontrado = () => NextResponse.json({ erro: "Questionário não encontrado. Confira o link recebido." }, { status: 404 });
const LIMITE_CORPO = 200_000;

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  if (!tokenValido(params.token)) return naoEncontrado();
  const q = await buscar(params.token);
  if (!q) return naoEncontrado();
  const editavel = editavelPeloCliente(q.situacao);
  return NextResponse.json({
    ok: true, tipo: q.tipo, cliente: q.orgao?.razao_social || null, situacao: q.situacao, editavel,
    respondido_em: q.respondido_em, atualizado_em: q.atualizado_em,
    // Depois que a revisão começa, o cliente não vê mais as respostas (só a confirmação de recebimento).
    respostas: editavel ? q.respostas || {} : null,
    anexos: editavel ? await listarAnexos(q.id, { soDoCliente: true }) : [],
  });
}

/** Body: { respostas, enviar }. enviar=false salva o rascunho; enviar=true envia ao Comercial. */
export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  if (!tokenValido(params.token)) return naoEncontrado();
  const texto = await req.text();
  if (texto.length > LIMITE_CORPO) return NextResponse.json({ erro: "Respostas grandes demais." }, { status: 413 });
  let corpo: Record<string, unknown> = {};
  try { corpo = JSON.parse(texto); } catch { return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 }); }
  if (!corpo.respostas || typeof corpo.respostas !== "object" || Array.isArray(corpo.respostas))
    return NextResponse.json({ erro: "Dados inválidos." }, { status: 400 });
  const q = await buscar(params.token);
  if (!q) return naoEncontrado();
  if (!editavelPeloCliente(q.situacao)) {
    return NextResponse.json({ erro: "Este questionário já está em análise pela ASP e não pode mais ser alterado." }, { status: 409 });
  }
  const def = QUESTIONARIOS[q.tipo as TipoQuestionario];
  // O cliente só responde as perguntas do link; as internas (do Comercial) ficam como estavam.
  const respostas = { ...normalizarRespostas(definicaoDoCliente(def), corpo.respostas), ...respostasInternas(def, q.respostas as Respostas) };
  const enviar = corpo.enviar === true;
  const agora = new Date().toISOString();
  const mud: Record<string, unknown> = { respostas, atualizado_em: agora };
  if (enviar) Object.assign(mud, { situacao: "respondido", respondido_em: agora });
  const admin = getSupabaseAdmin();
  // .in(situacao): se a revisão começou entre a leitura e a gravação, não grava.
  const { data, error } = await admin.from("gp_questionarios").update(mud).eq("id", q.id).in("situacao", ["enviado", "respondido"]).select("id");
  if (error) return NextResponse.json({ erro: "Falha ao salvar. Tente de novo." }, { status: 500 });
  if (!data?.length) return NextResponse.json({ erro: "Este questionário já está em análise pela ASP e não pode mais ser alterado." }, { status: 409 });

  // Aviso a quem criou: na primeira resposta e em cada reenvio.
  if (enviar && q.criado_por) {
    const titulo = `${q.respondido_em ? "Questionário atualizado" : "Questionário respondido"} — ${q.orgao?.razao_social || "cliente"}`;
    const mensagem = `${def.titulo}: pronto para revisão.`;
    const link = `/questionarios/${q.id}`;
    try {
      await admin.from("gp_notificacoes").insert({ usuario_id: q.criado_por, tipo: "questionario", titulo, mensagem, link });
      await enviarPushParaUsuarios([q.criado_por], { titulo, mensagem, link });
    } catch { /* aviso é complementar */ }
  }
  return NextResponse.json({ ok: true, enviado: enviar });
}
