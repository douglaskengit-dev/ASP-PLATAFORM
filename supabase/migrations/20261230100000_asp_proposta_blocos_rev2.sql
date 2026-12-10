-- ============================================================================
-- ASP — Proposta (documento do cliente): textos novos da biblioteca.
--
-- Comparação com a proposta 55/MG/26 Rev2:
--   · nova seção "Histórico e capacidade da ASP" (secao = 'historico');
--   · "Aplicações típicas da tecnologia" na introdução;
--   · observação de preço da torre (trabalho de segunda a sábado);
--   · descarte a até 30 m só no tanque de água (na torre vale o de 50 m);
--   · fornecimentos da limpeza com mangotes, válvula, flutuadores e sonar;
--   · bags filtrantes para o volume do cálculo (marcador {volume}).
--
-- A biblioteca vazia usa os textos padrão do sistema (já atualizados no
-- código): os blocos só são gravados se a biblioteca já foi copiada para o
-- banco. Textos já editados pela Gerência não são sobrescritos: as trocas só
-- acontecem onde a frase original ainda existe. Pode rodar mais de uma vez.
-- ============================================================================

alter table public.gp_proposta_blocos drop constraint if exists gp_proposta_blocos_secao_check;
alter table public.gp_proposta_blocos add constraint gp_proposta_blocos_secao_check
  check (secao in ('carta','introducao','equipamentos','escopo','premissas','checklist','precos','fornecimentos','termos','historico','anexos'));

do $mig$
begin
  if exists (select 1 from public.gp_proposta_blocos) then
    insert into public.gp_proposta_blocos (id, secao, modulos, conteudo, ordem, ativo) values
      ('padrao:intro-aplicacoes', 'introducao', array['vro'], $b$[{"t":"p","texto":"**Aplicações típicas da tecnologia:**"},{"t":"lista","itens":["Torres de resfriamento;","Reservatórios de combate a incêndio;","Tanques de água bruta;","Tanques de água de processo;","Tanques de água desmineralizada;","Sistemas de captação em rios e lagos."]}]$b$::jsonb, 105, true),
      ('padrao:prem-limpeza-tanque', 'premissas', array['limpeza_tanque'], $b$[{"t":"lista","itens":["A Contratante deverá determinar o local para descarte de água e resíduos a até 30 metros de distância do reservatório;"]}]$b$::jsonb, 345, true),
      ('padrao:precos-torre', 'precos', array['limpeza_torre'], $b$[{"t":"lista","itens":["Estamos considerando trabalho contínuo de segunda a sábado (exceto domingo);"]}]$b$::jsonb, 485, true),
      ('padrao:historico-asp', 'historico', array['vro'], $b$[{"t":"p","texto":"A ASP Serviços Industriais Ltda. atua há mais de 20 anos no segmento de serviços industriais, atendendo empresas de grande porte em todo o território nacional e também no mercado internacional. A empresa é pioneira na aplicação de tecnologias robotizadas para inspeção e limpeza robotizada de tanques, possibilitando a execução dos serviços com os ativos em operação."},{"t":"p","texto":"Entre suas principais soluções estão a inspeção visual, batimetria e limpeza robotizada de reservatórios de água potável, água bruta, água gelada, combate a incêndio e torres de resfriamento."},{"t":"p","texto":"Ao longo de sua trajetória, a ASP construiu uma carteira de clientes composta por empresas de referência nos segmentos químico, petroquímico, petróleo e gás, saneamento, mineração, logística e indústria, incluindo Dow, Braskem, BASF, Bayer, Alpek, Yara, Petrobras, Vibra, BRK, Sabesp, Grupo Águas do Brasil, Ultracargo, Odfjell Terminals, Ageo, Innova e Nacional Gás, entre outras."},{"t":"p","texto":"A ASP possui contratos recorrentes com empresas de grande porte para a realização de limpeza robotizada de reservatórios de água potável. Ao longo de sua atuação, também acumulou experiência na execução de limpeza robotizada de torres de resfriamento em operação, tanques de água bruta e tanques destinados ao combate a incêndio, demonstrando sua capacidade técnica e experiência na execução de serviços em diferentes tipos de ativos e condições operacionais."}]$b$::jsonb, 595, true)
    on conflict (id) do nothing;

    update public.gp_proposta_blocos
       set conteudo = replace(conteudo::text, $b$"A Contratante deverá determinar o local para descarte de água e resíduos a até 30 metros de distância do reservatório;", $b$, '')::jsonb
     where id = 'padrao:prem-limpeza';

    update public.gp_proposta_blocos
       set conteudo = replace(conteudo::text, $b$"Mangotes e flutuadores para mangote;"$b$,
             $b$"01 Sonar;", "10 Lances de mangotes de 3” totalizando 100 m;", "01 Válvula de retenção;", "10 Flutuadores para mangotes;"$b$)::jsonb
     where id = 'padrao:forn-limpeza';

    update public.gp_proposta_blocos
       set conteudo = replace(conteudo::text, $b$Bags filtrantes para o volume estimado de resíduos;$b$, $b$Bags filtrantes para {volume} de resíduos;$b$)::jsonb
     where id = 'padrao:forn-torre';
  end if;
end
$mig$;

notify pgrst, 'reload schema';
