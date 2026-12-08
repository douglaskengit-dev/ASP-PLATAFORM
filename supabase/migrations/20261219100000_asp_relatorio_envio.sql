-- ASP — Relatório de execução pronto: marcações do Comercial.
--
-- Quando a versão assinada do relatório de execução entra, o Comercial
-- recebe um aviso (sino + celular) e, na OS, marca:
--   · Enviado ao cliente       (enviado_cliente_em / _por)
--   · Enviado para impressão   (enviado_impressao_em / _por)
-- Desmarcar limpa a data e o autor. As colunas ficam em gp_relatorios (a
-- marcação é da versão assinada daquele relatório).

alter table public.gp_relatorios add column if not exists enviado_cliente_em timestamptz;
alter table public.gp_relatorios add column if not exists enviado_cliente_por uuid references public.gp_profiles (id) on delete set null;
alter table public.gp_relatorios add column if not exists enviado_impressao_em timestamptz;
alter table public.gp_relatorios add column if not exists enviado_impressao_por uuid references public.gp_profiles (id) on delete set null;
