import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/asp/coleta-api";
import { COLUNAS_MARCA, envioCompleto, erroMarcarEnvio, type MarcaEnvio } from "@/lib/asp/relatorio-envio";
import { resolverAvisoRelatorioPronto } from "@/lib/asp/relatorio-envio-api";

export const runtime = "nodejs";

const MSG_MIGRACAO = "As marcações de envio precisam da migração 20261219100000_asp_relatorio_envio no Supabase. Peça ao administrador para rodá-la.";

/** POST { marca: "cliente" | "impressao", marcado: boolean }: marca (ou
 *  desmarca) o envio da versão assinada do relatório de execução. Vale
 *  também com a OS encerrada (como o registro de entregas). Com as duas
 *  marcadas, o aviso "relatório pronto" sai das pendências. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!ehUuid(params.id)) return NextResponse.json({ erro: "Relatório inválido." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const marca = body?.marca as MarcaEnvio;
  if (!(marca in COLUNAS_MARCA)) return NextResponse.json({ erro: "Marcação inválida." }, { status: 400 });
  const marcado = body?.marcado === true;

  const admin = getSupabaseAdmin();
  const { data: rel } = await admin.from("gp_relatorios").select("*").eq("id", params.id).maybeSingle();
  if (!rel || (rel as any).excluido_em) return NextResponse.json({ erro: "Relatório não encontrado." }, { status: 404 });
  if (!("enviado_cliente_em" in rel)) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
  const erro = erroMarcarEnvio({ perfil: profile.perfil, tipo: (rel as any).tipo, status: (rel as any).status });
  if (erro) return NextResponse.json({ erro }, { status: 403 });

  const col = COLUNAS_MARCA[marca];
  const agora = new Date().toISOString();
  const { data, error } = await admin.from("gp_relatorios")
    .update(marcado ? { [col.em]: agora, [col.por]: profile.id } : { [col.em]: null, [col.por]: null })
    .eq("id", params.id).eq("status", "assinado").select("*").maybeSingle();
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ erro: "O relatório mudou. Recarregue a página." }, { status: 409 });
  if (envioCompleto(data as any)) await resolverAvisoRelatorioPronto((data as any).inspecao_id).catch(() => {});
  return NextResponse.json({ ok: true, relatorio: data });
}
