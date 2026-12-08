import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { enviarPushParaUsuarios } from "@/lib/push/send";
import { removerArquivos, uploadArquivo } from "@/lib/processos/arquivos";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { dataIsoValida, hojeBrasil, podeUsarCrm } from "@/lib/validacao";
import { lerLogo, nomeDoPdf, recalcular, type QuestionarioDaProposta } from "@/lib/propostas/api";
import { gerarPdfProposta } from "@/lib/propostas/documento";
import { documentoDaProposta, reservarNumero } from "@/lib/propostas/envio/servidor";
import { gerarDocxProposta } from "@/lib/propostas/envio/docx";
import { gerarPdfEnvio } from "@/lib/propostas/envio/pdf";
import { ehAcaoProposta, PEDE_MOTIVO, resultadoDaResposta, somarDias, transicao, type AcaoProposta } from "@/lib/propostas/fluxo";
import type { Parametros } from "@/lib/propostas/calculo";
import { formatarMoeda } from "@/lib/extenso";
import { mesmaVersao } from "@/lib/asp/usuario-api";
import { versaoAcompanhaCancelamento } from "@/lib/propostas/sincronizar";

export const runtime = "nodejs";
export const maxDuration = 60;

const MSG_MIGRACAO = "A aprovação e o envio da proposta precisam da migração 20261209100000_asp_propostas_aprovacao no Supabase. Peça ao administrador para rodá-la.";
const ETAPA_PROPOSTA = 3; // Follow-up: "Proposta"
const MSG_MIGRACAO_RESPOSTA = "A resposta do cliente precisa da migração 20261210100000_asp_propostas_resposta no Supabase. Peça ao administrador para rodá-la.";

