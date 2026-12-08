-- ============================================================================
-- ASP — Precificação: diária do engenheiro sênior em dia de viagem.
--
-- Antes o engenheiro sênior em viagem usava a diária de viagem do engenheiro
-- (diaria_mob_engenheiro). Agora tem valor próprio (planilha 55MG26: R$ 1.600).
-- Propostas já calculadas guardam os valores do cálculo: sem esta chave,
-- continuam usando a diária de viagem do engenheiro.
--
-- Idempotente: on conflict do nothing (não sobrescreve um valor já editado).
-- ============================================================================

insert into public.gp_precificacao_parametros (chave, grupo, rotulo, valor, unidade, referencia, ordem, confirmado) values
  ('diaria_mob_engenheiro_senior', 'equipe', 'Engenheiro sênior em dia de viagem', 1600, 'R$/dia', 'Planilha 55MG26', 55, false)
on conflict (chave) do nothing;

notify pgrst, 'reload schema';
