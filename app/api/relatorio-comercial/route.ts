import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual } from "@/lib/supabase/route";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { respostaArquivo } from "@/lib/processos/arquivos";
import { lerLogo } from "@/lib/propostas/api";
import { carregarRelatorioComercial } from "@/lib/asp/relatorio-comercial-api";
import { montarRelatorioComercial } from "@/lib/asp/relatorio-comercial";
import { gerarPdfTarefas } from "@/lib/asp/relatorio-comercial-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PERFIS = ["admin", "gerencia", "comercial"];
const agoraBrasil = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Tarefas do dia do Comercial. Comercial: as suas e as sem responsável;
 *  Gerência/Admin: todas, ou só as de uma pessoa (?pessoa=<id>).
 *  ?formato=pdf baixa o PDF. */
export async function GET(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!PERFIS.includes(profile.perfil)) {
    return NextResponse.json({ erro: "O relatório diário é do Comercial, da Gerência e do Administrador." }, { status: 403 });
  }
  try {
    const dados = await carregarRelatorioComercial(getSupabaseAdmin());
    const gestor = profile.perfil !== "comercial";
    const pessoaId = gestor ? req.nextUrl.searchParams.get("pessoa") || "" : "";
    const pessoa = pessoaId ? dados.usuarios.find((u) => u.id === pessoaId && u.perfil === "comercial") : null;
    const alvo = pessoa ? { id: pessoa.id, perfil: "comercial" } : { id: profile.id, perfil: profile.perfil };
    const rel = montarRelatorioComercial(dados, alvo);
    const nome = pessoa?.nome || profile.nome_completo || profile.email || "Usuário";

    if (req.nextUrl.searchParams.get("formato") === "pdf") {
      const pdf = await gerarPdfTarefas({ rel, pessoa: nome, geradoEm: agoraBrasil(), logo: await lerLogo() });
      return respostaArquivo(pdf, `Tarefas do dia ${rel.hoje}.pdf`, "application/pdf");
    }
    const comerciais = gestor
      ? dados.usuarios.filter((u) => u.ativo && u.perfil === "comercial").map((u) => ({ id: u.id, nome: u.nome }))
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      : [];
    return NextResponse.json({ ok: true, relatorio: rel, pessoa: nome, comerciais }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e: any) {
    return NextResponse.json({ erro: `Não foi possível montar as tarefas do dia: ${e?.message || e}` }, { status: 500 });
  }
}
