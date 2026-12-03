import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { podeUsarCrm } from "@/lib/validacao";
import { ehTipoQuestionario, QUESTIONARIOS } from "@/lib/questionarios/definicoes";
import { MSG_MIGRACAO_QUESTIONARIOS } from "@/lib/questionarios/api";
import { camposPreenchidos, respostasDoCadastro } from "@/lib/questionarios/preenchimento";

export const runtime = "nodejs";

const SEM_ACESSO = { erro: "Os questionários são do Comercial, da Gerência e da Administração." };

/** Lista (mais novos primeiro), com cliente e quem criou. ?orgao= filtra por cliente. */
export async function GET(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const supabase = getSupabaseRouteClient();
  let q = supabase.from("gp_questionarios")
    .select("id, token, tipo, situacao, orgao_id, processo_id, criado_em, respondido_em, revisado_em, orgao:gp_orgaos(razao_social), autor:gp_profiles!gp_questionarios_criado_por_fkey(nome_completo)")
    .order("criado_em", { ascending: false }).limit(300);
  const orgao = req.nextUrl.searchParams.get("orgao");
  if (orgao) q = q.eq("orgao_id", orgao);
  const { data, error } = await q;
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ ok: true, questionarios: [], aviso: MSG_MIGRACAO_QUESTIONARIOS });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({
    ok: true,
    questionarios: (data || []).map((x: any) => ({
      id: x.id, token: x.token, tipo: x.tipo, titulo: QUESTIONARIOS[x.tipo as keyof typeof QUESTIONARIOS]?.titulo || x.tipo,
      situacao: x.situacao, orgao_id: x.orgao_id, cliente: x.orgao?.razao_social || null, processo_id: x.processo_id,
      criado_em: x.criado_em, respondido_em: x.respondido_em, revisado_em: x.revisado_em, criado_por: x.autor?.nome_completo || null,
    })),
  });
}

/** Cria o questionário e o link. Body: { orgaoId, tipo, processoId?, contatoId? }.
 *  As respostas já começam com o cadastro do cliente (empresa, CNPJ, cidade/UF,
 *  endereço) e o contato escolhido (ou o primeiro ativo) como responsável. */
export async function POST(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const orgaoId = typeof corpo.orgaoId === "string" ? corpo.orgaoId : "";
  if (!orgaoId) return NextResponse.json({ erro: "Escolha o cliente." }, { status: 400 });
  if (!ehTipoQuestionario(corpo.tipo)) return NextResponse.json({ erro: "Escolha o tipo de questionário." }, { status: 400 });
  const processoId = typeof corpo.processoId === "string" && corpo.processoId ? corpo.processoId : null;

  const supabase = getSupabaseRouteClient();
  const { data: orgao } = await supabase.from("gp_orgaos").select("*").eq("id", orgaoId).maybeSingle();
  if (!orgao) return NextResponse.json({ erro: "Cliente não encontrado." }, { status: 404 });
  const contatoId = typeof corpo.contatoId === "string" ? corpo.contatoId : "";
  const { data: contatos } = await supabase.from("gp_orgaos_contatos").select("*").eq("orgao_id", orgaoId).order("created_at", { ascending: true });
  const lista = (contatos || []) as any[];
  const contato = contatoId === "nenhum" ? null
    : lista.find((c) => c.id === contatoId) || lista.find((c) => c.ativo !== false) || null;
  const respostas = respostasDoCadastro(QUESTIONARIOS[corpo.tipo], orgao, contato);
  // Link difícil de adivinhar: 24 bytes aleatórios (32 caracteres).
  const token = randomBytes(24).toString("base64url");
  const { data, error } = await supabase.from("gp_questionarios")
    .insert({ token, tipo: corpo.tipo, orgao_id: orgaoId, processo_id: processoId, respostas, criado_por: profile.id })
    .select("id, token").single();
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO_QUESTIONARIOS }, { status: 409 });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id, token: data.token, preenchidos: camposPreenchidos(respostas) });
}
