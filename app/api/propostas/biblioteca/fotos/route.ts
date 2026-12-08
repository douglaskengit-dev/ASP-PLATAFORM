import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { BUCKET, removerArquivos, uploadArquivo } from "@/lib/processos/arquivos";
import { MAX_FOTO_BYTES, PASTA_FOTOS, caminhoFoto, podeEditarBiblioteca } from "@/lib/propostas/envio/biblioteca";
import { conferirFoto } from "@/lib/propostas/envio/arquivos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fotos da biblioteca de textos (storage gp-arquivos, propostas/biblioteca/).
 *  Só Gerência e Admin. A foto chega já reduzida pelo navegador. */
async function acesso() {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeEditarBiblioteca(profile.perfil)) return NextResponse.json({ erro: "Só Gerência e Admin enviam fotos para a biblioteca." }, { status: 403 });
  return null;
}

/** POST (multipart, campo "arquivo"): grava a foto. Devolve { src }. */
export async function POST(req: NextRequest) {
  const negado = await acesso();
  if (negado) return negado;
  const form = await req.formData().catch(() => null);
  const arq = form?.get("arquivo");
  if (!arq || typeof arq === "string") return NextResponse.json({ erro: "Escolha uma foto." }, { status: 400 });
  if (arq.size > MAX_FOTO_BYTES) return NextResponse.json({ erro: `Foto grande demais (máx. ${MAX_FOTO_BYTES / 1024 / 1024} MB).` }, { status: 400 });
  const dados = Buffer.from(await arq.arrayBuffer());
  const r = conferirFoto(dados, MAX_FOTO_BYTES);
  if ("erro" in r) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const { count } = await getSupabaseAdmin().storage.from(BUCKET).list(PASTA_FOTOS, { limit: 1000 })
    .then(({ data }) => ({ count: data?.length || 0 }));
  if (count >= 500) return NextResponse.json({ erro: "A biblioteca já tem 500 fotos enviadas. Apague as que não usa." }, { status: 400 });
  const nome = `${randomUUID()}.${r.formato}`;
  try {
    await uploadArquivo(`${PASTA_FOTOS}/${nome}`, dados, r.formato === "png" ? "image/png" : "image/jpeg");
  } catch (e: any) {
    return NextResponse.json({ erro: e?.message || "Falha ao gravar a foto." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, src: `foto:${nome}` });
}

/** DELETE ?src=foto:…: apaga a foto, se nenhum texto da biblioteca a usa. */
export async function DELETE(req: NextRequest) {
  const negado = await acesso();
  if (negado) return negado;
  const src = req.nextUrl.searchParams.get("src") || "";
  const caminho = caminhoFoto(src);
  if (!caminho) return NextResponse.json({ erro: "Só as fotos enviadas podem ser apagadas." }, { status: 400 });
  const { data: blocos, error } = await getSupabaseRouteClient().from("gp_proposta_blocos").select("id, titulo, conteudo");
  if (error) return NextResponse.json({ erro: `Falha ao conferir os textos: ${error.message}` }, { status: 500 });
  const usam = (blocos || []).filter((b: any) => JSON.stringify(b.conteudo || []).includes(src));
  if (usam.length) {
    return NextResponse.json({ erro: `A foto está em ${usam.length} texto(s) da biblioteca. Tire a foto desses textos antes de apagar.` }, { status: 409 });
  }
  await removerArquivos([caminho]);
  return NextResponse.json({ ok: true });
}
