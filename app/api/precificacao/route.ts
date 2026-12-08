import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { validarAlteracoesPrecificacao } from "@/lib/validacao";
import { podeEditarPrecificacaoUsuario, podeVerPrecificacaoUsuario } from "@/lib/asp/permissoes";

export const runtime = "nodejs";

const MSG_MIGRACAO =
  "Os parâmetros de precificação precisam da migração 20261204100000_asp_precificacao_parametros no Supabase. Peça ao administrador para rodá-la.";

/** Parâmetros (com quem alterou por último) e as últimas 60 mudanças. */
export async function GET() {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeVerPrecificacaoUsuario(profile)) return NextResponse.json({ erro: "Sem acesso à precificação. Peça ao administrador para marcar “Ver a precificação” na sua função." }, { status: 403 });
  const supabase = getSupabaseRouteClient();
  const { data, error } = await supabase.from("gp_precificacao_parametros")
    .select("*, autor:gp_profiles!gp_precificacao_parametros_atualizado_por_fkey(nome_completo)")
    .order("grupo").order("ordem");
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ ok: true, parametros: [], historico: [], aviso: MSG_MIGRACAO });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  const { data: hist } = await supabase.from("gp_precificacao_historico")
    .select("id, chave, valor_anterior, valor_novo, alterado_em, autor:gp_profiles!gp_precificacao_historico_alterado_por_fkey(nome_completo)")
    .order("alterado_em", { ascending: false }).limit(60);
  return NextResponse.json({
    ok: true,
    podeEditar: podeEditarPrecificacaoUsuario(profile),
    parametros: (data || []).map((p: any) => ({
      chave: p.chave, grupo: p.grupo, rotulo: p.rotulo, valor: Number(p.valor), unidade: p.unidade,
      referencia: p.referencia, ordem: p.ordem, confirmado: !!p.confirmado, atualizado_em: p.atualizado_em,
      atualizado_por_nome: p.autor?.nome_completo || null,
    })),
    historico: (hist || []).map((h: any) => ({
      id: h.id, chave: h.chave, anterior: h.valor_anterior == null ? null : Number(h.valor_anterior),
      novo: Number(h.valor_novo), em: h.alterado_em, por: h.autor?.nome_completo || null,
    })),
  });
}

/** Salva valores e/ou confirma parâmetros. Body: { alteracoes: [{chave, valor}], confirmar: [chave] }.
 *  Salvar um valor também o marca como confirmado. O histórico é gravado pelo gatilho do banco. */
export async function PUT(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeEditarPrecificacaoUsuario(profile)) return NextResponse.json({ erro: "Sem permissão para alterar a precificação. Peça ao administrador para marcar “Alterar a precificação” na sua função." }, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const supabase = getSupabaseRouteClient();
  const { data: atuais, error: eLer } = await supabase.from("gp_precificacao_parametros").select("chave, unidade");
  if (eLer && faltaMigracaoCrm(eLer)) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
  if (eLer) return NextResponse.json({ erro: eLer.message }, { status: 500 });
  const unidades = new Map(((atuais || []) as any[]).map((p) => [p.chave, p.unidade || ""]));

  const v = validarAlteracoesPrecificacao(corpo.alteracoes ?? [], unidades);
  if ("erro" in v) return NextResponse.json({ erro: v.erro }, { status: 400 });
  const confirmar = (Array.isArray(corpo.confirmar) ? corpo.confirmar : []).filter((c): c is string => typeof c === "string" && unidades.has(c));
  if (!v.alteracoes.length && !confirmar.length) return NextResponse.json({ erro: "Nada para salvar." }, { status: 400 });

  const agora = new Date().toISOString();
  for (const a of v.alteracoes) {
    const { data, error } = await supabase.from("gp_precificacao_parametros")
      .update({ valor: a.valor, confirmado: true, atualizado_em: agora, atualizado_por: profile.id })
      .eq("chave", a.chave).select("chave");
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    if (!data?.length) return NextResponse.json({ erro: "Sem permissão para alterar a precificação." }, { status: 403 });
  }
  const soConfirmar = confirmar.filter((c) => !v.alteracoes.some((a) => a.chave === c));
  if (soConfirmar.length) {
    const { error } = await supabase.from("gp_precificacao_parametros")
      .update({ confirmado: true, atualizado_em: agora, atualizado_por: profile.id }).in("chave", soConfirmar);
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, salvos: v.alteracoes.length, confirmados: soConfirmar.length });
}
