import { NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { hrefDashboard } from "@/lib/asp/dashboard-acesso";

// D52: "/" é a página inicial pública (landing) — vem antes do login.
// /definir-senha (link do convite / redefinição) e /esqueci-senha precisam
// abrir deslogado; quem já está logado também pode usá-las. /q/<token> é o
// questionário que o cliente responde sem login (o token é a credencial).
const ROTAS_PUBLICAS = ["/", "/login", "/definir-senha", "/esqueci-senha", "/q"];

export async function middleware(request: NextRequest) {
  const { supabaseResponse, autenticado, contaInativa, perfil } = await updateSession(request);

  const path = request.nextUrl.pathname;
  const rotaPublica = ROTAS_PUBLICAS.some((r) => path === r || (r !== "/" && path.startsWith(r + "/")));

  // Rotas de API tratam sua própria autorização (ou dependem do RLS do
  // Supabase); não redirecionamos aqui para não quebrar chamadas fetch com
  // uma resposta de redirecionamento HTML no lugar de JSON.
  if (path.startsWith("/api/")) {
    return supabaseResponse;
  }

  // Usa "autenticado" (Supabase Auth + gp_profiles.ativo), não só a sessão do
  // Supabase — senão um usuário logado no Auth mas ainda não ativado neste
  // app entra em loop: as páginas o deixam passar, as APIs devolvem 401 e
  // mandam de volta para /login, e o middleware manda de volta pra "/".
  if (!autenticado && !rotaPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("proximo", path);
    if (contaInativa) url.searchParams.set("erro", "inativo");
    return NextResponse.redirect(url);
  }

  // Logado no /login vai direto ao Dashboard do perfil (o Comercial ao
  // Comercial); a página inicial "/" continua acessível para qualquer um.
  if (autenticado && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = hrefDashboard(perfil);
    url.search = "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Aplica a todas as rotas, exceto arquivos estáticos e de imagem do Next.js
     * e arquivos estáticos servidos direto de /public (logo, ícones etc. —
     * precisam carregar mesmo sem sessão, ex.: na própria tela de login).
     * As rotas de API cuidam da própria autenticação/RLS via Supabase.
     */
    "/((?!_next/static|_next/image|favicon.ico|assets/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