/** Muda a situação da proposta. Body: { acao, motivo?, envio?: { data, processoId }, resposta?: { aceitos, data } }.
 *  resposta: ids dos itens que o cliente aceitou (mobilização e integração entram sozinhas); nenhum = recusada.
 *  processoId: id de uma oportunidade aberta do cliente, "novo" (cria uma) ou
 *  vazio (sem Follow-up). A mudança é gravada pela chave de serviço depois de
 *  conferir o perfil (fluxo em lib/propostas/fluxo.ts). */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!ehAcaoProposta(corpo.acao)) return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  const acao: AcaoProposta = corpo.acao;
  const motivo = typeof corpo.motivo === "string" ? corpo.motivo.trim().slice(0, 1000) : "";
  if (PEDE_MOTIVO.includes(acao) && !motivo) return NextResponse.json({ erro: "Informe o motivo." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const { data: p, error } = await supabase.from("gp_propostas").select("*").eq("id", params.id).maybeSingle();
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!p) return NextResponse.json({ erro: "Proposta não encontrada." }, { status: 404 });
  if (p.validade_dias === undefined) return NextResponse.json({ erro: MSG_MIGRACAO }, { status: 409 });
  // A tela manda a versão (atualizado_em) que estava vendo: se alguém salvou
  // depois (outra margem, outros ajustes), a ação não vale para o que mudou.
  if (corpo.versao !== undefined && !mesmaVersao(corpo.versao, p.atualizado_em)) {
    return NextResponse.json({ erro: "A proposta foi alterada por outra pessoa depois que você abriu. Atualize a tela e confira antes de continuar." }, { status: 409 });
  }

  const base = {
    parametros: p.parametros as Parametros, questionarios: p.questionarios as QuestionarioDaProposta[],
    distancia_km: p.distancia_km == null ? null : Number(p.distancia_km), margem_pct: Number(p.margem_pct), ajustes: p.ajustes || {},
  };
  const r = recalcular(base);
  const t = transicao(acao, { situacao: p.situacao, perfil: profile.perfil, abaixoMinimo: r.totais.abaixoMinimo });
  if ("erro" in t) return NextResponse.json({ erro: t.erro }, { status: 409 });
  // Fretes (caminhão, munck, aéreo) informados pelo Comercial em cada proposta.
  if ((acao === "pedir_aprovacao" || acao === "aprovar" || acao === "enviar") && r.fretesPendentes.length)
    return NextResponse.json({ erro: `Preencha na proposta: ${r.fretesPendentes.join(", ")} (0 se não houver).` }, { status: 400 });
  if (acao !== "cancelar" && r.itens.every((i) => i.removido || i.opcional || i.tipo !== "servico"))
    return NextResponse.json({ erro: "A proposta não tem nenhum serviço no total." }, { status: 400 });

  const admin = getSupabaseAdmin();
  const agora = new Date().toISOString();
  let para = t.para;
  const mud: Record<string, unknown> = { atualizado_por: profile.id, atualizado_em: agora };
  let valorAceito: number | null = null;
  let dataResposta = hojeBrasil();
  if (acao === "responder" || acao === "desfazer_resposta") {
    if (p.itens_aceitos === undefined) return NextResponse.json({ erro: MSG_MIGRACAO_RESPOSTA }, { status: 409 });
  }
  if (acao === "responder") {
    const resp = (corpo.resposta && typeof corpo.resposta === "object" ? corpo.resposta : {}) as Record<string, unknown>;
    const ids = Array.isArray(resp.aceitos) ? resp.aceitos.filter((x): x is string => typeof x === "string") : [];
    if (typeof resp.data === "string" && resp.data) {
      if (!dataIsoValida(resp.data) || resp.data > hojeBrasil()) return NextResponse.json({ erro: "Data da resposta inválida (não pode ser futura)." }, { status: 400 });
      if (p.enviada_em && resp.data < p.enviada_em) return NextResponse.json({ erro: "A resposta não pode ser antes do envio." }, { status: 400 });
      dataResposta = resp.data;
    }
    const res = resultadoDaResposta(r.itens, ids);
    if (res.situacao === "recusada" && !motivo) return NextResponse.json({ erro: "Informe o motivo da recusa." }, { status: 400 });
    para = res.situacao;
    valorAceito = res.situacao === "recusada" ? null : res.valor;
    Object.assign(mud, { itens_aceitos: res.aceitos, valor_aceito: valorAceito, resposta_em: dataResposta, resposta_por: profile.id, resposta_obs: motivo || null });
  }
  if (acao === "desfazer_resposta") Object.assign(mud, { itens_aceitos: null, valor_aceito: null, resposta_em: null, resposta_por: null, resposta_obs: null });
  mud.situacao = para;
  if (acao === "pedir_aprovacao") Object.assign(mud, { aprovacao_pedida_em: agora, aprovacao_pedida_por: profile.id, aprovado_em: null, aprovado_por: null });
  if (acao === "aprovar") Object.assign(mud, { aprovado_em: agora, aprovado_por: profile.id });
  if (acao === "devolver" || acao === "reabrir") Object.assign(mud, { aprovado_em: null, aprovado_por: null });

  // Envio: data e oportunidade conferidas antes de mudar a situação.
  let dataEnvio = hojeBrasil();
  let processoId: string | null = null;
  let criarProcesso = false;
  if (acao === "enviar") {
    const envio = (corpo.envio && typeof corpo.envio === "object" ? corpo.envio : {}) as Record<string, unknown>;
    if (typeof envio.data === "string" && envio.data) {
      if (!dataIsoValida(envio.data) || envio.data > hojeBrasil()) return NextResponse.json({ erro: "Data de envio inválida (não pode ser futura)." }, { status: 400 });
      dataEnvio = envio.data;
    }
    if (envio.processoId === "novo") criarProcesso = true;
    else if (typeof envio.processoId === "string" && envio.processoId) {
      const { data: proc } = await supabase.from("gp_processos").select("id, orgao_id, resultado").eq("id", envio.processoId).maybeSingle();
      if (!proc || proc.orgao_id !== p.orgao_id) return NextResponse.json({ erro: "Oportunidade não encontrada para este cliente." }, { status: 400 });
      if (proc.resultado && proc.resultado !== "aberta") return NextResponse.json({ erro: "Essa oportunidade já foi encerrada no Follow-up." }, { status: 400 });
      processoId = proc.id;
    }
  }

  // Envio: o documento (PDF + Word, com o número) é gerado e guardado ANTES
  // de mudar a situação — assim a proposta nunca fica "enviada" sem documento
  // (por exemplo, se o tempo da função acabar no meio).
  let docEnvio: { caminho: string; nome: string } | null = null;
  if (acao === "enviar") {
    const g = await gerarDocumentoEnvio({ p, r, profileId: profile.id, profile, dataEnvio, supabase });
    if ("erro" in g) return NextResponse.json({ erro: g.erro }, { status: 500 });
    docEnvio = g;
    Object.assign(mud, { enviada_em: dataEnvio, enviada_por: profile.id, documento: g.caminho });
  }

  // Muda só se ninguém mudou antes (mesma situação e mesma versão lidas acima).
  const { data: feito, error: eUp } = await admin.from("gp_propostas").update(mud)
    .eq("id", p.id).eq("situacao", p.situacao).eq("atualizado_em", p.atualizado_em).select("id");
  if (eUp || !feito?.length) {
    if (docEnvio) await removerArquivos([docEnvio.caminho, docEnvio.caminho.replace(/\.pdf$/, ".docx")]).catch(() => {});
    if (eUp) return NextResponse.json({ erro: eUp.message }, { status: 500 });
    return NextResponse.json({ erro: "A proposta mudou enquanto você trabalhava. Atualize a tela." }, { status: 409 });
  }

  let extra: Record<string, unknown> = {};
  if (acao === "enviar" && docEnvio) {
    // A proposta já está enviada, com o documento. O Follow-up é o passo
    // seguinte: se falhar, a proposta segue enviada e a tela avisa.
    extra = await registrarNoFollowup({ p, r, profileId: profile.id, dataEnvio, processoId, criarProcesso, supabase, doc: docEnvio });
  }
  if (acao === "cancelar" && p.situacao === "enviada") {
    const aviso = await versaoAcompanhaCancelamento({ versaoId: p.processo_versao_id || null, dia: hojeBrasil(), autorId: profile.id });
    if (aviso) extra.aviso = aviso;
  }

  // Resposta: a versão da proposta no Follow-up acompanha (aceita / recusada) e o valor da oportunidade vira o aceito.
  if ((acao === "responder" || acao === "desfazer_resposta") && p.processo_versao_id && p.processo_id) {
    const aviso = await sincronizarFollowup(supabase, {
      processoId: p.processo_id, versaoId: p.processo_versao_id, profileId: profile.id, data: dataResposta,
      situacao: acao === "desfazer_resposta" ? "enviada" : para === "recusada" ? "recusada" : "aceita",
      valor: acao === "desfazer_resposta" ? r.totais.preco : valorAceito,
    });
    if (aviso) extra.aviso = aviso;
  }

  // A ação separa "Devolver" (Gerência) de "Voltar para rascunho" (o próprio
  // Comercial). Sem a migração 20261222100000 a coluna não existe: grava sem ela.
  const hist = { proposta_id: p.id, de: p.situacao, para, motivo: motivo || null, por: profile.id };
  const { error: eHist } = await admin.from("gp_proposta_historico").insert({ ...hist, acao });
  if (eHist) await admin.from("gp_proposta_historico").insert(hist);
  // O número NN/MG/AA é dado na aprovação (antes, só no primeiro download).
  if (acao === "aprovar") await reservarNumero(admin, p.id).catch(() => undefined);
  await avisar(acao, p, profile, motivo).catch(() => undefined);
  return NextResponse.json({ ok: true, situacao: para, valorAceito, ...extra });
}

