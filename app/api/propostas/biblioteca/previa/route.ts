import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual } from "@/lib/supabase/route";
import { podeUsarCrm } from "@/lib/validacao";
import { normalizarBloco } from "@/lib/propostas/envio/biblioteca";
import { montarPrevia } from "@/lib/propostas/envio/montar";
import { gerarPdfEnvio } from "@/lib/propostas/envio/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { bloco }: PDF só com o texto em edição (ainda não salvo), no
 *  formato da proposta, com os marcadores trocados por um exemplo. */
export async function POST(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "Sem acesso à biblioteca de textos da proposta." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const r = normalizarBloco(body?.bloco);
  if ("erro" in r) return NextResponse.json({ erro: r.erro }, { status: 400 });
  try {
    const pdf = await gerarPdfEnvio(montarPrevia(r.bloco), { soSecoes: true });
    return new NextResponse(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="previa-texto.pdf"', "Cache-Control": "private, no-store" },
    });
  } catch (e: any) {
    return NextResponse.json({ erro: `Não foi possível gerar a prévia: ${e?.message || e}` }, { status: 500 });
  }
}
