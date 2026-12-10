-- Documentos da ASP anexados à proposta (cartão CNPJ, contrato social…).
-- A lista (nome e páginas, já convertidas em imagem no storage) fica em
-- gp_propostas_config, na chave nova "documentos_asp". Esta migração só
-- libera a chave na restrição da tabela. Pode ser rodada mais de uma vez.

alter table public.gp_propostas_config drop constraint if exists gp_propostas_config_chave_check;
alter table public.gp_propostas_config add constraint gp_propostas_config_chave_check
  check (chave in ('sigla','numero_inicial','diretor','documentos_asp'));

notify pgrst, 'reload schema';
