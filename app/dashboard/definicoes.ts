/** Definição exata de cada indicador do Dashboard de Operações — aparece no
 * botão (i) de cada cartão e no glossário do fim da página. Mudou a regra em
 * lib/asp/dashboard.ts? Mude o texto aqui. */
import { JANELA_AGENDA_DIAS, LIMITE_PARADA_DIAS } from "@/lib/asp/dashboard";
import type { PainelId } from "@/lib/asp/dashboard-acesso";
import { LIMITE_APROVACAO_DIAS, LIMITE_COBRAR_QUESTIONARIO_DIAS, LIMITE_RESPOSTA_PROPOSTA_DIAS } from "@/lib/asp/dashboard-pre-venda";

export type ChaveDef =
  | "osAndamento" | "osEncerradas" | "leadTime" | "projetosConcluidos" | "reprovacao" | "aguardandoAprovacao"
  | "aguardandoAssinatura" | "encerramento" | "funil" | "duracao" | "motivos" | "filas" | "agenda" | "ocupacao"
  | "aDefinir" | "conflitos" | "rdo" | "fotos" | "medicoes" | "laudos" | "clientes" | "recorrencia"
  | "gConcluidas" | "gPrazoTotal" | "gCarteira" | "gRetrabalho" | "gPendencias" | "gOcupacao" | "gCalibracao" | "gAgua"
  | "gDiasCampo" | "gMaisAntigas" | "gAprovacao" | "gMargens" | "gAceite"
  | "cRenovacoes" | "cInativos" | "cPrazoEntrega" | "cAndamento" | "cFunil" | "cConversao" | "cParados" | "cProjetosNovos" | "cRecompra"
  | "cPipeline" | "cTaxaGanho" | "cMotivosPerda" | "cOrigens" | "cProjetosFollowup" | "cFollowups" | "cPropostas" | "cPrevisao"
  | "cQuestionarios" | "cPropostasCalc" | "cPreCadastro";

