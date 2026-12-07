import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { baixarArquivo, respostaArquivo } from "@/lib/processos/arquivos";
import { hojeBrasil, podeUsarCrm } from "@/lib/validacao";
import { documentoDaProposta } from "@/lib/propostas/envio/servidor";
import { gerarDocxProposta } from "@/lib/propostas/envio/docx";
import { gerarPdfEnvio } from "@/lib/propostas/envio/pdf";

export const runtime = "nodejs";
export const maxDuration = 60;

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** Situações em que a proposta já tem número (aprovada em diante). */
const COM_NUMERO = ["aprovada", "enviada", "aceita", "aceita_parcial", "recusada", "substituida"];

/** GET ?formato=pdf|docx — proposta para o cliente no modelo da ASP.
 *  Enviada: o arquivo que foi ao cliente. Antes disso: gerado na hora com os
 *  dados salvos (marcado "RASCUNHO" se ainda não aprovada). O número da
 *  proposta (NN/MG/AA) é reservado a partir da aprovação. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const formato = req.nextUrl.searchParams.get("formato") === "docx" ? "docx" : "pdf";
  const supabase = getSupabaseRouteClient();
  const { data: p, error } = await supabase.from("gp_propostas").select("*").eq("id", params.id).maybeSingle();
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });

  try {
    const doc = await documentoDaProposta(supabase, p, {
      profile, data: p.enviada_em || hojeBrasil(), reservar: COM_NUMERO.includes(p.situacao),
    });
    if (p.documento) {
      // O que foi enviado ao cliente (o Word fica ao lado do PDF, mesmo nome).
      const caminho = formato === "pdf" ? p.documento : String(p.documento).replace(/\.pdf$/i, ".docx");
      try { return respostaArquivo(await baixarArquivo(caminho), `${doc.nomeArquivo}.${formato}`, formato === "pdf" ? "application/pdf" : DOCX); }
      catch { /* envio antigo (sem Word) ou arquivo sumiu: gera de novo abaixo */ }
    }
    if (formato === "docx") return respostaArquivo(await gerarDocxProposta(doc), `${doc.nomeArquivo}.docx`, DOCX);
    return respostaArquivo(await gerarPdfEnvio(doc), `${doc.nomeArquivo}.pdf`, "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ erro: `Falha ao gerar a proposta: ${e?.message || e}` }, { status: 500 });
  }
}
