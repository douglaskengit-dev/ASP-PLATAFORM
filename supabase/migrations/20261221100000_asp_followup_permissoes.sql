-- Follow-up: só Comercial, Gerência e Administração criam e alteram
-- oportunidades (gp_processos).
--
-- Antes, a policy de UPDATE liberava para qualquer perfil ativo
-- (20260717083457): pelo cliente do navegador, alguém da Operação podia mudar
-- resultado, etapa, valor ou projeto de uma oportunidade sem passar pelas
-- regras de status das rotas. A leitura continua liberada para todos os
-- perfis ativos (Dashboards, OS). A exclusão continua: quem criou ou o
-- Administrador. As rotinas do servidor (renovação de recorrentes, avisos)
-- usam a chave de serviço e não passam pela RLS.

drop policy if exists gp_processos_insert on public.gp_processos;
create policy gp_processos_insert on public.gp_processos for insert to authenticated
  with check (criado_por = auth.uid() and public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));

drop policy if exists gp_processos_update on public.gp_processos;
create policy gp_processos_update on public.gp_processos for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));

notify pgrst, 'reload schema';
