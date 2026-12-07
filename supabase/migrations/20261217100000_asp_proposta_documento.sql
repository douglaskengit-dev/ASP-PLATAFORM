-- ============================================================================
-- ASP — Proposta de envio ao cliente (Word e PDF, modelo das propostas MG).
--   gp_propostas.numero / numero_ano  número da proposta no ano (84/MG/26).
--                     Reservado na primeira geração do documento; a revisão
--                     usa o mesmo número da original ("Rev 2").
--   gp_propostas.documento_dados      dados do documento que não vêm do
--                     cálculo: Att., telefone, e-mail, título, assinante,
--                     condições de pagamento, início, stand-by, observações.
--   gp_propostas_config               sigla (MG), número inicial por ano e
--                     o diretor que assina todas as propostas.
--   gp_proposta_blocos                biblioteca de textos por serviço
--                     (introdução, equipamentos, escopo, premissas, check
--                     list, fornecimentos...). Vazia = textos padrão do sistema
--                     (lib/propostas/envio/blocos-padrao.ts).
-- Leitura: Admin, Gerência e Comercial. Escrita da configuração e da
-- biblioteca: Admin e Gerência. Pode rodar mais de uma vez.
-- ============================================================================

alter table public.gp_propostas add column if not exists numero int;
alter table public.gp_propostas add column if not exists numero_ano int;
alter table public.gp_propostas add column if not exists documento_dados jsonb not null default '{}'::jsonb;
alter table public.gp_propostas drop constraint if exists gp_propostas_documento_dados_check;
alter table public.gp_propostas add constraint gp_propostas_documento_dados_check check (pg_column_size(documento_dados) <= 65536);
alter table public.gp_propostas drop constraint if exists gp_propostas_numero_check;
alter table public.gp_propostas add constraint gp_propostas_numero_check
  check ((numero is null and numero_ano is null) or (numero between 1 and 9999 and numero_ano between 2000 and 2999));
-- Um número por ano entre as originais (as revisões repetem o da original).
create unique index if not exists uq_gp_propostas_numero on public.gp_propostas (numero_ano, numero)
  where revisao_de is null and numero is not null;

create table if not exists public.gp_propostas_config (
  chave text primary key check (chave in ('sigla','numero_inicial','diretor')),
  valor jsonb not null,
  atualizado_por uuid references public.gp_profiles (id) on delete set null,
  atualizado_em timestamptz not null default now()
);
alter table public.gp_propostas_config enable row level security;
drop policy if exists gp_propostas_config_select on public.gp_propostas_config;
create policy gp_propostas_config_select on public.gp_propostas_config for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_propostas_config_write on public.gp_propostas_config;
create policy gp_propostas_config_write on public.gp_propostas_config for all to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia'));

insert into public.gp_propostas_config (chave, valor) values
  ('sigla', '"MG"'::jsonb),
  -- 2026: a última proposta feita fora do sistema foi a 84/MG/26.
  ('numero_inicial', '{"2026": 85}'::jsonb),
  ('diretor', '{"nome": "Eng. Paulo Augusto Martinez", "cargo": "Diretor", "telefone": "11 4025-2139", "celular": "11 9 8193-5612"}'::jsonb)
on conflict (chave) do nothing;

create table if not exists public.gp_proposta_blocos (
  id uuid primary key default gen_random_uuid(),
  secao text not null check (secao in ('carta','introducao','equipamentos','escopo','premissas','checklist','precos','fornecimentos','termos','anexos')),
  modulos text[] not null default '{}',
  titulo text check (titulo is null or char_length(titulo) <= 200),
  conteudo jsonb not null check (jsonb_typeof(conteudo) = 'array' and pg_column_size(conteudo) <= 65536),
  ordem int not null default 0,
  ativo boolean not null default true,
  atualizado_por uuid references public.gp_profiles (id) on delete set null,
  atualizado_em timestamptz not null default now()
);
create index if not exists idx_gp_proposta_blocos_secao on public.gp_proposta_blocos (secao, ordem);
alter table public.gp_proposta_blocos enable row level security;
drop policy if exists gp_proposta_blocos_select on public.gp_proposta_blocos;
create policy gp_proposta_blocos_select on public.gp_proposta_blocos for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_proposta_blocos_write on public.gp_proposta_blocos;
create policy gp_proposta_blocos_write on public.gp_proposta_blocos for all to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia'));

-- Reserva o número da proposta (uma vez só). Revisão: o número da original.
create or replace function public.gp_proposta_numero(p_id uuid)
returns table (numero int, numero_ano int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_prop record;
  v_raiz uuid;
  v_ano int;
  v_ini int;
  v_prox int;
  v_n int;
  v_a int;
begin
  if coalesce(auth.role(), '') <> 'service_role' and public.gp_perfil_atual_asp() not in ('admin','gerencia','comercial') then
    raise exception 'Sem permissão para numerar propostas.';
  end if;
  select p.id, p.numero, p.numero_ano, p.revisao_de into v_prop from public.gp_propostas p where p.id = p_id for update;
  if not found then raise exception 'Proposta não encontrada.'; end if;
  if v_prop.numero is not null then
    return query select v_prop.numero, v_prop.numero_ano; return;
  end if;
  if v_prop.revisao_de is not null then
    -- Sobe até a original (máx. 99 revisões).
    v_raiz := v_prop.revisao_de;
    for i in 1..99 loop
      exit when (select p.revisao_de from public.gp_propostas p where p.id = v_raiz) is null;
      v_raiz := (select p.revisao_de from public.gp_propostas p where p.id = v_raiz);
    end loop;
    select r.numero, r.numero_ano into v_n, v_a from public.gp_proposta_numero(v_raiz) r;
    update public.gp_propostas p set numero = v_n, numero_ano = v_a where p.id = p_id;
    return query select v_n, v_a; return;
  end if;
  perform pg_advisory_xact_lock(hashtext('gp_propostas_numero'));
  v_ano := extract(year from (now() at time zone 'America/Sao_Paulo'))::int;
  select coalesce((c.valor ->> v_ano::text)::int, 1) into v_ini from public.gp_propostas_config c where c.chave = 'numero_inicial';
  v_ini := coalesce(v_ini, 1);
  select coalesce(max(p.numero), 0) + 1 into v_prox from public.gp_propostas p
    where p.numero_ano = v_ano and p.revisao_de is null;
  v_prox := greatest(v_prox, v_ini);
  update public.gp_propostas p set numero = v_prox, numero_ano = v_ano where p.id = p_id;
  return query select v_prox, v_ano;
end $$;
revoke all on function public.gp_proposta_numero(uuid) from public;
grant execute on function public.gp_proposta_numero(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
