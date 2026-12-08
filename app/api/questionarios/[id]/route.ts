import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { podeUsarCrm } from "@/lib/validacao";
import { MSG_MIGRACAO_QUESTIONARIOS } from "@/lib/questionarios/api";
import { listarAnexos } from "@/lib/questionarios/anexos";
import { cartaoCadastro, respostasQueValem } from "@/lib/orgaos/pre-cadastro-api";
import { removerArquivos } from "@/lib/processos/arquivos";
import { caminhoInterno, diferencas, normalizarRespostas, QUESTIONARIOS, valorNoCaminho, type Respostas, type TipoQuestionario } from "@/lib/questionarios/definicoes";

export const runtime = "nodejs";

const SEM_ACESSO = { erro: "Os questionários são do Comercial, da Gerência e da Administração." };

async function exigirAcesso() {
  const profile = await getProfileAtual();
  if (!profile) return { resp: NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 }) };
  if (!podeUsarCrm(profile.perfil)) return { resp: NextResponse.json(SEM_ACESSO, { status: 403 }) };
  return { profile };
}

/** Questionário completo: respostas do cliente, revisão, correções. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const supabase = getSupabaseRouteClient();
  const { data: q, error } = await supabase.from("gp_questionarios")
    .select("*, orgao:gp_orgaos(*), autor:gp_profiles!gp_questionarios_criado_por_fkey(nome_completo), revisor:gp_profiles!gp_questionarios_revisado_por_fkey(nome_completo)")
    .eq("id", params.id).maybeSingle();
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO_QUESTIONARIOS }, { status: 409 });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!q) return NextResponse.json({ erro: "Questionário não encontrado." }, { status: 404 });
  const { data: corr } = await supabase.from("gp_questionario_correcoes")
    .select("id, campo, valor_cliente, valor_revisado, motivo, corrigido_em, autor:gp_profiles!gp_questionario_correcoes_corrigido_por_fkey(nome_completo)")
    .eq("questionario_id", params.id).order("corrigido_em", { ascending: false });
  return NextResponse.json({
    ok: true,
    questionario: {
      id: q.id, token: q.token, tipo: q.tipo, situacao: q.situacao, respostas: q.respostas || {}, revisao: q.revisao,
      cliente: q.orgao?.razao_social || null, orgao_id: q.orgao_id, processo_id: q.processo_id,
      criado_em: q.criado_em, criado_por: q.autor?.nome_completo || null, respondido_em: q.respondido_em,
      revisao_iniciada_em: q.revisao_iniciada_em, revisado_em: q.revisado_em, revisado_por: q.revisor?.nome_completo || null,
    },
    anexos: await listarAnexos(q.id).catch(() => []),
    // Cliente em pré-cadastro: o que o questionário pode completar no cadastro.
    cadastro: q.situacao === "enviado" ? null : await cartaoCadastro(q.orgao, respostasQueValem(q)).catch(() => null),
    correcoes: (corr || []).map((c: any) => ({
      id: c.id, campo: c.campo, valor_cliente: c.valor_cliente, valor_revisado: c.valor_revisado, motivo: c.motivo,
      em: c.corrigido_em, por: c.autor?.nome_completo || null,
    })),
  });
}

/** Revisão. Body: { acao }:
 *  · "iniciar"  respondido (ou enviado, para preencher internamente) → em_revisao; a revisão começa igual às respostas do cliente.
 *  · "corrigir" { revisao, motivo } em_revisao: grava as respostas revisadas e uma correção por campo alterado (com o valor do cliente).
 *  · "liberar"  em_revisao → revisado (as respostas revisadas passam a valer para a proposta).
 *  · "reabrir"  revisado → em_revisao. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const profile = a.profile!;
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const supabase = getSupabaseRouteClient();
  const { data: q, error: eq } = await supabase.from("gp_questionarios").select("*").eq("id", params.id).maybeSingle();
  if (eq && faltaMigracaoCrm(eq)) return NextResponse.json({ erro: MSG_MIGRACAO_QUESTIONARIOS }, { status: 409 });
  if (eq) return NextResponse.json({ erro: eq.message }, { status: 500 });
  if (!q) return NextResponse.json({ erro: "Questionário não encontrado." }, { status: 404 });
  const def = QUESTIONARIOS[q.tipo as TipoQuestionario];
  const agora = new Date().toISOString();
  // Só grava se ninguém mudou o questionário desde a leitura (cliente salvando
  // ou outra pessoa revisando ao mesmo tempo).
  const atualizar = async (mud: Record<string, unknown>) => {
    const { data, error } = await supabase.from("gp_questionarios").update({ ...mud, atualizado_em: agora })
      .eq("id", q.id).eq("situacao", q.situacao).eq("atualizado_em", q.atualizado_em).select("id");
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    if (!data?.length) return NextResponse.json({ erro: "O questionário mudou enquanto você trabalhava (o cliente salvou ou outra pessoa revisou). Recarregue a página." }, { status: 409 });
    return null;
  };

  switch (corpo.acao) {
    case "iniciar": {
      if (q.situacao !== "respondido" && q.situacao !== "enviado") return NextResponse.json({ erro: "A revisão já foi iniciada." }, { status: 409 });
      const e = await atualizar({ situacao: "em_revisao", revisao: q.revisao ?? normalizarRespostas(def, q.respostas), revisao_iniciada_em: agora });
      return e ?? NextResponse.json({ ok: true });
    }
    case "corrigir": {
      if (q.situacao !== "em_revisao") return NextResponse.json({ erro: "Inicie (ou reabra) a revisão para corrigir." }, { status: 409 });
      let motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim() : "";
      if (motivo.length > 1000) return NextResponse.json({ erro: "Motivo muito longo (máximo 1.000 caracteres)." }, { status: 400 });
      const nova = normalizarRespostas(def, corpo.revisao);
      const atual = (q.revisao || normalizarRespostas(def, q.respostas)) as Respostas;
      const mud = diferencas(def, atual, nova);
      if (!mud.length) return NextResponse.json({ erro: "Nenhuma resposta foi alterada." }, { status: 400 });
      // Perguntas internas são respondidas pelo Comercial: o motivo é opcional.
      if (!motivo && mud.every((m) => caminhoInterno(def, m.caminho))) motivo = "Respondido pelo Comercial (pergunta interna).";
      if (!motivo) return NextResponse.json({ erro: "Informe o motivo das correções." }, { status: 400 });
      const linhas = mud.map((m) => ({
        questionario_id: q.id, campo: m.caminho, valor_cliente: valorNoCaminho(q.respostas as Respostas, m.caminho) ?? null,
        valor_revisado: m.depois ?? null, motivo, corrigido_por: profile.id,
      }));
      const e = await atualizar({ revisao: nova });
      if (e) return e;
      const { error: ec } = await supabase.from("gp_questionario_correcoes").insert(linhas);
      if (ec) return NextResponse.json({ erro: ec.message }, { status: 500 });
      return NextResponse.json({ ok: true, correcoes: linhas.length });
    }
    case "liberar": {
      if (q.situacao !== "em_revisao") return NextResponse.json({ erro: "Só é possível liberar um questionário em revisão." }, { status: 409 });
      const e = await atualizar({ situacao: "revisado", revisado_em: agora, revisado_por: profile.id });
      return e ?? NextResponse.json({ ok: true });
    }
    case "reabrir": {
      if (q.situacao !== "revisado") return NextResponse.json({ erro: "Só é possível reabrir um questionário revisado." }, { status: 409 });
      const e = await atualizar({ situacao: "em_revisao", revisado_em: null, revisado_por: null });
      return e ?? NextResponse.json({ ok: true });
    }
    default:
      return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  }
}

/** Exclui um questionário que o cliente ainda não respondeu. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const a = await exigirAcesso();
  if (a.resp) return a.resp;
  const supabase = getSupabaseRouteClient();
  // Os caminhos antes de excluir (o cascade apaga os registros dos anexos).
  const { data: anexos } = await supabase.from("gp_questionario_anexos").select("caminho").eq("questionario_id", params.id);
  const { data, error } = await supabase.from("gp_questionarios").delete().eq("id", params.id).eq("situacao", "enviado").select("id");
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ erro: "Só dá para excluir um questionário ainda não respondido (e criado por você, ou sendo administrador)." }, { status: 409 });
  await removerArquivos(((anexos || []) as any[]).map((a) => a.caminho));
  return NextResponse.json({ ok: true });
}
