/** D52: página inicial. Montada no servidor, já com a sessão: sem piscar
 * "Acessar o sistema" para quem está logado.
 *   - sem sessão: identidade ASP + "Acessar o sistema";
 *   - conta ainda não ativada: aviso + Sair;
 *   - logado: "Olá, {nome}", o Dashboard do perfil e os atalhos que o perfil
 *     (e a função) pode abrir — a mesma lista do menu (lib/asp/menu). */
import Link from "next/link";
import Image from "next/image";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { carregarPermissoesFuncao } from "@/lib/asp/funcoes";
import { podeVerPrecificacaoUsuario } from "@/lib/asp/permissoes";
import { hrefDashboard } from "@/lib/asp/dashboard-acesso";
import { atalhosDoInicio } from "@/lib/asp/menu";
import BotaoSairInicio from "@/app/components/BotaoSairInicio";

export const dynamic = "force-dynamic";

// Fonte dos títulos do site institucional (grupobrid.com): só esta página usa,
// então é carregada aqui e não no layout (as outras telas não baixam o arquivo).
const antonio = localFont({
  src: "./fonts/Antonio-Variable.woff2",
  weight: "100 700",
  variable: "--fonte-brid",
  display: "swap",
});

type Sessao =
  | { tipo: "anonimo" }
  | { tipo: "inativo" }
  | { tipo: "ativo"; nome: string | null; perfil: string | null; verPrecificacao: boolean };

async function lerSessao(): Promise<Sessao> {
  const cookieStore = cookies();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      // Página (Server Component) não grava cookie; o middleware já renovou a sessão.
      setAll: () => {},
    },
  });
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { tipo: "anonimo" };
    const { data: p } = await supabase.from("gp_profiles").select("perfil, nome_completo, funcao, ativo").eq("id", user.id).maybeSingle();
    if (!p || !p.ativo) return { tipo: "inativo" };
    const permissoesFuncao = p.funcao ? await carregarPermissoesFuncao(supabase, p.funcao) : null;
    return {
      tipo: "ativo", nome: p.nome_completo || null, perfil: p.perfil || null,
      verPrecificacao: podeVerPrecificacaoUsuario({ perfil: p.perfil, funcao: p.funcao, permissoesFuncao }),
    };
  } catch {
    return { tipo: "anonimo" };
  }
}

export default async function PaginaInicial() {
  const sessao = await lerSessao();
  const primeiroNome = sessao.tipo === "ativo" ? (sessao.nome || "").trim().split(/\s+/)[0] : "";

  return (
    <main className={`landing ${antonio.variable}`} data-theme="dark">
      <div className="landing-conteudo">
        <Image src="/assets/asp-logo-branco.svg" alt="ASP — Advanced Services Provider" width={238} height={88} priority />

        <div className="landing-hero">
          <Image className="landing-mascote" src="/assets/asp-mascote.svg" alt="" aria-hidden="true" width={110} height={127} priority />
          <h1 className="landing-titulo">
            <span>Soluções em inspeção</span> <span>robótica industrial</span>
          </h1>
        </div>

        {sessao.tipo === "ativo" ? (
          <>
            <p className="landing-sub">{primeiroNome ? `Olá, ${primeiroNome}. ` : ""}O que você quer abrir?</p>
            <Link href={hrefDashboard(sessao.perfil)} className="landing-cta">Ir para o Dashboard →</Link>
            <nav aria-label="Atalhos" className="landing-atalhos">
              {atalhosDoInicio(sessao.perfil, { verPrecificacao: sessao.verPrecificacao }).map((a) => (
                <Link key={a.href} href={a.href} className="landing-atalho">
                  <strong>{a.rotulo}</strong>
                  <span>{a.descricao}</span>
                </Link>
              ))}
            </nav>
            <BotaoSairInicio />
          </>
        ) : sessao.tipo === "inativo" ? (
          <>
            <p className="landing-sub" role="status">
              Sua conta ainda não foi ativada. Peça ao administrador para liberar o acesso.
            </p>
            <BotaoSairInicio />
          </>
        ) : (
          <>
            <p className="landing-sub">Sistema interno de gestão de projetos e Ordens de Serviço.</p>
            <Link href="/login" className="landing-cta">Acessar o sistema →</Link>
          </>
        )}
      </div>

      <footer className="landing-rodape">© {new Date().getFullYear()} ASP · Advanced Services Provider</footer>
    </main>
  );
}
