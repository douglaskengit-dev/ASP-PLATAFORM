-- ============================================================================
-- ASP — Precificação: translado do aeroporto passa a ser por trecho.
--
-- A mobilização aérea cobra o translado ida e volta (2 trechos), como na
-- planilha 55MG26 (R$ 500 × 2). Só o rótulo e a unidade mudam; o valor fica
-- como a Gerência deixou.
--
-- Idempotente.
-- ============================================================================

update public.gp_precificacao_parametros
   set rotulo = 'Translado aeroporto (por trecho; ida e volta = 2)', unidade = 'R$/trecho'
 where chave = 'custo_translado'
   and (rotulo is distinct from 'Translado aeroporto (por trecho; ida e volta = 2)' or unidade is distinct from 'R$/trecho');

notify pgrst, 'reload schema';
