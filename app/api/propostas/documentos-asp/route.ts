import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { podeUsarCrm } from "@/lib/validacao";
import { BUCKET, baixarArquivo, removerArquivos, uploadArquivo } from "@/lib/processos/arquivos";
import { lerDocumentosAsp } from "@/lib/propostas/envio/servidor";
import {
  MAX_DOCUMENTOS, MAX_PAGINAS_DOCUMENTO, MSG_MIGRACAO_DOCUMENTOS, PASTA_DOCUMENTOS, idDeDocumento,
  paginasDoDocumento, regraDoDocumento, tituloDoArquivo, type DocumentoAsp,
} from "@/lib/propostas/envio/documentos-asp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Documentos da ASP que podem ser anexados às propostas (cartão CNPJ,
 *  contrato social…). Comercial, Gerência e Admin enviam e apagam.
 *
 *  POST { acao: "preparar", nome, tamanho } → URL assinada para o navegador
 *  mandar o arquivo direto ao storage (foge do limite de ~4,5 MB da Vercel).
 *  POST { acao: "registrar", caminho, nome, titulo? } → o servidor converte
 *  cada página em imagem, grava e inclui na lista.
 *  DELETE ?id= → tira da lista e apaga as páginas. */
const PASTA_ENVIO = `${PASTA_DOCUMENTOS}/envio`;

async function acesso() {
  const profile = await getProfileAtual();
  if (!profile) return { negado: NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 }) };
  if (!podeUsarCrm(profile.perfil)) return { negado: NextResponse.json({ erro: "Os documentos da ASP são do Comercial, da Gerência e da Administração." }, { status: 403 }) };
  return { profile };
}

const resumo = (l: DocumentoAsp[]) => l.map((x) => ({ id: x.id, nome: x.nome, paginas: x.paginas.length }));

async function gravarLista(lista: DocumentoAsp[], por: string): Promise<string | null> {
  const { error } = await getSupabaseAdmin().from("gp_propostas_config")
    .upsert({ chave: "documentos_asp", valor: lista, atualizado_por: por, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
  if (!error) return null;
  return /check|violates/i.test(error.message) ? MSG_MIGRACAO_DOCUMENTOS : `Falha ao gravar a lista: ${error.message}`;
}

export async function GET() {
  const a = await acesso();
  if (a.negado) return a.negado;
  return NextResponse.json({ documentos: resumo(await lerDocumentosAsp(getSupabaseRouteClient())) });
}

export async function POST(req: NextRequest) {
  const a = await acesso();
  if (a.negado) return a.negado;
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  const supabase = getSupabaseRouteClient();
  const admin = getSupabaseAdmin();

  if (b.acao === "preparar") {
    const r = regraDoDocumento(b.nome, b.tamanho);
    if ("erro" in r) return NextResponse.json({ erro: r.erro }, { status: 400 });
    if ((await lerDocumentosAsp(supabase)).length >= MAX_DOCUMENTOS) return NextResponse.json({ erro: `Limite de ${MAX_DOCUMENTOS} documentos. Apague os que não usa.` }, { status: 400 });
    const caminho = `${PASTA_ENVIO}/${randomUUID()}.${r.ext}`;
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(caminho);
    if (error || !data) return NextResponse.json({ erro: "Falha ao preparar o envio. Tente de novo." }, { status: 500 });
    return NextResponse.json({ caminho, token: data.token });
  }

  if (b.acao === "registrar") {
    const caminho = typeof b.caminho === "string" ? b.caminho : "";
    if (!new RegExp(`^${PASTA_ENVIO}/[0-9a-f-]{36}\\.(pdf|jpg|png)$`).test(caminho)) return NextResponse.json({ erro: "Arquivo inválido." }, { status: 400 });
    let arquivo: Buffer;
    try { arquivo = await baixarArquivo(caminho); } catch { return NextResponse.json({ erro: "O arquivo não chegou ao servidor. Envie de novo." }, { status: 400 }); }
    const regra = regraDoDocumento(typeof b.nome === "string" ? b.nome : caminho, arquivo.length);
    if ("erro" in regra) { await removerArquivos([caminho]); return NextResponse.json({ erro: regra.erro }, { status: 400 }); }
    const conv = await paginasDoDocumento(arquivo);
    await removerArquivos([caminho]); // o original não fica guardado: só as páginas
    if ("erro" in conv) return NextResponse.json({ erro: conv.erro }, { status: 400 });

    const nomes: string[] = [];
    try {
      for (const pg of conv.paginas) {
        const n = `${randomUUID()}.jpg`;
        await uploadArquivo(`${PASTA_DOCUMENTOS}/${n}`, pg, "image/jpeg");
        nomes.push(n);
      }
    } catch (e: any) {
      await removerArquivos(nomes.map((n) => `${PASTA_DOCUMENTOS}/${n}`));
      return NextResponse.json({ erro: e?.message || "Falha ao gravar as páginas." }, { status: 500 });
    }
    const titulo = (typeof b.titulo === "string" && b.titulo.trim() ? b.titulo.trim().slice(0, 120) : "") || tituloDoArquivo(regra.nome);
    const lista = [...(await lerDocumentosAsp(supabase)), { id: randomUUID(), nome: titulo, paginas: nomes, criado_em: new Date().toISOString() }];
    const erro = await gravarLista(lista, a.profile!.id);
    if (erro) { await removerArquivos(nomes.map((n) => `${PASTA_DOCUMENTOS}/${n}`)); return NextResponse.json({ erro }, { status: 500 }); }
    return NextResponse.json({
      ok: true, documentos: resumo(lista),
      aviso: conv.cortado ? `O PDF tem mais de ${MAX_PAGINAS_DOCUMENTO} páginas: entraram só as ${MAX_PAGINAS_DOCUMENTO} primeiras.` : null,
    });
  }
  return NextResponse.json({ erro: "Ação desconhecida." }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const a = await acesso();
  if (a.negado) return a.negado;
  const id = req.nextUrl.searchParams.get("id");
  if (!idDeDocumento(id)) return NextResponse.json({ erro: "Documento inválido." }, { status: 400 });
  const lista = await lerDocumentosAsp(getSupabaseRouteClient());
  const alvo = lista.find((x) => x.id === id);
  if (!alvo) return NextResponse.json({ erro: "Documento não encontrado." }, { status: 404 });
  const nova = lista.filter((x) => x.id !== id);
  const erro = await gravarLista(nova, a.profile!.id);
  if (erro) return NextResponse.json({ erro }, { status: 500 });
  await removerArquivos(alvo.paginas.map((n) => `${PASTA_DOCUMENTOS}/${n}`));
  return NextResponse.json({ ok: true, documentos: resumo(nova) });
}
