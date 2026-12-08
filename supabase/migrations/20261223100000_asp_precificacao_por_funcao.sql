-- ============================================================================
-- ASP — Precificação liberada por função ("Permissões por função").
--
-- 1) gp_funcoes ganha duas marcas (boolean, padrão false — ninguém ganha
--    acesso novo sem o administrador marcar):
--      pode_ver_precificacao     "Ver a precificação": abre a tela e consulta
--                                a tabela de preços e o histórico
--      pode_editar_precificacao  "Alterar a precificação": altera e confirma
--                                os valores (inclui ver)
--    Regra efetiva (API + RLS): o PERFIL já permite (ver: admin, gerencia,
--    comercial; alterar: admin, gerencia — como antes) OU a função do
--    usuário tem a marca, qualquer que seja o perfil.
-- 2) Trigger de versão, gp_salvar_permissoes_funcoes e gp_funcao_permite
--    passam a considerar as marcas novas (as anteriores continuam iguais).
-- 3) RLS de gp_precificacao_parametros (select/update) e
--    gp_precificacao_historico (select): perfil OU marca da função.
--
-- Idempotente: pode rodar de novo.
-- ============================================================================

-- 1) Colunas
alter table public.gp_funcoes add column if not exists pode_ver_precificacao boolean not null default false;
alter table public.gp_funcoes add column if not exists pode_editar_precificacao boolean not null default false;

-- 2) Versão: mudar uma marca também troca updated_at.
create or replace function public.gp_funcoes_antes_gravar() returns trigger
language plpgsql as $$
begin
  if coalesce(btrim(new.nome_rdo), '') = '' then
    new.nome_rdo := new.nome || ' de operações';
  else
    new.nome_rdo := btrim(new.nome_rdo);
  end if;
  if tg_op = 'UPDATE' then
    if (new.nome, new.nome_rdo, new.ativo, new.pode_aprovar_medicao, new.pode_excluir_projetos,
        new.pode_editar_revisao, new.lideranca_equipe,
        new.pode_registrar_medicao, new.pode_registrar_fotos, new.pode_preparar_rdo,
        new.pode_ver_precificacao, new.pode_editar_precificacao)
       is distinct from
       (old.nome, old.nome_rdo, old.ativo, old.pode_aprovar_medicao, old.pode_excluir_projetos,
        old.pode_editar_revisao, old.lideranca_equipe,
        old.pode_registrar_medicao, old.pode_registrar_fotos, old.pode_preparar_rdo,
        old.pode_ver_precificacao, old.pode_editar_precificacao) then
      new.updated_at := clock_timestamp();
    else
      new.updated_at := old.updated_at;
    end if;
  end if;
  return new;
end $$;

-- 2) Matriz de permissões: grava tudo ou nada, conferindo a versão.
create or replace function public.gp_salvar_permissoes_funcoes(p_itens jsonb)
returns jsonb
language plpgsql as $$
declare
  it jsonb;
  v_versao timestamptz;
  saida jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception 'gp_funcoes: itens inválidos';
  end if;
  for it in select * from jsonb_array_elements(p_itens)
  loop
    update public.gp_funcoes
       set pode_aprovar_medicao = coalesce((it ->> 'pode_aprovar_medicao')::boolean, pode_aprovar_medicao),
           pode_excluir_projetos = coalesce((it ->> 'pode_excluir_projetos')::boolean, pode_excluir_projetos),
           pode_editar_revisao = coalesce((it ->> 'pode_editar_revisao')::boolean, pode_editar_revisao),
           pode_registrar_medicao = coalesce((it ->> 'pode_registrar_medicao')::boolean, pode_registrar_medicao),
           pode_registrar_fotos = coalesce((it ->> 'pode_registrar_fotos')::boolean, pode_registrar_fotos),
           pode_preparar_rdo = coalesce((it ->> 'pode_preparar_rdo')::boolean, pode_preparar_rdo),
           pode_ver_precificacao = coalesce((it ->> 'pode_ver_precificacao')::boolean, pode_ver_precificacao),
           pode_editar_precificacao = coalesce((it ->> 'pode_editar_precificacao')::boolean, pode_editar_precificacao),
           lideranca_equipe = coalesce((it ->> 'lideranca_equipe')::boolean, lideranca_equipe)
     where id = (it ->> 'id')::uuid
       and updated_at = (it ->> 'versao')::timestamptz
     returning updated_at into v_versao;
    if not found then
      raise exception 'gp_funcoes_versao' using hint = it ->> 'id';
    end if;
    saida := saida || jsonb_build_array(jsonb_build_object('id', it ->> 'id', 'versao', v_versao));
  end loop;
  return saida;
end $$;

revoke all on function public.gp_salvar_permissoes_funcoes(jsonb) from public, anon, authenticated;
grant execute on function public.gp_salvar_permissoes_funcoes(jsonb) to service_role;

-- 2) A função do usuário logado tem a marca? (lista fechada de marcas)
create or replace function public.gp_funcao_permite(flag text)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce((
    select case flag
             when 'pode_registrar_medicao'   then f.pode_registrar_medicao
             when 'pode_registrar_fotos'     then f.pode_registrar_fotos
             when 'pode_preparar_rdo'        then f.pode_preparar_rdo
             when 'pode_aprovar_medicao'     then f.pode_aprovar_medicao
             when 'pode_excluir_projetos'    then f.pode_excluir_projetos
             when 'pode_editar_revisao'      then f.pode_editar_revisao
             when 'pode_ver_precificacao'    then f.pode_ver_precificacao
             when 'pode_editar_precificacao' then f.pode_editar_precificacao
             when 'lideranca_equipe'         then f.lideranca_equipe
             else false
           end
      from public.gp_profiles p
      join public.gp_funcoes f on f.nome = p.funcao
     where p.id = auth.uid() and p.ativo
     limit 1), false);
$$;

revoke all on function public.gp_funcao_permite(text) from public, anon;
grant execute on function public.gp_funcao_permite(text) to authenticated, service_role;

-- 3) RLS da precificação: perfil OU marca da função.
drop policy if exists gp_precificacao_parametros_select on public.gp_precificacao_parametros;
create policy gp_precificacao_parametros_select on public.gp_precificacao_parametros for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial')
         or public.gp_funcao_permite('pode_ver_precificacao')
         or public.gp_funcao_permite('pode_editar_precificacao'));
drop policy if exists gp_precificacao_parametros_update on public.gp_precificacao_parametros;
create policy gp_precificacao_parametros_update on public.gp_precificacao_parametros for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia') or public.gp_funcao_permite('pode_editar_precificacao'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia') or public.gp_funcao_permite('pode_editar_precificacao'));

drop policy if exists gp_precificacao_historico_select on public.gp_precificacao_historico;
create policy gp_precificacao_historico_select on public.gp_precificacao_historico for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial')
         or public.gp_funcao_permite('pode_ver_precificacao')
         or public.gp_funcao_permite('pode_editar_precificacao'));

notify pgrst, 'reload schema';
