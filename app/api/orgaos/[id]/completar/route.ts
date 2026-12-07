import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { cartaoCadastro, respostasQueValem } from "@/lib/orgaos/pre-cadastro-api";
import {
  contatoParaGravar, faltasDoCadastro, normalizarCidade, normalizarEspacos, podeUsarCrm, temDadosCompletos, type CadastroAtual,
} from "@/lib/validacao";

export const runtime = "nodejs";

/** POST /api/orgaos/[id]/completar — completa o pré-cadastro com o que o
 *  cliente respondeu no questionário. Body: { questionarioId, campos: [...],
 *  contato: boolean }. Só usa os campos marcados que não têm erro (CNPJ
 *  inválido ou de outro cliente fica de fora). Com CNPJ, cidade e UF o
 *  cliente deixa de ser pré-cadastro. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "Sem permissão para alterar o cliente." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { questionarioId?: string; campos?: unknown; contato?: boolean };
  const marcados = new Set(Array.isArray(b.campos) ? b.campos.filter((x): x is string => typeof x === "string") : []);
  if (!b.questionarioId) return NextResponse.json({ erro: "Questionário não informado." }, { status: 400 });

  const supabase = getSupabaseRouteClient();
  const [{ data: orgao }, { data: q }] = await Promise.all([
    supabase.from("gp_orgaos").select("*").eq("id", params.id).maybeSingle(),
    supabase.from("gp_questionarios").select("orgao_id, respostas, revisao").eq("id", b.questionarioId).maybeSingle(),
  ]);
  if (!orgao || orgao.excluido_em) return NextResponse.json({ erro: "Cliente não encontrado." }, { status: 404 });
  if (!q || q.orgao_id !== orgao.id) return NextResponse.json({ erro: "Questionário não encontrado para este cliente." }, { status: 404 });
  const cartao = await cartaoCadastro(orgao, respostasQueValem(q));
  if (!cartao) return NextResponse.json({ erro: "O cadastro deste cliente já está completo." }, { status: 409 });

  const novo: CadastroAtual = { ...orgao };
  const mud: Record<string, unknown> = {};
  for (const s of cartao.campos) {
    if (!marcados.has(s.campo) || s.erro) continue;
    if (s.campo === "razaoSocial") { mud.razao_social = normalizarEspacos(s.novo); novo.razao_social = s.novo; }
    if (s.campo === "cnpj") { mud.cnpj = s.novo; novo.cnpj = s.novo; }
    if (s.campo === "cidade") { mud.cidade = normalizarCidade(s.novo); novo.cidade = s.novo; }
    if (s.campo === "uf") { mud.uf = s.novo; novo.uf = s.novo; }
    if (s.campo === "endereco") { mud.endereco = normalizarEspacos(s.novo); novo.endereco = s.novo; }
  }
  const usarContato = !!b.contato && !!cartao.contato && !cartao.contatoErro;
  if (!Object.keys(mud).length && !usarContato) return NextResponse.json({ erro: "Marque ao menos um dado para usar no cadastro." }, { status: 400 });

  const completo = temDadosCompletos(novo);
  if (Object.keys(mud).length || completo) {
    const { error } = await supabase.from("gp_orgaos").update({ ...mud, ...(completo ? { pre_cadastro: false } : {}), updated_at: new Date().toISOString() }).eq("id", orgao.id);
    if (error) {
      const dup = (error as any).code === "23505";
      return NextResponse.json({ erro: dup ? "Este CNPJ já está em outro cliente." : `Falha ao salvar: ${error.message}` }, { status: dup ? 409 : 500 });
    }
  }
  if (usarContato) {
    const c = contatoParaGravar(cartao.contato!);
    const { error } = await supabase.from("gp_orgaos_contatos").insert({ orgao_id: orgao.id, ...c, email: c.email || null });
    if (error) return NextResponse.json({ ok: true, completo, faltas: faltasDoCadastro(novo), aviso: `Cadastro atualizado, mas o contato não foi salvo: ${error.message}` });
  }
  return NextResponse.json({ ok: true, completo, faltas: faltasDoCadastro(novo) });
}
