import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { podeUsarCrm } from "@/lib/validacao";
import { planoDeOs, type QuestionarioDoPlano } from "@/lib/propostas/plano-os";
import type { ResultadoCalculo } from "@/lib/propostas/calculo";

export const runtime = "nodejs";

/** GET /api/propostas/aceita?processo=<id>
 *  Proposta aceita (toda ou em parte) da oportunidade e o plano das OSs para o
 *  Fechar ganho (seção 9.8). Sem proposta aceita: { proposta: null }. */
export async function GET(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "As propostas são do Comercial, da Gerência e da Administração." }, { status: 403 });
  const processo = req.nextUrl.searchParams.get("processo") || "";
  if (!/^[0-9a-f-]{36}$/i.test(processo)) return NextResponse.json({ erro: "Oportunidade inválida." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const { data, error } = await supabase.from("gp_propostas")
    .select("id, titulo, situacao, resultado, questionarios, itens_aceitos, valor_aceito, resposta_em")
    .eq("processo_id", processo).in("situacao", ["aceita", "aceita_parcial"])
    .order("resposta_em", { ascending: false, nullsFirst: false }).limit(1);
  // Sem as migrações de proposta: segue como antes (sem plano).
  if (error && faltaMigracaoCrm(error)) return NextResponse.json({ ok: true, proposta: null });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  const p: any = data?.[0];
  if (!p?.resultado) return NextResponse.json({ ok: true, proposta: null });

  const { oss, diasIntegracao } = planoDeOs(p.resultado as ResultadoCalculo, (p.itens_aceitos || []) as string[], (p.questionarios || []) as QuestionarioDoPlano[]);
  return NextResponse.json({
    ok: true,
    proposta: {
      id: p.id, titulo: p.titulo, situacao: p.situacao, valor_aceito: p.valor_aceito == null ? null : Number(p.valor_aceito),
      resposta_em: p.resposta_em,
    },
    oss, diasIntegracao,
  });
}
