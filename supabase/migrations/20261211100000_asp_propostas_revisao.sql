-- ============================================================================
-- ASP — Proposta: revisão (docs/ESPEC-CALCULO-PROPOSTA.md, 9.5 e 9.7).
--   Para reprecificar uma proposta já enviada ou respondida (ex.: torre depois
--   da batimetria), o Comercial cria uma revisão: um rascunho novo com os
--   mesmos questionários, distância, margem e ajustes, ligado à mesma
--   oportunidade. A anterior fica "substituida" (só leitura).
--   numero_revisao  1 na original, +1 a cada revisão.
--   revisao_de      proposta da qual esta é revisão.
--   substituida_por revisão que substituiu esta.
-- Gravado pelo servidor, como as outras mudanças de situação. Pode rodar mais
-- de uma vez.
-- ============================================================================

alter table public.gp_propostas add column if not exists numero_revisao int not null default 1;
alter table public.gp_propostas add column if not exists revisao_de uuid references public.gp_propostas (id) on delete set null;
alter table public.gp_propostas add column if not exists substituida_por uuid references public.gp_propostas (id) on delete set null;

alter table public.gp_propostas drop constraint if exists gp_propostas_numero_revisao_check;
alter table public.gp_propostas add constraint gp_propostas_numero_revisao_check check (numero_revisao between 1 and 99);

alter table public.gp_propostas drop constraint if exists gp_propostas_situacao_check;
alter table public.gp_propostas add constraint gp_propostas_situacao_check
  check (situacao in ('rascunho','em_aprovacao','aprovada','enviada','aceita','aceita_parcial','recusada','cancelada','substituida'));

-- Uma revisão por proposta.
create unique index if not exists uq_gp_propostas_revisao_de on public.gp_propostas (revisao_de) where revisao_de is not null;

notify pgrst, 'reload schema';
