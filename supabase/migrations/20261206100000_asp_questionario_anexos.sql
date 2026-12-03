-- ============================================================================
-- ASP — Anexos dos questionários de serviço (fotos, desenhos, documentos).
--   gp_questionario_anexos   um registro por arquivo no bucket gp-arquivos,
--                            em questionarios/<questionario>/<uuid>.<ext>.
--                            enviado_pelo_cliente: veio pelo link público;
--                            false = o Comercial anexou (ex.: recebeu por e-mail).
-- O arquivo vai do navegador direto ao storage (URL assinada); a API confere
-- o arquivo lá antes de registrar. Acesso interno: Admin, Gerência e Comercial.
-- Pode rodar mais de uma vez.
-- ============================================================================

create table if not exists public.gp_questionario_anexos (
  id uuid primary key default gen_random_uuid(),
  questionario_id uuid not null references public.gp_questionarios (id) on delete cascade,
  caminho text not null unique,
  nome text not null check (char_length(nome) between 1 and 200),
  mime text not null default 'application/octet-stream',
  tamanho bigint not null check (tamanho > 0),
  enviado_pelo_cliente boolean not null default true,
  criado_por uuid references public.gp_profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists idx_gp_questionario_anexos_q on public.gp_questionario_anexos (questionario_id, criado_em);

alter table public.gp_questionario_anexos enable row level security;
drop policy if exists gp_questionario_anexos_select on public.gp_questionario_anexos;
create policy gp_questionario_anexos_select on public.gp_questionario_anexos for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_questionario_anexos_insert on public.gp_questionario_anexos;
create policy gp_questionario_anexos_insert on public.gp_questionario_anexos for insert to authenticated
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_questionario_anexos_delete on public.gp_questionario_anexos;
create policy gp_questionario_anexos_delete on public.gp_questionario_anexos for delete to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));

-- PostgREST: recarrega o cache do schema.
notify pgrst, 'reload schema';
