-- ============================================================================
-- ASP — Proposta calculada a partir dos questionários revisados
-- (docs/ESPEC-CALCULO-PROPOSTA.md, seções 2 a 9).
--   gp_precificacao_parametros  + equipe padrão por tipo de serviço
--                               (quantas pessoas de cada função), "a confirmar".
--   gp_propostas                cliente + local + questionários usados.
--                               Guarda os parâmetros e as respostas do momento
--                               do cálculo (mudar a tabela de preços ou reabrir
--                               a revisão não altera a proposta), os ajustes do
--                               Comercial e o resultado (itens, totais).
-- Acesso: Admin, Gerência e Comercial. Pode rodar mais de uma vez.
-- ============================================================================

insert into public.gp_precificacao_parametros (chave, grupo, rotulo, valor, unidade, referencia, ordem, confirmado) values
  ('equipe_inspecao_eng_senior', 'equipe_padrao', 'Inspeção: engenheiro sênior', 0, 'pessoas', 'Sugestão', 10, false),
  ('equipe_inspecao_engenheiro', 'equipe_padrao', 'Inspeção: engenheiro', 1, 'pessoas', 'Sugestão', 20, false),
  ('equipe_inspecao_tecnico',    'equipe_padrao', 'Inspeção: técnico', 1, 'pessoas', 'Sugestão', 30, false),
  ('equipe_inspecao_auxiliar',   'equipe_padrao', 'Inspeção: auxiliar', 0, 'pessoas', 'Sugestão', 40, false),
  ('equipe_limpeza_eng_senior',  'equipe_padrao', 'Limpeza: engenheiro sênior', 1, 'pessoas', 'Planilhas 55MG26 / 63MG26', 50, false),
  ('equipe_limpeza_engenheiro',  'equipe_padrao', 'Limpeza: engenheiro', 0, 'pessoas', 'Planilhas 55MG26 / 63MG26', 60, false),
  ('equipe_limpeza_tecnico',     'equipe_padrao', 'Limpeza: técnico', 1, 'pessoas', 'Planilhas 55MG26 / 63MG26', 70, false),
  ('equipe_limpeza_auxiliar',    'equipe_padrao', 'Limpeza: auxiliar', 1, 'pessoas', 'Planilhas 55MG26 / 63MG26', 80, false),
  ('equipe_pig_eng_senior',      'equipe_padrao', 'Pig: engenheiro sênior', 0, 'pessoas', 'Planilha 28MG26', 90, false),
  ('equipe_pig_engenheiro',      'equipe_padrao', 'Pig: engenheiro', 1, 'pessoas', 'Planilha 28MG26', 100, false),
  ('equipe_pig_tecnico',         'equipe_padrao', 'Pig: técnico', 1, 'pessoas', 'Planilha 28MG26', 110, false),
  ('equipe_pig_auxiliar',        'equipe_padrao', 'Pig: auxiliar', 0, 'pessoas', 'Planilha 28MG26', 120, false),
  ('equipe_pig_vdt',             'equipe_padrao', 'Pig: técnicos de VDT na inspeção', 2, 'pessoas', 'Planilha 28MG26', 130, false)
on conflict (chave) do nothing;

create table if not exists public.gp_propostas (
  id uuid primary key default gen_random_uuid(),
  orgao_id uuid not null references public.gp_orgaos (id) on delete restrict,
  processo_id uuid references public.gp_processos (id) on delete set null,
  titulo text not null check (char_length(titulo) between 1 and 200),
  situacao text not null default 'rascunho'
    check (situacao in ('rascunho','em_aprovacao','aprovada','enviada','aceita','aceita_parcial','recusada','cancelada')),
  local text check (local is null or char_length(local) <= 200),
  distancia_km numeric(8,0) check (distancia_km is null or distancia_km between 0 and 10000),
  margem_pct numeric(5,2) not null check (margem_pct >= 0 and margem_pct < 70),
  parametros jsonb not null,
  questionarios jsonb not null check (pg_column_size(questionarios) <= 1048576),
  ajustes jsonb not null default '{}'::jsonb check (pg_column_size(ajustes) <= 262144),
  resultado jsonb,
  preco_total numeric(14,2),
  custo_total numeric(14,2),
  margem_total_pct numeric(6,2),
  prazo_dias numeric(6,1),
  estimada boolean not null default false,
  criado_por uuid references public.gp_profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_por uuid references public.gp_profiles (id) on delete set null,
  atualizado_em timestamptz not null default now()
);
create index if not exists idx_gp_propostas_orgao on public.gp_propostas (orgao_id);
create index if not exists idx_gp_propostas_situacao on public.gp_propostas (situacao, atualizado_em desc);

alter table public.gp_propostas enable row level security;

drop policy if exists gp_propostas_select on public.gp_propostas;
create policy gp_propostas_select on public.gp_propostas for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_propostas_insert on public.gp_propostas;
create policy gp_propostas_insert on public.gp_propostas for insert to authenticated
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial') and criado_por = auth.uid());
drop policy if exists gp_propostas_update on public.gp_propostas;
create policy gp_propostas_update on public.gp_propostas for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_propostas_delete on public.gp_propostas;
create policy gp_propostas_delete on public.gp_propostas for delete to authenticated
  using (situacao = 'rascunho' and (criado_por = auth.uid() or public.gp_perfil_atual_asp() = 'admin'));

-- PostgREST: recarrega o cache do schema.
notify pgrst, 'reload schema';
