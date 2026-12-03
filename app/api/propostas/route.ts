import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { podeUsarCrm } from "@/lib/validacao";
import { colunasDoResultado, lerParametros, lerQuestionariosRevisados, MSG_MIGRACAO_PROPOSTAS, recalcular } from "@/lib/propostas/api";

export const runtime = "nodejs";

const SEM_ACESSO = { erro: "As propostas são do Comercial, da Gerência e da Administração." };

/** Lista (mais recentes primeiro). ?orgao= filtra por cliente. */
export async function GET(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const supabase = getSupabaseRouteClient();
  const COLS = "id, titulo, situacao, local, orgao_id, preco_total, margem_total_pct, prazo_dias, estimada, criado_em, atualizado_em, orgao:gp_orgaos(razao_social), autor:gp_profiles!gp_propostas_criado_por_fkey(nome_completo)";
  const orgao = req.nextUrl.searchParams.get("orgao");
  const ler = (cols: string) => {
    let q = supabase.from("gp_propostas").select(cols).order("atualizado_em", { ascending: false }).limit(300);
    if (orgao) q = q.eq("orgao_id", orgao);
    return q;
  };
  // numero_revisao só existe com a migração 20261211100000: sem ela, lê sem a coluna.
  let { data, error } = await ler(`${COLS}, numero_revisao`);
  if (error && /numero_revisao/.test(error.message)) ({ data, error } = await ler(COLS));
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ ok: true, propostas: [], aviso: MSG_MIGRACAO_PROPOSTAS });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({
    ok: true,
    propostas: ((data || []) as any[]).map((x: any) => ({
      id: x.id, titulo: x.titulo, situacao: x.situacao, local: x.local, orgao_id: x.orgao_id, cliente: x.orgao?.razao_social || null,
      preco_total: x.preco_total == null ? null : Number(x.preco_total), margem_total_pct: x.margem_total_pct == null ? null : Number(x.margem_total_pct),
      prazo_dias: x.prazo_dias == null ? null : Number(x.prazo_dias), estimada: !!x.estimada,
      criado_em: x.criado_em, atualizado_em: x.atualizado_em, criado_por: x.autor?.nome_completo || null, numero_revisao: x.numero_revisao ?? 1,
    })),
  });
}

/** Cria a proposta a partir de questionários revisados do mesmo cliente.
 *  Body: { orgaoId, questionarioIds: string[], titulo?, processoId? }. */
export async function POST(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const orgaoId = typeof corpo.orgaoId === "string" ? corpo.orgaoId : "";
  if (!orgaoId) return NextResponse.json({ erro: "Escolha o cliente." }, { status: 400 });
  const ids = Array.from(new Set((Array.isArray(corpo.questionarioIds) ? corpo.questionarioIds : []).filter((x): x is string => typeof x === "string" && !!x)));
  if (!ids.length) return NextResponse.json({ erro: "Escolha ao menos um questionário revisado." }, { status: 400 });
  if (ids.length > 10) return NextResponse.json({ erro: "Até 10 questionários por proposta." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const { data: orgao } = await supabase.from("gp_orgaos").select("id, razao_social").eq("id", orgaoId).maybeSingle();
  if (!orgao) return NextResponse.json({ erro: "Cliente não encontrado." }, { status: 404 });
  const qs = await lerQuestionariosRevisados(supabase, ids, orgaoId);
  if ("erro" in qs) return NextResponse.json({ erro: qs.erro }, { status: qs.status });
  const par = await lerParametros(supabase);
  if ("erro" in par) return NextResponse.json({ erro: par.migracao ? "A tabela de preços precisa da migração 20261204100000_asp_precificacao_parametros." : par.erro }, { status: par.migracao ? 409 : 500 });

  const margem = par.parametros.pct_margem_sugerida ?? par.parametros.pct_margem_minima ?? 25;
  const tituloDado = typeof corpo.titulo === "string" ? corpo.titulo.trim().slice(0, 200) : "";
  const titulo = tituloDado || `${orgao.razao_social}${qs.local ? ` — ${qs.local}` : ""}`.slice(0, 200);
  const base = { parametros: par.parametros, questionarios: qs.questionarios, distancia_km: null, margem_pct: margem, ajustes: {} };
  const r = recalcular(base);
  const { data, error } = await supabase.from("gp_propostas").insert({
    orgao_id: orgaoId, processo_id: typeof corpo.processoId === "string" && corpo.processoId ? corpo.processoId : null,
    titulo, local: qs.local, ...base, ...colunasDoResultado(r), criado_por: profile.id, atualizado_por: profile.id,
  }).select("id").single();
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO_PROPOSTAS }, { status: 409 });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
