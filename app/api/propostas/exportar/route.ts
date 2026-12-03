import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { respostaArquivo } from "@/lib/processos/arquivos";
import { lerLogo } from "@/lib/propostas/api";
import { aprovaProposta } from "@/lib/propostas/fluxo";
import { agoraBrasil, dadosDaProposta, dataBr, lerRotulos, XLSX_MIME } from "@/lib/propostas/exportacao";
import { gerarPlanilhaConsolidada, type PropostaConsolidada } from "@/lib/propostas/planilha";
import { gerarRelatorioConsolidado } from "@/lib/propostas/relatorio";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Limite de propostas num arquivo (cada uma vira 4 folhas / várias páginas). */
const MAX_PROPOSTAS = 40;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** GET /api/propostas/exportar — cálculo interno de várias propostas
 *  (Gerência e Administração):
 *    ?listar=projetos                         projetos com propostas (para escolher)
 *    ?formato=planilha|relatorio&projeto=<id> propostas da(s) oportunidade(s) do projeto, com as revisões
 *    ?formato=…&ano=2026                      propostas enviadas no ano
 *    ?formato=…&ano=2026&mes=11               propostas enviadas no mês
 *  Ano e mês contam pela data do envio: as não enviadas ficam de fora. */
export async function GET(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!aprovaProposta(profile.perfil)) return NextResponse.json({ erro: "A exportação do cálculo é da Gerência e da Administração." }, { status: 403 });
  const sp = req.nextUrl.searchParams;
  const supabase = getSupabaseRouteClient();

  if (sp.get("listar") === "projetos") {
    const { data: props, error } = await supabase.from("gp_propostas").select("processo_id").not("processo_id", "is", null);
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
    const idsProc = Array.from(new Set((props || []).map((x: any) => x.processo_id as string)));
    if (!idsProc.length) return NextResponse.json({ ok: true, projetos: [] });
    const { data: procs } = await supabase.from("gp_processos").select("id, projeto_id").in("id", idsProc).not("projeto_id", "is", null);
    const porProjeto = new Map<string, number>();
    const contagem = new Map<string, number>();
    for (const x of (props || []) as any[]) contagem.set(x.processo_id, (contagem.get(x.processo_id) || 0) + 1);
    for (const x of (procs || []) as any[]) porProjeto.set(x.projeto_id, (porProjeto.get(x.projeto_id) || 0) + (contagem.get(x.id) || 0));
    if (!porProjeto.size) return NextResponse.json({ ok: true, projetos: [] });
    const { data: projs } = await supabase.from("gp_projetos").select("id, codigo_projeto, cliente_id").in("id", Array.from(porProjeto.keys())).is("excluido_em", null);
    const idsCli = Array.from(new Set(((projs || []) as any[]).map((x) => x.cliente_id).filter(Boolean)));
    const { data: clis } = idsCli.length ? await supabase.from("gp_orgaos").select("id, razao_social").in("id", idsCli) : { data: [] };
    const nomeCli = new Map(((clis || []) as any[]).map((x) => [x.id as string, x.razao_social as string]));
    const projetos = ((projs || []) as any[]).map((x) => ({ id: x.id, codigo: x.codigo_projeto || "(sem código)", cliente: nomeCli.get(x.cliente_id) || null, propostas: porProjeto.get(x.id) || 0 }))
      .sort((a, b) => b.codigo.localeCompare(a.codigo, "pt-BR", { numeric: true }));
    return NextResponse.json({ ok: true, projetos });
  }

  const formato = sp.get("formato");
  if (formato !== "planilha" && formato !== "relatorio") return NextResponse.json({ erro: "Formato inválido." }, { status: 400 });
  const projeto = sp.get("projeto");
  const ano = Number(sp.get("ano") || 0), mes = Number(sp.get("mes") || 0);

  let q = supabase.from("gp_propostas").select("*, orgao:gp_orgaos(razao_social)");
  let titulo: string, filtro: string;
  if (projeto) {
    const { data: pj } = await supabase.from("gp_projetos").select("id, codigo_projeto").eq("id", projeto).maybeSingle();
    if (!pj) return NextResponse.json({ erro: "Projeto não encontrado." }, { status: 404 });
    const { data: procs } = await supabase.from("gp_processos").select("id").eq("projeto_id", projeto);
    const ids = (procs || []).map((x: any) => x.id as string);
    if (!ids.length) return NextResponse.json({ erro: "Nenhuma oportunidade ligada a este projeto." }, { status: 404 });
    q = q.in("processo_id", ids);
    titulo = `Projeto ${pj.codigo_projeto || "(sem código)"}`;
    filtro = "Propostas da oportunidade do projeto, com as revisões";
  } else if (Number.isInteger(ano) && ano >= 2000 && ano <= 2100) {
    if (mes && !(Number.isInteger(mes) && mes >= 1 && mes <= 12)) return NextResponse.json({ erro: "Mês inválido." }, { status: 400 });
    const ini = mes ? `${ano}-${String(mes).padStart(2, "0")}-01` : `${ano}-01-01`;
    const fim = mes ? (mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, "0")}-01`) : `${ano + 1}-01-01`;
    q = q.gte("enviada_em", ini).lt("enviada_em", fim);
    titulo = mes ? `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)} de ${ano}` : `Ano ${ano}`;
    filtro = mes ? `Propostas enviadas em ${MESES[mes - 1]} de ${ano}` : `Propostas enviadas em ${ano}`;
  } else {
    return NextResponse.json({ erro: "Escolha o projeto, o ano ou o mês." }, { status: 400 });
  }

  const { data, error } = await q.order("enviada_em", { ascending: true, nullsFirst: false }).order("criado_em", { ascending: true }).limit(MAX_PROPOSTAS + 1);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  const linhas = (data || []) as any[];
  if (!linhas.length) return NextResponse.json({ erro: `Nenhuma proposta encontrada (${filtro.toLowerCase()}).` }, { status: 404 });
  if (linhas.length > MAX_PROPOSTAS) return NextResponse.json({ erro: `Mais de ${MAX_PROPOSTAS} propostas: exporte por mês ou por projeto.` }, { status: 400 });

  const rotulos = await lerRotulos(supabase);
  const geradoEm = agoraBrasil(), geradoPor = profile.nome_completo || null;
  const propostas: PropostaConsolidada[] = linhas.map((p) => ({
    ...dadosDaProposta(p, { cliente: p.orgao?.razao_social || null, rotulos, geradoEm, geradoPor }),
    enviadaEm: dataBr(p.enviada_em),
    valorAceito: (p.situacao === "aceita" || p.situacao === "aceita_parcial") && p.valor_aceito != null ? Number(p.valor_aceito) : null,
  }));
  const dados = { titulo, filtro, geradoEm, geradoPor, propostas };
  const nome = `Cálculo ASP - ${titulo}`.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 120).trim();
  try {
    if (formato === "planilha") return respostaArquivo(await gerarPlanilhaConsolidada(dados), `${nome}.xlsx`, XLSX_MIME);
    return respostaArquivo(await gerarRelatorioConsolidado({ ...dados, logo: await lerLogo() }), `${nome}.pdf`, "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ erro: `Falha ao gerar o arquivo: ${e?.message || e}` }, { status: 500 });
  }
}
