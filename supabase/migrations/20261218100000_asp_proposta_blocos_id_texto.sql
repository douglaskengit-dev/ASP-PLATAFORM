-- ASP — Biblioteca de textos da proposta: id do bloco passa a ser texto.
--
-- A primeira edição na tela "Biblioteca de textos" copia os textos padrão
-- do sistema (ids "padrao:<nome>") para gp_proposta_blocos. Com o id em
-- texto, os blocos copiados mantêm o mesmo id, e as escolhas já feitas nas
-- propostas (documento_dados.blocos, por id) continuam valendo.
-- Requer 20261217100000_asp_proposta_documento.

alter table public.gp_proposta_blocos alter column id drop default;
alter table public.gp_proposta_blocos alter column id type text using id::text;
alter table public.gp_proposta_blocos alter column id set default gen_random_uuid()::text;
alter table public.gp_proposta_blocos drop constraint if exists gp_proposta_blocos_id_formato;
alter table public.gp_proposta_blocos add constraint gp_proposta_blocos_id_formato
  check (id ~ '^[A-Za-z0-9:-]{1,80}$');
