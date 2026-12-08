-- Cargo e registro profissional (sai nas assinaturas dos relatórios) passa a
-- ser protegido como perfil, função, status e e-mail: só administrador ativo
-- (ou a chave de serviço da API de Administração de usuários / SQL Editor)
-- altera. Antes, qualquer usuário podia mudar o próprio pelo cliente do
-- navegador, porque a policy de update permite editar a própria linha (para o
-- nome) e o trigger não conferia esta coluna.
create or replace function public.gp_profiles_protege_campos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Chave de serviço (API) e SQL Editor: auth.uid() é nulo.
  if auth.uid() is null then
    return new;
  end if;
  if exists (select 1 from public.gp_profiles p where p.id = auth.uid() and p.perfil = 'admin' and p.ativo) then
    return new;
  end if;
  if new.perfil is distinct from old.perfil
     or new.ativo is distinct from old.ativo
     or new.funcao is distinct from old.funcao
     or new.email is distinct from old.email
     or new.registro_profissional is distinct from old.registro_profissional
     or new.id is distinct from old.id then
    raise exception 'Somente administradores podem alterar perfil, função, status, e-mail ou cargo e registro.'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- O trigger trg_gp_profiles_protege_campos (20261101100000) já aponta para esta
-- função; recriar a função basta.

notify pgrst, 'reload schema';
