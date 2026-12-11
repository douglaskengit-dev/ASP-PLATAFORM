# Cálculo da proposta a partir do questionário — especificação (rascunho para validação)

Módulo de Proposta do Comercial: o cliente responde o questionário do serviço,
o sistema calcula dias, custos e preço no mesmo modelo das planilhas de
`Questinoarios/Base de Calculo`, e a proposta só vai para o Follow-up depois de
aprovada.

Este documento traz a regra de cálculo (seções 1 a 8) e o fluxo da proposta
com vários serviços, da montagem ao Fechar ganho (seção 9). Tela e layout do
documento ficam para a especificação do módulo.

## 1. Decisões já tomadas (03/12/2026)

| Tema | Regra |
|---|---|
| Margem | **% do preço de venda**, como as planilhas calculam (margem ÷ preço). **Mínimo 25%**, e o sistema já sugere 25%. O Comercial pode subir. Abaixo de 25% a proposta vai para aprovação da Gerência. |
| Margem de segurança nos dias | **15%** para todos os serviços (planilhas usavam 30% no costado, 15% na torre e 100% no tanque SCI). |
| Robô | **Diária de uso de R$ 1.890/dia**, como os outros equipamentos. Não entra mais o investimento inteiro num orçamento (a planilha de costado lançava R$ 170.100). |
| Negociação | **2%** do preço. |
| Vários serviços | Uma proposta reúne vários **itens** (serviço × equipamento) de **um local**. Mobilização (com a integração de segurança dentro) entra **uma vez só**, como item próprio; torre e tanque de água com inspeção e limpeza podem ter **uma mobilização por fase**. Detalhes na seção 9. |
| Valores padrão | **Todos editáveis.** Nenhum número desta especificação fica fixo no código: percentuais, diárias, produtividades, vazão, horas/dia, dias de montagem, sobretaxas e dias de inspeção são parâmetros que a Gerência altera na tabela de preços (seção 5). |

## 2. Fórmula do preço

```
Custo operacional = soma dos itens (seção 5)
Preço de venda    = Custo operacional ÷ (1 − impostos − comissão − negociação − margem)
                  = Custo ÷ (1 − 21% − 3% − 2% − 25%) = Custo ÷ 0,49   (valores padrão, editáveis)
```

Cada linha aparece em R$ e em % do preço, como nas planilhas (impostos, comissão,
negociação, margem, custo).

A fórmula vale **para cada item** da proposta e para a mobilização e a
integração (seção 9.3). O preço da proposta é a soma dos preços dos itens. A
margem mínima é conferida **no total** (seção 9.4).

## 3. Fases e dias

Igual às planilhas: cada item de custo entra nas fases em que é usado.

| Fase | Dias |
|---|---|
| Mobilização / desmobilização | parâmetro por faixa de distância da base (Itu/SP); viagem aérea acima de uma distância limite. **Uma vez por proposta** (ou uma por fase, ver 9) |
| Integração | resposta 1 do bloco de Segurança ("Duração: __ dias"); 0 se não houver integração. **Uma vez por proposta** |
| Serviço (uma ou mais fases) | regra do serviço (seção 4) |

**Arredondamento:** dias de serviço sempre arredondados **para cima** depois da
margem de segurança. Hoje as planilhas calculam 2,36 dias, mas a fase usa "3+1+2"
digitado à mão; no sistema a conta fica ligada à fórmula.

## 4. Regras por serviço (dias de serviço)

Variáveis vêm do questionário: tabela "Equipamentos" (uma linha por equipamento)
e bloco "Segurança e acesso". Quando o cliente não informar, o sistema usa o
padrão e marca a proposta como **estimada**.

### 4.1 Limpeza de costado (robô)
```
Área do teto    = π × (D/2)²          se "TETO" marcado
Área do costado = π × D × H           se "COSTADO" marcado
Dias            = ⌈ (área ÷ produtividade) × 1,15 ⌉ + dias de preparação
```
Produtividade padrão **400 m²/dia**; preparação **2 dias** (planilha 63MG26).

### 4.2 Limpeza de sedimentos (tanque de água, tanque de produto, torre)
```
Área do fundo = π × (D/2)²  (circular)   ou   C × L  (retangular; torre: bacia inteira, sem multiplicar pelas células)
Volume        = área × altura média de sedimentos (m)
Rendimento    = vazão da bomba (m³/h) × horas de trabalho por dia
Dias          = ⌈ (volume ÷ rendimento) × 1,15 ⌉ + dias de montagem
```
Padrões das planilhas: vazão **1,5 m³/h** (1,2 a 2), **6 h/dia** (ou o horário
respondido no questionário), montagem **2 dias** (torre) / **4 dias** (tanque).

