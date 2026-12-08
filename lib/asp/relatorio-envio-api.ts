/** Aviso "relatório de execução pronto" (servidor): sino + push para o
 *  Comercial quando a versão assinada entra; o aviso some quando os dois
 *  envios (cliente e impressão) são marcados. */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { enviarPushParaUsuarios } from "@/lib/push/send";
import { TIPO_AVISO_RELATORIO_PRONTO, destinatariosRelatorioPronto, type PerfilAviso } from "./relatorio-envio";

export async function avisarRelatorioPronto(o: {
  inspecaoId: string; relatorioId: string; versao: number; autorId: string; trocou: boolean;
  cliente: string; tag: string; codigoProjeto: string;
}): Promise<number> {
  const admin = getSupabaseAdmin();
  const { data: insp } = await admin.from("gp_inspecoes").select("projeto_id").eq("id", o.inspecaoId).maybeSingle();
  let responsavel: PerfilAviso | null = null;
  const projetoId = (insp as any)?.projeto_id;
  if (projetoId) {
    const { data: proc } = await admin.from("gp_processos").select("responsavel_id").eq("projeto_id", projetoId)
      .not("responsavel_id", "is", null).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const rid = (proc as any)?.responsavel_id;
    if (rid) {
      const { data: p } = await admin.from("gp_profiles").select("id, perfil, ativo").eq("id", rid).maybeSingle();
      if (p) responsavel = p as PerfilAviso;
    }
  }
  // Sem responsável que possa receber (inativo, outro perfil): todo o Comercial ativo.
  const { data: com } = await admin.from("gp_profiles").select("id, perfil, ativo").eq("perfil", "comercial").eq("ativo", true);
  const comerciais = (com || []) as PerfilAviso[];
  const ids = destinatariosRelatorioPronto({ responsavel, comerciais, autorId: o.autorId });
  if (!ids.length) return 0;

  const os = [o.tag, o.cliente].filter(Boolean).join(" — ") || "OS";
  const proj = o.codigoProjeto ? ` (${o.codigoProjeto})` : "";
  const titulo = `${o.trocou ? "Relatório de execução trocado" : "Relatório de execução pronto"} — ${os}${proj}`;
  const mensagem = `${o.trocou ? "A versão assinada foi trocada" : "A versão assinada"} do relatório de execução v${o.versao} está na OS. `
    + "Envie ao cliente e para impressão e marque na OS.";
  const link = `/inspecoes/${o.inspecaoId}#relatorios`;
  // Uma troca substitui o aviso anterior ainda não lido.
  await resolverAvisoRelatorioPronto(o.inspecaoId);
  await admin.from("gp_notificacoes").insert(ids.map((id) => ({
    usuario_id: id, tipo: TIPO_AVISO_RELATORIO_PRONTO, titulo, mensagem, link, inspecao_id: o.inspecaoId, criado_por: o.autorId,
  })));
  try {
    await enviarPushParaUsuarios(ids, { titulo, mensagem, link });
  } catch { /* push é complementar ao aviso no sino */ }
  return ids.length;
}

/** Os dois envios marcados (ou aviso substituído): o aviso sai das pendências. */
export async function resolverAvisoRelatorioPronto(inspecaoId: string): Promise<void> {
  await getSupabaseAdmin().from("gp_notificacoes").update({ lida: true })
    .eq("inspecao_id", inspecaoId).eq("tipo", TIPO_AVISO_RELATORIO_PRONTO).eq("lida", false);
}
