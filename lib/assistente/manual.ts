/** Manual do usuário da Plataforma ASP — gerado por scripts/gerar-manual-assistente.js
 *  a partir de Manual-do-Usuario-Plataforma-ASP.docx. Base de conhecimento do assistente: não edite à
 *  mão; rode `npm run manual:robo -- <manual.docx>` quando o manual mudar. */
export const MANUAL_USUARIO = `# Manual do Usuário — Plataforma ASP

## 1. Introdução

A Plataforma ASP organiza todo o trabalho de inspeção e limpeza de tanques: do cadastro do cliente à entrega dos documentos finais. Este manual mostra, passo a passo, como cada pessoa usa o sistema no seu dia a dia.

### Como o trabalho está organizado

- **Cliente**: a empresa atendida, com CNPJ, endereço e contatos.
- **Projeto**: um pedido de compra do cliente. Recebe um código no formato NN/INICIAIS/AA (ex.: 57/MG/26).
- **Ordem de Serviço (OS)**: cada tanque ou ponto atendido dentro do projeto. A OS percorre as fases de 2 a 10, da visita de inspeção ao encerramento.

### Perfis de acesso (definem o que cada pessoa pode fazer)

- **Perfil** — **Atua principalmente em**
- Comercial — Follow-up (vendas), clientes, projetos, agendamentos, entregas e encerramento
- Operações — Coleta de dados, relatórios, execução em campo e RDO
- Gerência — Aprovações, versão assinada e acompanhamento geral
- Administrador — Tudo, incluindo usuários, funções e permissões

**Funções** (cargo da pessoa na equipe): Coordenador, Engenheiro, Técnico, Auxiliar e Supervisor. Algumas permissões vêm da função — por exemplo, Técnicos e Auxiliares registram medições, fotos e RDO durante a execução. O Administrador ajusta isso na aba **Permissões por função** (seção 15).

**Avisos do sistema**: o símbolo ⛔ indica algo que impede salvar ou avançar; o símbolo ⚠️ é apenas um alerta e não bloqueia nada. As mensagens aparecem ao lado do campo com problema.

### A história de um projeto (quem faz cada parte)

Todo projeto passa pelos mesmos capítulos, do primeiro contato com o cliente à renovação do serviço. A tabela mostra quem conduz cada um; no começo de cada capítulo deste manual, a linha **Quem faz** repete isso.

- **Capítulo da história** — **O que acontece** — **Quem faz**
- 1. O cliente chega — Cadastro do cliente e oportunidade no Follow-up — Comercial
- 2. A proposta — Versões da proposta, negociação, próxima ação — Comercial
- 3. O ganho vira projeto — Fechar ganho: projeto, OS e datas da Operação — Comercial
- 4. A visita de inspeção — Agendamento (fase 2) e medição do tanque (fase 3) — Comercial agenda · Operações mede · Gerência aprova a medição
- 5. O relatório de inspeção — Relatório (fase 4) e aprovação (fase 5) — Operações escreve · Gerência aprova
- 6. A execução em campo — Agendamento (fase 6) e execução com fotos, RDO e checklist (fase 7) — Comercial agenda · Operações executa
- 7. O relatório final — Relatório com laudos (fase 8) e aprovação (fase 9) — Operações escreve · Gerência aprova
- 8. Entrega e encerramento — Entrega ao cliente e encerramento da OS (fase 10) — Comercial · Gerência reabre se precisar
- 9. O ciclo recomeça — Renovação vira oportunidade sozinha; Dashboards — Comercial · Gerência acompanha

## 2. Acesso ao sistema

O acesso começa por um convite enviado por e-mail; ninguém recebe senha por e-mail. O endereço do sistema é **asp-plataform.vercel.app**.

### Primeiro acesso (convite)

- O Administrador cadastra você em Administração de usuários.
- Você recebe o e-mail "Bem-vindo à Plataforma ASP — crie sua senha". Confira também o spam.
- Clique em **Criar minha senha**, digite a senha duas vezes (mínimo de 6 caracteres) e confirme.
- Você entra direto no sistema.

O link do convite vale **24 horas** e só pode ser usado uma vez. Se venceu, peça ao Administrador para **Reenviar convite**.

**Entrar no dia a dia**: na tela de login, informe e-mail e senha e clique em **Entrar**. O ícone de olho mostra ou esconde a senha.

**Página inicial**: quem já está conectado vê "Olá" com o seu nome, o botão Ir para o Dashboard (o Comercial vai para o Dashboard Comercial) e atalhos só para as áreas que o seu perfil e a sua função podem abrir, com uma linha explicando cada uma (o Comercial tem também Tarefas do dia). Sair encerra a sessão. Se a conta ainda não foi ativada, a página avisa para pedir ao Administrador que libere o acesso. Quem já está conectado e abre a tela de login vai direto para o seu Dashboard.

### Esqueci minha senha

- Na tela de login, clique em **Esqueci minha senha**.
- Digite seu e-mail e envie. A resposta é sempre a mesma, por segurança.
- Abra o e-mail e clique no link (vale **1 hora**).
- Defina a nova senha.

Há limite de 3 pedidos a cada 15 minutos por e-mail. Se o e-mail não chegar, o Administrador pode gerar o link em **Enviar link de redefinição** e enviá-lo por outro meio.

**Meu perfil**: no menu do seu nome, você pode corrigir seu nome completo (nome e sobrenome). Perfil, função, e-mail e cargo e registro profissional (o que sai nas assinaturas dos relatórios) só o Administrador altera.

**Sair**: clique em **Sair** no canto superior direito. Em computadores compartilhados, sempre saia ao terminar.

## 3. Navegação e uso no celular

Todas as áreas ficam na barra azul do topo; no celular, elas ficam no botão de menu (☰).

### Barra superior

- **Abas**: Dashboard, Follow-up (só Comercial, Gerência e Administração), Projetos, Arquivos, Catálogo e Lixeira. Clientes, Histórico e Administração abrem em janelas.
- **💬 Feedback**: envie erros e sugestões para a equipe do sistema.
- **🔔 Notificações**: avisos de agendamentos, remarcações, relatórios e lembretes. O número mostra quantas estão sem ler.
- **☀️ / 🌙 Tema**: alterna entre claro e escuro.
- **🤖 Robô ASP**: o assistente, que fica flutuando no canto inferior direito da tela. Tira dúvidas de uso e consulta clientes, projetos e OS (veja a seção 17).
- **Seu nome**: abre Meu perfil. Ao lado fica o botão **Sair**.

### Instalar como aplicativo (recomendado no celular)

- **Android (Chrome)**: abra o site, toque no menu ⋮ e escolha **Instalar app** ou **Adicionar à tela inicial**.
- **iPhone (Safari)**: toque em **Compartilhar** e escolha **Adicionar à Tela de Início**.
- **Acesso rápido**: aponte a câmera do celular para o QR code abaixo e a plataforma abre no navegador.

asp-plataform.vercel.app

- Ao instalar, permita as **notificações** para receber os avisos no celular.

**Sem internet (offline)**: em campo, você pode continuar registrando medições, fotos e RDOs. Os dados ficam numa fila no aparelho e são enviados sozinhos quando a conexão volta. O indicador ⏳ na barra mostra quantos itens estão pendentes — não feche o app nem limpe os dados do navegador enquanto houver pendências.

## 4. Clientes e contatos

**Quem faz:** Comercial (cadastra e mantém). Gerência e Administrador também podem.

Todo projeto começa por um cliente cadastrado; cadastre-o uma vez e reaproveite em todos os projetos.

### Cadastrar cliente (menu Clientes → + Novo cliente)

- Preencha **Razão social**, **CNPJ**, **Cidade**, **UF** e **Endereço**.
- Adicione ao menos um **contato** com nome, cargo e e-mail (telefone é opcional).
- Se o serviço se repete, marque **Serviço recorrente** e escolha a periodicidade: 3, 6 ou 12 meses.
- Salve.

O sistema bloqueia CNPJ inválido ou já cadastrado e avisa quando a razão social é parecida com a de outro cliente. A cidade é padronizada ao salvar; se já existir com outra grafia na mesma UF, aparece o botão **Usar "…"**.

**Cliente recorrente**: o primeiro projeto vem com inspeção e os seguintes vêm sem inspeção. O Comercial recebe um aviso 30 dias antes de vencer o próximo serviço, contado a partir do fim da última execução. Junto com o aviso, o sistema abre uma oportunidade de renovação no Follow-up (Prospecção, origem "Cliente recorrente", com o procedimento do último serviço e a próxima ação para o dia), a menos que o cliente já tenha uma oportunidade em aberto.

**Ficha do cliente**: para o Comercial, a Gerência e a Administração, mostra também o lado comercial: oportunidades em aberto, ganhas e perdidas (com valores e a taxa de ganho), a lista das oportunidades com a próxima ação, as últimas atividades e o botão **+ Nova oportunidade**, que já abre com o cliente escolhido.

**Contato de relacionamento**: na ficha do cliente, no quadro Comercial (Follow-up), informe Entrar em contato a cada (dias) e clique em Salvar frequência (deixe em branco para tirar). Vale mesmo sem oportunidade aberta. A contagem parte do último contato, o mais recente entre Registrar contato hoje e a última atividade no Follow-up deste cliente. Vencido o prazo, o cliente entra em Entrar em contato nas Tarefas do dia (capítulo 16). O quadro mostra o último contato e a data do próximo.

### Contatos

- **Editar**: renomear um contato que é responsável de projetos pede confirmação e atualiza esses projetos.
- **Desativar**: o contato some das novas escolhas, mas continua nos registros antigos. Use **Reativar** para voltar.
- **Excluir**: só é permitido se o contato nunca foi usado.

**Aviso do cliente**: uma faixa de até 500 caracteres que aparece em todas as OSs desse cliente — útil para regras de acesso, horários ou exigências de segurança.

**Excluir cliente**: não é possível enquanto houver projetos em andamento. O cliente vai para a Lixeira e pode ser restaurado em até 30 dias.

## 5. Follow-up (CRM): da oportunidade ao ganho

**Quem faz:** Comercial (conduz as vendas). Gerência e Administração acompanham e também podem editar.

O Follow-up é o quadro de vendas: cada card é uma oportunidade com um cliente. Ela anda pelas etapas comerciais até ser ganha (e virar projeto) ou perdida (com o motivo). É aqui que começam os capítulos 1 a 3 da história do projeto. O Follow-up tem duas abas: **Oportunidades (este quadro de vendas)** e **Projetos (até a execução)**: os projetos ganhos, da abertura até antes da execução, um card por projeto. O card fica na coluna da OS mais atrasada (Abertura sem OS, Agendamento de Visita/Inspeção, Coleta, Relatório, Aprovação do Relatório e Agendamento de Execução) e mostra quantas OSs há em cada fase, há quantos dias está na fase (mais de 7 dias fica em vermelho, com o aviso parado) e, no Agendamento de Execução, se a execução já tem data. As fases mudam na própria OS: o card leva ao projeto e a cada OS. Quando todas as OSs chegam à Execução, o projeto sai do quadro. **Regras de status**: pular etapas, ou marcar ganha antes de Proposta, pede uma justificativa (qualquer perfil). Ir para Negociação sem proposta registrada, marcar ganha sem proposta, com a última proposta recusada ou sem valor, e reabrir ou perder uma oportunidade que já tem projeto aberto são bloqueios: o sistema mostra o que falta, e só a Gerência ou a Administração podem liberar, com justificativa. As justificativas ficam no Histórico da oportunidade.

### O quadro e as etapas

- **Etapas**: Prospecção, Qualificação, Visita técnica, Proposta e Negociação, mais as colunas Ganhas e Perdidas.
- **+ Nova oportunidade**: cliente, título, valor, origem (licitação, indicação, cliente recorrente, site, prospecção ativa ou outro), responsável e previsão de fechamento.
- **Título**: escolha o Procedimento do Catálogo (o título fica com o nome dele) ou "Outros" para escrever outra descrição.
- **Mover**: arraste o card para outra coluna, ou escolha a coluna em Mover para…, no pé do card (no celular e pelo teclado), e informe a data. Em Ganhas, informe a data do fechamento; em Perdidas, o motivo da perda. Arrastar uma oportunidade fechada para uma etapa a reabre.
- **Filtros**: busca, cliente, procedimento (ou "Outros"), responsável ("Minhas"), situação da próxima ação e período das ganhas e perdidas.

### A ficha da oportunidade

- **Ficha**: toque no card para ver e editar valor, origem, responsável, contato, previsão de fechamento, a próxima ação, as atividades, as versões da proposta e o histórico.
- **Salvar na ficha**: depois de cada ação (salvar dados, próxima ação, frequência, mudar a etapa ou o resultado), a confirmação ou o erro aparece numa faixa no pé da ficha, visível mesmo com a ficha rolada. O que você digita em Dados da oportunidade fica no formulário até Salvar dados ou Desfazer, mesmo que a ficha se atualize por outra ação. Com duas janelas abertas (por exemplo, Fechar ganho sobre a ficha), Esc fecha só a de cima; enquanto o ganho está sendo gravado, a janela Fechar ganho não fecha. Fechar a ficha ou a Nova oportunidade com dados alterados e não salvos pede confirmação.
- **Próxima ação**: o que fazer e quando. No dia, o responsável recebe um aviso. O topo mostra quantas estão atrasadas e quantas oportunidades estão sem próxima ação.
- **Atividades**: registre cada contato (ligação, e-mail, WhatsApp, reunião, visita ou anotação). Elas formam a linha do tempo da oportunidade e aparecem também na ficha do cliente.
- **Frequência de contato**: em Entrar em contato a cada (dias), na ficha, defina de quantos em quantos dias falar com o cliente sobre esta oportunidade. A contagem parte da última atividade registrada (ou da criação da oportunidade). Vencido o prazo, ela entra em Entrar em contato nas Tarefas do dia; registrar uma atividade zera a contagem. Tirar remove a frequência.
- **Temperatura**: a chance de fechar, usada na previsão de vendas ponderada (valor da oportunidade × probabilidade). **Frio** (15%): proposta enviada, sem retorno. **Morno** (50%): em negociação, dúvidas respondidas. **Quente** (85%): aprovação verbal ou proposta aceita, aguardando assinatura. Em **Automática**, o sistema decide: proposta aceita = Quente, etapa Negociação = Morno, etapa Proposta ou com proposta registrada = Frio; antes da proposta, a oportunidade fica fora da previsão. Escolha outra na ficha quando souber mais (por exemplo, aprovação verbal = Quente) ou use **Percentual próprio** e digite a probabilidade (de 0 a 100%); ela vale no lugar da temperatura e define a faixa: abaixo de 35% Frio, de 35% a 69% Morno, de 70% em diante Quente. As cores seguem uma escala do azul (frio) ao laranja (morno) e ao vermelho (quente): o termômetro da ficha marca o percentual, e a borda e o selo do card ganham a cor dele. O topo do quadro mostra a **Previsão ponderada** das oportunidades em aberto. Em **Observação da temperatura**, escreva o motivo da escolha (por exemplo, aprovação verbal do diretor). Ao salvar, ela entra no **Histórico da temperatura**, logo abaixo, com a data, quem registrou, a temperatura escolhida e a anterior. Dá para registrar só a observação, sem trocar a temperatura.

### Versões da proposta

Em **+ Nova versão**, informe a data de envio, até quando a proposta vale (**Válida até**, opcional; os botões 15, 30 e 60 dias preenchem a partir do envio), o valor, uma observação e, se quiser, o arquivo (PDF, Word ou Excel, até 20 MB). A versão mais nova com valor passa a ser o valor da oportunidade. Só quem registrou a versão, ou o Administrador, pode apagá-la. Versões registradas pelo envio de uma proposta calculada não podem ser apagadas no Follow-up, porque guardam o documento enviado ao cliente: corrija pela proposta (Desfazer a resposta, Nova revisão ou Cancelar). Excluir a oportunidade também só é possível para quem a criou ou para o Administrador. Cada versão mostra a situação: **aguardando resposta** (enviada), **vencida** (a validade passou sem resposta), **substituída** (existe versão mais nova), **aceita** ou **recusada**. Use ✓ Aceita ou ✕ Recusada quando o cliente responder (a recusa pede confirmação; Desfazer volta para enviada). Só uma versão fica aceita, e o valor dela passa a ser o da oportunidade; depois, use **Fechar ganho**. Ao marcar a oportunidade como ganha, a versão mais nova ainda enviada vira aceita; como perdida, vira recusada.

**Questionários do cliente**: na aba **Questionários**, escolha o cliente e o tipo de serviço (tanques de água, tanques de produto, dutos, dutos com pig, raspador de lodo, torre de resfriamento ou limpeza de costado) e clique em **Criar e gerar link**. Se o cliente ainda não está cadastrado e você só tem parte dos dados, clique em **Cliente novo? Cadastrar possível cliente**, logo abaixo da escolha do Cliente: basta o nome da empresa (cidade/UF e um contato são opcionais). Ele entra como **pré-cadastro** e já fica escolhido para o questionário. O questionário pede empresa, CNPJ, cidade/UF, endereço e responsável; na revisão, o cartão **Completar o cadastro do cliente** mostra o que o cliente respondeu ao lado do cadastro: marque o que usar e clique em **Usar no cadastro** (um CNPJ inválido ou de outro cliente não entra). Questionário, proposta e follow-up funcionam com o pré-cadastro; para abrir o projeto no Fechar ganho, o cadastro precisa estar completo (CNPJ, cidade e UF), pelo questionário ou em Clientes, Editar cadastro. Na lista de Clientes, ele aparece com a marca Pré-cadastro. Se você escolher o responsável no cliente, o link já vai com empresa, CNPJ, cidade/UF, endereço e os dados do responsável preenchidos a partir do cadastro: o cliente só confere. Envie o link ao cliente: ele responde sem login, pelo celular ou computador, e só vê as perguntas que se aplicam às respostas dele. Os campos marcados “usado no preço” são os mais importantes; o rodapé mostra quantos ainda faltam e leva até eles. O cliente pode salvar e continuar depois e, em Revisar e enviar, confere o que ficou em branco antes de enviar para a ASP. Quando ele enviar, você recebe um aviso. Em **Revisar**, inicie a revisão (o link para de aceitar alterações), confira a lista "Para conferir" (campos em branco, números estranhos e respostas que acrescentam custo), corrija o que precisar informando o motivo e clique em **Liberar para a proposta**. A resposta original do cliente fica guardada e cada correção aparece no histórico. Só questionários revisados alimentam a proposta. A pergunta sobre tomada ou ponto de energia perto do equipamento não aparece para o cliente: quem responde é o Comercial, na revisão (ela vem marcada **Comercial responde** e aparece em "Para conferir" enquanto estiver em branco). Para essa pergunta não é preciso motivo, só uma observação opcional; se não houver energia, a proposta inclui o gerador. Fotos e desenhos: o cliente anexa pelo próprio link (fotos, PDF, desenho DWG/DXF, Word ou Excel, até 25 MB cada e 30 por questionário; as fotos são reduzidas automaticamente). Na revisão, os arquivos aparecem em "Fotos e desenhos" para baixar, e você também pode anexar o que recebeu por e-mail. Se o cliente mandar o PDF por e-mail, use **Preencher internamente**.

**Propostas**: na aba **Propostas**, escolha o cliente, marque os questionários revisados do mesmo local e clique em **Calcular proposta**. O sistema monta um item por serviço e equipamento, mais a mobilização, que já inclui a integração de segurança (cobrada uma vez só), calcula dias, custos e preço com os valores da **Precificação** e mostra a memória de cálculo de cada item. No alto, ao lado da Composição do preço, o quadro Dias da proposta traz em destaque os Dias em operação (a soma dos serviços), abertos por fase (Fase 1: inspeção; Fase 2: limpeza), e os dias de Mobilização e desmobilização e de Integração de segurança, que somados dão o Prazo total; item opcional aparece à parte, como opcional. Informe a distância da base (Itu/SP) até o local, que define a mobilização, e a margem: o mínimo é 25%, e abaixo disso a proposta vai precisar de aprovação da Gerência. Um item opcional com margem abaixo do mínimo também pede a aprovação, porque, se o cliente aceitar o opcional, ele entra no valor aceito. Em cada item você pode mudar dias, equipe e margem e incluir custos extras, sempre com justificativa, e marcar o item como opcional, em paralelo (segunda equipe), com ou sem robô, ou removê-lo. Também dá para editar item a item: em Custos, clique em Editar linhas e troque a quantidade ou o valor unitário de qualquer linha (a linha mostra o valor calculado ao lado); em Preço final (R$), digite o preço de venda do item e o sistema mostra a margem resultante (abaixo do mínimo, a proposta vai para a Gerência); em Título e Descrição no documento do cliente, troque o texto com que o item aparece na proposta enviada. Linhas editadas e preço digitado pedem justificativa; o texto não. Para um serviço que não está no questionário, use + Incluir item manual, no pé da tabela: informe título, dias, equipe e custos extras; ele é calculado como os outros itens e pode ser opcional ou excluído. Voltar ao calculado desfaz todos os ajustes do item. Em Margem em R$ você digita a margem do item em reais, como na linha MARGEM da planilha de cálculo: o preço passa a ser (custo + margem) dividido por (1 − impostos − comissão − negociação), e a tela mostra a margem resultante em %; o Preço final digitado vale mais que ela. Na limpeza de sedimentos, o prazo usa os dias arredondados para cima, mas o custo usa os dias sem arredondar (aparece ao lado dos dias, como “custo 42,58”), igual à planilha; se você mudar os dias do item, o custo usa os dias informados. No item de limpeza, informe também a Montagem de andaime (R$, em branco ou 0 se não houver). Como na planilha de cálculo: a visual e batimetria vem sem robô (marque Robô se for usar); sem energia no local, o gerador entra só na limpeza; o relatório é cobrado por serviço (inspeção e limpeza, cada um com o seu valor na Precificação); e, com uma mobilização por fase, rádios e banheiro químico entram uma vez em cada fase. Itens com dado em branco no questionário aparecem como "estimado". Se o questionário for revisado de novo ou a tabela de preços mudar, a proposta avisa e você escolhe se recalcula. Clique no nome do item (▸) para ver a memória de cálculo e os ajustes; a equipe se ajusta com os botões − e +. Questionários de locais diferentes não entram na mesma proposta. Clique em **Salvar** para gravar os ajustes. Para enviar ao cliente: se a margem total estiver no mínimo ou acima, clique em **Aprovar**; se estiver abaixo, clique em **Enviar para aprovação** e a Gerência recebe um aviso para aprovar ou devolver (com o motivo). Em aprovação ou aprovada, a proposta fica só para leitura; para mudar, use **Voltar para rascunho** (a aprovação é desfeita). Informe a validade (dias) e, se quiser, as condições do documento. O cartão **Proposta para o cliente** gera o documento no modelo das propostas da ASP, em **Baixar Word** e **Baixar PDF**: capa, carta de apresentação, introdução da técnica, equipamentos, escopo, premissas, check list, preços por item (e opcionais), fornecimentos, stand-by e termos, sem custo nem margem (antes da aprovação ele sai marcado como rascunho). Os textos vêm da biblioteca, escolhidos pelos serviços da proposta. Em **Dados do documento**, preencha o contato do cliente (Att., cargo, telefone e e-mail; **Copiar o contato do questionário** traz o que o cliente respondeu), pagamento, início, prazo, impostos, os valores de stand-by (em branco, vale a sugestão do sistema), observações dos preços e os seus telefones para a assinatura (assinam o diretor e quem gera a proposta); marque ou desmarque os textos que entram e clique em Salvar dados do documento. Enquanto houver alteração não salva, o cartão mostra o aviso com o botão Salvar dados do documento, e sair da página pede confirmação. O número da proposta (NN/MG/AA, sequência por ano) é dado na aprovação, e a revisão mantém o número (por exemplo, 84/MG/26 Rev1). A Gerência e a Administração editam os textos em **Biblioteca de textos da proposta**, no alto da lista de Propostas: cada texto tem a seção do documento, os serviços em que entra (ou só quando marcado à mão) e o conteúdo (parágrafos, listas, tabelas, fotos e check list ASP/Cliente); ali também ficam a sigla, o primeiro número de cada ano e os dados do diretor. A primeira edição copia os textos padrão do sistema, e **Restaurar textos padrão** volta a eles. Para usar fotos próprias, abra o cartão **Fotos** e clique em **Enviar fotos** (JPEG ou PNG; a foto é reduzida automaticamente), ou, dentro de um texto, use **+ Enviar foto nova**; **+ Foto da galeria** escolhe entre as enviadas e as que vêm com o sistema. Uma foto só pode ser apagada depois de tirada de todos os textos. Para ver como um texto fica no documento antes de salvar, use **Prévia (PDF)**, no texto aberto: o PDF mostra só aquele texto, com cabeçalho e rodapé da proposta e os marcadores trocados por um cliente de exemplo. O Comercial só consulta a biblioteca. A Gerência e a Administração também veem o cartão Cálculo interno, com dois arquivos para uso interno (não enviar ao cliente): Planilha (Excel, com fórmulas), em que os custos, o preço de cada item e os totais são fórmulas nas células, e dá para mudar impostos, comissão, negociação, quantidades, valores e margens para simular (as células em amarelo; a margem abaixo da mínima fica em vermelho); e Relatório (PDF), com a composição do preço, os custos de cada item, a memória de cálculo, os ajustes com justificativa e a tabela de preços usada. Para várias propostas de uma vez, use o cartão **Exportar cálculo**, na lista de Propostas (também só Gerência e Administração): escolha **Projeto** (as propostas da oportunidade ligada ao projeto no Fechar ganho, com as revisões), **Ano** ou **Mês** (pela data do envio; as não enviadas ficam de fora) e baixe a Planilha ou o Relatório. A planilha abre na folha Propostas, com uma linha por proposta (custo, impostos, comissão, negociação, margem, preço, prazo e valor aceito) e os totais, ligados por fórmula às folhas de cálculo de cada proposta (P01, P02…); o relatório começa com esse resumo e depois traz o cálculo de cada uma. Os valores são sem os opcionais, e até 40 propostas por arquivo. Depois de mandar o PDF ao cliente, clique em **Registrar envio ao cliente**, informe a data e escolha a oportunidade do Follow-up (ou crie uma): ela recebe uma nova versão da proposta com o valor, a validade e o PDF (o Word e o PDF enviados ficam guardados na proposta e são os que o download devolve a partir daí). O histórico mostra quem pediu, aprovou, devolveu e enviou. Devolvida ao Comercial (a Gerência devolveu, com o motivo) e Voltou para rascunho (quem pediu retirou o pedido, ou a aprovação foi desfeita) aparecem separados; só a devolução entra nas Tarefas do dia. Quando o cliente responder, clique em **Registrar resposta do cliente** e marque os serviços que ele aceitou (mobilização e integração entram com qualquer serviço aceito): todos os principais = aceita; parte deles = aceita em parte; nenhum = recusada, com o motivo. O valor aceito vira o valor da oportunidade no Follow-up e a versão enviada fica como aceita (ou recusada). O caminho inverso também vale: marcar a versão como aceita ou recusada no Follow-up (ou fechar a oportunidade como ganha ou perdida) registra a mesma resposta na proposta (aceita = todos os serviços principais), e Desfazer volta as duas para enviada. Cancelar uma proposta enviada marca a versão do Follow-up como recusada. O envio guarda primeiro o PDF e o Word na proposta; se a versão no Follow-up não puder ser registrada, a proposta fica enviada e a tela avisa para registrar a versão à mão. Se outra pessoa salvou a proposta depois que você abriu a tela, Salvar e as ações de aprovação e envio pedem para atualizar a tela antes, para ninguém aprovar ou enviar um valor que não viu. O preço não é recalculado. Para reprecificar (por exemplo, a limpeza da torre depois da batimetria, ou um pedido de mudança do cliente), clique em Nova revisão numa proposta enviada, respondida ou cancelada e informe o motivo: o sistema cria a Rev. 2 em rascunho, com os mesmos questionários, distância, margem e ajustes, ligada à mesma oportunidade, e a anterior fica como substituída (só para consulta, com link para a revisão). Na revisão, ajuste, recalcule, aprove e envie de novo; o PDF sai com “Rev. 2”. Se excluir a revisão ainda em rascunho, a anterior volta como estava. Se registrou errado, use **Desfazer a resposta**. Com a proposta aceita, crie o projeto em **Fechar ganho**, na oportunidade do Follow-up.

**Tabela de preços e stand-by do documento**: no cartão Proposta para o cliente, em Tabela de preços, escolha como os preços aparecem para o cliente. Mobilização e desmobilização em linhas separadas divide o preço da mobilização ao meio, em duas linhas (uma no início, outra no fim da tabela). Limpeza em R$/m³ de lodo mostra o preço por metro cúbico do volume de sedimentos considerado e fecha com o total consolidado para esse volume. Inspeção dentro do preço da limpeza soma a inspeção visual e a batimetria do mesmo equipamento ao preço da limpeza (a linha diz o que inclui). O total da proposta não muda: só a apresentação. Em Dados do documento, o Código do serviço (LC), por exemplo 7.10, cria a coluna LC na tabela de preços e o item Código do serviço nos termos. Quando há limpeza de sedimentos, o documento mostra antes da tabela a estimativa de sedimentos (altura, volume e o equivalente em caminhões de 6 m³), e o escopo mostra a altura de sedimento que entrou no cálculo. Com as opções de mobilização e desmobilização separadas e preço por m³, a tabela sai com as colunas Item, LC, Serviço, Unidade de Medida e Preço Unitário por unidade de medida, e a linha "Valor total do metro cúbico de lodo"; a inspeção embutida aparece em uma nota abaixo da tabela. O volume aparece em m³ inteiros (254,08 vira 254) e o preço por m³ é o total dividido por esse número. As premissas trazem a equipe de trabalho com o número de profissionais do cálculo; na limpeza de torre, entram os 2 sistemas de elevação e o poço para a água filtrada, e os fornecimentos listam 02 talhas (01 no tanque de água). Em "Check list das atividades" o Comercial ajusta o check list da proposta: marca quem é o responsável por cada tarefa (ASP, Cliente ou os dois), edita o texto, inclui e tira tarefas e grupos; "Voltar ao padrão" desfaz os ajustes. Em "Documentos da ASP (anexo)" envie o cartão CNPJ, o contrato social e os demais documentos da empresa (PDF, JPG ou PNG, até 20 MB e 30 páginas): eles ficam guardados para todas as propostas, e os marcados saem no fim do documento, na seção "Documentos ASP". Em "Desenho e imagens do cliente" aparecem as imagens anexadas ao questionário em "Fotos e desenhos" (JPG, PNG ou WebP; PDF, DWG e HEIC não entram): marque as que devem sair na proposta e, se quiser, escreva a legenda. Elas saem no Escopo, depois da tabela do equipamento, duas por linha. Para incluir o desenho do tanque, anexe-o primeiro no questionário. Em "Seções opcionais", o Cronograma e Histograma (etapas com a duração, mão de obra e o gráfico Histograma de Mão de Obra, com as pessoas em cada etapa), o Histórico e capacidade da ASP e o código do serviço nos Termos vêm desligados: marque só o que a proposta deve levar. A nota de medição e faturamento sai sempre, e o período (padrão 30 dias) pode ser alterado em "Medição e faturamento". O prazo de execução sugerido é a soma dos dias dos serviços, sem contar mobilização, desmobilização e integração. A assinatura fica sempre no pé da página da carta e as fotos dos equipamentos ficam ao lado das características. A seção Cronograma (etapas com a duração e a mão de obra, tiradas do cálculo) entra sozinha; desmarque Incluir a seção Cronograma para tirar. O documento também traz as Aplicações típicas da tecnologia e o Histórico e capacidade da ASP, textos que a Gerência edita na biblioteca. Quando a proposta tem inspeção e limpeza, o stand-by sai por fase (1ª fase e 2ª fase), cada uma com diária em operação e fora de operação; em branco, vale a sugestão do sistema (preço médio do dia de serviço da fase e 70% dele).

**Mobilização e fretes da proposta**: no cartão Mobilização e fretes desta proposta, informe o valor total (ida e volta, em R$) do Frete de caminhão (transporte dos equipamentos), do Caminhão munck, da Empilhadeira e do Frete aéreo (passagens da equipe). Os quatro são obrigatórios e mudam a cada proposta: use 0 quando não houver. Eles entram no custo da Mobilização, com impostos e margem. O padrão é uma mobilização para a proposta inteira. Em torre de resfriamento e tanque de água com inspeção (Fase 1: visual, batimetria, ultrassom) e limpeza (Fase 2), a opção Uma mobilização por fase já vem marcada (desmarque quando a equipe for à obra uma vez só; proposta em que a mobilização já tinha sido ajustada antes dessa regra continua com uma mobilização até você marcar): a proposta tem Fase 1: mobilização (com a integração de segurança) e Fase 2: mobilização, cada uma com a equipe, os dias de viagem e os fretes da própria fase, e o cartão mostra os quatro fretes de cada fase. Se a limpeza for opcional, a mobilização da Fase 2 também fica opcional e só entra se o cliente aceitar a limpeza. Na viagem aérea entram também o translado ida e volta e o veículo no destino. Enquanto algum frete estiver em branco, o campo aparece como obrigatório e os botões Aprovar, Enviar para aprovação e Registrar envio ao cliente ficam bloqueados; o rascunho pode ser salvo assim mesmo. Com a obra acima do limite de viagem aérea e o frete aéreo em branco, a proposta mostra uma estimativa pela tabela de preços até você preencher.

**Integração de segurança**: faz parte do item Mobilização (o item passa a se chamar Mobilização, desmobilização e integração). Os dias vêm do questionário (o maior prazo pedido); no item aberto, Dias de viagem e Dias de integração podem ser ajustados, com justificativa. Na integração, a equipe que viaja fica em campo: diárias, hotel, refeições, comunicação e veículo, que aparecem nos custos do item como Integração: …

**Cálculo de sedimentos**: nos itens de limpeza (tanque e torre), o preço sai do volume de sedimentos: área a limpar × altura média do sedimento. Os dias de bombeamento são o volume dividido pelo rendimento da bomba (vazão × horas por dia), com a margem de dias, mais os dias de montagem; os cage bags, o floculante e o polímero também saem desse volume. Ao abrir o item, o quadro Cálculo de sedimentos mostra o volume e os dias, e tem quatro campos: Área a limpar (m²), Altura do sedimento (cm), Vazão da bomba (m³/h) e Margem de dias (%). Em branco, valem as medidas do questionário e a vazão e a margem de dias da tabela de preços (aparecem como exemplo no campo). A margem de dias é a folga somada aos dias de bombeamento: aumente quando o serviço tiver mais risco de atraso; 0 tira a folga. Preencha quando tiver dado melhor, por exemplo a altura medida na batimetria ou só a área das células que a ASP vai limpar; a justificativa é obrigatória. O documento para o cliente informa, nos preços, o volume considerado em cada limpeza.

**Lista de propostas**: busque por título, cliente ou local e filtre pela situação, que aparece em selo colorido. No questionário revisado, Calcular proposta abre esta tela com o cliente já escolhido e os questionários revisados marcados.

### Fechar o ganho: projeto e datas da Operação

Em **✓ Ganha**, **Fechar ganho** abre um formulário só:

- **Projeto**: data do ganho, código sugerido e pedido de compra.
- **OS**: identificação, procedimento (já vem o do título), se haverá inspeção e o tanque. Se a oportunidade tem proposta aceita, já vem uma OS por equipamento e serviço aceito, com a identificação (TAG — serviço) e o tanque preenchidos pelo questionário: confira a capacidade (calculada pelas medidas) e escolha o material quando o questionário não diz. O procedimento escolhido numa OS vale para as outras do mesmo serviço, e o que mudar num tanque vale para as outras OSs do mesmo equipamento. Desmarque a OS que não for criar agora; Criar uma OS à mão volta ao formulário de uma OS só.
- **Datas da Operação**: data da inspeção, período da execução e a equipe. Com a proposta aceita, informe só o início da execução: as OSs são encadeadas pelos dias da proposta (depois da integração, uma após a outra; as em paralelo começam junto com a primeira), e cada OS pode ter as datas ajustadas. A data da inspeção e a equipe valem para todas.

Ao confirmar, o sistema cria o projeto ligado à oportunidade, as OSs e os agendamentos de cada uma, que entram direto na agenda da Operação (a equipe é avisada; equipamentos e checklist a Operação completa na OS), e marca a oportunidade como ganha. Se algum passo for recusado, os anteriores ficam feitos e **Tentar de novo** continua de onde parou.

- **Só marcar como ganha**: fecha sem criar nada; depois, **📁 Abrir projeto e agendar** na ficha faz o mesmo formulário.
- **📅 Nova OS e datas**: com o projeto já ligado, cria mais uma OS nele, já agendada.
- **🔗 Ligar a projeto existente**: para ganhas antigas cujo projeto já foi aberto; escolha o projeto do cliente. **Desligar** solta um vínculo errado sem apagar o projeto.

### Perda e renovação

- **✕ Perdida**: informe a data e o motivo (preço, prazo, concorrente, sem orçamento, licitação, desistência, sem retorno ou outro, com detalhe). Os motivos aparecem no Dashboard Comercial.
- **Renovação automática**: para o cliente recorrente, o sistema abre a oportunidade de renovação junto com o aviso de 30 dias (veja o capítulo 4).

## 6. Projetos

**Quem faz:** Comercial abre o projeto (pelo Fechar ganho do Follow-up ou direto aqui). Gerência e Administrador também podem.

Quando a venda é fechada no Follow-up, **Fechar ganho** já cria o projeto ligado à oportunidade, com a OS e as datas da Operação (capítulo 5). O caminho abaixo abre o projeto direto, sem passar pelo Follow-up.

Um projeto corresponde a um pedido de compra do cliente e reúne as OSs (tanques) atendidas nele. Quem abre projetos: Comercial, Gerência e Administrador.

### Abrir projeto (Projetos → + Novo projeto)

- Escolha o **cliente** na lista. Se ainda não existir, use **+ Cadastrar**.
- Responda **Usar dados do contato do cliente?**. Com **Sim**, escolha o contato e clique em **Usar como está**, **Atualizar contato** ou **+ Novo contato**. Com **Não**, digite responsável e endereço.
- Confira o **código do projeto** sugerido (ex.: 57/MG/26: número sequencial do ano / suas iniciais / ano). Pode editar, mas o código não pode se repetir.
- Informe o **pedido de compra** (obrigatório) e a **data de abertura**.
- Responda **Haverá inspeção?**. A resposta vem sugerida conforme o cliente (recorrente com projeto anterior → Não).
- Clique em **Abrir projeto**.

**Lista de projetos**: busque por código, pedido, cliente ou endereço; filtre por cliente e status; agrupe por cliente. Os status são: em andamento, **Em encerramento** (todas as OSs na fase 10, ainda não encerradas) e **Concluído** (todas as OSs encerradas — automático).

**Editar projeto**: na página do projeto, use **Editar**. As mesmas regras valem na edição. Mudar "Haverá inspeção?" no projeto só afeta as OSs criadas depois.

## 7. Ordens de Serviço (OS) e fases

**Quem faz:** Comercial cria a OS; daí em diante, cada fase tem a sua área (veja a Figura 1).

Cada tanque ou ponto atendido é uma OS, e ela avança por fases de 2 a 10; uma OS sem inspeção começa direto na fase 6.

### Criar uma OS (página do projeto → + Nova OS)

- **Identificação** do tanque (ex.: TQ-01). Não pode repetir no projeto: "TQ-01" e "tq 01" contam como iguais.
- **Procedimento** do Catálogo (obrigatório).
- **Dados do tanque**: formato, diâmetro ou comprimento e largura, altura, capacidade e material.
- **Haverá inspeção?**: vem preenchido pelo projeto e pode ser trocado em cada OS.

### A página da OS

- **Cabeçalho**: identificação, cliente, procedimento e tanque (clique no ✎ para editar), aviso do cliente, fase atual e a barra **Ações desta fase** com o botão principal (ex.: **Concluir e avançar**).
- **Seções**: Coletas, Agendamentos, Checklist, Fotos da execução, RDOs, Relatórios, Entregas, Arquivos e Histórico. Elas abrem e fecham sozinhas conforme a fase; use **Expandir tudo**, **Recolher tudo** ou **Restaurar padrão**.
- **Avisos de fase**: ao avançar, o sistema lista pendências (ex.: fotos incompletas, dias sem RDO). Avisos ⚠️ deixam seguir; erros ⛔ impedem.
- **Modo consulta**: quem não atua na fase atual vê a OS, mas sem os botões de ação.

**Trocar "Haverá inspeção?" depois**: Comercial, Gerência e Administrador podem trocar com o ✎. A troca pede confirmação, fica no histórico e pode mover a OS de fase (por exemplo, pular para a fase 6).

O fluxo completo das fases aparece no desenho abaixo.

Figura 1 — Fluxo das fases da OS

Com inspeção, a OS passa pelas fases 2 a 5 antes da execução; uma reprovação na fase 5 ou 9 devolve a OS à fase do relatório.

## 8. Agendamento (fases 2 e 6)

**Quem faz:** Comercial (também Gerência e Administrador). A Operação completa equipe, equipamentos e checklist.

O Comercial agenda a visita de inspeção na fase 2 e a execução na fase 6; a equipe agendada recebe notificação, e-mail e convite de calendário.

### Agendar (seção Agendamentos → + Agendar)

- **Data** (não pode ser no passado). Na execução, informe também o **Último dia da execução** quando durar vários dias.
- **Hora** (recomendada).
- **Equipe**: marque as pessoas. Só aparecem usuários ativos.
- **Equipamentos**: digite ou escolha do Catálogo. Se faltar algum equipamento do procedimento, o botão **Adicionar** aparece.
- **Checklist de segurança**: NR-33, NR-10, EPIs e PT. Você pode acrescentar itens.
- Salve.

**Data a definir**: se a data ainda não está combinada, marque **Data a definir** e, se quiser, **Lembrar em**. O agendamento aparece no Dashboard até alguém informar a data.

**Remarcar**: mudar a data (ou o último dia) substitui o agendamento anterior, que fica no histórico como "Remarcado de … para …". A equipe recebe aviso da remarcação.

**Avisos que podem aparecer** (não bloqueiam):

- pessoa ou equipamento já agendado em **outro local** no mesmo dia;
- sábado, domingo ou feriado nacional no período;
- equipe sem Coordenador ou Engenheiro;
- execução com relatório de inspeção ainda não aprovado.

Duas pessoas ou equipamentos no **mesmo local** (vários tanques do mesmo cliente) não geram aviso.

## 9. Coleta de dados da inspeção (fase 3)

**Quem faz:** Operações registra a medição; Gerência (ou função com permissão) aprova.

Na fase 3 a equipe registra a medição de sedimento do tanque; uma medição aprovada alimenta o relatório. Registram: Operações e as funções com a permissão (Técnico, Auxiliar e outras liberadas).

### Formas de registrar (seção Coletas)

- **Botão** — **Quando usar**
- **Nova medição** — Abre o Medidor já com as dimensões do tanque; preencha a grade de leituras
- **Digitar batimetria** — Lançar régua e sonar por vetor e ponto, como na planilha de campo
- **Importar batimetria** — Carregar a planilha CSV/XLSX preenchida em campo
- **Modelo vazio** — Baixar a planilha em branco para levar a campo
- **Anexar PDF** — Guardar um documento (ex.: laudo) com descrição obrigatória

**Ao salvar**, informe a **data da coleta** (vem da visita agendada) e o **responsável** (usuário cadastrado, com a equipe agendada no topo). Use **Salvar relatório (PDF)** para gerar o PDF da medição — ele atualiza a mesma coleta, sem duplicar.

**O sistema bloqueia** leituras negativas ou inválidas (indica a célula), medição idêntica já salva e PDF repetido ou acima de 20 MB. **Avisa** quando uma leitura passa da altura do tanque ou quando as medidas diferem mais de 5% do cadastro (oferece **Atualizar cadastro do tanque**).

**Aprovar a medição**: Gerência, Administrador e funções com a permissão (ex.: Coordenador) clicam em **Aprovar medição**. Só uma fica aprovada por OS. Editar uma medição aprovada retira a aprovação, e é preciso aprovar de novo.

## 10. Relatórios (fases 4 e 8)

**Quem faz:** Operações.

O relatório é gerado no próprio sistema a partir do modelo do procedimento: relatório de inspeção na fase 4 e de execução na fase 8.

### Gerar (seção Relatórios → Gerar relatório)

O modal **Gerar Relatório Técnico** mostra as seções **na mesma ordem e com os mesmos títulos do modelo** do procedimento (no POP 001: 1 a 14). Cada campo fica dentro da seção em que sai no documento.

- Confira a **medição utilizada** (vem a aprovada).
- Cliente, TAG, procedimento e endereço vêm do cadastro e não podem ser editados aqui — para mudar, corrija o cadastro.
- Preencha datas, textos dos tópicos, equipe (já marcada pelo agendamento) e as pessoas que preparam, checam e aprovam.
- Adicione as **fotos**: cada foto precisa de legenda, e a mesma foto não entra duas vezes. Até 10 MB; WebP e HEIC são convertidos. Nas seções com **vagas** do modelo (ex.: 7.1 Fotos do tanque), a lista mostra a legenda de cada vaga; toque na miniatura para ampliar a foto.
- Clique em **Salvar rascunho** ou **Gerar**.

### Índice do relatório (no topo do modal; acompanha a rolagem)

- Mostra quantos tópicos estão prontos (ex.: **10 de 12 tópicos prontos**) e o estado de cada um: **✓** pronto, **⚠️** aviso para conferir, **⛔** erro que impede gerar e **○** vazio (fica fora do relatório). Toque num tópico para ir direto a ele.
- **Próxima pendência ↓** leva ao próximo tópico com algo a resolver.
- **Recolher os prontos** fecha os tópicos já prontos, e cada tópico abre e fecha no **▾ / ▸**. Recolher só esconde: nada do que foi preenchido se perde. Ao reabrir um rascunho, os tópicos prontos já começam recolhidos.

**Só os campos que o modelo usa**: o formulário lê o modelo do procedimento e esconde os campos que não iriam para o documento. Nos modelos de 2026 não aparecem **Título do relatório**, **Comprimento**, **Largura** e **Equipamento (tipo/uso)**; no POP 001 também **Histórico** e **Horários da operação**. Se um modelo voltar a ter o campo, ele reaparece sozinho.

**Conclusão e Recomendações — ✍ Sugerir texto**: monta frases com os dados do relatório e as acrescenta no fim do texto, sem repetir o que já está escrito.

- **Inspeção**: data e procedimento, sedimento da batimetria (volume, camada e % da capacidade) e os pontos registrados na inspeção visual interna; nas Recomendações, a limpeza do tanque quando há sedimento e o tratamento dos pontos encontrados.
- **Execução**: data e volume de sedimento removido, os parâmetros do laudo fora do limite e o cloro e o pH de após a limpeza; nas Recomendações, desinfecção, nova análise, ajuste da cloração ou do pH, conforme o caso.
- Só afirma o que os dados sustentam ("atenderam aos limites" só com o laudo de após completo e conforme). Revise o texto antes de gerar.

### Tópicos que saem do documento

- Desmarcar a caixa do tópico tira a seção do documento; as seguintes são renumeradas.
- **Tópico não preenchido** (sem texto, sem foto e sem dado seu) também sai sozinho, inclusive o título. O tópico mostra **"não preenchido: fica fora do relatório"**. Vale para Preparação, Antes, Durante e Após a limpeza, Anexos (que sai sempre que houver PDF de laudo anexado) e Inspeção visual interna. Tópicos de texto padrão (Método, Análise Físico Química e Laboratorial, Recomendações) sempre saem.
- **Subtópico sem nenhuma foto** (ex.: "Higienização do robô" ou "Coleta para envio de análise") sai com o título, e os seguintes são renumerados.
- **Batimetria**: OS sem medição começa com a seção desmarcada ("sem medição nesta OS"). Marque para incluir.

**Acabamento automático do documento**: margens ABNT, texto corrido em Arial 12 com entrelinha 1,5 (inclusive os textos fixos do modelo), foto sempre na mesma página da legenda, fotos com no máximo 11 cm de altura e título nunca sozinho no pé da página. As figuras são numeradas na ordem em que aparecem.

**Rascunho**: existe um por OS e tipo, e as fotos ficam salvas nele. Ao reabrir, o quadro **O que mudou desde o rascunho** mostra os dados atualizados do cadastro e da medição.

**Revisão e código do relatório**: calculados automaticamente (Rev = número de reprovações). Só Administrador, Gerência e funções com a permissão editam à mão.

**Enviar para aprovação**: manda a versão à Gerência. Enviar uma nova versão enquanto outra aguarda **substitui** a anterior. Também dá para **Enviar** um arquivo editado fora do sistema (PDF ou DOCX real, até 30 MB).

**Relatório de execução (fase 8)**, além do acima:

- **⬇ Puxar das RDOs** (no topo do modal): preenche, só quando você clica, a **equipe** (os nomes das RDOs da OS, marcados entre os usuários cadastrados; quem não tem cadastro aparece no aviso), a **data de execução** (1ª RDO), a **data e os horários da operação** (chegada, início e conclusão da limpeza e saída — quando o modelo os tem) e as **Observações**, em texto corrido dia a dia ("No dia 23/09/2026, às 08:10h, equipe ASP chega ao site…"). Revise antes de gerar.
- **pH e cloro** antes e depois vêm da coleta de fotos; editar à mão mostra aviso de divergência. O botão **Valores de pH e cloro** fica nas seções **Antes da limpeza** e **Após a limpeza** (nos modelos antigos, em **Coleta das amostras**).
- **PDFs dos laudos do laboratório** (dois: **antes** e **após** a limpeza): anexe cada um no seu campo. **Ao anexar, os valores já entram na tabela** — nº do relatório de ensaio, resultado, incerteza, LQ, LD e limite dos 5 parâmetros — e as células lidas ficam **em azul** até você editar. PDF original do laboratório é lido pelo texto; PDF que é **imagem** (escaneado ou "Imprimir em PDF") é lido por **reconhecimento de texto (OCR)** no próprio sistema, sem IA — confira cada célula com o laudo. O mesmo arquivo não pode ser os dois laudos. Os dois são **obrigatórios para enviar à aprovação** (o rascunho pode ser salvo sem eles) e aparecem citados em **Anexos**.
- **Avisos da leitura**: o laboratório declarou **NÃO ATENDE**; pH ou cloro do laudo diferente do formulário; laudos possivelmente trocados (datas de coleta); linha que não deu para ler com segurança (fica em branco para digitar); "OCR com leitura duvidosa em: …".
- **Amostras e laudo** (botão na seção **Análise**): para conferir ou digitar à mão. Valores aceitos: números (as casas saem como no laudo: "2,60"), "<2,50" (abaixo do limite de quantificação), "<LQ", "ND", "Ausente", "Presente" e **"-"** — na coluna Valor é não analisado; em Incerteza, LQ e LD é não informado. Os limites vêm da Portaria GM/MS 888/2021 (heterotróficas: 500 UFC/mL, valor de referência). O documento traz **uma tabela única** com Antes, Após e Limite; Incerteza, LQ e LD servem à conferência (um "<LQ" sai com o valor do LQ).
- **No documento, a seção Análise traz**: a tabela **Valores medidos em campo** (pH e cloro antes e após a limpeza, com a referência da Portaria 888: pH 6,0 a 9,0; cloro 0,2 a 5); a tabela **Amostras enviadas ao laboratório** (nº do relatório de ensaio, data e ponto de coleta — lidos do laudo e editáveis no modal **Amostras e laudo**); a tabela de resultados; e, no subtópico **Laudos do laboratório**, as **páginas dos PDFs (prints)** como figuras de página inteira ("Laudo do laboratório — amostra antes da limpeza (Relatório de Ensaio …), página 1 de 2"). Para não incluir os prints, desmarque **Incluir as páginas dos laudos (prints) no relatório**, junto dos PDFs.
- **Avisos do laudo**: valor acima do limite ou P/A Presente; pH fora de **6,0 a 9,0**; cloro abaixo de 0,2 ou acima de 5; "<20" com limite 15 (não dá para afirmar que atende); limites diferentes entre os laudos; parâmetro fora do limite que nenhuma das conclusões cita como fora.
- **Conclusão das Análises Laboratoriais** (seção Análise): **preenchida automaticamente** a cada laudo anexado ("✍ Preenchida automaticamente… revise"), com frases prontas pelo cloro, pH e laudos — sempre dizendo de qual amostra fala e só afirmando conformidade com dado completo. Se você já escreveu no campo, o seu texto é mantido e aparece "há uma sugestão nova"; **Sugerir texto** refaz quando quiser. Vazio, o título não sai no documento.
- **Fotos da coleta**: entram sozinhas nas vagas do modelo, contando a história da operação — **Preparação** (higienização e robô) › **Antes da limpeza** (coleta de água, envio para análise, fundo do tanque) › **Durante a limpeza** › **Após a limpeza** (fundo limpo, coleta de água, envio para análise).
- **Fotos da coleta dentro de cada tópico**: cada tópico mostra, no bloco **Fotos da coleta de execução**, as fotos que entram nele — nas vagas do modelo, no fim da seção ou num subtópico (ex.: "Higienização do robô") —, com miniatura (toque para ampliar), escolha da vaga ou **Fora das vagas** (com legenda) e **Remover**. No topo do modal fica só um aviso curto: as pendências da coleta, as fotos que não entraram (ex.: repetidas) e as que caíram em tópico desmarcado.
- **Limpeza sem modelo próprio no Catálogo**: a **Análise Físico Química e Laboratorial** vira um tópico próprio, **antes da Conclusão**, com o texto padrão do POP 001 (já preenchido e editável), as tabelas **Valores medidos em campo**, **Amostras enviadas ao laboratório** e **Resultados das análises laboratoriais**, a **Conclusão das Análises Laboratoriais** e as páginas dos laudos (prints). Para usar o modelo completo do POP 001, anexe o .docx no Catálogo (seção 14).

## 11. Aprovação e versão assinada (fases 5 e 9)

**Quem faz:** Gerência (e Administrador).

A Gerência aprova ou reprova a versão do relatório que está em aprovação; depois de aprovada, Comercial ou Gerência enviam a versão assinada em PDF.

**Aprovar**: abra a OS, baixe e leia a versão em aprovação e clique em **Aprovar relatório**. Antes de confirmar, o sistema pode avisar (sem bloquear):

- você preparou ou enviou esse relatório;
- você ainda não baixou essa versão;
- algo na OS mudou depois do envio (lista o quê);
- falta medição aprovada, laudo, RDO de algum dia ou fotos (na execução);
- resultado não conforme após a limpeza (cloro abaixo de 0,2 ou laudo fora do limite).

**Reprovar**: clique em **Reprovar (Ajustar)**, escolha a **categoria** (Dados incorretos, Fotos, Texto/redação, Medição, Formatação, Laudo/Laboratório ou Outro) e descreva o motivo com ao menos 15 caracteres. A OS volta uma fase e a equipe vê o motivo no topo da OS.

**Versão assinada**: com o relatório aprovado, Comercial, Gerência ou Administrador usam **Enviar versão assinada** (PDF real, até 30 MB). O relatório passa a "assinado" e ganha os botões **Baixar assinado** e **Baixar original**. Só Gerência e Administrador podem trocar a versão assinada. Quando a versão assinada do relatório de execução entra, o Comercial recebe um aviso no sino e no celular: o responsável pela oportunidade que gerou o projeto ou, sem ele, todo o Comercial (quem enviou a versão assinada não é avisado). Na OS, o relatório assinado ganha duas marcações, **Enviado ao cliente** e **Enviado para impressão**, que guardam quem marcou e quando (Comercial, Gerência ou Administrador; valem também com a OS encerrada). Com as duas marcadas, o aviso sai das pendências. Se a versão assinada for trocada, as marcações recomeçam e o aviso é enviado de novo.

Se duas pessoas aprovarem ao mesmo tempo, só a primeira vale; a segunda vê "Já aprovado por … em …".

## 12. Execução em campo (fase 7)

**Quem faz:** Operações: a equipe agendada registra fotos, RDO e checklist.

Durante a execução, a equipe registra pelo celular três coisas: a coleta de fotos, um RDO por dia e o checklist de equipamentos. Técnicos e Auxiliares podem registrar; aprovar, excluir e avançar fase continuam com Operações, Gerência e Administrador.

### Coleta de fotos da execução

- Seções: Tanque (geral, ponto de abastecimento, saída da bomba), Robô no local, Higienização do robô (procedimento e robô higienizado), Coleta de água ANTES e DEPOIS da limpeza e Limpeza (antes, durante e depois).
- Toque em **📷 Foto** para usar a câmera ou **Galeria** para escolher. As fotos são comprimidas antes do envio.
- **Ver uma foto enviada**: toque na miniatura. A foto abre ampliada por cima da tela; feche com ✕, tocando fora dela ou com o **voltar** do celular — você continua na mesma OS. Em itens com várias fotos, use as setas ‹ › ou deslize o dedo.
- **Cópia no aparelho**: com a opção **Salvar cópia das fotos da câmera neste aparelho** (no topo da coleta, ligada por padrão), a foto original tirada pelo 📷 Foto também fica no celular. No Android ela vai sozinha para **Downloads** (aparece na galeria); no iPhone, toque em **💾 Salvar no aparelho** na vaga e escolha **Salvar Imagem**. Fotos da Galeria não são copiadas de novo.
- Nas coletas de água, preencha **pH** (0 a 14) e **cloro** (na unidade do procedimento, mg/L ou PPM). A seção fica em três grupos: **Local e ponto de coleta**, **pH e cloro** (com a foto do procedimento de pH e cloro) e **Envio para análise** (fotos do procedimento de coleta para envio e da coleta da amostra para o laboratório).
- As coletas de água e a higienização do robô só contam quando a caixa **Necessário (água potável)** está marcada. Na limpeza, marque **Limpeza confirmada** e envie no mínimo 3 fotos por etapa.
- O sistema bloqueia a mesma foto em dois itens e avisa quando a foto foi tirada fora do período da execução.

### RDO — Registro Diário de Operação (um por dia, por projeto)

- Na seção RDOs, clique em **+ Novo RDO** e confira a data.
- Cabeçalho, equipe e equipamentos já vêm preenchidos; ajuste se preciso.
- Marque as **condições do tempo** dos períodos trabalhados.
- Lance as **atividades** com horário. Use as **frases rápidas** (chegada ao site, liberação da PT, coleta de amostra, almoço, saída).
- Nas coletas de amostra, informe cloro e pH: a frase "dentro/abaixo do mínimo da CVS 6" é escrita automaticamente.
- Escolha os assinantes (ASP e cliente) e clique em **Salvar e gerar** para baixar o .docx.

O RDO bloqueia pessoa repetida, atividade repetida, ordem impossível (saída antes da chegada) e data futura. Os demais pontos são avisos, com botões como **Remover horário do texto** e **Usar valor da coleta**.

**Checklist de equipamentos**: marque cada item conferido. Refazer a lista mantém as marcações dos itens que continuam.

**Avisos de pendências de campo**: em cada dia de execução, às **11h** e **16h** (e às **17h30** no último dia), quem está na equipe agendada recebe no sino e no celular o que ainda falta: fotos da coleta e o RDO de hoje. Os avisos param quando nada falta ou quando a OS sai da fase 7.

- Toque na notificação para abrir o widget **Pendências de campo — hoje**, no topo do Dashboard.
- No widget, **📷 Enviar fotos que faltam** mostra só as vagas pendentes, com Foto e Galeria ali mesmo; **📝 Preparar RDO de hoje** abre a OS na seção de RDOs.
- **Não avisar mais hoje** (na notificação, no Android, ou no widget) desliga os avisos só até o fim do dia.

## 13. Encerramento e entregas (fase 10)

**Quem faz:** Comercial entrega e encerra (também Gerência e Administrador); só Gerência e Administrador reabrem.

Na fase 10, registre a entrega dos documentos ao cliente e encerre a OS; quando todas as OSs de um projeto são encerradas, o projeto fica Concluído sozinho.

### Registrar entrega ao cliente (seção Entregas)

- Clique em **Registrar entrega**.
- Informe a data, o **contato** do cliente que recebeu, o **meio** (e-mail, impresso, pendrive ou outro) e marque os **arquivos entregues** (relatório assinado, laudo, RDOs, anexos).
- Salve. O envio em si acontece fora do sistema; aqui fica o registro.

### Encerrar OS (Comercial, Gerência ou Administrador)

- Na barra de ações, veja a lista de **pendências**: relatórios sem versão assinada, laudo, RDOs desatualizados, dias sem RDO, fotos incompletas e rascunhos esquecidos. Cada pendência tem um link para corrigir.
- Sem pendências, informe a data e clique em **Encerrar OS**.

**Encerrar manualmente**: em casos excepcionais, Gerência ou Administrador podem encerrar ignorando as pendências, com justificativa obrigatória. Fica registrado quem encerrou e o que foi ignorado.

**OS encerrada**: fica somente leitura, com a faixa "OS encerrada em … por …". Downloads e registro de entregas continuam permitidos.

**Reabrir**: Gerência ou Administrador, com motivo. A OS volta a aceitar edições e o projeto deixa de ser Concluído.

## 14. Catálogo

**Quem faz:** Operações, Gerência e Administrador editam; todos consultam.

O Catálogo guarda os procedimentos e os equipamentos usados em todo o sistema; quem edita: Administrador, Operações e Gerência.

### Procedimentos

- **Código** e **nome** únicos ("PO 011" e "PO011" contam como o mesmo código).
- **Métodos** e **equipamentos** do procedimento, sugeridos no agendamento e no checklist.
- **Tópicos do relatório**: o editor mostra o número que cada tópico terá no documento. Todo tópico precisa de título.
- **Modelo .docx** do relatório (arquivo Word real, até 20 MB). **⬇ Baixar modelo** (no procedimento e na lista) baixa o modelo em uso para conferir ou ajustar no Word.
- **Modelos 2026**: POP 001 (limpeza robotizada, em **linha do tempo**: Preparação › Antes › Durante › Após a limpeza) e P011 (inspeção visual), montados a partir dos relatórios atuais. Para trocar o modelo de um procedimento: **Voltar ao padrão**, enviar o novo .docx e **importar do modelo** para reimportar os tópicos — senão a lista antiga pode esconder seções.
- **Anexar o modelo próprio** (ex.: POP 001): em **Editar procedimento → Modelo do relatório (.docx)**, envie o arquivo; quando aparecer **Modelo próprio: …**, clique em **⬇ Importar do modelo**, confira os tópicos marcados (ex.: **Análise Físico Química e Laboratorial**) e **Salve**. O tópico marcado aqui já vem marcado em todo relatório novo do procedimento.
- **Limpeza robotizada**: ativa o bloco de laudo e o PDF do laudo no relatório de execução.
- **Água potável**: deixa marcadas as coletas de água antes e depois na coleta de fotos.
- **Cloro**: unidade (mg/L ou PPM) e limite de aviso (padrão 5).

**Equipamentos**: nome único, especificações (rótulo e valor) e fotos (imagens até 10 MB). Remover uma foto só apaga o arquivo depois de salvar.

**Renomear item em uso**: o sistema mostra quantas OSs, checklists e rascunhos usam o item e atualiza todos ao confirmar. Relatórios já enviados, aprovados ou assinados não mudam.

**Desativar em vez de excluir**: um item em uso pode ser **desativado** — some das novas escolhas, mas continua válido nas OSs antigas. Excluir de vez só é permitido quando nada usa o item.

Use as setas ↑↓ para ordenar a lista.

## 15. Administração (somente Administrador)

**Quem faz:** Administrador.

A tela Administração de usuários tem três abas: Usuários, Funções e Permissões por função.

### Usuários

- **Criar**: informe e-mail, nome completo (nome e sobrenome), perfil e função. O sistema envia o convite **Criar minha senha** (vale 24 h).
- Se o e-mail não puder ser enviado, use **Copiar link** e mande por outro meio, ou **Reenviar convite** depois.
- **Enviar link de redefinição por e-mail**: para quem esqueceu a senha (vale 1 h).
- **Lista de usuários**: em ordem de nome, 10 por vez (Ver mais). Cada linha mostra nome, e-mail e os selos de situação (Ativo, Convite pendente, Convite expirado, Nunca entrou ou Inativo), Área e Função; clique em Editar para abrir os campos e botões. Busque por nome ou e-mail (sem precisar de acento) e filtre por Situação, Função ou Área. O usuário recém-criado aparece no topo, já aberto.
- **Desativar**: o sistema mostra os agendamentos futuros da pessoa e a retira dessas equipes. Se algum ficar sem equipe, Comercial e Gerência são avisados.
- **Mudar a Área e excluir**: trocar a Área / Acesso de alguém abre uma confirmação (com aviso quando é para ou de Administrador). Excluir abre uma janela que lembra que a exclusão não tem volta e só vale para quem não tem histórico; ali mesmo há Desativar em vez disso, que bloqueia o acesso e mantém o histórico.

Proteções: e-mail não se repete; você não pode rebaixar, desativar ou excluir a si mesmo; o último administrador ativo não pode ser removido.

**Alterações não salvas**: se houver um nome em edição, um usuário ou uma função digitados e não criados, um renomear de função ou permissões marcadas sem salvar, o sistema pergunta antes de trocar de aba ou fechar a janela.

**Funções**: crie, renomeie (os usuários são atualizados), reordene, desative ou reative funções. Cada uma tem o **nome no RDO** (ex.: "Técnico de operações"). Uma função em uso não pode ser excluída, só desativada.

**Permissões por função**: uma matriz de caixas. Marque e clique em Salvar. Abaixo de cada permissão aparece quem já a tem pela Área / Acesso; a última coluna, Conta como liderança, é só um marcador. No celular, cada função vira um cartão. Se outro administrador alterou uma função ao mesmo tempo, Atualizar descarta só as marcações dela; as demais continuam para salvar de novo.

- **Permissão** — **Libera**
- Aprovar medição — Botão Aprovar medição nas coletas
- Excluir projetos/OS — Excluir e restaurar projetos, OSs, clientes, contatos e itens da Lixeira
- Editar revisão do relatório — Alterar revisão e código do relatório
- Liderança da equipe — Conta como liderança no aviso da execução
- Registrar medições / batimetria — Criar e editar coletas
- Registrar coleta de fotos — Enviar fotos e preencher pH e cloro
- Preparar RDO — Criar e editar RDOs e gerar o .docx
- Ver a precificação — Abrir Precificação no menu e consultar a tabela de preços e o histórico (Administrador, Gerência e Comercial já têm)
- Alterar a precificação — Alterar e confirmar os valores da tabela de preços; inclui ver (Administrador, Gerência e Comercial já têm)

Administrador e Gerência (e Operações, nas três últimas) já têm esses direitos pelo perfil.

**Robô ASP — Avaliações**: o acompanhamento do assistente fica no link **Avaliações**, no rodapé do chat do robô (veja a seção 17).

## 16. Dashboards, Arquivos e Lixeira

**Quem faz:** cada área vê o seu Dashboard: Operações (Operações, Gerência e Administrador), Gerência (Gerência e Administrador) e Comercial (Comercial e Administrador).

**Quem vê cada Dashboard**: Administração vê os três (Operações, Gerência e Comercial); Gerência vê o de Gerência e o de Operações; Operações vê o de Operações; Comercial vê só o Comercial. Quem vê mais de um troca pelas abas no topo da página.

**Dashboard de Operações**: a visão geral da operação, com filtros de período, cliente, procedimento e pessoa. Os filtros ficam no endereço da página, então dá para compartilhar o link. Cada indicador tem um botão (i) com a definição exata e indica se mostra "Agora" ou "No período".

- **Indicadores**: OSs em andamento e paradas há mais de 15 dias, OSs encerradas, lead time, projetos concluídos, taxa de reprovação, relatórios aguardando aprovação ou assinatura e pendências de encerramento.
- **Funil das fases**: clique numa fase para listar as OSs dela.
- **Agenda**: próximos agendamentos, ocupação de pessoas e equipamentos, "data a definir" vencidos e conflitos.
- **Qualidade de campo**: RDOs faltando, fotos incompletas, medições sem aprovação e laudos fora do limite.
- **Próximos serviços recorrentes**: clientes perto do vencimento, com **+ Novo projeto**.
- Cada gráfico tem **Ver tabela**.
- **Pendências de campo — hoje**: no topo, para quem está na equipe de uma execução hoje, as fotos e o RDO que faltam em cada OS (veja a seção 12).

**Dashboard de Gerência**: resultado da operação, com filtros de período, cliente e procedimento. Mostra serviços concluídos (comparados ao período anterior e, mês a mês, ao mesmo mês do ano anterior), prazo total da OS até a entrega do relatório, carteira em aberto, retrabalho de relatórios e seus motivos, água conforme após a limpeza, dias em campo por OS, ocupação média da equipe e dos equipamentos, pendências de campo e calibrações vencidas ou a vencer. No grupo **Propostas**: as propostas calculadas **aguardando aprovação** da Gerência (com a margem, se está abaixo do mínimo e há quantos dias esperam; mais de 2 dias fica em alerta), a **margem média das propostas enviadas** no período (e quantas saíram abaixo do mínimo, com a lista da menor margem para a maior) e o **aceite das propostas**: aceitas ÷ (aceitas + recusadas) pela data da resposta, com o valor aceito e o valor enviado. Nesses quadros vale o filtro de cliente; o de procedimento, não.

**Dashboard Comercial**: clientes e vendas, com filtros de período, cliente e procedimento (no Follow-up, vale o procedimento do título da oportunidade). Mostra renovações vencidas ou a vencer em 30, 60 e 90 dias, clientes sem serviço há mais de 12 meses, prazo de entrega ao cliente, OSs em andamento por cliente, o funil do Follow-up (processos por etapa, conversão, tempo por etapa e processos parados há mais de 30 dias), projetos novos de clientes novos e recorrentes e a taxa de recompra. Do Follow-up, mostra também os follow-ups atrasados (próximas ações vencidas, para hoje e oportunidades sem próxima ação, com o resumo por responsável), o pipeline em aberto (em R$, com o previsto para fechar em 30 dias), a **Previsão de vendas ponderada** (valor × probabilidade da temperatura, por temperatura e pelo mês da previsão de fechamento, e a lista **Clientes da previsão**: uma tabela com uma linha por oportunidade, do maior valor ponderado para o menor, com cliente, valor (ponderado e total), procedimento (do Catálogo ou Outros), temperatura e a última observação da temperatura com a data), a taxa de ganho das fechadas no período (com valor ganho, ticket médio e ciclo de venda), os motivos de perda, a origem das oportunidades, as **Propostas para agir** (aceitas ainda sem Fechar ganho, vencidas e que vencem em até 7 dias, com o total aguardando resposta) e o histórico **Projetos vindos do Follow-up**: cada oportunidade ganha com o projeto aberto a partir dela e a situação desse projeto. No grupo **Questionários e propostas**: os **Questionários para agir** (respondidos para revisar e os que estão com o cliente; sem resposta há mais de 7 dias, “cobrar”), com a taxa e o tempo de resposta; as **Propostas calculadas para agir** (aprovadas para enviar e enviadas aguardando resposta; sem resposta há mais de 15 dias fica em alerta), com o enviado e o aceito no período; e os **Clientes em pré-cadastro**, em destaque os que já têm proposta aceita, porque o Fechar ganho só abre o projeto com o cadastro completo. Nesses quadros vale o filtro de cliente; o de procedimento, não.

**Tarefas do dia** (relatório diário do Comercial): no topo do Dashboard Comercial, a lista do que fazer hoje, em sete grupos. Propostas a vencer: a versão mais nova enviada no Follow-up, ou a proposta calculada enviada, que vence em até 7 dias ou venceu há até 15. Entrar em contato: oportunidades e clientes com a frequência de contato vencida. Relatórios de execução a enviar: versão assinada (dos últimos 60 dias) sem Enviado ao cliente ou Enviado para impressão. Próximas ações do Follow-up: para hoje, atrasadas e oportunidades abertas sem próxima ação. Questionários: respondidos para revisar e enviados sem resposta há mais de 7 dias. Propostas paradas: aprovadas e ainda não enviadas, e devolvidas pela Gerência (com o motivo). OS esperando o Comercial: agendamento da inspeção ou da execução sem data ou com data a definir, e OS no Encerramento. Cada tarefa tem o selo atrasada ou hoje e leva à tela onde se resolve. Em Entrar em contato, Registrar contato grava ali mesmo uma atividade na oportunidade (tipo e o que foi conversado) ou o contato de hoje com o cliente. O Comercial vê as suas tarefas (as da oportunidade de que é responsável) e as sem responsável; a Administração vê as de todos, com o responsável de cada uma, e pode escolher uma pessoa. Baixar PDF gera o relatório do dia em PDF. Às 8h, de segunda a sexta, quem tem tarefas recebe um aviso no sino e no celular com o resumo, que abre a lista.

**Personalizar o Dashboard**: cada pessoa monta o seu, e a escolha fica salva na conta (vale em qualquer aparelho). De início aparecem só 4 KPIs. Em **⚙ Personalizar**, acima dos KPIs, marque os KPIs e os quadros que quer ver; **📌** fixa no topo (o KPI fixado vem primeiro; o quadro fixado sobe para a área **Fixados**). A seta ▾ ao lado de **Indicadores** e no título de cada quadro minimiza (▸ expande). **Voltar ao padrão** desfaz tudo.

**Arquivos**: reúne os documentos de todos os projetos (medições, relatórios, versões assinadas, laudos, RDOs). Filtre por tipo e baixe um ZIP organizado em pastas por cliente, projeto e OS.

**Lixeira**: projetos, OSs, clientes, medições e relatórios excluídos ficam aqui por **30 dias** e podem ser restaurados. Depois disso são apagados de vez. Restaurar um item que duplicaria outro ativo é bloqueado.

## 17. Robô ASP (assistente)

**Quem faz:** Todos.

O Robô ASP responde dúvidas de uso da plataforma e consulta os dados do sistema: clientes, projetos, OS, agenda, coletas e relatórios. Ele **só consulta** — não altera nada — e só vê o que você tem permissão de ver.

### Abrir e fechar

- Toque no robô, no canto inferior direito, para abrir o chat. Feche no **×** do painel ou com **Esc**.
- Para esconder o robô, toque no **×** pequeno dele: o atalho passa para a cabeça do robô na barra superior. Para trazê-lo de volta, marque **Robô flutuante na tela** no rodapé do chat.
- **🎤 Ditar**: toque no microfone e fale a pergunta (Chrome, Edge, Android e iPhone). O texto aparece no campo para você conferir antes de enviar.
- A conversa fica só nesta aba do navegador; **Nova conversa** começa do zero.

### O que perguntar

- **Assunto** — **Exemplos**
- Uso da plataforma — "Como gero o relatório de execução?" · "Esqueci minha senha, o que faço?"
- Dados do sistema — "Projetos da Rhodia" · "Em que fase está a OS TQ-01?" · "O que está agendado para esta semana?"
- Suas pendências — "Quais são as minhas pendências?" — OS paradas nas fases do seu perfil, fotos e RDO de hoje e a sua agenda dos próximos 7 dias
- Resumos (números do Dashboard) — "Quantas OS há em cada fase?" · "Quais OS estão paradas há mais de 15 dias?" · "Quais clientes recorrentes estão com serviço vencendo?"
- A página aberta — Numa OS, projeto ou cliente: "O que falta aqui?" · "Qual a situação desta OS?"

### Como ele responde

- Toda resposta sobre dados é **conferida com o banco**: os projetos, OS e clientes citados vêm com link e precisam existir. Se não encontrar, ele responde "Não encontrei isso no banco (ou você não tem acesso)".
- Enquanto trabalha, mostra o que está fazendo ("Procurando projetos…", "Conferindo com o banco…").
- Depois de cada resposta, botões sugerem a próxima pergunta.
- Assuntos fora da ASP (piadas, notícias, receitas, programação…) recebem sempre a mesma resposta: "Desculpe, não respondo assuntos fora da ASP".
- Avalie com **👍** ou **👎**. No 👎, conte o que estava errado (opcional): isso ajuda a melhorar o robô.

### Limites

- A IA gratuita tem uma cota diária que **renova às 21h** (horário de Brasília).
- Cada pessoa pode fazer até **25 perguntas por dia** (o Administrador não tem limite). Dúvidas de uso já respondidas antes não contam.

### Para o Administrador — Avaliações (link no rodapé do chat)

- **Uso do robô**: perguntas por dia (gráfico e tabela), chamadas à IA, tempo médio de resposta, perguntas mais repetidas e quem mais usa.
- **Teste do robô**: faz 14 perguntas de conferência com a IA de verdade (recusa fora do escopo, consulta certa, dúvidas pelo manual). Rode depois de mudanças no robô ou no manual; gasta parte da cota.
- **Respostas do robô**: filtre as 👎, as recusas e as respostas de reserva. Em qualquer uma, **Virar exemplo** (ou **Escrever a resposta certa como exemplo**) grava a resposta ideal, que ensina o tom e o formato ao robô para **todos** — tire do texto o que nem todos podem ver.
- **Respostas guardadas**: dúvidas de uso repetidas são respondidas sem gastar a cota. Um 👎 tira a resposta da memória; **apagar todas** limpa tudo.

## 18. Perguntas frequentes

- **Situação** — **O que fazer**
- O botão Salvar está desativado — Procure o ⛔ ao lado dos campos; o resumo junto ao botão lista o que falta
- Apareceu ⚠️ e não sei se posso seguir — Pode: ⚠️ é só alerta. Leia e confirme
- O convite ou o link de senha não chegou — Veja o spam; peça ao Administrador para reenviar ou usar Copiar link
- "Link vencido" ou "já usado" — Clique em Pedir novo link (convite: 24 h; redefinição: 1 h)
- Não vejo o botão de uma ação — Seu perfil ou função não atua nessa fase (modo consulta). Fale com o Administrador
- Não consigo editar nada na OS — A OS está encerrada. Gerência ou Administrador podem reabri-la
- "Outra pessoa alterou … recarregue" — Alguém salvou antes de você. Clique em Recarregar e refaça a alteração
- Registrei offline e não aparece — Aguarde a conexão; o indicador ⏳ mostra os itens na fila. Não limpe os dados do app
- O ícone do app no celular está antigo — Android: atualiza em até 1 dia ou reinstale. iPhone: remova e adicione de novo à Tela de Início
- Não recebo notificações no celular — Instale o app e permita as notificações nas configurações do aparelho
- A foto da câmera não está na galeria — Confira se “Salvar cópia das fotos da câmera neste aparelho” está marcada. Android: veja a pasta Download da galeria. iPhone: toque em 💾 Salvar no aparelho e escolha Salvar Imagem
- Não quero mais os avisos de pendências hoje — Toque em Não avisar mais hoje na notificação (Android) ou no widget do Dashboard. Amanhã os avisos voltam sozinhos
- Um tópico sumiu do relatório gerado — Ele estava sem nada preenchido ("não preenchido: fica fora do relatório"). Preencha texto ou fotos e gere de novo
- A equipe do relatório não bate com as RDOs — Clique em ⬇ Puxar das RDOs. Quem aparece "sem cadastro" precisa ser cadastrado como usuário
- O laudo veio com "-" ou "<2,50" — Pode digitar assim: "-" é não analisado e "<2,50" é abaixo do limite de quantificação
- O laudo anexado não preencheu a tabela — Confira o aviso no campo do laudo: linha ilegível fica em branco para digitar; PDF que não é Relatório de Ensaio é recusado
- O laudo em PDF de imagem saiu com algum valor diferente — O OCR pode errar caracteres: compare as células em azul com o PDF e corrija. Se possível, peça ao laboratório o PDF original
- A Conclusão das Análises não mudou ao trocar o laudo — Ela só se atualiza sozinha enquanto tem o texto automático. Se você editou, clique em Sugerir texto
- As páginas do laudo não apareceram no relatório — Confira se os PDFs estão anexados e se a opção Incluir as páginas dos laudos (prints) está marcada
- A tabela de valores medidos em campo não saiu — Ela só entra com pH ou cloro preenchidos (vêm da coleta de fotos ou do botão Valores de pH e cloro)
- Não acho as fotos da coleta no relatório — Elas ficam dentro do tópico em que saem no documento, no bloco Fotos da coleta de execução. As que caíram em tópico desmarcado aparecem no aviso do topo
- Apareceu "Este procedimento não tem o modelo da limpeza robotizada anexado" — Anexe o .docx do POP 001 no Catálogo e clique em Importar do modelo. Sem o modelo, a Análise sai como tópico próprio, montada pelo sistema
- Um campo do relatório sumiu — O modelo do procedimento não usa esse campo — ele não iria para o documento
- Não sei o que falta no relatório — Use o índice no topo do modal: ⛔ e ⚠️ mostram onde; Próxima pendência leva até lá
- Não consigo enviar o relatório de execução — Faltam os PDFs dos laudos de antes e/ou de após a limpeza — anexe os dois e salve o rascunho
- O robô respondeu "Não encontrei isso no banco" — Confira o nome do cliente, projeto ou OS. Se estiver certo, você pode não ter acesso a ele
- O robô diz que não responde esse assunto — Ele só responde sobre a ASP: uso da plataforma e dados de clientes, projetos, OS, agenda e relatórios
- "O limite diário gratuito do assistente acabou" — A cota volta às 21h (Brasília). Dúvidas de uso já respondidas continuam funcionando
- O robô sumiu da tela — Ele foi escondido: toque na cabeça do robô na barra superior e marque Robô flutuante na tela
- O 🎤 não aparece no chat — O navegador não tem reconhecimento de voz (ex.: Firefox). Use Chrome, Edge ou Safari
- Seções do modelo novo não aparecem no modal — No Catálogo: Voltar ao padrão, envie o modelo e clique em importar do modelo

Encontrou um erro ou tem uma sugestão? Use o botão **💬** na barra superior.
`;
