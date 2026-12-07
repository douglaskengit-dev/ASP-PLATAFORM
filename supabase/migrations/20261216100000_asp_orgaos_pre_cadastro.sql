-- ============================================================================
-- ASP — Clientes: pré-cadastro (possível cliente).
--   Para criar o questionário antes de ter os dados todos, o Comercial
--   cadastra só o nome (cidade/UF e um contato são opcionais). O questionário
--   respondido completa o cadastro (botão na revisão). Projeto novo (Fechar
--   ganho) exige o cadastro completo: CNPJ, cidade e UF.
--   pre_cadastro  true enquanto faltar CNPJ, cidade ou UF.
--   cidade e uf   passam a aceitar vazio (só no pré-cadastro; o cadastro
--                 normal continua exigindo, pela aplicação).
-- Pode rodar mais de uma vez.
-- ============================================================================

alter table public.gp_orgaos add column if not exists pre_cadastro boolean not null default false;
alter table public.gp_orgaos alter column cidade drop not null;
alter table public.gp_orgaos alter column uf drop not null;

notify pgrst, 'reload schema';
