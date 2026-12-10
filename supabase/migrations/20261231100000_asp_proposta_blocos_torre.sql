-- ============================================================================
-- ASP — Proposta (documento do cliente): premissas da torre e talhas.
--
-- Como na proposta 55/MG/26 Rev2:
--   · torre: 2 sistemas de elevação e poço para a água filtrada (o texto de
--     1 sistema de elevação passa a valer só para tanque de água);
--   · talhas nos fornecimentos pelo marcador {talhas} (02 na torre, 01 no
--     tanque).
--
-- Só grava se a biblioteca já foi copiada para o banco (vazia = textos padrão
-- do sistema). Textos já editados pela Gerência não são sobrescritos: as
-- trocas só acontecem onde a frase original ainda existe. Pode rodar mais de
-- uma vez.
-- ============================================================================

do $mig$
begin
  if exists (select 1 from public.gp_proposta_blocos) then
    insert into public.gp_proposta_blocos (id, secao, modulos, conteudo, ordem, ativo) values
      ('padrao:prem-elevacao-tanque', 'premissas', array['limpeza_tanque'], $b$[{"t":"lista","itens":["A ASP irá fornecer o sistema de elevação (pau de carga/talha) para movimentar o VRO de limpeza do solo ao interior do reservatório; sua instalação será realizada pela Contratante, com orientação da equipe ASP;"]}]$b$::jsonb, 346, true),
      ('padrao:prem-torre-elevacao', 'premissas', array['limpeza_torre'], $b$[{"t":"lista","itens":["A ASP irá fornecer 2 (dois) sistemas de elevação (pau de carga, talha) para movimentar o VRO de limpeza do solo ao interior da torre; suas instalações serão realizadas pela Contratante, com orientação da equipe ASP;","A Contratada irá escavar um poço de 2 m × 2 m × 1,5 m de profundidade para que a água filtrada possa ser bombeada de volta à torre;"]}]$b$::jsonb, 395, true)
    on conflict (id) do nothing;

    update public.gp_proposta_blocos
       set conteudo = replace(conteudo::text, $b$"A ASP irá fornecer o sistema de elevação (pau de carga/talha) para movimentar o VRO de limpeza do solo ao interior do reservatório; sua instalação será realizada pela Contratante, com orientação da equipe ASP;", $b$, '')::jsonb
     where id = 'padrao:prem-limpeza';

    update public.gp_proposta_blocos
       set conteudo = replace(conteudo::text, $b$01 Talha para carga de 250 kg;$b$, $b${talhas} para carga de 250 kg;$b$)::jsonb
     where id = 'padrao:forn-limpeza';
  end if;
end
$mig$;

notify pgrst, 'reload schema';
