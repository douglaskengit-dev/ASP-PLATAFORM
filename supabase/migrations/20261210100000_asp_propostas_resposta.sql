-- ============================================================================
-- ASP — Proposta: resposta do cliente item a item (docs/ESPEC-CALCULO-PROPOSTA.md, 9.7).
--   itens_aceitos  ids dos itens aceitos (com mobilização e integração).
--   valor_aceito   soma dos preços dos itens aceitos (vira o valor da
--                  oportunidade no Follow-up).
--   resposta_*     data, quem registrou e observação do cliente.
-- Gravado pelo servidor, como as outras mudanças de situação. Pode rodar mais
-- de uma vez.
-- ============================================================================

alter table public.gp_propostas add column if not exists itens_aceitos jsonb;
alter table public.gp_propostas add column if not exists valor_aceito numeric(14,2);
alter table public.gp_propostas add column if not exists resposta_em date;
alter table public.gp_propostas add column if not exists resposta_por uuid references public.gp_profiles (id) on delete set null;
alter table public.gp_propostas add column if not exists resposta_obs text;

alter table public.gp_propostas drop constraint if exists gp_propostas_resposta_obs_check;
alter table public.gp_propostas add constraint gp_propostas_resposta_obs_check check (resposta_obs is null or char_length(resposta_obs) <= 2000);
alter table public.gp_propostas drop constraint if exists gp_propostas_valor_aceito_check;
alter table public.gp_propostas add constraint gp_propostas_valor_aceito_check check (valor_aceito is null or valor_aceito >= 0);

notify pgrst, 'reload schema';
