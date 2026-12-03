-- ============================================================================
-- ASP — Proteções de banco para propostas e questionários (revisão de QA).
--   gp_propostas      o Comercial só altera rascunho pelo acesso direto ao
--                     banco; aprovar/enviar ficará numa função própria
--                     (próxima etapa), sem pular a aprovação da Gerência.
--   gp_questionarios  pelo acesso de usuário (não pela chave de serviço da
--                     página pública): as respostas do cliente não mudam, o
--                     link/cliente/tipo não mudam e a situação só segue o
--                     fluxo enviado/respondido → em_revisao ⇄ revisado.
-- Pode rodar mais de uma vez.
-- ============================================================================

drop policy if exists gp_propostas_update on public.gp_propostas;
create policy gp_propostas_update on public.gp_propostas for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') and situacao = 'rascunho')
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') and situacao = 'rascunho');

create or replace function public.gp_questionarios_proteger()
returns trigger language plpgsql set search_path = public as $$
begin
  -- A página pública (cliente) grava pela chave de serviço.
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.respostas is distinct from old.respostas then
    raise exception 'As respostas do cliente não podem ser alteradas: corrija pela revisão.';
  end if;
  if new.token is distinct from old.token or new.orgao_id is distinct from old.orgao_id or new.tipo is distinct from old.tipo then
    raise exception 'Link, cliente e tipo do questionário não podem ser alterados.';
  end if;
  if new.situacao is distinct from old.situacao and not (
       (old.situacao in ('enviado','respondido') and new.situacao = 'em_revisao')
    or (old.situacao = 'em_revisao' and new.situacao = 'revisado')
    or (old.situacao = 'revisado' and new.situacao = 'em_revisao')) then
    raise exception 'Mudança de situação inválida: %→%', old.situacao, new.situacao;
  end if;
  if new.revisao is distinct from old.revisao and new.situacao <> 'em_revisao' then
    raise exception 'A revisão só pode ser alterada com o questionário em revisão.';
  end if;
  return new;
end $$;
drop trigger if exists trg_gp_questionarios_proteger on public.gp_questionarios;
create trigger trg_gp_questionarios_proteger before update on public.gp_questionarios
  for each row execute function public.gp_questionarios_proteger();

notify pgrst, 'reload schema';
