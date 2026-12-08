-- ============================================================================
-- ASP — Histórico da proposta: qual ação gerou cada mudança de situação.
--
-- Antes, "Devolver ao Comercial" (Gerência) e "Voltar para rascunho" (o
-- próprio Comercial retirando o pedido) gravavam o mesmo de → para
-- (em_aprovacao → rascunho), e as Tarefas do dia não sabiam distinguir.
-- Linhas antigas ficam com acao nula. Pode rodar mais de uma vez.
-- ============================================================================

alter table public.gp_proposta_historico add column if not exists acao text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gp_proposta_historico_acao_check') then
    alter table public.gp_proposta_historico add constraint gp_proposta_historico_acao_check
      check (acao is null or acao in ('pedir_aprovacao', 'aprovar', 'devolver', 'reabrir', 'enviar', 'responder', 'desfazer_resposta', 'cancelar'));
  end if;
end $$;
