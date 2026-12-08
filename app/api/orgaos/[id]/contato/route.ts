import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { podeUsarCrm } from "@/lib/validacao/crm";
import { hojeBrasil } from "@/lib/validacao/formatos";
import { validarFrequenciaContato } from "@/lib/asp/relatorio-comercial";

export const runtime = "nodejs";

/** Contato de relacionamento com o cliente (relatório diário do Comercial).
 *  POST { contatoACadaDias } define a frequência (null tira);
 *  POST { registrar: true } marca o contato de hoje. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "Só o Comercial, a Gerência e o Administrador registram contatos." }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const admin = getSupabaseAdmin();
  const { data: atual, error: e1 } = await admin.from("gp_orgaos").select("*").eq("id", params.id).maybeSingle();
  if (e1) return NextResponse.json({ erro: e1.message }, { status: 500 });
  if (!atual || (atual as any).excluido_em) return NextResponse.json({ erro: "Cliente não encontrado — pode ter sido excluído. Recarregue." }, { status: 404 });
  if (!("contato_a_cada_dias" in atual)) {
    return NextResponse.json({ erro: "Falta rodar a migração do relatório diário do Comercial (20261220100000)." }, { status: 409 });
  }

  const mudar: Record<string, unknown> = {};
  if (body?.registrar === true) mudar.ultimo_contato_em = hojeBrasil();
  if ("contatoACadaDias" in (body || {})) {
    const v = validarFrequenciaContato(body.contatoACadaDias);
    if ("erro" in v) return NextResponse.json({ erro: v.erro }, { status: 400 });
    mudar.contato_a_cada_dias = v.valor;
  }
  if (!Object.keys(mudar).length) return NextResponse.json({ erro: "Nada para salvar." }, { status: 400 });

  // Não mexe em updated_at: não é edição do cadastro (não derruba quem está editando).
  const { data, error } = await admin.from("gp_orgaos").update(mudar).eq("id", params.id)
    .select("id, contato_a_cada_dias, ultimo_contato_em").maybeSingle();
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, orgao: data });
}
