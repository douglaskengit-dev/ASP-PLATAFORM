import { randomUUID } from "crypto";
import { readdir } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { podeUsarCrm } from "@/lib/validacao";
import { BLOCOS_PADRAO } from "@/lib/propostas/envio/blocos-padrao";
import { PASTA_FOTOS, RE_IMAGEM, normalizarBloco, normalizarConfig, podeEditarBiblioteca, type FotoTela } from "@/lib/propostas/envio/biblioteca";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { BUCKET } from "@/lib/processos/arquivos";
import { lerImagem } from "@/lib/propostas/envio/arquivos";
import { DIRETOR_PADRAO, lerBlocos } from "@/lib/propostas/envio/servidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MSG_MIGRACAO = "A biblioteca de textos precisa das migrações 20261217100000_asp_proposta_documento e 20261218100000_asp_proposta_blocos_id_texto no Supabase. Peça ao administrador para rodá-las.";
const SEM_ACESSO = { erro: "Sem acesso à biblioteca de textos da proposta." };
const SO_GERENCIA = { erro: "Só Gerência e Admin editam a biblioteca de textos." };

/** Erro do banco → mensagem (falta de migração vira o aviso de migração). */
function msgErro(e: { message?: string; code?: string } | null, padrao: string) {
  const m = e?.message || "";
  if (e?.code === "42P01" || e?.code === "22P02" || /does not exist|invalid input syntax for type uuid/i.test(m)) return MSG_MIGRACAO;
  return `${padrao}: ${m || "erro desconhecido"}`;
}

async function acesso(editar: boolean) {
  const profile = await getProfileAtual();
  if (!profile) return { resp: NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 }) };
  if (!podeUsarCrm(profile.perfil)) return { resp: NextResponse.json(SEM_ACESSO, { status: 403 }) };
  if (editar && !podeEditarBiblioteca(profile.perfil)) return { resp: NextResponse.json(SO_GERENCIA, { status: 403 }) };
  return { profile, supabase: getSupabaseRouteClient() };
}

/** Na primeira edição, copia os textos padrão para o banco (mesmos ids). */
async function materializar(supabase: ReturnType<typeof getSupabaseRouteClient>, por: string) {
  const { count, error } = await supabase.from("gp_proposta_blocos").select("id", { count: "exact", head: true });
  if (error) return error;
  if (count) return null;
  const { error: e2 } = await supabase.from("gp_proposta_blocos").insert(
    BLOCOS_PADRAO.map((b) => ({ id: b.id, secao: b.secao, modulos: b.modulos, titulo: b.titulo ?? null, conteudo: b.conteudo, ordem: b.ordem, ativo: b.ativo, atualizado_por: por })),
  );
  return e2;
}

/** Fotos para escolher: as enviadas (mais novas primeiro) e as do modelo. */
async function listarFotos(): Promise<FotoTela[]> {
  const enviadas: FotoTela[] = [];
  try {
    const { data } = await getSupabaseAdmin().storage.from(BUCKET).list(PASTA_FOTOS, { limit: 500, sortBy: { column: "created_at", order: "desc" } });
    for (const o of data || []) {
      const src = `foto:${o.name}`;
      if (RE_IMAGEM.test(src)) enviadas.push({ src, nome: `Enviada em ${dataCurta(o.created_at)}`, enviada: true });
    }
  } catch { /* sem storage: só as do modelo */ }
  let modelo: FotoTela[] = [];
  try {
    modelo = (await readdir(path.join(process.cwd(), "lib/propostas/modelo/imagens")))
      .filter((f) => /^[a-z0-9][a-z0-9-]*\.(jpg|png)$/.test(f) && !/^(logo|selo)-/.test(f)).sort()
      .map((f) => ({ src: `modelo:${f}`, nome: f.replace(/\.(jpg|png)$/, ""), enviada: false }));
  } catch { /* sem a pasta */ }
  return [...enviadas, ...modelo];
}
const dataCurta = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "?");

/** GET: blocos (do banco ou padrão), configuração e fotos disponíveis.
 *  GET ?src=<modelo:… | foto:…>: a foto, para a miniatura na tela. */
