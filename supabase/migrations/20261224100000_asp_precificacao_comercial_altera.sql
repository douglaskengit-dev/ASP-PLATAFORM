-- ============================================================================
-- ASP — O Comercial passa a alterar a precificação (antes só consultava).
--
-- Policy de UPDATE de gp_precificacao_parametros: admin, gerencia e
-- comercial por perfil, ou a função com "Alterar a precificação"
-- (migração 20261223100000). Leitura e histórico não mudam. O histórico de
-- cada mudança continua gravado pelo gatilho, com quem alterou.
--
-- Idempotente: pode rodar de novo.
-- ============================================================================

drop policy if exists gp_precificacao_parametros_update on public.gp_precificacao_parametros;
create policy gp_precificacao_parametros_update on public.gp_precificacao_parametros for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') or public.gp_funcao_permite('pode_editar_precificacao'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') or public.gp_funcao_permite('pode_editar_precificacao'));

notify pgrst, 'reload schema';
