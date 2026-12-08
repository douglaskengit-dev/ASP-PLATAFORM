-- Relatório diário do Comercial ("Tarefas do dia").
--
-- 1) Frequência de contato:
--    • na oportunidade (gp_processos.contato_a_cada_dias): "entrar em contato
--      a cada N dias", contados da última atividade registrada no Follow-up;
--    • no cliente (gp_orgaos.contato_a_cada_dias + ultimo_contato_em): contato
--      de relacionamento, mesmo sem oportunidade aberta.
-- 2) Registro dos avisos das 8h (um por pessoa por dia — chamada repetida
--    não duplica).
-- 3) Rotina do banco (pg_cron + pg_net): 8h de Brasília (11h UTC), de
--    segunda a sexta, chama /api/cron/relatorio-comercial.

alter table public.gp_processos add column if not exists contato_a_cada_dias int;
alter table public.gp_processos drop constraint if exists gp_processos_contato_a_cada_dias_chk;
alter table public.gp_processos add constraint gp_processos_contato_a_cada_dias_chk
  check (contato_a_cada_dias is null or contato_a_cada_dias between 1 and 365);

alter table public.gp_orgaos add column if not exists contato_a_cada_dias int;
alter table public.gp_orgaos add column if not exists ultimo_contato_em date;
alter table public.gp_orgaos drop constraint if exists gp_orgaos_contato_a_cada_dias_chk;
alter table public.gp_orgaos add constraint gp_orgaos_contato_a_cada_dias_chk
  check (contato_a_cada_dias is null or contato_a_cada_dias between 1 and 365);

create table if not exists public.gp_relatorio_comercial_envios (
  data date not null,
  usuario_id uuid not null references public.gp_profiles (id) on delete cascade,
  tarefas int not null default 0,
  enviado_em timestamptz not null default now(),
  primary key (data, usuario_id)
);
alter table public.gp_relatorio_comercial_envios enable row level security;
-- Sem policies: só o servidor (chave de serviço) lê e grava.

-- Token da rotina (o mesmo das outras rotinas; criado se ainda não existe).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table if not exists public.gp_config_interna (
  chave text primary key,
  valor text not null,
  criado_em timestamptz not null default now()
);
alter table public.gp_config_interna enable row level security;
insert into public.gp_config_interna (chave, valor)
  values ('cron_token', md5(random()::text || clock_timestamp()::text) || md5(random()::text || clock_timestamp()::text))
  on conflict (chave) do nothing;

select cron.unschedule(jobname) from cron.job where jobname = 'asp-relatorio-comercial';
select cron.schedule('asp-relatorio-comercial', '0 11 * * 1-5', $$
  select net.http_post(
    url := 'https://asp-plataform.vercel.app/api/cron/relatorio-comercial',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select valor from public.gp_config_interna where chave = 'cron_token')),
    timeout_milliseconds := 30000)
$$);

notify pgrst, 'reload schema';
