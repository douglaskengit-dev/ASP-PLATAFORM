-- ============================================================================
-- ASP — Parâmetros de precificação da proposta (docs/ESPEC-CALCULO-PROPOSTA.md).
--   gp_precificacao_parametros  um valor por chave (diárias, custos,
--                               percentuais, produtividades, dias padrão),
--                               já com os valores das planilhas de
--                               Questinoarios/Base de Calculo.
--                               confirmado = false → "a confirmar" na tela.
--   gp_precificacao_historico   cada mudança de valor: anterior, novo, quem, quando
--                               (gravado por gatilho, não pela tela).
-- Leitura: Admin, Gerência e Comercial. Edição: Admin e Gerência.
-- Pode rodar mais de uma vez: valores já editados não são sobrescritos.
-- ============================================================================

create table if not exists public.gp_precificacao_parametros (
  chave text primary key,
  grupo text not null,
  rotulo text not null,
  valor numeric(14,4) not null check (valor >= 0),
  unidade text not null default '',
  referencia text,
  ordem int not null default 0,
  confirmado boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.gp_profiles (id) on delete set null
);

create table if not exists public.gp_precificacao_historico (
  id bigint generated always as identity primary key,
  chave text not null references public.gp_precificacao_parametros (chave) on delete cascade,
  valor_anterior numeric(14,4),
  valor_novo numeric(14,4) not null,
  alterado_em timestamptz not null default now(),
  alterado_por uuid references public.gp_profiles (id) on delete set null
);
create index if not exists idx_gp_precificacao_historico_em on public.gp_precificacao_historico (alterado_em desc);

alter table public.gp_precificacao_parametros enable row level security;
alter table public.gp_precificacao_historico enable row level security;

drop policy if exists gp_precificacao_parametros_select on public.gp_precificacao_parametros;
create policy gp_precificacao_parametros_select on public.gp_precificacao_parametros for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));
drop policy if exists gp_precificacao_parametros_update on public.gp_precificacao_parametros;
create policy gp_precificacao_parametros_update on public.gp_precificacao_parametros for update to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia'))
  with check (public.gp_perfil_atual_asp() in ('admin','gerencia'));

drop policy if exists gp_precificacao_historico_select on public.gp_precificacao_historico;
create policy gp_precificacao_historico_select on public.gp_precificacao_historico for select to authenticated
  using (public.gp_perfil_atual_asp() in ('admin','gerencia','comercial'));