**Dados informados pelo Comercial** (por item de limpeza, com justificativa): área a limpar (m²),
altura do sedimento (cm) e vazão da bomba (m³/h). Em branco valem o questionário e a tabela de preços.
Uso típico: a altura medida na batimetria e só a área das células que a ASP limpa (planilha 55MG26:
20 × 49,84 m = 996,8 m², 25,49 cm, 1,2 m³/h → 254,08 m³, 41 + 2 dias). O documento do cliente informa
o volume considerado em cada limpeza.

### 4.3 Descarte com separação (geobag), se escolhido no questionário
```
Cage bags  = ⌈ volume ÷ 0,5 ⌉           (bag de 0,7 m³, útil 0,5)
Floculante = dias × horas/dia × 12,5 L   (IBC 1.000 L)
Polímero   = dias × horas/dia × 125 × 0,0005 kg
```
Cada um com **+30%** sobre o preço do insumo (planilha 55MG26).

### 4.4 Inspeção visual, batimetria, UT de fundo, VDT, dutos com pig
Nas planilhas os dias são definidos por experiência. Proposta: **dias por
equipamento (ou por km de duto) como parâmetro de cada procedimento**, sempre
editáveis pelo Comercial.

| Serviço | Referência nas planilhas |
|---|---|
| Inspeção visual + UT de fundo | 1 dia por tanque (5 tanques DOW) |
| Visual + batimetria de tanque | 3 dias (tanque SCI Ø 18 m) |
| Visual + batimetria de torre | 4 dias (12 células) |
| Inspeção visual de duto | 5 dias (370 m, Ø 1.000 mm) |
| Duto com pig + VDT | limpeza 2 d + dummy 1 d + inspeção 1 d (4,5 km, 8") |

### 4.5 Raspador de lodo
É venda de equipamento, não serviço de campo: fica fora desta primeira versão.

## 5. Tabela de preços e parâmetros (mantida pela Gerência, tudo editável)

Valores atuais das planilhas, para conferência. Onde variam, está a faixa. Cada
linha vira um parâmetro editável no sistema, com histórico de quem alterou e
quando. Uma proposta guarda os valores usados no momento do cálculo: mudar a
tabela depois não altera propostas já emitidas.

| Grupo | Item | Valor | Unidade |
|---|---|---|---|
| Equipe | Engenheiro | 1.200 – 2.000 | R$/dia (hoje por pessoa; proposta: por função) |
| | Técnico de operação | 700 – 900 | R$/dia |
| | Auxiliar de operação | 400 – 700 | R$/dia |
| | Técnico de VDT (terceiro, c/ impostos) | 1.846,15 | R$/dia |
| Mobilização | Engenheiro sênior / engenheiro / técnico / auxiliar (dia de viagem) | 1.600 / 900 / 600 / 300 | R$/dia |
| Transporte da equipe | Aéreo doméstico (ida e volta) | 1.200 – 1.500 | R$/pessoa |
| | Translado aeroporto (por trecho; ida e volta = 2) | 200 | R$/trecho |
| | Aluguel de veículo | 300 – 500 | R$/dia |
| | Combustível de viagem / na obra | 80 – 150 / 50 | R$/dia |
| Estadia | Hotel | 300 | R$/pessoa/dia |
| | Refeições (almoço e jantar) | 150 – 180 | R$/pessoa/dia |
| | Comunicação | 30 – 50 | R$/pessoa/dia |
| Equipamentos | **Robô de limpeza** | **1.890** | **R$/dia** |
| | Rádios | 300 – 400 | R$/obra (por fase) |
| | Gerador (se não houver energia) | 400/dia ou 1.200 – 7.000/obra | — |
| | Combustível do gerador | 7 × 30 L | R$/dia |
| | Bomba de alta pressão | 20.000 | R$/obra |
| | Banheiro químico (se não houver) | 1.500 | R$/obra |
| | Bacia de contenção | 7.000 | R$/obra |
| Consumo | Produtos de limpeza (costado) | 6.000 | R$/obra |
| | Cage bag | 50 | R$/un. |
| | Floculante | 4,20 | R$/L |
| | Polímero | 40 | R$/kg |
| | Pigs (espuma, escovas, placa calibradora, flex) | 504 – 2.335 | R$/un. |
| Relatório | Impresso + mídia: inspeção 1.000, limpeza 1.500 | 800 – 1.500 | R$/obra |
| Percentuais | Impostos | 21% | do preço |
| | Comissão | 3% | do preço |
| | Negociação | 2% | do preço |
| | Margem | 25% (mínimo e sugerida) | do preço |
| | Margem de segurança nos dias | 15% | dos dias de serviço |
| | Sobretaxa de insumos (geobag, floculante, polímero) | 30% | do custo do insumo |

**Diária do robô:** R$ 1.890/dia = investimento (90.000 € × 6,3 = R$ 567.000)
÷ 300 dias de uso esperados em 3 anos.

**Também editáveis (parâmetros de cálculo):** produtividade do costado
(400 m²/dia), dias de preparação do costado (2), vazão da bomba (1,5 m³/h),
horas de trabalho por dia (6), dias de montagem (torre 2, tanque 4), volume útil
do cage bag (0,5 m³), consumo de floculante (12,5 L/h) e de polímero, dias de
inspeção por equipamento (4.4) e faixas de mobilização.

## 6. Itens que o questionário liga ou desliga

| Resposta | Efeito no cálculo |
|---|---|
| Integração = Sim, N dias | fase Integração com N dias (equipe, hotel, refeição, veículo) |
| Horário das __ às __ h | horas/dia do rendimento (limpeza de sedimentos) |
| Energia = Não | gerador + combustível do gerador |
| Banheiro = Não | banheiro químico |
| Caminhão não chega / guindaste = Sim | movimentação de carga |
| Área classificada = Sim | equipamento certificado (item a cadastrar) |
| Descarte com separação | geobag + floculante + polímero (4.3) |
| Cidade/UF | faixa de distância → dias e meio de mobilização |
| Tabela "Equipamentos" | uma linha de cálculo por equipamento; dias somados |

## 7. Memória de cálculo e ajustes

- Tela no mesmo formato das planilhas (grupos de custo × fases), para a equipe
  reconhecer.
- O Comercial pode mudar dias, quantidades e incluir itens, sempre com
  justificativa registrada.
- Proposta com dado estimado (resposta em branco) mostra o aviso "estimado".

## 8. Pendente de definição

Os pontos 3 a 6 são preenchidos na tela **Precificação** (`/precificacao`):
os valores chegam das planilhas marcados como "a confirmar", e a Gerência ajusta
e confirma. A tabela é `gp_precificacao_parametros` (migração
`20261204100000_asp_precificacao_parametros`), com histórico de cada mudança.


1. ~~Valor da diária do robô~~ → R$ 1.890/dia.
2. ~~Negociação~~ → 2%.
3. **Diárias da equipe por função**, em vez de por pessoa, com os valores de cada função.
4. **Dias padrão de inspeção** por tipo de equipamento (tabela 4.4).
5. **Mobilização:** faixas de distância, dias de viagem e a partir de quantos km
   a viagem é aérea.
6. **Horas de trabalho por dia** padrão (6 h) e vazão padrão da bomba (1,5 m³/h).

## 9. Proposta com vários serviços (decidido em 04/12/2026)

As planilhas já juntam serviços: tanque SCI (visual + batimetria, limpeza, UT de
fundo), torre (visual + batimetria, depois limpeza), costado (2 tanques), duto
(limpeza com pig, dummy, VDT) e DOW (visual + UT em 5 tanques). O sistema segue
o mesmo modelo.

### 9.1 Estrutura

```
Proposta  = cliente + UM local (cidade/UF) + questionário(s) respondido(s)
  ├─ Mobilização / desmobilização   (item próprio, uma vez)
  ├─ Integração                     (dentro da mobilização desde 12/2026; 0 se não houver)
  └─ Itens: serviço × equipamento   (ex.: "Limpeza — TQ-111", "UT de fundo — V-172")
        cada item: dias (seção 4), custos, preço, margem, obrigatório ou opcional
```

- **Um local por proposta.** Locais diferentes têm mobilização diferente e viram
  propostas separadas, mesmo que o cliente seja o mesmo.
- **Mais de um questionário por proposta**, quando o cliente pede serviços em
  tipos diferentes de equipamento no mesmo local (por exemplo, tanque e duto).
- **Itens vêm do questionário**: cada serviço marcado × cada linha da tabela
  "Equipamentos". O Comercial pode tirar, acrescentar ou ajustar itens.

### 9.2 Dias e ordem de execução

- **Sequência por padrão**: os dias de serviço dos itens se somam, na ordem da
  proposta, com a mesma equipe.
- **Em paralelo**, quando houver duas equipes: o Comercial marca o item como
  paralelo; os dias dele não somam no prazo total, mas a equipe extra (diárias,
  hotel, refeição) entra no custo.
- Prazo total = mobilização + integração + dias dos itens em sequência.

### 9.3 Custos compartilhados

- **Mobilização** (viagem, aéreo ou combustível, dias de viagem da equipe) e
  **integração** (diárias, hotel, refeição nos dias de integração) são
  calculadas uma vez e aparecem como itens próprios, com preço próprio, como nas
  planilhas.
- Itens fixos por obra (rádios, relatório, banheiro químico, bacia de contenção)
  entram uma vez, no primeiro item que os usa.
- **Sem desconto automático por pacote:** a economia de juntar serviços já
  aparece porque a mobilização e a integração são cobradas uma vez só.

### 9.4 Margem

- Cada item mostra a sua margem.
- A **margem mínima (25%) é conferida no total** da proposta. Abaixo dela, a
  proposta vai para aprovação da Gerência.
- Um item com margem abaixo do mínimo é **sinalizado**, sem bloquear, quando o
  total está acima do mínimo.

### 9.5 Itens opcionais e dependentes

- Item **opcional**: o cliente pode aceitar ou não; aparece destacado no
  documento e não entra no total principal (o documento mostra "Total" e
  "Total com opcionais").
- Item **estimado / dependente**: quando o valor depende de outro serviço (ex.:
  limpeza da torre depois da batimetria), fica na mesma proposta como opcional,
  com a nota **"valor revisado após a batimetria"**. Depois da fase 1, o
  Comercial registra uma nova versão da proposta com o valor revisado.

### 9.6 Fluxo

```
1. Questionário(s)    → um por tipo de equipamento; cada um marca os serviços pedidos
2. Montagem           → proposta = cliente + local + itens (serviço × equipamento)
3. Cálculo            → dias de cada item somados na ordem de execução;
                        mobilização e integração uma vez, como itens próprios
4. Aprovação interna  → margem total abaixo de 25% vai para a Gerência
5. Envio ao cliente   → um documento: preço por item + total; opcionais destacados
6. Resposta           → aceite total ou parcial, item por item
7. Follow-up          → oportunidade com o valor dos itens aceitos
8. Fechar ganho       → projeto; uma OS por equipamento × serviço aceito, com as datas da Operação
```

### 9.7 Aceite parcial

- O cliente aceita **item por item**.
- Se ao menos um item for aceito, **mobilização e integração entram sempre**.
- O valor da oportunidade no Follow-up passa a ser a soma dos itens aceitos
  (mais mobilização e integração). Os itens recusados ficam registrados na
  proposta.
- Aceitar só parte muda os custos compartilhados por item, mas **não recalcula
  a proposta automaticamente**: se o Comercial quiser reprecificar, registra uma
  nova versão.

### 9.8 Do ganho às OSs

- **Uma OS por equipamento × serviço aceito**, como o sistema já faz (cada OS
  tem um procedimento do Catálogo).
- O "Fechar ganho" cria o projeto e as OSs de uma vez, na ordem dos itens, com
  as datas da Operação encadeadas pelos dias calculados de cada item.
- O tanque de cada OS vem da linha da tabela "Equipamentos" do questionário
  (formato, medidas, material, origem da água).


## 11. Implementação do cálculo (03/12/2026)

Motor em `lib/propostas/calculo.ts` (puro, o mesmo no servidor e na tela),
testes em `npm run teste:proposta`, telas em `/propostas`. Regras adotadas
onde a especificação deixava em aberto, todas ajustáveis:

| Ponto | Regra no sistema |
|---|---|
| Equipe | **Equipe padrão por tipo de serviço** (inspeção, limpeza, pig) em pessoas por função, grupo "Equipe padrão" da Precificação, "a confirmar". O Comercial muda por item. Pig: + técnicos de VDT só no item de inspeção. |
| Margem de segurança (15%) | Só nos dias calculados por produtividade (costado, sedimentos, metros de duto). Dias padrão de inspeção por equipamento entram como estão. |
| Horas por dia | O horário do cliente quando for **menor** que o padrão (6 h); horário maior não aumenta o rendimento da bomba. |
| Itens por questionário | Água: inspeção (visual / batimetria / costado), limpeza e UT de fundo em itens separados. Produto: visual + UT juntos, limpeza de costado. Torre: fase 1 e fase 2 (a fase 2 entra **opcional**, "valor revisado após a batimetria"). Dutos: um item por trecho. Pig: limpeza, dummy e inspeção VDT. |
| Veículos | 1 veículo a cada 4 pessoas. |
| Mobilização | Equipe que viaja = maior equipe em sequência + equipes em paralelo. Como a coluna MOB./DESMOB. da planilha 55MG26: diárias de viagem; aérea: passagens (frete aéreo informado pelo Comercial; em branco, estimativa por pessoa), translado ida e volta (2 trechos) e veículo no destino; rodoviária: veículo + combustível de viagem; nos dias de viagem, hotel, comunicação e refeições. Fretes informados pelo Comercial em cada proposta (R$ total, ida e volta; obrigatórios para aprovar e enviar, 0 se não houver): frete de caminhão, caminhão munck, empilhadeira e frete aéreo. Uma mobilização por fase (opção do Comercial em torre e tanque de água com Fase 1 = inspeção/visual/batimetria e Fase 2 = limpeza): dois itens, "Fase 1" (com a integração) e "Fase 2", cada um com a equipe, os fretes, os dias de viagem, a margem e os custos extras da fase; Fase 2 toda opcional deixa a mobilização dela opcional, e na resposta do cliente ela entra só se algum serviço da Fase 2 for aceito. O antigo "nº de mobilizações" maior que 1 vira uma por fase. Distância em km informada pelo Comercial; em branco usa a faixa rodoviária e marca "estimado". |
| Integração | O maior número de dias entre os questionários; "sim" sem duração = 1 dia, estimado. |
| Custos por obra | Rádios e banheiro químico (sem banheiro no local) no primeiro item obrigatório de cada mobilização (uma vez por fase com uma mobilização por fase). Relatório por serviço: o da inspeção (`custo_relatorio_inspecao`, R$ 1.000) no primeiro item de inspeção e o da limpeza (`custo_relatorio`, R$ 1.500) no primeiro item de limpeza. Bacia (separação), bomba de alta pressão e produtos de limpeza (costado) no primeiro item que os usa. Sem energia: gerador e combustível só nos itens de limpeza do questionário (sem limpeza, em todos). Robô desligado por padrão na visual/batimetria de torre e tanque de água (como na planilha 55MG26). Montagem de andaime: valor em R$ informado pelo Comercial no item de limpeza (sem justificativa). |
| Dias da limpeza | Prazo: dias inteiros, ⌈bombeamento⌉ + montagem. Custo: dias sem arredondar (`diasCusto`, ex.: 42,58), como na planilha, nas diárias, estadia, veículo, gerador, floculante, polímero e cage bags. Se o Comercial muda os dias do item, o custo usa os dias informados. |
| Margem em R$ | `margemValor` no item (serviço ou mobilização): preço = (custo + margem) ÷ (1 − impostos − comissão − negociação), como a linha MARGEM da planilha. Vale mais que a margem em %; o preço final digitado vale mais que as duas. A margem resultante abaixo do mínimo vai para a Gerência. Exige justificativa. |
| Ajustes | Dias, equipe, margem do item, custos extras, linhas de custo editadas (quantidade e valor unitário, pela chave "grupo\|descrição" da linha; mobilização inclusive) e preço final digitado (a margem do item passa a ser a que resulta do preço; abaixo do mínimo vai para a Gerência) exigem justificativa. Opcional, paralelo, robô, remover e o texto do item no documento (título e descrição) não exigem. Item manual (id "manual:…"): título, dias, equipe e custos extras informados pelo Comercial; custa como os outros itens (diárias, estadia e transporte da equipe), entra na equipe que viaja e, com uma mobilização por fase, na fase escolhida (Fase 1 se não escolher). |
| Fotografia | A proposta guarda os parâmetros e as respostas revisadas do momento. Se o questionário for revisado de novo ou a tabela mudar, a tela avisa e o Comercial escolhe recalcular. |

## 12. Aprovação, documento e envio (03/12/2026)

Regra em `lib/propostas/fluxo.ts` (testada em `npm run teste:proposta`), rotas
`/api/propostas/[id]/situacao` e `/api/propostas/[id]/documento`, migração
`20261209100000_asp_propostas_aprovacao`.

| Situação | Quem | Ação → nova situação |
|---|---|---|
| Rascunho, margem ≥ mínimo | Comercial, Gerência, Admin | Aprovar → aprovada |
| Rascunho, margem < mínimo | Comercial | Enviar para aprovação → em aprovação (aviso à Gerência) |
| Rascunho, margem < mínimo | Gerência, Admin | Aprovar → aprovada |
| Em aprovação | Gerência, Admin | Aprovar → aprovada · Devolver (motivo) → rascunho |
| Em aprovação ou aprovada | todos | Voltar para rascunho (desfaz a aprovação) |
| Aprovada | todos | Registrar envio → enviada (versão no Follow-up com valor, validade e PDF) |
| Até enviada | todos | Cancelar (motivo) → cancelada |

- A mudança de situação é gravada pelo servidor com a chave de serviço, depois
  de conferir o perfil; pelo acesso de usuário a proposta só muda em rascunho.
- Documento (PDF): preço por item, total, opcionais à parte com "Total com
  opcionais", prazo, validade (dias, padrão 30) e condições (texto livre). Não
  mostra custo, margem nem memória. Itens removidos e itens fixos de valor
  zero ficam de fora. Antes da aprovação sai marcado "RASCUNHO".
- Tabela de preços (opções do documento, `documento_dados`; `linhasDePreco` em
  `lib/propostas/envio/montar.ts`), sem mudar o total: mobilização e
  desmobilização em linhas separadas (metade cada; com fases, uma dupla por
  fase); limpeza em R$/m³ (preço do item ÷ volume de sedimentos, total
  "consolidado para X m³"); inspeção do mesmo questionário e equipamento
  somada ao preço da limpeza (só entre itens principais). Com unidade, a
  tabela tem a coluna "Unidade de Medida" e o preço é o unitário.
- Stand-by: preço médio do dia de serviço e 70% dele (arredondados a R$ 100);
  com inspeção (1ª fase) e limpeza (2ª fase), uma tabela por fase, cada uma
  editável pelo Comercial.
- Resposta do cliente (9.7), migração `20261210100000_asp_propostas_resposta`:
  em "enviada", **Registrar resposta do cliente** marca os serviços aceitos
  (`resultadoDaResposta` em `lib/propostas/fluxo.ts`). Todos os principais →
  aceita; parte → aceita em parte; nenhum → recusada (motivo obrigatório).
  Mobilização e integração entram com qualquer serviço aceito. O valor aceito
  é a soma dos preços, sem recalcular; vira o valor da oportunidade e a versão
  no Follow-up fica aceita (ou recusada). **Desfazer a resposta** volta para
  enviada.
- Fechar ganho (9.8), sem migração: `lib/propostas/plano-os.ts` (testado em
  `npm run teste:proposta`) e rota `GET /api/propostas/aceita?processo=<id>`.
  Se a oportunidade tem proposta aceita (toda ou em parte), o Fechar ganho
  lista uma OS por equipamento × serviço aceito (mobilização e integração não
  viram OS), com:
  - identificação "TAG — serviço" e procedimento escolhido por OS (o escolhido
    numa OS vale para as outras do mesmo serviço ainda não escolhidas);
  - tanque da linha do questionário: formato, medidas, capacidade calculada
    pelas medidas (aviso para conferir com a placa), origem da água
    (rio/estação própria → "outra") e material (aço carbono, ou com
    revestimento epóxi; inox e "outro" ficam para escolher). Duto, pig e
    decantador não são tanque: o cadastro fica para preencher. O que mudar num
    tanque vale para as outras OSs do mesmo equipamento;
  - datas: um início geral; depois dos dias de integração, os serviços em
    sequência um após o outro (dias corridos) e os em paralelo junto com o
    primeiro. Cada OS pode ter as datas ajustadas à mão;
  - uma data de inspeção e uma equipe para todas as OSs.
  Cada OS pode ser desmarcada (sai da sequência). Sem proposta aceita, ou com
  "Criar uma OS à mão", fica como antes: uma OS digitada.
- Revisão (9.5 e 9.7), migração `20261211100000_asp_propostas_revisao`, rota
  `POST /api/propostas/[id]/revisao` (motivo obrigatório; regra `podeRevisar`
  em `lib/propostas/fluxo.ts`). Uma proposta enviada, aceita (toda ou em
  parte), recusada ou cancelada ganha **Nova revisão**: um rascunho Rev. N+1
  com os mesmos questionários (como foram usados), tabela de preços,
  distância, margem, ajustes, validade e condições, ligado à mesma
  oportunidade. A anterior fica **substituída** (só leitura, com link para a
  revisão); uma revisão por proposta. A revisão segue o fluxo normal
  (recalcular, aprovar, enviar: nova versão no Follow-up). O PDF e o nome do
  arquivo mostram "Rev. N". Excluir a revisão ainda em rascunho devolve a
  anterior à situação de antes.
- Exportação do cálculo interno (Gerência e Administração), rota
  `GET /api/propostas/[id]/exportar?formato=planilha|relatorio`, sem migração:
  - **Planilha (Excel)** (`lib/propostas/planilha.ts`), com as contas em
    fórmulas: Resumo (percentuais editáveis, itens, totais, margem conferida
    com a mínima e prazo), Itens (custos linha a linha: total =
    ROUND(qtd × unitário; 2), custo = SUM, preço = ROUND(custo ÷ (1 − (impostos +
    comissão + negociação + margem) ÷ 100); 2)), Memória (memória, avisos,
    justificativas dos ajustes) e Tabela de preços. As fórmulas dão os mesmos
    valores do sistema (teste recalcula a planilha pelas fórmulas, inclusive
    mudando um percentual).
  - **Relatório (PDF)** (`lib/propostas/relatorio.tsx`): composição do preço,
    itens, detalhe por item (equipe, custos, memória, avisos, ajustes) e a
    tabela de preços usada, marcado "relatório interno — não enviar ao cliente".
- Exportação de várias propostas (Gerência e Administração), card "Exportar
  cálculo" na lista de Propostas, rota `GET /api/propostas/exportar`, sem
  migração. Escolhe-se uma opção:
  - **Por projeto** (`?projeto=<id>`): as propostas da oportunidade ligada ao
    projeto no Fechar ganho, todas as situações, com as revisões
    (`?listar=projetos` dá os projetos com propostas, para o seletor).
  - **Por ano** (`?ano=AAAA`) ou **por mês** (`?ano=AAAA&mes=MM`): pela data do
    envio; as não enviadas ficam de fora.
  - Até 40 propostas por arquivo (acima disso pede um filtro menor).
  - **Planilha**: 1ª folha "Propostas", uma linha por proposta (nº, proposta,
    revisão, cliente, situação, enviada em, custo, impostos, comissão,
    negociação, margem R$ e %, preço, prazo, valor aceito) com fórmulas que
    apontam para as folhas de cálculo de cada uma (P01_Resumo, P01_Itens,
    P01_Memoria, P01_Precos…, iguais às da exportação de uma proposta) e o
    total em SUM. Mudar um percentual na folha de uma proposta muda a linha
    dela e o total.
  - **Relatório (PDF)**: 1ª página com o consolidado e os totais; depois o
    cálculo de cada proposta, na mesma ordem.
  - Valores sem os opcionais; as revisões substituídas também entram (a
    coluna Situação mostra).
- Aparência da planilha (individual e consolidada), gravada com `exceljs`:
  títulos no azul da ASP, cabeçalhos das tabelas em azul com letra branca,
  bordas finas sem linhas de grade, faixa em cada item, totais em negrito com
  fundo cinza, valores em "R$" e percentuais com "%". As células que se pode
  mudar para simular (percentuais, quantidades, unitários e margem de cada
  item) ficam em amarelo. Margem abaixo da mínima em vermelho (formatação
  condicional, acompanha a simulação). Na folha Propostas: cabeçalho e as duas
  primeiras colunas congelados, filtro e impressão em paisagem. Os totais do
  Resumo ficam na coluna B.
- Documento do cliente, comparação com a 55/MG/26 Rev2 (10/12/2026):
  - Escopo: a coluna Sedimento mostra a altura que entrou no cálculo (a
    informada pelo Comercial vale mais que a do questionário) e a área
    informada aparece numa linha abaixo da tabela.
  - Preços: linha "Estimativa de sedimentos: até X cm – Y m³ (equivalente a
    N caminhões de 6 m³)" antes da tabela; com batimetria e limpeza, a
    observação da altura (acima de X cm: excedente; abaixo: reduz
    proporcionalmente) entra no lugar do texto genérico "Após a batimetria".
  - Código do serviço (`codigoServico`, ex.: 7.10): coluna LC na tabela de
    preços e item "Código do serviço" nos termos.
  - Seção CRONOGRAMA (desligável com `semCronograma`): mobilização (metade
    dos dias de viagem), integração, serviços e desmobilização, por fase
    quando há uma mobilização por fase; total = prazo; mão de obra = maior
    equipe por função.
  - Biblioteca: nova seção "Histórico e capacidade da ASP"; "Aplicações
    típicas" na introdução; marcador `{volume}` (volume de sedimentos dos
    itens principais); descarte a 30 m só no tanque de água (torre: 50 m).
    Migração 20261230100000: só grava se a biblioteca já está no banco.
  - Premissas: "Equipe de trabalho composta por até N profissionais" (maior
    equipe de um item do cálculo). Torre: 2 sistemas de elevação e poço para
    a água filtrada; o texto de 1 sistema de elevação vale só para tanque de
    água. Fornecimentos: marcador `{talhas}` (02 Talhas na torre, 01 Talha no
    tanque). Migração 20261231100000.
  - Tabela de preços no formato da Rev2 (opções mobilização/desmobilização
    separadas + preço por m³): sem linha de título; cabeçalho "Preço Unitário
    por unidade de medida"; linha "Valor total do metro cúbico de lodo" (o
    equipamento só aparece quando há mais de um serviço por m³); a inspeção
    embutida vira nota abaixo da tabela. Volume no documento em m³ inteiros a
    partir de 20 m³ (`volumeDoDocumento`): estimativa, total consolidado, bags
    e o divisor do preço por m³.
  - Ajustes de Vendas (dez/2026): seções Cronograma e Histórico e o item
    "Código do serviço" nos Termos são opções desligadas por padrão
    (`comCronograma`, `comHistorico`, `codigoNosTermos`). A nota da medição
    sai sempre, com o período em `diasMedicao` (padrão 30). Prazo de execução
    = soma dos dias dos serviços contratados, sem mobilização,
    desmobilização e integração (`prazoDeExecucao`). Ficha de equipamento
    com fotos ao lado (`imagens`) e subtítulo (linha sem valor). Assinatura
    no pé da página em que a carta termina (PDF e Word). Imagens novas:
    layout da filtragem, decantação e anexos (pau de carga, separador,
    manifold, VRO de limpeza, unidade móvel).
  - Desenho e imagens do cliente (dez/2026): os anexos do questionário
    ("Fotos e desenhos") em JPG, PNG ou WebP aparecem em "Dados do documento".
    Os marcados (`documento_dados.anexos`, até 12, com legenda opcional) saem
    no Escopo, depois da tabela do equipamento, 2 por linha. Origem
    `anexo:<questionário>/<arquivo>`; o servidor só aceita anexos dos
    questionários da própria proposta e reduz a imagem (máx. 1600 px, JPEG).
    PDF, DWG e HEIC não entram no documento.
  - Tabela de preços com as cores da 55/MG/26 (dez/2026): cabeçalho azul
    (0066FF) com letra branca, LC e preço em âmbar (FFC000), total em cinza;
    linha da estimativa de sedimentos em vermelho e negrito. Stand-by da
    2ª fase: "2ª Fase – Limpeza Robotizada".
  - Check list da proposta (dez/2026): em "Dados do documento" o Comercial
    marca ASP/Cliente em cada tarefa, edita, inclui e tira tarefas e grupos
    (`documento_dados.checklist`; vazio = check list padrão da biblioteca).
  - Documentos da ASP (dez/2026): PDF, JPG ou PNG (até 20 MB, 30 páginas)
    enviado em "Dados do documento" por Comercial, Gerência ou Admin; o
    servidor guarda cada página como JPEG (storage propostas/documentos/) e a
    lista em `gp_propostas_config.documentos_asp` (migração
    20270101100000). Os marcados (`documento_dados.documentosAsp`) saem na
    seção final "DOCUMENTOS ASP", uma página por página.
  - Questionário (dez/2026): na torre, comprimento e largura são da bacia
    inteira (o texto "de uma célula" saiu) e a área do fundo deixou de ser
    multiplicada pela quantidade de células. Pergunta do munck: "Caso seja
    necessário guindaste ou caminhão munck…, a empresa disponibilizará?".
  - C-Scan de exemplo pelo formato do tanque (dez/2026): tanques de água ou
    de produto todos circulares usam `cscan-circular.jpg`; torre e tanque
    retangular usam `cscan.jpg`. Enquanto o arquivo circular não existir na
    pasta do modelo, sai a imagem geral (`RESERVA` em arquivos.ts).
  - `cscan-circular.jpg` adicionado ao modelo (dez/2026): tanque circular já
    sai com o C-Scan circular.
  - Histograma de mão de obra (dez/2026): a seção passa a se chamar
    "CRONOGRAMA E HISTOGRAMA" e ganha o elemento `barras` (uma barra por
    etapa do cronograma, com as pessoas da equipe: serviço = equipe do item;
    mobilização, integração e desmobilização = maior equipe da fase). PDF
    desenha com Views; Word desenha em tabela de células pintadas.
  - Mobilização por fase como padrão (dez/2026): com Fase 1 e Fase 2 na
    proposta, `porFase` vale `true` quando não há escolha gravada e o ajuste
    "mobilizacao" está intocado; `fretes.porFase: false` grava a escolha de
    uma mobilização só. Proposta com a mobilização já ajustada (fretes,
    preço, dias) e sem a escolha gravada continua com uma. A tela grava a
    escolha em vigor ao mexer na mobilização.

### Margem de dias por item de limpeza

No quadro Cálculo de sedimentos, o Comercial pode informar a Margem de dias (%) do bombeamento daquele item (`ajustes[id].sedimento.margem`, 0 a 200). Em branco vale `pct_seguranca_dias` da tabela de preços. Entra nos dias de bombeamento (prazo e custo) e no floculante e polímero; pede justificativa, como os outros dados de sedimento. Os demais serviços continuam com a margem da tabela.

### Quadro Dias da proposta

`totais.dias` (`ResumoDias`) abre o prazo para a apresentação ao cliente: `operacao` (serviços, mesma regra do prazo: sequência ou o maior paralelo), `fases` (Fase 1 = inspeção, Fase 2 = limpeza, só em torre e tanque de água; vazio nos demais), `mobilizacao` (dias de viagem, com `mobilizacoes` por fase quando há uma por fase) e `integracao`. Operação + mobilização + integração = `prazoDias`. Os campos `comOpcionais` incluem os itens opcionais. A tela mostra o quadro ao lado da Composição do preço, com os Dias em operação em destaque.
