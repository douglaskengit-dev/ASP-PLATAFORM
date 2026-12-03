-- ============================================================================
-- ASP — Questionários de serviço online (docs/ESPEC-CALCULO-PROPOSTA.md, 9 e 10).
--   gp_questionarios          um questionário por cliente e tipo de serviço:
--                             token do link público (/q/<token>), respostas do
--                             cliente (nunca alteradas pela revisão), respostas
--                             revisadas e a situação:
--                             enviado → respondido → em_revisao → revisado.
--   gp_questionario_correcoes cada correção da revisão: campo, valor do
--                             cliente, valor revisado, motivo, quem e quando.
-- Acesso interno: Admin, Gerência e Comercial (RLS). O cliente não tem login:
-- a página pública fala com a API, que usa a chave de serviço e confere o token.
-- Pode rodar mais de uma vez.
-- ============================================================================

create table if not exists public.gp_questionarios (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (char_length(token) >= 24),
  tipo text not null check (tipo in ('agua','produto','dutos','pig','raspador','torre','costado')),
  orgao_id uuid not null references public.gp_orgaos (id) on delete restrict,
  processo_id uuid references public.gp_processos (id) on delete set null,
  situacao text not null default 'enviado' check (situacao in ('enviado','respondido','em_revisao','revisado')),
  respostas jsonb not null default '{}'::jsonb check (pg_column_size(respostas) <= 262144),
  revisao jsonb check (revisao is null or pg_column_size(revisao) <= 262144),
  observacao_interna text check (observacao_interna is null or char_length(observacao_interna) <= 2000),
  criado_por uuid references public.gp_profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  respondido_em timestamptz,
  revisao_iniciada_em timestamptz,
  revisado_em timestamptz,
  revisado_por uuid references public.gp_profiles (id) on delete set null
);
create index if not exists idx_gp_questionarios_orgao on public.gp_questionarios (orgao_id);
create index if not exists idx_gp_questionarios_situacao on public.gp_questionarios (situacao, criado_em desc);

create table if not exists public.gp_questionario_correcoes (
  id bigint generated always as identity primary key,
  questionario_id uuid not null references public.gp_questionarios (id) on delete cascade,
  campo text not null,
  valor_cliente jsonb,
  valor_revisado jsonb,
  motivo text not null check (char_length(motivo) between 1 and 1000),
  corrigido_por uuid references public.gp_profiles (id) on delete set null,
  corrigido_em timestamptz not null default now()
);
create index if not exists idx_gp_questionario_correcoes_q on public.gp_questionario_correcoes (questionario_id, corrigido_em desc);

alter table public.gp_questionarios enable row level security;
alter table public.gp_questionario_correcoes enable row level security;

drop policy if exists gp_questionarios_select on public.gp_questionarios;
create policy gp_questionarios_select on public.gp_questionarios for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_questionarios_insert on public.gp_questionarios;
create policy gp_questionarios_insert on public.gp_questionarios for insert to authenticated
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') and criado_por = auth.uid());
drop policy if exists gp_questionarios_update on public.gp_questionarios;
create policy gp_questionarios_update on public.gp_questionarios for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_questionarios_delete on public.gp_questionarios;
create policy gp_questionarios_delete on public.gp_questionarios for delete to authenticated
  using (situacao = 'enviado' and (criado_por = auth.uid() or public.gp_perfil_atual_asp() = 'admin'));

drop policy if exists gp_questionario_correcoes_select on public.gp_questionario_correcoes;
create policy gp_questionario_correcoes_select on public.gp_questionario_correcoes for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_questionario_correcoes_insert on public.gp_questionario_correcoes;
create policy gp_questionario_correcoes_insert on public.gp_questionario_correcoes for insert to authenticated
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') and corrigido_por = auth.uid());

-- PostgREST: recarrega o cache do schema.
notify pgrst, 'reload schema';