-- Histórico: só quando o valor muda. security definer porque a tabela de
-- histórico não tem policy de insert (ninguém grava nela direto).
create or replace function public.gp_precificacao_registrar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.valor is distinct from old.valor then
    insert into public.gp_precificacao_historico (chave, valor_anterior, valor_novo, alterado_por)
    values (new.chave, old.valor, new.valor, auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists trg_gp_precificacao_registrar on public.gp_precificacao_parametros;
create trigger trg_gp_precificacao_registrar after update on public.gp_precificacao_parametros
  for each row execute function public.gp_precificacao_registrar();

-- Valores iniciais (planilhas). on conflict do nothing: não sobrescreve edições.
insert into public.gp_precificacao_parametros (chave, grupo, rotulo, valor, unidade, referencia, ordem, confirmado) values
  -- 1. Diárias da equipe (a confirmar)
  ('diaria_engenheiro_senior', 'equipe', 'Engenheiro sênior', 2000, 'R$/dia', 'Planilhas: 2.000 (por pessoa)', 10, false),
  ('diaria_engenheiro',        'equipe', 'Engenheiro', 1200, 'R$/dia', 'Planilhas: 1.200', 20, false),
  ('diaria_tecnico',           'equipe', 'Técnico de operação', 700, 'R$/dia', 'Planilhas: 700 a 900', 30, false),
  ('diaria_auxiliar',          'equipe', 'Auxiliar de operação', 400, 'R$/dia', 'Planilhas: 400 a 700', 40, false),
  ('diaria_tecnico_vdt',       'equipe', 'Técnico de VDT (terceiro, com impostos)', 1846.15, 'R$/dia', 'Planilha 28MG26', 50, false),
  ('diaria_mob_engenheiro',    'equipe', 'Engenheiro em dia de viagem', 900, 'R$/dia', 'Planilha 16MG26', 60, false),
  ('diaria_mob_tecnico',       'equipe', 'Técnico em dia de viagem', 600, 'R$/dia', 'Planilha 16MG26', 70, false),
  ('diaria_mob_auxiliar',      'equipe', 'Auxiliar em dia de viagem', 300, 'R$/dia', 'Planilha 16MG26', 80, false),
  -- 2. Dias de inspeção (a confirmar)
  ('dias_visual_tanque',            'inspecao', 'Inspeção visual de tanque', 1, 'dias/tanque', 'Referência: DOW, 5 tanques', 10, false),
  ('dias_visual_ut_tanque',         'inspecao', 'Inspeção visual + UT de fundo', 1, 'dias/tanque', 'DOW: 1 dia por tanque', 20, false),
  ('dias_visual_batimetria_tanque', 'inspecao', 'Visual + batimetria de tanque', 3, 'dias/tanque', 'Tanque SCI Ø 18 m: 3 dias', 30, false),
  ('dias_visual_batimetria_torre',  'inspecao', 'Visual + batimetria de torre', 4, 'dias/torre', 'Torre 12 células: 4 dias', 40, false),
  ('metros_dia_inspecao_duto',      'inspecao', 'Inspeção visual de duto (robô)', 75, 'm/dia', '370 m em 5 dias', 50, false),
  ('dias_pig_limpeza',              'inspecao', 'Duto com pig: limpeza', 2, 'dias/trecho', 'Trecho 4,5 km, 8"', 60, false),
  ('dias_pig_dummy',                'inspecao', 'Duto com pig: dummy', 1, 'dias/trecho', 'Trecho 4,5 km, 8"', 70, false),
  ('dias_pig_inspecao',             'inspecao', 'Duto com pig: inspeção (VDT)', 1, 'dias/trecho', 'Trecho 4,5 km, 8"', 80, false),
  -- 3. Mobilização (a confirmar)
  ('mob_km_curta',   'mobilizacao', 'Distância curta: até', 300, 'km', 'Sugestão', 10, false),
  ('mob_dias_curta', 'mobilizacao', 'Dias de mobilização (distância curta, ida e volta)', 1, 'dias', 'Sugestão', 20, false),
  ('mob_km_aereo',   'mobilizacao', 'Viagem aérea acima de', 600, 'km', 'Sugestão', 30, false),
  ('mob_dias_media', 'mobilizacao', 'Dias de mobilização (rodoviária, até o limite aéreo)', 2, 'dias', 'Planilhas: 2 dias de veículo', 40, false),
  ('mob_dias_aereo', 'mobilizacao', 'Dias de mobilização (aérea, ida e volta)', 2, 'dias', 'Sugestão', 50, false),
  -- 4. Padrões de limpeza (horas e vazão a confirmar)
  ('horas_dia',             'limpeza', 'Horas de trabalho por dia (padrão)', 6, 'h/dia', 'Planilhas: 6 h', 10, false),
  ('vazao_bomba',           'limpeza', 'Vazão da bomba de sedimentos', 1.5, 'm³/h', 'Planilhas: 1,2 a 2', 20, false),
  ('produtividade_costado', 'limpeza', 'Produtividade da limpeza de costado', 400, 'm²/dia', 'Planilha 63MG26', 30, true),
  ('dias_preparo_costado',  'limpeza', 'Preparação da limpeza de costado', 2, 'dias', 'Planilha 63MG26', 40, true),
  ('dias_montagem_torre',   'limpeza', 'Montagem/desmontagem na torre', 2, 'dias', 'Planilha 55MG26', 50, true),
  ('dias_montagem_tanque',  'limpeza', 'Montagem/desmontagem no tanque', 4, 'dias', 'Planilha SCI 28MG25', 60, true),
  ('cage_bag_util',         'limpeza', 'Volume útil do cage bag', 0.5, 'm³', 'Bag de 0,7 m³', 70, true),
  ('floculante_l_h',        'limpeza', 'Consumo de floculante', 12.5, 'L/h', 'Planilha 55MG26', 80, true),
  ('polimero_kg_h',         'limpeza', 'Consumo de polímero', 0.0625, 'kg/h', '125 × 0,0005', 90, true),
  -- Custos unitários
  ('custo_robo',               'custos', 'Robô de limpeza (diária de uso)', 1890, 'R$/dia', 'R$ 567 mil ÷ 300 dias em 3 anos', 10, true),
  ('custo_hotel',              'custos', 'Hotel', 300, 'R$/pessoa/dia', 'Planilhas', 20, true),
  ('custo_refeicao',           'custos', 'Refeições (almoço e jantar)', 180, 'R$/pessoa/dia', 'Planilhas: 150 a 180', 30, true),
  ('custo_comunicacao',        'custos', 'Comunicação', 30, 'R$/pessoa/dia', 'Planilhas: 30 a 50', 40, true),
  ('custo_veiculo',            'custos', 'Aluguel de veículo', 500, 'R$/dia', 'Planilhas: 300 a 500', 50, true),
  ('custo_combustivel_viagem', 'custos', 'Combustível de viagem', 150, 'R$/dia', 'Planilhas: 80 a 150', 60, true),
  ('custo_combustivel_obra',   'custos', 'Combustível na obra', 50, 'R$/dia', 'Planilhas', 70, true),
  ('custo_aereo',              'custos', 'Aéreo doméstico (ida e volta)', 1500, 'R$/pessoa', 'Planilhas: 1.200 a 1.500', 80, true),
  ('custo_translado',          'custos', 'Translado aeroporto', 200, 'R$', 'Planilhas', 90, true),
  ('custo_radios',             'custos', 'Rádios', 400, 'R$/obra', 'Planilhas: 300 a 400', 100, true),
  ('custo_gerador',            'custos', 'Gerador (sem energia no local)', 400, 'R$/dia', 'Planilha 55MG26', 110, true),
  ('custo_combustivel_gerador','custos', 'Combustível do gerador', 7, 'R$/L', 'Planilhas', 120, true),
  ('consumo_gerador',          'custos', 'Consumo do gerador', 30, 'L/dia', 'Planilhas', 130, true),
  ('custo_bomba_alta_pressao', 'custos', 'Bomba de alta pressão', 20000, 'R$/obra', 'Planilha 63MG26', 140, true),
  ('custo_banheiro',           'custos', 'Banheiro químico (sem banheiro no local)', 1500, 'R$/obra', 'Planilha 55MG26', 150, true),
  ('custo_bacia',              'custos', 'Bacia de contenção', 7000, 'R$/obra', 'Planilha 55MG26', 160, true),
  ('custo_produtos_limpeza',   'custos', 'Produtos de limpeza (costado)', 6000, 'R$/obra', 'Planilha 63MG26', 170, true),
  ('custo_cage_bag',           'custos', 'Cage bag', 50, 'R$/un.', 'Planilha 55MG26', 180, true),
  ('custo_floculante',         'custos', 'Floculante', 4.2, 'R$/L', 'Planilha 55MG26', 190, true),
  ('custo_polimero',           'custos', 'Polímero', 40, 'R$/kg', 'Planilha 55MG26', 200, true),
  ('custo_relatorio',          'custos', 'Relatório impresso + mídia', 1500, 'R$/obra', 'Planilhas: 800 a 1.500', 210, true),
  -- Percentuais
  ('pct_impostos',          'percentuais', 'Impostos', 21, '% do preço', 'Planilhas', 10, true),
  ('pct_comissao',          'percentuais', 'Comissão', 3, '% do preço', 'Planilhas', 20, true),
  ('pct_negociacao',        'percentuais', 'Negociação', 2, '% do preço', 'Decidido em 03/12/2026', 30, true),
  ('pct_margem_minima',     'percentuais', 'Margem mínima (abaixo dela, aprovação da Gerência)', 25, '% do preço', 'Decidido em 03/12/2026', 40, true),
  ('pct_margem_sugerida',   'percentuais', 'Margem sugerida', 25, '% do preço', 'Decidido em 03/12/2026', 50, true),
  ('pct_seguranca_dias',    'percentuais', 'Margem de segurança nos dias de serviço', 15, '%', 'Decidido em 03/12/2026', 60, true),
  ('pct_sobretaxa_insumos', 'percentuais', 'Sobretaxa de insumos (geobag, floculante, polímero)', 30, '%', 'Planilha 55MG26', 70, true)
on conflict (chave) do nothing;

-- PostgREST: recarrega o cache do schema.
notify pgrst, 'reload schema';