/** Versão da proposta no Follow-up: situação e valor da oportunidade. Devolve um aviso se não conseguir. */
async function sincronizarFollowup(supabase: ReturnType<typeof getSupabaseRouteClient>, a: {
  processoId: string; versaoId: string; profileId: string; data: string; situacao: "enviada" | "aceita" | "recusada"; valor: number | null;
}): Promise<string | null> {
  if (a.situacao === "aceita") {
    // Só uma versão aceita por oportunidade.
    await supabase.from("gp_processo_propostas").update({ situacao: "enviada", situacao_em: null, situacao_por: null })
      .eq("processo_id", a.processoId).eq("situacao", "aceita").neq("id", a.versaoId);
  }
  const enviada = a.situacao === "enviada";
  const { data, error } = await supabase.from("gp_processo_propostas")
    .update({ situacao: a.situacao, situacao_em: enviada ? null : a.data, situacao_por: enviada ? null : a.profileId })
    .eq("id", a.versaoId).select("id");
  if (error || !data?.length) return "A resposta foi registrada, mas a versão no Follow-up não foi atualizada (talvez tenha sido apagada).";
  if (a.valor != null && a.situacao !== "recusada")
    await supabase.from("gp_processos").update({ valor: a.valor, updated_at: new Date().toISOString() }).eq("id", a.processoId);
  return null;
}

