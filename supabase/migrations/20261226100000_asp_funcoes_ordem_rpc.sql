-- Ordem das funções gravada de uma vez (um único UPDATE = tudo ou nada).
-- Antes, a API gravava função por função: uma falha no meio deixava a ordem
-- pela metade. Só a chave de serviço (API de Administração) executa.
-- Mudar só a ordem não troca a versão (updated_at) — o trigger
-- gp_funcoes_antes_gravar já ignora a coluna ordem.
create or replace function public.gp_reordenar_funcoes(p_ids uuid[])
returns integer
language sql
as $$
  with nova as (
    select t.id, t.ord::int as ordem
    from unnest(p_ids) with ordinality as t(id, ord)
  ), alt as (
    update public.gp_funcoes f
       set ordem = nova.ordem
      from nova
     where f.id = nova.id
       and f.ordem is distinct from nova.ordem
    returning 1
  )
  select count(*)::int from alt;
$$;

revoke all on function public.gp_reordenar_funcoes(uuid[]) from public, anon, authenticated;
grant execute on function public.gp_reordenar_funcoes(uuid[]) to service_role;

notify pgrst, 'reload schema';
