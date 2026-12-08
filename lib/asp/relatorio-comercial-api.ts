/** Relatório diário do Comercial — leitura no banco e aviso das 8h
 *  (servidor). As regras estão em lib/asp/relatorio-comercial.ts.
 *
 *  Usa o cliente admin: quem chama (rota com perfil conferido ou rotina do
 *  banco) já foi autorizado, e o filtro por pessoa é feito nas regras. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { hojeBrasil } from "@/lib/validacao/formatos";
import { diaBrasilia } from "@/lib/validacao/encerramento";
import { enviarPushParaUsuarios } from "@/lib/push/send";
import {
  LINK_TAREFAS, TIPO_AVISO_TAREFAS, devolucaoDaProposta, mensagemAvisoTarefas, montarRelatorioComercial,
  type DadosRelatorioComercial, type OsRel,
} from "./relatorio-comercial";

const PAGINA = 1000;
async function todas(montar: () => any): Promise<any[]> {
  const out: any[] = [];
  for (let de = 0; de < 200 * PAGINA; de += PAGINA) {
    const { data, error } = await montar().range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if ((data || []).length < PAGINA) break;
  }
  return out;
}
async function emLotes(ids: string[], ler: (lote: string[]) => Promise<any[]>): Promise<any[]> {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 100) out.push(...await ler(ids.slice(i, i + 100)));
  return out;
}
const dia = (ts: string | null | undefined) => diaBrasilia(ts) || null;

export async function carregarRelatorioComercial(admin: SupabaseClient, hoje = hojeBrasil()): Promise<DadosRelatorioComercial> {
  const [usuarios, clientes, processos, atividades, versoes, propostas, questionarios, relatorios, ossAbertas] = await Promise.all([
    todas(() => admin.from("gp_profiles").select("id, nome_completo, email, perfil, ativo").order("id")),
    todas(() => admin.from("gp_orgaos").select("*").is("excluido_em", null).order("id")),
    todas(() => admin.from("gp_processos").select("*").order("id")),
    todas(() => admin.from("gp_processo_atividades").select("processo_id, data").order("id")),
    todas(() => admin.from("gp_processo_propostas").select("processo_id, versao, validade, situacao").order("id")),
    todas(() => admin.from("gp_propostas")
      .select("id, orgao_id, processo_id, titulo, situacao, numero_revisao, criado_por, aprovacao_pedida_em, aprovado_em, enviada_em, validade_dias, processo_versao_id")
      .in("situacao", ["rascunho", "aprovada", "enviada"]).order("id")),
    todas(() => admin.from("gp_questionarios")
      .select("id, orgao_id, processo_id, tipo, situacao, criado_por, criado_em, respondido_em")
      .in("situacao", ["enviado", "respondido", "em_revisao"]).order("id")),
    todas(() => admin.from("gp_relatorios")
      .select("id, inspecao_id, versao, assinado_em, enviado_cliente_em, enviado_impressao_em")
      .eq("tipo", "execucao").eq("status", "assinado").is("excluido_em", null).order("id")),
    todas(() => admin.from("gp_inspecoes")
      .select("id, identificacao, fase, projeto_id, encerrada_em, excluido_em, projeto:gp_projetos(codigo_projeto, cliente_id, excluido_em)")
      .in("fase", [2, 6, 10]).is("encerrada_em", null).is("excluido_em", null).order("id")),
  ]);

  // OS dos relatórios que não vieram na lista de abertas (outras fases, encerradas).
  const jaTem = new Set(ossAbertas.map((o: any) => o.id as string));
  const faltam = Array.from(new Set(relatorios.map((r: any) => r.inspecao_id as string))).filter((id) => !jaTem.has(id));
  const ossRel = await emLotes(faltam, async (lote) => {
    const { data } = await admin.from("gp_inspecoes")
      .select("id, identificacao, fase, projeto_id, encerrada_em, excluido_em, projeto:gp_projetos(codigo_projeto, cliente_id, excluido_em)").in("id", lote);
    return data || [];
  });

  // Agendamentos ativos das OSs nas fases 2 e 6.
  const agendar = ossAbertas.filter((o: any) => Number(o.fase) === 2 || Number(o.fase) === 6).map((o: any) => o.id as string);
  const ags = await emLotes(agendar, async (lote) => {
    const { data } = await admin.from("gp_agendamentos").select("inspecao_id, tipo, a_definir, lembrar_em")
      .in("inspecao_id", lote).is("substituido_em", null);
    return data || [];
  });

  // Histórico das propostas em rascunho que já pediram aprovação (devolvidas).
  const rascunhos = propostas.filter((p: any) => p.situacao === "rascunho" && p.aprovacao_pedida_em).map((p: any) => p.id as string);
  const hist = await emLotes(rascunhos, async (lote) => {
    const { data } = await admin.from("gp_proposta_historico").select("*").in("proposta_id", lote); // "*": inclui acao, se a migração 20261222100000 rodou
    return data || [];
  });
  const gestores = new Set(usuarios.filter((u: any) => u.perfil === "gerencia" || u.perfil === "admin").map((u: any) => u.id as string));
  const histPor = new Map<string, any[]>();
  for (const h of hist) histPor.set(h.proposta_id, [...(histPor.get(h.proposta_id) || []), h]);

  const relatoriosInspecao = new Set(relatorios.map((r: any) => r.inspecao_id as string));
  const oss: OsRel[] = [...ossAbertas, ...ossRel]
    .filter((o: any) => !o.projeto?.excluido_em || relatoriosInspecao.has(o.id))
    .map((o: any) => {
      const fase = Number(o.fase) || 0;
      const tipo = fase === 2 ? "inspecao" : "execucao";
      const ag = ags.find((a: any) => a.inspecao_id === o.id && a.tipo === tipo);
      return {
        id: o.id, identificacao: o.identificacao || "", fase, projeto_id: o.projeto_id,
        cliente_id: o.projeto?.cliente_id || null, codigo_projeto: o.projeto?.codigo_projeto || null,
        fechada: !!o.encerrada_em || !!o.excluido_em || !!o.projeto?.excluido_em,
        agendamento: ag ? { a_definir: !!ag.a_definir, lembrar_em: ag.lembrar_em || null } : null,
      };
    });
  const osExcluida = new Set([...ossAbertas, ...ossRel].filter((o: any) => o.excluido_em || o.projeto?.excluido_em).map((o: any) => o.id));

  return {
    hoje,
    usuarios: usuarios.map((u: any) => ({ id: u.id, nome: u.nome_completo || u.email || "Usuário", perfil: u.perfil || "", ativo: u.ativo !== false })),
    clientes: clientes.map((c: any) => ({
      id: c.id, razao_social: c.razao_social || "Cliente",
      contato_a_cada_dias: c.contato_a_cada_dias == null ? null : Number(c.contato_a_cada_dias), ultimo_contato_em: c.ultimo_contato_em || null,
    })),
    processos: processos.map((p: any) => ({
      id: p.id, titulo: p.titulo || "Oportunidade sem título", orgao_id: p.orgao_id || null, resultado: p.resultado || "aberta",
      responsavel_id: p.responsavel_id || null, proxima_acao: p.proxima_acao || null, proxima_acao_em: p.proxima_acao_em || null,
      contato_a_cada_dias: p.contato_a_cada_dias == null ? null : Number(p.contato_a_cada_dias),
      criado_dia: dia(p.created_at) || hoje, atualizado_em: p.updated_at || p.created_at || "", projeto_id: p.projeto_id || null,
    })),
    atividades: atividades.filter((a: any) => a.data).map((a: any) => ({ processo_id: a.processo_id, data: String(a.data).slice(0, 10) })),
    versoes: versoes.map((v: any) => ({ processo_id: v.processo_id, versao: Number(v.versao) || 1, validade: v.validade || null, situacao: v.situacao || "enviada" })),
    propostas: propostas.map((p: any) => ({
      id: p.id, orgao_id: p.orgao_id, processo_id: p.processo_id || null, titulo: p.titulo || "Proposta", situacao: p.situacao,
      numero_revisao: Number(p.numero_revisao) || 1, criado_por: p.criado_por || null, aprovado_dia: dia(p.aprovado_em),
      enviada_em: p.enviada_em || null, validade_dias: p.validade_dias == null ? null : Number(p.validade_dias),
      processo_versao_id: p.processo_versao_id || null,
      devolvida: devolucaoDaProposta(p.situacao, histPor.get(p.id) || [], (ts) => dia(ts) || ts.slice(0, 10), (por) => gestores.has(por || "")),
    })),
    questionarios: questionarios.map((q: any) => ({
      id: q.id, orgao_id: q.orgao_id, processo_id: q.processo_id || null, tipo: q.tipo, situacao: q.situacao,
      criado_por: q.criado_por || null, criado_dia: dia(q.criado_em) || hoje, respondido_dia: dia(q.respondido_em),
    })),
    relatorios: relatorios.filter((r: any) => !osExcluida.has(r.inspecao_id)).map((r: any) => ({
      id: r.id, inspecao_id: r.inspecao_id, versao: Number(r.versao) || 0, assinado_dia: dia(r.assinado_em),
      enviado_cliente_em: r.enviado_cliente_em || null, enviado_impressao_em: r.enviado_impressao_em || null,
    })),
    oss,
  };
}

/** Aviso das 8h: sino + push para cada pessoa ativa do Comercial com tarefa.
 *  Um por pessoa por dia (gp_relatorio_comercial_envios). */
export async function enviarAvisosTarefas(admin: SupabaseClient, hoje = hojeBrasil()) {
  const dados = await carregarRelatorioComercial(admin, hoje);
  const comerciais = dados.usuarios.filter((u) => u.ativo && u.perfil === "comercial");
  let avisados = 0;
  for (const u of comerciais) {
    const rel = montarRelatorioComercial(dados, u);
    if (!rel.total) continue;
    const { error: jaFoi } = await admin.from("gp_relatorio_comercial_envios").insert({ data: hoje, usuario_id: u.id, tarefas: rel.total });
    if (jaFoi) continue;
    const { titulo, mensagem } = mensagemAvisoTarefas(rel);
    await admin.from("gp_notificacoes").insert({ usuario_id: u.id, tipo: TIPO_AVISO_TAREFAS, titulo, mensagem, link: LINK_TAREFAS });
    try {
      await enviarPushParaUsuarios([u.id], { titulo, mensagem, link: LINK_TAREFAS, tag: "tarefas-comercial" });
    } catch { /* push é complementar ao aviso no sino */ }
    avisados++;
  }
  return { hoje, comerciais: comerciais.length, avisados };
}