/** PDF + Word do envio, guardados no storage da proposta. */
async function gerarDocumentoEnvio(a: {
  p: any; r: ReturnType<typeof recalcular>; profileId: string; profile?: any; dataEnvio: string;
  supabase: ReturnType<typeof getSupabaseRouteClient>;
}): Promise<{ caminho: string; nome: string } | { erro: string }> {
  const { p, r, supabase } = a;
  // Proposta completa no modelo da ASP (PDF + Word, com número NN/MG/AA).
  // Sem a migração do documento: o PDF simples de antes.
  let pdf: Buffer;
  let docx: Buffer | null = null;
  let nome = nomeDoPdf(p.titulo, p.numero_revisao);
  try {
    if (p.documento_dados !== undefined) {
      const doc = await documentoDaProposta(supabase, p, { profile: a.profile || { id: a.profileId }, data: a.dataEnvio, reservar: true });
      pdf = await gerarPdfEnvio(doc);
      docx = await gerarDocxProposta(doc);
      nome = `${doc.nomeArquivo}.pdf`;
    } else {
      const { data: orgao } = await supabase.from("gp_orgaos").select("razao_social").eq("id", p.orgao_id).maybeSingle();
      pdf = await gerarPdfProposta({
        id: p.id, titulo: p.titulo, cliente: orgao?.razao_social || null, local: p.local, data: a.dataEnvio,
        validadeDias: p.validade_dias, condicoes: p.condicoes, revisao: p.numero_revisao ?? 1, rascunho: false, resultado: r, logo: await lerLogo(),
      });
    }
  } catch (e: any) { return { erro: `Falha ao gerar o PDF: ${e?.message || e}` }; }

  const caminho = `propostas/${p.id}/enviada-${Date.now()}.pdf`;
  try {
    await uploadArquivo(caminho, pdf, "application/pdf");
    // O Word enviado fica ao lado do PDF (mesmo nome, .docx).
    if (docx) await uploadArquivo(caminho.replace(/\.pdf$/, ".docx"), docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  } catch (e: any) {
    await removerArquivos([caminho]).catch(() => {});
    return { erro: e?.message || "Falha ao salvar o PDF." };
  }
  return { caminho, nome };
}

/** Versão no Follow-up (e a oportunidade nova, se pedida), apontando para o
 *  documento já guardado. Se algo falhar, desfaz o que criou aqui e devolve
 *  um aviso — a proposta continua enviada. */
async function registrarNoFollowup(a: {
  p: any; r: ReturnType<typeof recalcular>; profileId: string; dataEnvio: string; processoId: string | null; criarProcesso: boolean;
  supabase: ReturnType<typeof getSupabaseRouteClient>; doc: { caminho: string; nome: string };
}): Promise<{ processoId: string | null; versao: number | null; aviso?: string }> {
  const { p, r, supabase } = a;
  const admin = getSupabaseAdmin();
  let processoId = a.processoId;
  let criado: string | null = null;
  const falhou = async (msg: string) => {
    if (criado) await supabase.from("gp_processos").delete().eq("id", criado);
    return { processoId: null, versao: null, aviso: `Envio registrado na proposta, mas não no Follow-up: ${msg}` };
  };
  if (a.criarProcesso) {
    const base = { criado_por: a.profileId, etapa: ETAPA_PROPOSTA, documentos: {}, arquivos: {}, titulo: p.titulo, orgao_id: p.orgao_id };
    let { data, error } = await supabase.from("gp_processos").insert({ ...base, responsavel_id: a.profileId }).select("id").single();
    if (error) ({ data, error } = await supabase.from("gp_processos").insert(base).select("id").single());
    if (error || !data) return falhou(`falha ao criar a oportunidade (${error?.message || "sem retorno"}).`);
    processoId = criado = data.id;
  }
  if (!processoId) return { processoId: null, versao: null };

  const t = r.totais;
  const obs = `Proposta calculada na plataforma (Ref. ${String(p.id).slice(0, 8).toUpperCase()}).` +
    (t.precoComOpcionais !== t.preco ? ` Com opcionais: R$ ${formatarMoeda(t.precoComOpcionais)}.` : "");
  let versao: number | null = null;
  let versaoId: string | null = null;
  for (let tentativa = 0; tentativa < 3 && !versaoId; tentativa++) {
    const { data: ultima } = await supabase.from("gp_processo_propostas").select("versao")
      .eq("processo_id", processoId).order("versao", { ascending: false }).limit(1).maybeSingle();
    const v = (ultima?.versao || 0) + 1;
    const { data, error } = await supabase.from("gp_processo_propostas").insert({
      processo_id: processoId, versao: v, data: a.dataEnvio, valor: t.preco, observacao: obs, criado_por: a.profileId,
      validade: somarDias(a.dataEnvio, p.validade_dias), arquivo: a.doc.caminho, arquivo_nome: a.doc.nome,
    }).select("id, versao").single();
    if (error && (error as any).code === "23505") continue;
    if (error) return falhou(`${error.message}. Registre a versão à mão no Follow-up.`);
    versao = data.versao; versaoId = data.id;
  }
  if (!versaoId) return falhou("outra versão foi registrada ao mesmo tempo. Registre a versão à mão no Follow-up.");

  const { error } = await admin.from("gp_propostas").update({ processo_id: processoId, processo_versao_id: versaoId }).eq("id", p.id);
  if (error) {
    await supabase.from("gp_processo_propostas").delete().eq("id", versaoId);
    return falhou(error.message);
  }
  await supabase.from("gp_processos").update({ valor: t.preco, updated_at: new Date().toISOString() }).eq("id", processoId);
  return { processoId, versao };
}

/** Notificação: pedido de aprovação para a Gerência; resposta para quem pediu. */
async function avisar(acao: AcaoProposta, p: any, profile: { id: string }, motivo: string) {
  const link = `/propostas/${p.id}`;
  const admin = getSupabaseAdmin();
  if (acao === "pedir_aprovacao") {
    const { data } = await admin.from("gp_profiles").select("id").in("perfil", ["gerencia", "admin"]).eq("ativo", true);
    const ids = (data || []).map((x: any) => x.id).filter((id: string) => id !== profile.id);
    await enviarPushParaUsuarios(ids, { titulo: "Proposta para aprovar", mensagem: `${p.titulo}: margem abaixo do mínimo.`, link, tag: `proposta-${p.id}` });
  } else if ((acao === "aprovar" || acao === "devolver") && p.aprovacao_pedida_por && p.aprovacao_pedida_por !== profile.id) {
    await enviarPushParaUsuarios([p.aprovacao_pedida_por], {
      titulo: acao === "aprovar" ? "Proposta aprovada" : "Proposta devolvida",
      mensagem: acao === "aprovar" ? p.titulo : `${p.titulo}: ${motivo}`, link, tag: `proposta-${p.id}`,
    });
  }
}

