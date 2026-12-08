/** Itens do menu principal (BarraUsuario) e atalhos da página inicial —
 * uma lista só, para os dois nunca divergirem. Puro: roda no servidor e na
 * tela. As páginas e APIs conferem o acesso de novo. */
import { hrefDashboard, podeVerPainel } from "@/lib/asp/dashboard-acesso";
import { podeUsarCrm } from "@/lib/validacao/crm";

export interface ItemMenu { href: string; rotulo: string; descricao: string }

export function itensDoMenu(perfil: string | null | undefined, o: { verPrecificacao: boolean }): ItemMenu[] {
  return [
    { href: hrefDashboard(perfil), rotulo: "Dashboard", descricao: "Indicadores e pendências da sua área" },
    ...(podeUsarCrm(perfil) ? [
      { href: "/followup", rotulo: "Follow-up", descricao: "Oportunidades e próximas ações" },
      { href: "/questionarios", rotulo: "Questionários", descricao: "Levantamento com o cliente" },
      { href: "/propostas", rotulo: "Propostas", descricao: "Cálculo e envio de propostas" },
    ] : []),
    { href: "/projetos", rotulo: "Projetos", descricao: "Projetos e Ordens de Serviço" },
    { href: "/arquivos", rotulo: "Arquivos", descricao: "Documentos e relatórios" },
    { href: "/catalogo", rotulo: "Catálogo", descricao: "Equipamentos e procedimentos" },
    ...(o.verPrecificacao ? [{ href: "/precificacao", rotulo: "Precificação", descricao: "Tabela de preços das propostas" }] : []),
    { href: "/lixeira", rotulo: "Lixeira", descricao: "Itens excluídos" },
  ];
}

/** Atalhos da página inicial: as Tarefas do dia (quem vê o Dashboard
 * Comercial) e os itens do menu, menos o Dashboard (botão principal) e a
 * Lixeira. */
export function atalhosDoInicio(perfil: string | null | undefined, o: { verPrecificacao: boolean }): ItemMenu[] {
  const tarefas: ItemMenu[] = podeVerPainel(perfil, "comercial")
    ? [{ href: "/dashboard/comercial#tarefas", rotulo: "Tarefas do dia", descricao: "O que o Comercial tem para hoje" }]
    : [];
  return [...tarefas, ...itensDoMenu(perfil, o).filter((i) => i.rotulo !== "Dashboard" && i.href !== "/lixeira")];
}
