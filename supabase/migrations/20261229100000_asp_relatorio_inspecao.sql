-- ============================================================================
-- ASP — Precificação: relatório da inspeção com valor próprio.
--
-- A proposta passa a cobrar um relatório por serviço, como na planilha
-- 55MG26: o da inspeção (visual, batimetria: R$ 1.000) e o da limpeza
-- (custo_relatorio: R$ 1.500). Propostas já calculadas guardam os valores
-- do cálculo: sem esta chave, a inspeção usa o valor do relatório da limpeza.
--
-- Idempotente: on conflict do nothing (não sobrescreve um valor já editado).
-- ============================================================================

insert into public.gp_precificacao_parametros (chave, grupo, rotulo, valor, unidade, referencia, ordem, confirmado) values
  ('custo_relatorio_inspecao', 'custos', 'Relatório da inspeção impresso + mídia', 1000, 'R$/obra', 'Planilha 55MG26', 205, false)
on conflict (chave) do nothing;

update public.gp_precificacao_parametros
   set rotulo = 'Relatório da limpeza impresso + mídia'
 where chave = 'custo_relatorio' and rotulo = 'Relatório impresso + mídia';

notify pgrst, 'reload schema';
