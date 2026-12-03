-- ============================================================================
-- ASP — Proposta: aprovação interna, documento e envio ao cliente
-- (docs/ESPEC-CALCULO-PROPOSTA.md, 9.6 etapas 4 e 5).
--   gp_propostas           validade (dias), condições do documento, quem pediu
--                          e quem aprovou, envio (data, versão no Follow-up e
--                          PDF enviado).
--   gp_proposta_historico  cada mudança de situação, com motivo.
-- As mudanças de situação são feitas pelo servidor (chave de serviço) depois
-- de conferir o perfil: pelo acesso de usuário a proposta só muda em
-- rascunho (migração 20261208100000). Pode rodar mais de uma vez.
-- ============================================================================

alter table public.gp_propostas add column if not exists validade_dias int not null default 30;
alter table public.gp_propostas add column if not exists condicoes text;
alter table public.gp_propostas add column if not exists aprovacao_pedida_em timestamptz;
alter table public.gp_propostas add column if not exists aprovacao_pedida_por uuid references public.gp_profiles (id) on delete set null;
alter table public.gp_propostas add column if not exists aprovado_em timestamptz;
alter table public.gp_propostas add column if not exists aprovado_por uuid references public.gp_profiles (id) on delete set null;
alter table public.gp_propostas add column if not exists enviada_em date;
alter table public.gp_propostas add column if not exists enviada_por uuid references public.gp_profiles (id) on delete set null;
alter table public.gp_propostas add column if not exists processo_versao_id uuid references public.gp_processo_propostas (id) on delete set null;
alter table public.gp_propostas add column if not exists documento text;

alter table public.gp_propostas drop constraint if exists gp_propostas_validade_dias_check;
alter table public.gp_propostas add constraint gp_propostas_validade_dias_check check (validade_dias between 1 and 365);
alter table public.gp_propostas drop constraint if exists gp_propostas_condicoes_check;
alter table public.gp_propostas add constraint gp_propostas_condicoes_check check (condicoes is null or char_length(condicoes) <= 4000);

create table if not exists public.gp_proposta_historico (
  id uuid primary key default gen_random_uuid(),
  proposta_id uuid not null references public.gp_propostas (id) on delete cascade,
  de text not null,
  para text not null,
  motivo text check (motivo is null or char_length(motivo) <= 1000),
  por uuid references public.gp_profiles (id) on delete set null,
  em timestamptz not null default now()
);
create index if not exists idx_gp_proposta_historico on public.gp_proposta_historico (proposta_id, em);

alter table public.gp_proposta_historico enable row level security;
drop policy if exists gp_proposta_historico_select on public.gp_proposta_historico;
create policy gp_proposta_historico_select on public.gp_proposta_historico for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
-- Sem insert/update/delete pelo acesso de usuário: só o servidor grava.

notify pgrst, 'reload schema';