export async function GET(req: NextRequest) {
  const a = await acesso(false);
  if (a.resp) return a.resp;
  const src = req.nextUrl.searchParams.get("src");
  if (src !== null) {
    const img = RE_IMAGEM.test(src) ? await lerImagem(src) : null;
    if (!img) return NextResponse.json({ erro: "Foto não encontrada." }, { status: 404 });
    return new NextResponse(new Uint8Array(img.dados), { headers: { "Content-Type": img.formato === "png" ? "image/png" : "image/jpeg", "Cache-Control": "private, max-age=86400" } });
  }
  const { supabase, profile } = a;
  const { data: cfgRows, error } = await supabase.from("gp_propostas_config").select("chave, valor");
  const cfg = new Map(((cfgRows || []) as { chave: string; valor: any }[]).map((c) => [c.chave, c.valor]));
  const { blocos, padrao } = await lerBlocos(supabase);
  return NextResponse.json({
    migracao: error ? MSG_MIGRACAO : null,
    podeEditar: podeEditarBiblioteca(profile.perfil),
    padrao,
    blocos,
    config: {
      sigla: typeof cfg.get("sigla") === "string" ? cfg.get("sigla") : "MG",
      diretor: { ...DIRETOR_PADRAO, ...(cfg.get("diretor") || {}) },
      numeroInicial: cfg.get("numero_inicial") || {},
    },
    imagens: await listarFotos(),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

/** PUT { bloco }: cria ou altera um bloco (copia os padrões na primeira vez). */
export async function PUT(req: NextRequest) {
  const a = await acesso(true);
  if (a.resp) return a.resp;
  const { supabase, profile } = a;
  const body = await req.json().catch(() => ({}));
  const r = normalizarBloco(body?.bloco);
  if ("erro" in r) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const eMat = await materializar(supabase, profile.id);
  if (eMat) return NextResponse.json({ erro: msgErro(eMat, "Falha ao copiar os textos padrão") }, { status: 500 });
  const id = r.bloco.id || `b:${randomUUID()}`;
  const { data, error } = await supabase.from("gp_proposta_blocos")
    .upsert({ ...r.bloco, id, atualizado_por: profile.id, atualizado_em: new Date().toISOString() })
    .select("id, secao, modulos, titulo, conteudo, ordem, ativo").single();
  if (error) return NextResponse.json({ erro: msgErro(error, "Falha ao salvar o texto") }, { status: 500 });
  return NextResponse.json({ ok: true, bloco: data });
}

/** DELETE ?id=: apaga um bloco. */
export async function DELETE(req: NextRequest) {
  const a = await acesso(true);
  if (a.resp) return a.resp;
  const { supabase, profile } = a;
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[A-Za-z0-9:-]{1,80}$/.test(id)) return NextResponse.json({ erro: "Texto inválido." }, { status: 400 });
  const eMat = await materializar(supabase, profile.id);
  if (eMat) return NextResponse.json({ erro: msgErro(eMat, "Falha ao copiar os textos padrão") }, { status: 500 });
  const { count } = await supabase.from("gp_proposta_blocos").select("id", { count: "exact", head: true });
  if ((count || 0) <= 1) return NextResponse.json({ erro: "Não dá para apagar o último texto da biblioteca. Use \"Restaurar textos padrão\" para recomeçar." }, { status: 400 });
  const { error } = await supabase.from("gp_proposta_blocos").delete().eq("id", id);
  if (error) return NextResponse.json({ erro: msgErro(error, "Falha ao apagar o texto") }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** POST { acao: "config", config } grava sigla, diretor e número inicial;
 *  POST { acao: "restaurar" } apaga os textos editados (volta aos padrão). */
export async function POST(req: NextRequest) {
  const a = await acesso(true);
  if (a.resp) return a.resp;
  const { supabase, profile } = a;
  const body = await req.json().catch(() => ({}));
  if (body?.acao === "restaurar") {
    const { error } = await supabase.from("gp_proposta_blocos").delete().not("id", "is", null);
    if (error) return NextResponse.json({ erro: msgErro(error, "Falha ao restaurar") }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  if (body?.acao === "config") {
    const r = normalizarConfig(body.config);
    if ("erro" in r) return NextResponse.json({ erro: r.erro }, { status: 400 });
    const agora = new Date().toISOString();
    const { error } = await supabase.from("gp_propostas_config").upsert([
      { chave: "sigla", valor: r.config.sigla, atualizado_por: profile.id, atualizado_em: agora },
      { chave: "diretor", valor: r.config.diretor, atualizado_por: profile.id, atualizado_em: agora },
      { chave: "numero_inicial", valor: r.config.numeroInicial, atualizado_por: profile.id, atualizado_em: agora },
    ]);
    if (error) return NextResponse.json({ erro: msgErro(error, "Falha ao salvar a configuração") }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
}
