import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { baixarArquivo, removerArquivos, respostaArquivo, uploadArquivo } from "@/lib/processos/arquivos";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { ehSituacaoProposta, hojeBrasil, podeUsarCrm, validarArquivoProposta, validarProposta } from "@/lib/validacao";
import { propostaAcompanhaVersao } from "@/lib/propostas/sincronizar";

export const runtime = "nodejs";

const SEM_ACESSO = { erro: "O Follow-up é do Comercial, da Gerência e da Administração." };
const MSG_MIGRACAO =
  "As versões da proposta precisam da migração 20261118100000_asp_crm_propostas_projeto no Supabase. Peça ao administrador para rodá-la.";
const MSG_MIGRACAO_SITUACAO =
  "A validade e a situação da proposta precisam da migração 20261121100000_asp_crm_proposta_validade_situacao no Supabase. Peça ao administrador para rodá-la.";
const MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const extensao = (nome: string) => (nome.split(".").pop() || "").toLowerCase();

/** Versões da proposta (mais nova primeiro). Com ?arquivo=<id da versão>,
 *  baixa o arquivo anexado àquela versão. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const supabase = getSupabaseRouteClient();

  const idArquivo = req.nextUrl.searchParams.get("arquivo");
  if (idArquivo) {
    const { data } = await supabase.from("gp_processo_propostas").select("arquivo, arquivo_nome, versao")
      .eq("id", idArquivo).eq("processo_id", params.id).maybeSingle();
    if (!data?.arquivo) return NextResponse.json({ erro: "Arquivo não encontrado." }, { status: 404 });
    const nome = data.arquivo_nome || `Proposta-v${data.versao}.${extensao(data.arquivo)}`;
    return respostaArquivo(await baixarArquivo(data.arquivo), nome, MIME[extensao(data.arquivo)] || "application/octet-stream");
  }

  const { data, error } = await supabase.from("gp_processo_propostas")
    // "*": validade/situação sem quebrar antes da migração 20261121100000.
    .select("*, autor:gp_profiles!gp_processo_propostas_criado_por_fkey(nome_completo)")
    .eq("processo_id", params.id).order("versao", { ascending: false });
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ ok: true, propostas: [], aviso: MSG_MIGRACAO });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  const linhas = data || [];
  return NextResponse.json({
    ok: true,
    // Sem a migração 20261121100000 a tela esconde validade e situação.
    comSituacao: linhas.length === 0 || linhas.some((p: any) => p.situacao !== undefined),
    propostas: linhas.map((p: any) => ({
      id: p.id, versao: p.versao, data: p.data, valor: p.valor == null ? null : Number(p.valor), observacao: p.observacao,
      validade: p.validade || null, situacao: p.situacao || "enviada", situacao_em: p.situacao_em || null,
      arquivo_nome: p.arquivo ? (p.arquivo_nome || `Proposta-v${p.versao}`) : null, criado_em: p.criado_em,
      autor: p.autor?.nome_completo || null, minha: p.criado_por === profile.id,
    })),
  });
}

/** Registra uma nova versão (formulário: data, valor, observacao, arquivo
 *  opcional). O número da versão é o seguinte ao último; com valor, ele passa
 *  a ser o valor da oportunidade. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });

  const form = await req.formData();
  const arquivo = form.get("arquivo");
  const temArquivo = arquivo instanceof Blob && arquivo.size > 0 && !!(arquivo as File).name;
  const v = validarProposta({
    data: String(form.get("data") || ""), validade: String(form.get("validade") || ""), valor: String(form.get("valor") || ""),
    observacao: String(form.get("observacao") || ""), temArquivo,
  }, hojeBrasil());
  if ("erro" in v) return NextResponse.json({ erro: v.erro }, { status: 400 });
  if (temArquivo) {
    const erroArq = validarArquivoProposta((arquivo as File).name, arquivo.size);
    if (erroArq) return NextResponse.json({ erro: erroArq }, { status: 400 });
  }

  const supabase = getSupabaseRouteClient();
  const { data: processo } = await supabase.from("gp_processos").select("id").eq("id", params.id).maybeSingle();
  if (!processo) return NextResponse.json({ erro: "Oportunidade não encontrada." }, { status: 404 });

  // Número da versão: o seguinte ao maior. A chave única resolve a corrida
  // (duas versões ao mesmo tempo): tenta de novo com o próximo número.
  let criada: { id: string; versao: number } | null = null;
  for (let tentativa = 0; tentativa < 3 && !criada; tentativa++) {
    const { data: ultima, error: eUlt } = await supabase.from("gp_processo_propostas").select("versao")
      .eq("processo_id", params.id).order("versao", { ascending: false }).limit(1).maybeSingle();
    if (eUlt && faltaMigracaoCrm(eUlt)) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
    const versao = (ultima?.versao || 0) + 1;
    const linha: Record<string, unknown> = { processo_id: params.id, versao, data: v.data, valor: v.valor, observacao: v.observacao, criado_por: profile.id };
    if (v.validade) linha.validade = v.validade;
    const { data, error } = await supabase.from("gp_processo_propostas").insert(linha).select("id, versao").single();
    if (error && (error as any).code === "23505") continue;
    if (error && v.validade && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO_SITUACAO }, { status: 409 });
    if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    criada = data;
  }
  if (!criada) return NextResponse.json({ erro: "Outra versão foi registrada ao mesmo tempo. Tente de novo." }, { status: 409 });

  if (temArquivo) {
    const nome = (arquivo as File).name;
    const ext = extensao(nome);
    const caminho = `${params.id}/propostas/v${criada.versao}-${Date.now()}.${ext}`;
    try {
      await uploadArquivo(caminho, Buffer.from(await arquivo.arrayBuffer()), MIME[ext] || "application/octet-stream");
    } catch (e: any) {
      await supabase.from("gp_processo_propostas").delete().eq("id", criada.id);
      return NextResponse.json({ erro: e?.message || "Falha ao salvar o arquivo." }, { status: 500 });
    }
    const { data: ligado } = await supabase.from("gp_processo_propostas")
      .update({ arquivo: caminho, arquivo_nome: nome.slice(0, 200) }).eq("id", criada.id).select("id");
    if (!ligado?.length) {
      // Sem a policy de UPDATE (migração 20261121100000) o anexo ficaria solto.
      await removerArquivos([caminho]);
      await supabase.from("gp_processo_propostas").delete().eq("id", criada.id);
      return NextResponse.json({ erro: MSG_MIGRACAO_SITUACAO }, { status: 409 });
    }
  }

  const mudanca: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (v.valor !== null) mudanca.valor = v.valor;
  await supabase.from("gp_processos").update(mudanca).eq("id", params.id);
  return NextResponse.json({ ok: true, id: criada.id, versao: criada.versao });
}

/** Muda a situação de uma versão. Body: { proposta, situacao: enviada | aceita | recusada }.
 *  Só uma versão fica aceita: aceitar uma devolve a anterior aceita para
 *  "enviada". Aceita com valor passa a ser o valor da oportunidade. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof corpo.proposta === "string" ? corpo.proposta : "";
  if (!id) return NextResponse.json({ erro: "Versão não informada." }, { status: 400 });
  if (!ehSituacaoProposta(corpo.situacao)) return NextResponse.json({ erro: "Situação inválida." }, { status: 400 });
  const situacao = corpo.situacao;

  const supabase = getSupabaseRouteClient();
  const { data: versao, error: eBusca } = await supabase.from("gp_processo_propostas").select("*")
    .eq("id", id).eq("processo_id", params.id).maybeSingle();
  if (eBusca) return NextResponse.json({ erro: eBusca.message }, { status: 500 });
  if (!versao) return NextResponse.json({ erro: "Versão não encontrada." }, { status: 404 });
  if (versao.situacao === undefined) return NextResponse.json({ erro: MSG_MIGRACAO_SITUACAO }, { status: 409 });
  if (versao.situacao === situacao) return NextResponse.json({ ok: true });

  // Só uma versão aceita: a anterior volta para "enviada". Guardada para
  // voltar a ser aceita se a troca falhar (a oportunidade não fica sem nenhuma).
  let anteriores: { id: string; situacao_em: string | null; situacao_por: string | null }[] = [];
  if (situacao === "aceita") {
    const { data: ant, error } = await supabase.from("gp_processo_propostas").update({ situacao: "enviada", situacao_em: null, situacao_por: null })
      .eq("processo_id", params.id).eq("situacao", "aceita").neq("id", id).select("id, situacao_em, situacao_por");
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    anteriores = (ant || []) as any[];
  }
  const restaurar = async () => {
    for (const x of anteriores) {
      await supabase.from("gp_processo_propostas").update({ situacao: "aceita", situacao_em: x.situacao_em, situacao_por: x.situacao_por }).eq("id", x.id);
    }
  };
  const enviada = situacao === "enviada";
  const dia = hojeBrasil();
  const { data: feito, error } = await supabase.from("gp_processo_propostas")
    .update({ situacao, situacao_em: enviada ? null : dia, situacao_por: enviada ? null : profile.id })
    .eq("id", id).select("id");
  if (error || !feito?.length) {
    await restaurar();
    if (error && (error as any).code === "23505") return NextResponse.json({ erro: "Outra versão foi aceita ao mesmo tempo. Atualize a tela." }, { status: 409 });
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    return NextResponse.json({ erro: MSG_MIGRACAO_SITUACAO }, { status: 409 });
  }

  if (situacao === "aceita" && versao.valor != null) {
    await supabase.from("gp_processos").update({ valor: versao.valor, updated_at: new Date().toISOString() }).eq("id", params.id);
  }
  // A proposta calculada ligada acompanha (e a que deixou de ser aceita volta para enviada).
  const origem = { aceita: "Versão marcada como aceita no Follow-up", recusada: "Versão marcada como recusada no Follow-up", enviada: "Resposta desfeita no Follow-up" }[situacao as "aceita" | "recusada" | "enviada"];
  const avisos = [
    await propostaAcompanhaVersao({ versaoId: id, situacao: situacao as "aceita" | "recusada" | "enviada", dia, autorId: profile.id, origem }),
    ...(await Promise.all(anteriores.map((x) => propostaAcompanhaVersao({ versaoId: x.id, situacao: "enviada", dia, autorId: profile.id, origem: "Outra versão foi aceita no Follow-up" })))),
  ].filter(Boolean);
  return NextResponse.json({ ok: true, ...(avisos.length ? { aviso: avisos.join(" ") } : {}) });
}

/** Apaga uma versão (?proposta=<id>): o autor ou um administrador. Se era a
 *  mais nova, o valor da oportunidade volta ao da versão anterior com valor. */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json(SEM_ACESSO, { status: 403 });
  const id = req.nextUrl.searchParams.get("proposta");
  if (!id) return NextResponse.json({ erro: "Versão não informada." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  // Versão registrada pelo envio de uma proposta calculada: o PDF é o
  // documento enviado ao cliente (guardado na proposta) — não se apaga aqui.
  const { data: ligada } = await supabase.from("gp_propostas").select("titulo, numero_revisao").eq("processo_versao_id", id).limit(1).maybeSingle();
  if (ligada) {
    const rev = Number((ligada as any).numero_revisao) > 1 ? ` (Rev. ${(ligada as any).numero_revisao})` : "";
    return NextResponse.json({
      erro: `Esta versão veio do envio da proposta “${(ligada as any).titulo}${rev}” e guarda o documento enviado ao cliente. `
        + "Para corrigir, abra a proposta (Desfazer a resposta, Nova revisão ou Cancelar).",
    }, { status: 409 });
  }
  const { data: maisNova } = await supabase.from("gp_processo_propostas").select("id")
    .eq("processo_id", params.id).order("versao", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("gp_processo_propostas").delete()
    .eq("id", id).eq("processo_id", params.id).select("arquivo, valor");
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ erro: "Versão não encontrada ou de outra pessoa." }, { status: 404 });
  await removerArquivos(data.map((x: any) => x.arquivo).filter(Boolean));

  if (maisNova?.id === id) {
    const { data: anterior } = await supabase.from("gp_processo_propostas").select("valor")
      .eq("processo_id", params.id).not("valor", "is", null).order("versao", { ascending: false }).limit(1).maybeSingle();
    if (anterior) {
      await supabase.from("gp_processos").update({ valor: anterior.valor, updated_at: new Date().toISOString() }).eq("id", params.id);
    } else if ((data[0] as any).valor != null) {
      // Sem versão anterior com valor: tira o valor só se ainda é o da apagada
      // (um valor digitado na ficha depois fica).
      await supabase.from("gp_processos").update({ valor: null, updated_at: new Date().toISOString() })
        .eq("id", params.id).eq("valor", (data[0] as any).valor);
    }
  }
  return NextResponse.json({ ok: true });
}