/** `painel` = o Dashboard em cujo glossário a definição aparece (sem ele, Operações). */
export const DEFINICOES: Record<ChaveDef, { titulo: string; texto: string; painel?: PainelId }> = {
  osAndamento: {
    titulo: "OSs em andamento",
    texto: "OSs sem data de encerramento, em qualquer fase de 2 a 10 (inclui as da fase 10 que aguardam o encerramento). Não conta OS nem projeto na lixeira. Estado atual: não depende do período. “Abertas no período” = OSs criadas dentro do período. “Sem inspeção” = OSs que começam na fase 6 (não passam pelas fases 2 a 5).",
  },
  osEncerradas: {
    titulo: "OSs encerradas",
    texto: "OSs cuja data de encerramento (o dia informado ao encerrar) está dentro do período. “Manuais” = encerradas com pendências, por justificativa.",
  },
  leadTime: {
    titulo: "Lead time da OS",
    texto: "Só OSs encerradas no período: dias corridos entre o dia de abertura da OS (criação, horário de Brasília) e a data de encerramento. Mostra a média e a mediana — no total e separado entre OSs com e sem inspeção (a sem inspeção não passa pelas fases 2 a 5, então tende a ser mais curta).",
  },
  projetosConcluidos: {
    titulo: "Projetos concluídos",
    texto: "Projetos que ficaram concluídos (todas as OSs ativas encerradas) dentro do período, pelo dia em Brasília. “Ativos” = projetos do recorte ainda não concluídos (estado atual).",
  },
  reprovacao: {
    titulo: "Taxa de reprovação",
    texto: "Reprovações ÷ avaliações (aprovar + reprovar) gravadas no histórico de fases dentro do período (dia em Brasília). Inspeção = avaliações na fase 5; Execução = na fase 9. Cada avaliação conta uma vez — a mesma OS reprovada duas vezes conta duas.",
  },
  aguardandoAprovacao: {
    titulo: "Aguardando aprovação",
    texto: "Relatórios com status “Em aprovação” de OSs não encerradas. Idade = dias corridos desde o envio para aprovação (Brasília). Estado atual.",
  },
  aguardandoAssinatura: {
    titulo: "Aguardando assinatura",
    texto: "Relatórios aprovados de OSs não encerradas que ainda não têm a versão assinada do mesmo tipo (inspeção ou execução). Idade = dias corridos desde a aprovação. Estado atual.",
  },
  encerramento: {
    titulo: "Pendências de encerramento",
    texto: "OSs na fase 10 ainda não encerradas que têm ao menos uma pendência — as mesmas regras da tela da OS: relatórios sem versão assinada, laudo do laboratório, rascunho ou aprovação esquecidos, RDO sem .docx ou desatualizado, dias da execução sem RDO e coleta de fotos incompleta. Na OS sem inspeção, o relatório de inspeção não é pendência. Estado atual.",
  },
  funil: {
    titulo: "OSs por fase",
    texto: `Quantas OSs não encerradas estão em cada fase agora. Idade = dias corridos desde a última entrada da OS na fase (histórico de fases; sem histórico, a abertura da OS). “Parada” = mais de ${LIMITE_PARADA_DIAS} dias na fase atual. OSs sem inspeção nascem na fase 6 e nunca contam nas fases 2 a 5; nas fases 6 a 10 aparece quantas delas são sem inspeção. Toque numa fase para ver as OSs.`,
  },
  duracao: {
    titulo: "Tempo por fase",
    texto: "Dias (com fração) que as OSs ficaram em cada fase, só nas passagens que TERMINARAM no período (saída da fase no histórico, dia em Brasília). A fase 10 termina no registro do encerramento. Passagens com histórico incompleto (dado antigo) ficam de fora.",
  },
  motivos: {
    titulo: "Motivos de reprovação",
    texto: "Categoria escolhida em cada reprovação do período (histórico de fases), separada por relatório de inspeção e de execução. Reprovações antigas, sem categoria, aparecem como “Sem categoria”.",
  },
  filas: {
    titulo: "Filas de relatórios",
    texto: "Em aprovação: relatórios esperando a Gerência (fase 5 ou 9). Assinatura: aprovados sem a versão assinada. Só OSs não encerradas; o mais antigo primeiro.",
  },
  agenda: {
    titulo: "Próximos agendamentos",
    texto: "Agendamentos ativos (não substituídos por remarcação), com data, cujo dia ou período toca de hoje até +6 dias (7 dias) ou +29 dias (30 dias). Execuções já em andamento aparecem. Com o filtro de pessoa, só os agendamentos com ela na equipe.",
  },
  ocupacao: {
    titulo: "Ocupação da equipe e equipamentos",
    texto: `Dias distintos, nos próximos ${JANELA_AGENDA_DIAS} dias (hoje incluso), em que a pessoa ou o equipamento está em algum agendamento ativo com data. A execução conta todos os dias do período (inclusive fim de semana e feriado). Equipamentos são comparados pelo nome sem acento e sem caixa.`,
  },
  aDefinir: {
    titulo: "Data a definir",
    texto: "Agendamentos ativos marcados “data a definir” de OSs não encerradas. Vencido = lembrete antes de hoje; Hoje = lembrete para hoje; Sem lembrete = sem data para lembrar.",
  },
  conflitos: {
    titulo: "Conflitos de agenda",
    texto: "Mesma pessoa (pelo cadastro) ou mesmo equipamento em dois agendamentos ativos de OSs em locais diferentes (outro projeto e outro endereço) com dia em comum, de hoje em diante. É a mesma regra do aviso ao agendar.",
  },
  rdo: {
    titulo: "RDOs faltando",
    texto: "OSs não encerradas com execução agendada já iniciada: dias do período da execução, do início até hoje (inclusive), sem RDO que inclua a OS. Fim de semana e feriado contam, como na tela da OS. Estado atual.",
  },
  fotos: {
    titulo: "Coleta de fotos incompleta",
    texto: "OSs não encerradas nas fases 8 a 10 (a execução já terminou) com itens obrigatórios da coleta de fotos da execução faltando — as mesmas regras da seção Fotos da OS. Estado atual.",
  },
  medicoes: {
    titulo: "Medições sem aprovação",
    texto: "OSs não encerradas nas fases 3 a 5 com ao menos uma medição registrada (coleta que não é anexo) e nenhuma aprovada para valer no relatório. Estado atual.",
  },
  laudos: {
    titulo: "Laudo fora do limite após a limpeza",
    texto: "Relatório de execução atual (o assinado ou o de maior versão) enviado para aprovação no período, cujo laudo “depois da limpeza” tem parâmetro acima do limite da linha (Portaria GM/MS nº 888/2021 por padrão) ou “Presente” em coliformes/E. coli.",
  },
  recorrencia: {
    titulo: "Próximos serviços recorrentes",
    texto: "Clientes marcados como “Serviço recorrente”. Vencimento = fim da última execução do cliente (o maior entre o último dia do agendamento de execução ativo e o dia do encerramento, entre as OSs ativas) + a periodicidade (3, 6 ou 12 meses; dia que não existe no mês vira o último dia). Em breve = a partir da antecedência do cliente (padrão 30 dias antes); Vencido = depois do vencimento; Sem histórico = nenhuma execução registrada; Próximo serviço aberto = já existe OS aberta criada depois da última execução. Em breve e Vencido geram UM lembrete (notificação) por cliente e vencimento para o Comercial e a Gerência. Só o filtro de cliente vale aqui. Estado atual.",
  },
  clientes: {
    titulo: "Clientes",
    texto: "Por cliente: projetos do recorte, OSs não encerradas agora, OSs criadas e encerradas no período e entregas registradas no período (pela data da entrega).",
  },
  // ── Dashboard de Gerência ─────────────────────────────────────────────────
  gConcluidas: {
    painel: "gerencia",
    titulo: "Serviços concluídos",
    texto: "OSs cuja data de encerramento está no período, comparadas ao período anterior de mesmo tamanho (ex.: últimos 30 dias × os 30 dias antes deles). No gráfico, cada mês dos últimos 12 ao lado do mesmo mês do ano anterior.",
  },
  gPrazoTotal: {
    painel: "gerencia",
    titulo: "Prazo total da OS",
    texto: "Dias corridos da abertura da OS até a entrega do relatório final ao cliente. Entrega final = a primeira entrega registrada no dia do fim da execução ou depois; sem execução agendada, a primeira entrega da OS. Conta as entregas feitas no período; o gráfico mostra a mediana de cada mês.",
  },
  gCarteira: {
    painel: "gerencia",
    titulo: "Carteira em aberto",
    texto: `OSs não encerradas agora. “Paradas” = mais de ${LIMITE_PARADA_DIAS} dias na fase atual. “Mais antiga” = dias desde a abertura da OS aberta há mais tempo. Estado atual.`,
  },
  gRetrabalho: {
    painel: "gerencia",
    titulo: "Retrabalho de relatórios",
    texto: "Reprovações ÷ avaliações (aprovar + reprovar) dos relatórios de inspeção e de execução registradas no período. O gráfico mostra a taxa de cada mês dos últimos 12; os motivos são as categorias escolhidas ao reprovar no período.",
  },
  gPendencias: {
    painel: "gerencia",
    titulo: "Pendências de campo",
    texto: "Agora: OSs com dias de execução sem RDO, OSs com a coleta de fotos incompleta (fases 8 a 10), OSs com medição sem aprovação (fases 3 a 5) e OSs na fase 10 com pendência para encerrar — as mesmas regras do Dashboard de Operações. “Encerradas com pendência” = OSs encerradas no período por justificativa.",
  },
  gOcupacao: {
    painel: "gerencia",
    titulo: "Ocupação",
    texto: "Média de dias alocados nos próximos 30 dias (hoje incluso) ÷ 30, por pessoa e por equipamento. Equipe e frota = quem esteve em algum agendamento ativo com data de 90 dias atrás até o fim da janela — quem não tem nada agendado na janela conta como 0%.",
  },
  gCalibracao: {
    painel: "gerencia",
    titulo: "Calibração",
    texto: "Unidades ativas de equipamentos que exigem calibração: vencidas (ou sem calibração cadastrada) e que vencem nos próximos 30 dias. Estado atual; não depende dos filtros.",
  },
  gAgua: {
    painel: "gerencia",
    titulo: "Água conforme após a limpeza",
    texto: "Dos relatórios de execução enviados no período com o laudo “depois da limpeza” preenchido, a parte sem nenhum parâmetro acima do limite (Portaria GM/MS nº 888/2021 por padrão) nem “Presente” em coliformes/E. coli.",
  },
  gDiasCampo: {
    painel: "gerencia",
    titulo: "Dias em campo por OS",
    texto: "OSs encerradas no período: dias distintos com RDO que inclui a OS. OSs sem nenhum RDO ficam de fora.",
  },
  gMaisAntigas: {
    painel: "gerencia",
    titulo: "OSs abertas há mais tempo",
    texto: "As 10 OSs não encerradas com mais dias desde a abertura, e quantas OSs abertas há em cada fase. Estado atual.",
  },
  gAprovacao: {
    painel: "gerencia",
    titulo: "Propostas aguardando aprovação",
    texto: `Propostas calculadas na situação “Em aprovação”: o Comercial pediu a aprovação da Gerência (margem abaixo do mínimo, por exemplo) e ainda ninguém aprovou ou devolveu. Idade = dias corridos desde o pedido (Brasília); “atrasada” = mais de ${LIMITE_APROVACAO_DIAS} dias. A lista mostra preço, margem e se está abaixo da margem mínima. Estado atual. Só propostas calculadas na plataforma (menu Propostas). Revisões substituídas e propostas canceladas não contam (vale a versão que substituiu). O filtro de cliente vale; o de procedimento, não.`,
  },
  gMargens: {
    painel: "gerencia",
    titulo: "Margem das propostas enviadas",
    texto: "Média simples da margem final (%) das propostas enviadas ao cliente no período (data de envio), qualquer que seja a resposta depois. “Abaixo do mínimo” = enviadas com margem menor que a margem mínima dos parâmetros da proposta. A lista do quadro vem da menor margem para a maior. Só propostas calculadas na plataforma (menu Propostas). Revisões substituídas e propostas canceladas não contam (vale a versão que substituiu). O filtro de cliente vale; o de procedimento, não.",
  },
  gAceite: {
    painel: "gerencia",
    titulo: "Aceite das propostas",
    texto: "Aceitas ÷ (aceitas + recusadas), pela data da resposta do cliente dentro do período. Aceita em parte conta como aceita. Valor aceito = o valor aceito informado na resposta (na aceita em parte, só os itens aceitos); sem ele, o preço total. Valor enviado = soma do preço total das enviadas no período. Só propostas calculadas na plataforma (menu Propostas). Revisões substituídas e propostas canceladas não contam (vale a versão que substituiu). O filtro de cliente vale; o de procedimento, não.",
  },
  // ── Dashboard Comercial ───────────────────────────────────────────────────
  cRenovacoes: {
    painel: "comercial",
    titulo: "Renovações a vencer",
    texto: "Clientes marcados como “Serviço recorrente”, pelo vencimento do próximo serviço (fim da última execução + a periodicidade do cadastro): vencidos e que vencem em até 30, 60 e 90 dias. Quem já tem o próximo serviço aberto não aparece. Mesma regra dos lembretes de recorrência. Não muda com o filtro de procedimento. Estado atual.",
  },
  cInativos: {
    painel: "comercial",
    titulo: "Clientes para reativar",
    texto: "Clientes sem OS aberta cujo último serviço (o maior entre o fim da execução agendada e o encerramento) foi há mais de 12 meses. Com o filtro de procedimento, conta só os serviços daquele procedimento. “Sem nenhum serviço” = clientes e órgãos cadastrados que nunca tiveram projeto (não muda com o filtro de procedimento). Estado atual.",
  },
  cPrazoEntrega: {
    painel: "comercial",
    titulo: "Prazo de entrega ao cliente",
    texto: "Dias corridos do fim da execução até a entrega do relatório final (a primeira entrega no dia do fim da execução ou depois). Conta as entregas feitas no período.",
  },
  cAndamento: {
    painel: "comercial",
    titulo: "OSs em andamento por cliente",
    texto: "OSs não encerradas agora, por cliente: em que fases estão, dias desde a abertura da mais antiga e a próxima execução agendada. Estado atual.",
  },
  cFunil: {
    painel: "comercial",
    titulo: "Funil do Follow-up",
    texto: "Oportunidades em aberto em cada etapa agora; o KPI mostra também as ganhas e perdidas no período (pela data do resultado). O tempo por etapa é a mediana de dias entre a entrada e a saída da etapa (datas informadas nas trocas; a última etapa termina no ganho ou na perda), nas saídas que aconteceram no período.",
  },
  cConversao: {
    painel: "comercial",
    titulo: "Conversão do Follow-up",
    texto: "Oportunidades abertas no período: em cada etapa, a parte das que chegaram nela que também chegou à etapa seguinte (na última, a parte que foi ganha). O KPI é a parte das abertas no período que foi ganha. Oportunidade recente ainda em aberto conta como não convertida — use um período mais longo para ler a taxa.",
  },
  cParados: {
    painel: "comercial",
    titulo: "Processos parados",
    texto: "Oportunidades em aberto que estão há mais de 30 dias na etapa atual (desde a data da última troca de etapa, ou da abertura). Estado atual.",
  },
  cProjetosNovos: {
    painel: "comercial",
    titulo: "Projetos novos",
    texto: "Projetos pela data de abertura, no período e comparados ao período anterior de mesmo tamanho. Com o filtro de procedimento, só os projetos com alguma OS daquele procedimento. “Cliente novo” = o primeiro projeto do cliente; “recorrente” = cliente que já tinha projeto. O gráfico mostra os últimos 12 meses.",
  },
  cRecompra: {
    painel: "comercial",
    titulo: "Taxa de recompra",
    texto: "Dos clientes cujo primeiro projeto foi aberto há pelo menos 12 meses, a parte que abriu outro projeto em até 12 meses depois do primeiro. Não depende do período.",
  },
  cPipeline: {
    painel: "comercial",
    titulo: "Pipeline em aberto",
    texto: "Soma do valor das oportunidades em aberto no Follow-up agora (o valor da oportunidade, ou o da versão mais nova da proposta). Oportunidade sem valor conta na quantidade, não na soma. “Previsto em 30 dias” = as que têm previsão de fechamento até daqui a 30 dias, incluindo as já atrasadas. Estado atual.",
  },
  cTaxaGanho: {
    painel: "comercial",
    titulo: "Taxa de ganho",
    texto: "Das oportunidades fechadas no período (pela data do resultado), a parte que foi ganha: ganhas ÷ (ganhas + perdidas). Mostra também o valor ganho, o ticket médio (média das ganhas que têm valor) e o ciclo de venda (mediana de dias entre a abertura e o ganho).",
  },
  cMotivosPerda: {
    painel: "comercial",
    titulo: "Motivos de perda",
    texto: "Oportunidades perdidas no período (pela data do resultado), agrupadas pelo motivo informado ao marcar a perda, com o valor que deixou de entrar.",
  },
  cOrigens: {
    painel: "comercial",
    titulo: "Origem das oportunidades",
    texto: "Oportunidades abertas no período, por origem (Licitação, Indicação, Cliente recorrente…). Ganhas e perdidas = o desfecho dessas mesmas oportunidades até agora; a taxa é ganhas ÷ (ganhas + perdidas). Oportunidade ainda em aberto não entra na taxa.",
  },
  cPrevisao: {
    painel: "comercial",
    titulo: "Previsão de vendas ponderada",
    texto: "Valor ponderado = valor da oportunidade × probabilidade da temperatura: Frio 15% (proposta enviada, sem retorno), Morno 50% (em negociação) e Quente 85% (aprovação verbal ou proposta aceita). Na ficha da oportunidade dá para escolher a temperatura ou digitar um percentual próprio (de 0 a 100%; ele entra na faixa Frio abaixo de 35%, Morno de 35% a 69% e Quente de 70% em diante, e a coluna Probabilidade mostra o percentual efetivo da faixa). Sem escolha, a temperatura é automática: proposta aceita = Quente, etapa Negociação = Morno, etapa Proposta ou com proposta registrada = Frio. Antes da proposta, a oportunidade fica sem temperatura e não entra na soma. Só oportunidades em aberto; a tabela por mês usa a previsão de fechamento. Estado atual.",
  },
  cQuestionarios: {
    painel: "comercial",
    titulo: "Questionários",
    texto: `Questionários enviados ao cliente (menu Questionários). No período: criados, respondidos (data da resposta) e revisados. Taxa de resposta = dos criados no período, quantos já foram respondidos. Tempo de resposta = dias (com fração) entre a criação e a resposta, dos respondidos no período. Agora: “aguardando o cliente” = enviados sem resposta (“atrasado” = mais de ${LIMITE_COBRAR_QUESTIONARIO_DIAS} dias, hora de cobrar); “para revisar” = respondidos ou em revisão. O filtro de cliente vale; o de procedimento, não.`,
  },
  cPropostasCalc: {
    painel: "comercial",
    titulo: "Propostas calculadas",
    texto: `Agora: rascunhos, em aprovação (esperando a Gerência), aprovadas e ainda não enviadas, e enviadas aguardando a resposta do cliente (valor = soma do preço total; “sem resposta” = enviada há mais de ${LIMITE_RESPOSTA_PROPOSTA_DIAS} dias). No período: enviadas (data de envio) e aceitas (data da resposta; aceita em parte conta). A lista mostra as aprovadas para enviar e as enviadas aguardando resposta, das mais antigas para as mais novas. Só propostas calculadas na plataforma (menu Propostas). Revisões substituídas e propostas canceladas não contam (vale a versão que substituiu). O filtro de cliente vale; o de procedimento, não.`,
  },
  cPreCadastro: {
    painel: "comercial",
    titulo: "Clientes em pré-cadastro",
    texto: "Clientes cadastrados só com o nome (e cidade/UF, se informados) pelo “Cadastrar possível cliente” da tela de Questionários e que ainda não tiveram o cadastro completado (CNPJ, cidade, UF e o resto). “Com proposta aceita” = têm proposta calculada aceita: o Fechar ganho fica travado até completar o cadastro (na revisão do questionário, “Completar o cadastro”, ou na ficha do cliente). Estado atual.",
  },
  cPropostas: {
    painel: "comercial",
    titulo: "Propostas para agir",
    texto: "Oportunidades em aberto, pela versão mais nova da proposta. Lista as aceitas que ainda não passaram por “Fechar ganho”, as vencidas (validade antes de hoje, sem resposta do cliente) e as que vencem em até 7 dias. “Aguardando resposta” conta as versões enviadas, vencidas ou não. Proposta sem validade não entra em vencida nem em vence. Estado atual.",
  },
  cFollowups: {
    painel: "comercial",
    titulo: "Follow-ups atrasados",
    texto: "Oportunidades em aberto cuja próxima ação tem data anterior a hoje. O KPI mostra também as que têm ação para hoje e as que estão sem próxima ação marcada. O quadro lista as atrasadas (a mais antiga primeiro) e o resumo por responsável. Estado atual.",
  },
  cProjetosFollowup: {
    painel: "comercial",
    titulo: "Projetos vindos do Follow-up",
    texto: "Histórico de todas as oportunidades ganhas (qualquer data) e o projeto aberto a partir de cada uma pelo botão “Abrir projeto” da ficha. Situação do projeto: concluído (projeto concluído ou todas as OSs encerradas), em andamento (alguma OS aberta) ou sem OS. Ganha sem projeto ligado aparece com o atalho para abrir. Não depende do período; respeita os filtros de cliente e procedimento.",
  },
};

/** Definições do glossário de um Dashboard. */
export const definicoesDo = (painel: PainelId) => Object.values(DEFINICOES).filter((d) => (d.painel || "operacoes") === painel);
