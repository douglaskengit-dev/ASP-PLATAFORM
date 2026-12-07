import { NextRequest, NextResponse } from "next/server";
import { getProfileAtual, getSupabaseRouteClient } from "@/lib/supabase/route";
import { faltaMigracaoCrm } from "@/lib/processos/crm-api";
import { clientesCadastrados } from "@/lib/orgaos/validacao-api";
import {
  contatoParaGravar, contatoVazio, normalizarCidade, normalizarEspacos, podeUsarCrm, primeiroErro, ROTULOS_CLIENTE, temErros,
  validarPreCadastro, type DadosContato,
} from "@/lib/validacao";

export const runtime = "nodejs";

const MSG_MIGRACAO_PRE_CADASTRO = "O pré-cadastro precisa da migração 20261216100000_asp_orgaos_pre_cadastro.sql.";

/** POST /api/orgaos/pre-cadastro — possível cliente, para criar o questionário
 *  antes de ter os dados todos. Body: { razaoSocial, cidade?, uf?, contato? }.
 *  Só o nome é obrigatório; o contato precisa de nome e e-mail ou telefone. */
export async function POST(req: NextRequest) {
  const profile = await getProfileAtual();
  if (!profile) return NextResponse.json({ erro: "Sessão expirada. Faça login novamente." }, { status: 401 });
  if (!podeUsarCrm(profile.perfil)) return NextResponse.json({ erro: "O pré-cadastro é do Comercial, da Gerência e da Administração." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { razaoSocial?: string; cidade?: string; uf?: string; contato?: DadosContato | null };
  const contato = b.contato && !contatoVazio(b.contato) ? b.contato : null;
  const resultado = validarPreCadastro({ razaoSocial: b.razaoSocial, cidade: b.cidade, uf: b.uf, contato }, { clientes: await clientesCadastrados() });
  if (temErros(resultado)) {
    return NextResponse.json({ erro: primeiroErro(resultado, { ...ROTULOS_CLIENTE, "contato.nomeCompleto": "Contato", "contato.email": "Contato" }), erros: resultado.erros, avisos: resultado.avisos }, { status: 400 });
  }
  const supabase = getSupabaseRouteClient();
  const { data: orgao, error } = await supabase.from("gp_orgaos").insert({
    criado_por: profile.id,
    tipo_ente: "Município", // coluna NOT NULL legada (o formulário de cliente também grava fixo)
    razao_social: normalizarEspacos(b.razaoSocial),
    cnpj: null,
    cidade: normalizarEspacos(b.cidade) ? normalizarCidade(b.cidade) : null,
    uf: normalizarEspacos(b.uf) ? normalizarEspacos(b.uf).toUpperCase() : null,
    pre_cadastro: true,
  }).select("id, razao_social, cidade, uf, pre_cadastro").single();
  if (error && (faltaMigracaoCrm(error) || (error as any).code === "23502")) return NextResponse.json({ erro: MSG_MIGRACAO_PRE_CADASTRO }, { status: 409 });
  if (error) return NextResponse.json({ erro: `Falha ao salvar: ${error.message}` }, { status: 500 });

  let contatoId: string | null = null;
  if (contato) {
    const { data: c, error: ec } = await supabase.from("gp_orgaos_contatos").insert({ orgao_id: orgao.id, ...contatoParaGravar(contato), email: contatoParaGravar(contato).email || null }).select("id").single();
    if (ec) return NextResponse.json({ ok: true, orgao, contatoId: null, avisos: { contato: [`Cliente salvo, mas o contato não: ${ec.message}`] } });
    contatoId = c.id;
  }
  return NextResponse.json({ ok: true, orgao, contatoId, avisos: resultado.avisos });
}
