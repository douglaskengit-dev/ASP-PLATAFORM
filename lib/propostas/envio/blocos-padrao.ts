/** Biblioteca padrão de textos da proposta, tirada das propostas 84MG26
 *  (tanque de água potável), 65MG26 (inspeção, batimetria e limpeza), 81MG26
 *  (torre), 63MG26 (costado), 28MG26 (pig MFL) e 16MG26 (crawler).
 *  Vale enquanto a tabela gp_proposta_blocos estiver vazia; a tela da
 *  biblioteca copia estes blocos para o banco para a Gerência editar.
 *  Marcadores no texto: {cliente}, {local}, {servicos}. */
import type { Bloco, Elemento, GrupoCheck } from "./tipos";

const p = (texto: string): Elemento => ({ t: "p", texto });
const lista = (...itens: string[]): Elemento => ({ t: "lista", itens });
const sub = (texto: string): Elemento => ({ t: "sub", texto });
const foto = (src: string, legenda?: string) => ({ src: `modelo:${src}.jpg`, ...(legenda ? { legenda } : {}) });
const img = (legenda: string | undefined, ...itens: [string, string?][]): Elemento =>
  ({ t: "imagens", itens: itens.map(([src, l]) => ({ src: `modelo:${src}.jpg`, ...(l ? { legenda: l } : {}) })), ...(legenda ? { legenda } : {}) });
const check = (...grupos: [string, [string, "asp" | "cliente" | "ambos"][]][]): Elemento => ({
  t: "check",
  grupos: grupos.map(([titulo, linhas]): GrupoCheck => ({
    titulo, linhas: linhas.map(([texto, r]) => ({ texto, asp: r !== "cliente", cliente: r !== "asp" })),
  })),
});

let ordem = 0;
const b = (id: string, secao: Bloco["secao"], modulos: string[], conteudo: Elemento[], titulo?: string): Bloco =>
  ({ id: `padrao:${id}`, secao, modulos, titulo: titulo ?? null, conteudo, ordem: (ordem += 10), ativo: true });

/** Bloco incluído depois (migração 20261230): fica logo após o anterior, sem
 *  mudar a ordem dos blocos que já estão no banco. */
const bd = (id: string, secao: Bloco["secao"], modulos: string[], conteudo: Elemento[], titulo?: string): Bloco =>
  ({ id: `padrao:${id}`, secao, modulos, titulo: titulo ?? null, conteudo, ordem: ordem + 5, ativo: true });

export const BLOCOS_PADRAO: Bloco[] = [
  // ── Carta ────────────────────────────────────────────────────────────────
  b("carta-abertura", "carta", ["geral"], [
    p("É com grande satisfação que enviamos nossa proposta técnica comercial para a prestação dos serviços de {servicos}."),
  ]),
  b("carta-vro", "carta", ["vro"], [
    p("Conforme detalhamos adiante nesta proposta, a manutenção e inspeção de tanques de armazenamento de água ou reservatórios é uma tarefa delicada, devido à necessidade de manter o equipamento sempre operando e atendendo as unidades de processo."),
    p("Para que isso seja possível, torna-se necessário aplicar tecnologias que permitam a limpeza e inspeção de tanques e reservatórios durante sua operação normal."),
    p("A ASP disponibiliza essa tecnologia, baseada em veículos que podem entrar nos tanques e reservatórios, realizando a limpeza e inspeção, controlando-os remotamente, evitando a retirada dos equipamentos de operação e sem a necessidade de trabalho humano em espaço confinado."),
  ]),
  b("carta-inspecao", "carta", ["vro_inspecao"], [
    p("**Inspeção Visual e Batimetria**"),
    p("A inspeção visual da área interna do reservatório, estruturas e dispositivos instalados sob a água, é possível através da utilização de um submarino de pequenas proporções, capaz de gerar imagens gravadas, enquanto se movimenta no interior do tanque ou reservatório."),
    p("Sempre que possível, é recomendável a inspeção visual antes do processo de limpeza. A qualidade das imagens depende do grau de turbidez da água."),
    p("Dotado de sonar, o VRO pode realizar a batimetria, tomada de medições da altura de sedimento em vários pontos do reservatório."),
  ]),
  b("carta-limpeza", "carta", ["vro_limpeza"], [
    p("**Limpeza robotizada**"),
    p("Tanto para reservatórios de concreto, como de aço, nossos VRO’s de limpeza se movimentam pelo fundo succionando o material particulado depositado, enviando-os para fora do reservatório para posterior tratamento."),
    p("Todo o procedimento é registrado pela câmera instalada no veículo, além das imagens geradas também pelo submarino que acompanha todo o procedimento de limpeza."),
    p("É necessário que o piso do reservatório seja plano ou com no máximo 10º de inclinação, para a movimentação do robô, e as interferências, como anodos de sacrifício, drenos, tubulações, colunas e dispositivos, devem ser informadas antes da realização do serviço."),
  ]),
  b("carta-torre", "carta", ["limpeza_torre"], [
    p("Somos pioneiros na limpeza de torre de resfriamento através de robôs na América do Sul."),
  ]),
  b("carta-costado", "carta", ["costado"], [
    p("**Limpeza Externa de Costado**"),
    lista("Elimina montagem de andaimes;", "Elimina risco humano pendurado em corda;", "Custo-benefício."),
  ]),
  b("carta-pig", "carta", ["pig"], [
    p("Além de disponibilizar tecnologia de ponta em inspeção, a ASP apresenta um pacote de benefícios que garante total suporte técnico e tranquilidade na execução do projeto."),
    p("Nosso atendimento é diferenciado e abrangente, estendendo-se por todas as fases que envolvem os serviços de inspeção:"),
    lista("Somos responsáveis pela qualidade do resultado dos serviços de inspeção;", "Assumimos o controle operacional da linha durante os procedimentos."),
  ]),
  b("carta-duto", "carta", ["duto"], [
    p("A inspeção visual robotizada tem o objetivo de verificar as condições internas da tubulação."),
  ]),
  b("carta-fecho", "carta", ["geral"], [
    p("Esperamos ter a oportunidade de realizar os serviços descritos nesta proposta e atuar com sua equipe de engenheiros e técnicos, fornecendo serviços que representem soluções para as necessidades de manutenção e inspeção dos equipamentos em sua planta industrial."),
  ]),

  // ── Introdução da técnica ────────────────────────────────────────────────
  b("intro-vro", "introducao", ["vro"], [
    p("O material particulado é facilmente transportado nos sistemas de águas industriais, quer sejam oriundos da captação, de reações químicas nos processos, da degradação de materiais dos equipamentos, mudança nos processos ou da associação desses, entre outros fatores."),
    p("Em muitos sistemas, o material particulado pode ocasionar perda da qualidade da água, mudanças no pH, perda de eficiência em processos (químicos ou térmicos), aceleração de fenômenos de corrosão ou biocorrosão, entupimentos em geral. Como exemplo de entupimento, pode-se citar a rede de sprinklers nos sistemas de combate a incêndio ao redor de tanques."),
    p("Nem sempre é fácil medir todos os impactos que um sistema com alto volume de detritos pode causar às plantas industriais, quer seja pelo aumento das taxas de corrosão, contaminação dos processos, perda da eficiência em troca térmica, parada imprevista de equipamentos por saturação de sólidos (entupimento), entre outros, que certamente terão desdobramentos financeiros ou ambientais."),
    p("Por isso, é imperativo que, de tempos em tempos, o sistema passe por um processo de limpeza para retirar detritos e materiais acumulados nos equipamentos, e muitas vezes tal procedimento somente poderá ser realizado com o sistema fora de operação."),
    p("A solução ideal é a aplicação de uma tecnologia que possa realizar a limpeza de um sistema durante sua operação, o que poderia mitigar ou resolver totalmente grande parte dos problemas."),
    p("Essa tecnologia existe e está sendo aplicada pela ASP Serviços Industriais na limpeza de tanques e reservatórios de águas industriais durante sua operação, através de Veículos Remotamente Operados (VRO)."),
    p("Esses veículos são introduzidos dentro dos tanques ou reservatórios e bombeiam os detritos para fora do sistema, deixando limpo o fundo dos equipamentos."),
    p("Os veículos são operados pelo lado de fora dos tanques ou reservatórios através de controle remoto, evitando assim o trabalho em espaço confinado."),
    p("O que torna a técnica segura é a utilização de câmeras de alta resolução e a navegação do robô de limpeza através de sonar, cuja operação ocorre em uma sala de controle, onde nossos técnicos monitoram em tempo real o equipamento durante todo o processo, proporcionando uma atividade com total segurança e precisão."),
    img("Imagens do interior da sala de controle", ["sala-controle-1"], ["sala-controle-2"]),
  ]),
  bd("intro-aplicacoes", "introducao", ["vro"], [
    p("**Aplicações típicas da tecnologia:**"),
    lista("Torres de resfriamento;", "Reservatórios de combate a incêndio;", "Tanques de água bruta;", "Tanques de água de processo;", "Tanques de água desmineralizada;", "Sistemas de captação em rios e lagos."),
  ]),
  b("intro-costado", "introducao", ["costado"], [
    p("A ASP investiu em uma linha de robôs para limpeza externa em costado de tanques e casco de navios."),
    p("O sistema robotizado atua conectado à estrutura magneticamente, o que possibilita a locomoção em todas as direções, permitindo a limpeza através de jateamento em alta pressão do costado, sem a necessidade de andaimes ou profissional utilizando acesso por corda, criando um ambiente seguro e rápido das operações."),
    p("Para a aplicação desta técnica, recomendamos que a pintura do reservatório tenha seguido procedimento da norma vigente. Para reservatórios onde ocorreu o processo de repintura, é possível que haja desplacamento de alguns pontos durante a limpeza."),
    p("Por questões de segurança, o robô terá um cabo de vida conectado à estrutura do tanque, sendo gerenciado por um de nossos técnicos durante a limpeza do costado."),
    p("**Nota:** Único no mercado nacional, o robô a ser empregado neste projeto possui certificação ATEX Zona 2 e todos os componentes serão devidamente aterrados seguindo a norma NBR 5410. Trata-se de um aspecto muito importante a ser considerado quando se trata de tanques classes A e B (inflamáveis e/ou tóxicos)."),
    img(undefined, ["costado-robo-operacao", "Robô em operação"]),
  ]),

  // ── Dados dos equipamentos ───────────────────────────────────────────────
  b("equip-vro-inspecao", "equipamentos", ["vro_inspecao"], [
    sub("VRO para inspeção visual e batimetria"),
    { t: "ficha", imagens: [foto("vro-inspecao-1"), foto("vro-inspecao-2")], linhas: [
      ["Profundidade", "152 m (500 feet)"],
      ["Profundímetro", "Calibrado em metros ou pés com resolução de 0,1 unidade"],
      ["Dimensões", "35,5 cm comprimento / 22,5 cm largura / 22,9 cm altura"],
      ["Peso", "3,6 kg (8 lb)"],
      ["Tensão de entrada", "100/240 Volts AC 50/60 Hz"],
      ["Tensão interna", "48 Volts DC máxima"],
      ["Luz interna", "2 de 20 watts cada"],
      ["Ângulo de azimute", "+/- 90º"],
      ["Ângulo de elevação", "+/- 75º Pitch (rotação vertical)"],
      ["Foco da câmera", "Da face do domo do VRO ao infinito"],
      ["Câmera traseira", "Elevação e foco fixo"],
      ["Cabo umbilical", "100 m (328 feet), flutuação neutra"],
      ["Controle", "Integrado com o suprimento de energia"],
      ["Velocidade", "0-4 nós (7,4 km/h)"],
      ["Monitor de vídeo", "381 mm (15 inch) LCD"],
    ] },
  ]),
  b("equip-vro-limpeza", "equipamentos", ["vro_limpeza"], [
    sub("VRO para limpeza"),
    { t: "ficha", imagens: [foto("vro-limpeza-grande")], linhas: [
      ["Dimensões", "800 x 800 x 600 mm"],
      ["Peso", "100 kg (VRO e mangote)"],
      ["Tensão de entrada", "460 Volts AC 15 A 50/60 Hz"],
      ["Consumo", "1,70 kWh"],
      ["Luz interna", "2 de 20 watts"],
      ["Ângulo de azimute", "360º"],
      ["Cabo umbilical", "70 m"],
      ["Painel de controle", "Integrado com o suprimento de energia"],
      ["Vazão*", "Até 65 m³/h"],
      ["Consumo diário do robô*", "Até 390 m³ de água por dia"],
      ["Mangote", "3 polegadas x 150 metros"],
      ["Velocidade", "0,5 a 10 metros/minuto"],
    ] },
    p("**Nota:** O consumo diário de água poderá variar entre 240 m³ e 390 m³, a depender do robô a ser utilizado. A reposição diária deverá seguir as vazões no momento em que definirmos o robô de limpeza. Nos casos de filtragem e recirculação, desconsiderar o consumo de água."),
  ]),
  // Opcional (sem módulo): ligar na proposta quando o tanque for pequeno.
  b("equip-vro-limpeza-compacto", "equipamentos", [], [
    sub("VRO para limpeza (compacto)"),
    { t: "ficha", imagens: [foto("vro-limpeza-pequeno")], linhas: [
      ["Dimensões", "650 x 400 x 400 mm"],
      ["Peso", "35 kg"],
      ["Tensão de entrada", "220 V"],
      ["Profundidade", "20 m"],
      ["Luz interna", "12 V"],
      ["Cabo umbilical", "100 m"],
      ["Câmera/Gravação", "PTZ / Full HD"],
      ["Display/Console", "Painel de controle"],
      ["Vazão", "20 m³/h"],
      ["Mangote", "2 polegadas x 50 metros"],
    ] },
  ]),
  b("equip-torre-separacao", "equipamentos", ["limpeza_torre"], [
    sub("Separação de resíduos e dosagem de produtos"),
    // Linha sem valor = subtítulo dentro da ficha (a foto fica ao lado do conjunto).
    { t: "ficha", imagens: [foto("torre-ibc")], linhas: [
      ["Misturador de polímero", ""], ["Reservatório", "IBC 1000 l"], ["Motor", "WEG 1,0 cv 380 V"],
      ["Bomba dosadora de polímero", ""], ["Tensão", "380 V"], ["Vazão", "400 l/h"], ["Pressão", "4 bar"],
      ["Bomba dosadora de coagulante", ""], ["Tensão", "220 V"], ["Vazão", "20 l/h"], ["Pressão", "2 bar"],
    ] },
    { t: "ficha", titulo: "Separador de resíduos", imagens: [foto("torre-separador")], linhas: [["Diâmetro", "12”"], ["Material", "Aço carbono"], ["Conexão de entrada", "DN 3”"], ["Conexão de saída", "DN 3”"], ["Válvula de dreno", "DN 4”"]] },
    { t: "ficha", titulo: "Manifold", imagens: [foto("torre-manifold")], linhas: [["Conexão de entrada", "DN 3”"], ["Conexões de saída", "DN 2” (10 saídas)"]] },
  ]),
  b("equip-unidade-movel", "equipamentos", ["vro"], [
    sub("Unidade móvel de inspeção"),
    { t: "ficha", imagens: [foto("unidade-movel", "Unidade móvel de inspeção/Sala de inspeção")], linhas: [["Tensão de entrada", "380 V (3F + N + T)"], ["Largura", "2,0 m"], ["Comprimento", "3,5 m"], ["Altura", "2,87 m"]] },
  ]),
  b("equip-costado", "equipamentos", ["costado"], [
    sub("VRO para limpeza de costado"),
    { t: "ficha", linhas: [["Dimensões", "720 x 510 x 360 mm"], ["Peso", "80 kg"], ["Acionamentos", "4 x 48 V"], ["Ímãs", "Dianteiro e traseiro"], ["Velocidade de operação", "0 – 6 m/min"], ["Certificação", "ATEX zona 2"]] },
    img(undefined, ["costado-vro"]),
    sub("Braço oscilante"),
    { t: "ficha", linhas: [["Dimensões", "920 x 220 x 750 mm"], ["Peso", "20 kg"], ["Largura de limpeza", "1.500 mm"], ["Pressão máxima", "3.000 bar"], ["Vazão", "40 l/h"], ["Certificação", "ATEX zona 2"]] },
    img(undefined, ["costado-braco"]),
    sub("Sistema de alta pressão"),
    { t: "ficha", titulo: "Bomba", linhas: [["Dimensões", "800 x 900 x 1000 mm"], ["Peso", "150 kg"], ["Tensão de entrada", "220 V trifásico (3P + T)"], ["Potência", "20 cv 49 A"], ["Vazão", "40 l/min"], ["Mangueira", "3/8”"]] },
    img(undefined, ["costado-bomba"]),
    p("**Mangueira:** 180 m de mangueiras para pressão máxima de 180 bar."),
  ]),
  b("equip-crawler", "equipamentos", ["duto"], [
    sub("Robô crawler RI 6"),
    lista("Controle remoto com cabo umbilical de 150 m;", "Marcador de texto na tela;", "Alto brilho e ajuste de intensidade para uso em locais escuros;", "À prova d’água;", "Câmera com rotação de 360 graus;", "Câmera com inclinação de 220 graus;", "Função de zoom (10× óptico, 12× digital)."),
  ]),

  // ── Escopo (depois da frase e da tabela dos equipamentos do cliente) ─────
  b("escopo-inspecao", "escopo", ["vro_inspecao"], [
    sub("Inspeção Visual"),
    p("A inspeção visual compreende a tomada de imagens internas dos reservatórios, incluindo a região dos anéis de solda do costado (se aplicável), bocas de visita, portas de limpeza, bocais, tubulações, drenos, sucção e colunas de sustentação do teto (quando existentes), entre outros dispositivos instalados."),
    p("A qualidade da água é muito importante para realizar a inspeção visual. As condições apropriadas devem considerar baixo grau de turbidez, pouca agitação, pH próximo de 7 e distância segura do sistema de sucção para evitar danos ao VRO."),
    p("A turbidez é avaliada pela aplicação do método do disco de Secchi, sendo que a visibilidade a partir de 1 metro já possibilita a inspeção visual. Quando for inferior a 1 metro, torna-se necessário forçar a precipitação dos sólidos pela adição de agentes floculantes, como o policloreto de alumínio."),
    p("A inspeção tem por objetivo identificar anomalias visíveis, tais como:"),
    lista("Defeitos de pintura;", "Eclosão de pontos de corrosão;", "Empolamento;", "Trincas;", "Impregnação de substâncias orgânicas e inorgânicas;", "Presença de biodiversidade;", "Disposição e altura dos detritos depositados no fundo."),
  ]),
  b("escopo-inspecao-exemplos-tanque", "escopo", ["insp_tanque"], [
    p("**Exemplos de imagens obtidas com a inspeção visual**"),
    img(undefined, ["insp-biodiversidade", "Biodiversidade/Vegetação"], ["insp-sedimento", "Sedimento no fundo do tanque"]),
    img(undefined, ["insp-area-limpa", "Área limpa pelo robô"], ["insp-corrosao", "Oxidação/corrosão na viga, teto e tubo"]),
  ]),
  b("escopo-inspecao-exemplos-torre", "escopo", ["torre"], [
    p("**Exemplos de imagens obtidas com o VRO durante uma inspeção visual em torre de resfriamento**"),
    img(undefined, ["torre-estrutura-1", "Estrutura colapsada"], ["torre-estrutura-2", "Estrutura colapsada"]),
    img(undefined, ["torre-dosador", "Dosador de cloro"], ["torre-suporte", "Suporte de içamento para manutenção solto"]),
    img(undefined, ["torre-enchimento", "Enchimento no fundo da bacia"], ["torre-sedimento", "Acúmulo de sedimento no fundo da bacia"]),
  ]),
  b("escopo-batimetria", "escopo", ["batimetria"], [
    sub("Batimetria"),
    p("A batimetria consiste no levantamento topográfico dos sedimentos, através da utilização de um sonar que medirá a distância da lâmina de água até os sedimentos presentes no fundo do reservatório."),
    p("Nas condições em que a superfície da água esteja em nível constante, a medição durante a batimetria poderá sofrer desvios de +/- 3 cm."),
    p("Nos casos em que a altura da água no reservatório se altera com frequência, a Contratada irá tomar medidas deste nível com mais frequência, de maneira a impactar o menos possível nas medições. Entretanto, o volume apurado de sedimentos nesta situação terá a precisão alterada proporcionalmente à oscilação de nível da água no reservatório, impactando no relatório final."),
    p("De posse destas medidas e utilizando software específico, será criada a imagem do perfil de sedimentos em C-Scan, incluindo o total de sedimentos em m³."),
    img("Exemplo de imagem C-Scan", ["cscan"]),
  ]),
  b("escopo-limpeza", "escopo", ["vro_limpeza"], [
    sub("Limpeza"),
    p("A limpeza compreende a retirada dos detritos depositados no fundo do reservatório através de um veículo remotamente operado (VRO)."),
    p("O VRO deve ser lançado cuidadosamente no reservatório, evitando choques com a estrutura do reservatório ou impacto direto na água."),
    p("Quando o VRO chegar ao fundo, o técnico que efetuou o lançamento deve soltar o cabo de aço, liberando o robô do sistema de elevação. O cabo umbilical e o mangote devem ser cuidadosamente introduzidos durante a movimentação inicial do VRO."),
    p("O material bombeado, contendo água, material dissolvido e partículas sólidas, será destinado a um local estabelecido pelo cliente, próximo ao reservatório."),
    p("Não é necessária a permanência do técnico sobre o reservatório durante os serviços de limpeza, exceto em momentos chaves da operação, como a liberação de cabo, por exemplo. Como prática recomendada, utilizamos simultaneamente o VRO de inspeção visual como apoio à operação de limpeza, movendo-se em todas as direções e profundidades e monitorando toda a operação."),
    img(undefined, ["limpeza-visao-geral", "Visão geral durante a limpeza"], ["limpeza-visao-robo", "Visão do robô de limpeza"]),
  ]),
  b("escopo-sanitizacao", "escopo", ["sanitizacao"], [
    sub("Procedimento para sanitização do robô (ANSI/AWWA C652-19)"),
    p("De acordo com a norma ANSI/AWWA C652-19, que prevê a entrada de ROV para operações de inspeção e limpeza em sistemas de água potável, é imprescindível adotar procedimentos de sanitização rigorosos para garantir a segurança e a qualidade da água, especialmente no contexto da utilização de robôs. O procedimento inclui a emissão de laudos de sanitização antes e após o trabalho, visando verificar a ausência de contaminação."),
    p("Antes da inserção do robô no reservatório, uma amostra da água será coletada para análise posterior de potabilidade e controle bacteriológico. Após esta coleta, o robô será sanitizado com solução de hipoclorito nas concentrações e tempos estabelecidos pela norma ANSI/AWWA C652-19. Isso inclui a limpeza completa das superfícies do robô, a utilização de agentes sanitizantes aprovados e a verificação da eficácia do processo."),
    p("Ao término do trabalho, uma segunda amostra será coletada para garantir a ausência de contaminação durante todo o processo."),
  ]),
  b("escopo-torre-filtragem", "escopo", ["limpeza_torre"], [
    sub("Filtragem e reaproveitamento da água"),
    p("A água removida durante o procedimento de limpeza poderá ser descartada em local designado pelo cliente, ou poderá ser filtrada em bags filtrantes. O bag conterá a sujeira e irá filtrar a água, que pode retornar ao reservatório ou ser descartada na galeria de águas pluviais."),
    p("O cliente é responsável por preparar um espaço adequado para o posicionamento dos cagebags, bem como um poço onde a água será armazenada e retornada para o reservatório. Será necessária uma área para desidratação dos cagebags até o seu destino final. O detalhamento do projeto será enviado após o pedido de compras."),
    img("Imagem ilustrativa", ["torre-filtragem-layout"]),
    sub("Cagebags filtrantes"),
    p("Os cagebags serão utilizados para armazenar e desidratar os sedimentos retirados durante o processo de limpeza."),
    p("Eles têm a capacidade de reter até 80% dos sedimentos removidos. O percentual de retenção pode variar de acordo com a granulometria do sedimento que permeia pelo tecido filtrante; sedimentos muito finos tendem a reduzir o percentual de retenção. Antes da definição do tecido a ser utilizado, será necessário coletar uma amostra do sedimento presente no reservatório."),
    img(undefined, ["cagebag-area", "Área para filtragem e escoamento da água"], ["cagebag-lama", "Cagebag com lama"]),
    img(undefined, ["cagebag-desidratacao-area", "Área de desidratação dos cagebags"], ["cagebag-desidratacao", "Cagebags em desidratação"]),
    sub("Coagulantes e polímeros/floculantes"),
    p("Os coagulantes e os polímeros (floculantes) foram desenvolvidos para clarificação de água. Os coagulantes têm como objetivo unir as partículas em suspensão, formando pequenos coágulos; em seguida, o polímero/floculante transforma os pequenos coágulos em flocos maiores, que sedimentam de forma mais rápida."),
    p("Quem determina os produtos a serem utilizados, bem como suas dosagens, são os próprios efluentes, através de ensaios “jar test”. Para isso, é necessária uma amostra do lodo presente no ativo. Principais benefícios:"),
    lista("Clarificação da água;", "Formação de flocos mais rígidos e pesados;", "Velocidade na decantação do lodo;", "Melhor rendimento do geobag/cagebag."),
    p("Abaixo, apresentamos os resultados obtidos com a adição de coagulante e polímero/floculante."),
    img(undefined, ["decantacao-1"], ["decantacao-2"], ["decantacao-3"]),
    img(undefined, ["decantacao-4"], ["decantacao-5"], ["decantacao-6"]),
    img("Decantação do sedimento com coagulante e polímero/floculante", ["decantacao-7"], ["decantacao-8"], ["decantacao-9"]),
  ]),
  b("escopo-produto", "escopo", ["insp_produto", "ut_fundo"], [
    sub("Inspeção do tanque"),
    p("A inspeção será realizada conforme os requisitos aplicáveis da norma API 653 e da NR-13, com o registro das condições encontradas e a emissão de relatório técnico ao final dos serviços."),
  ]),
  b("escopo-ut-fundo", "escopo", ["ut_fundo"], [
    p("A medição de espessura por ultrassom (UT) das chapas do fundo tem o objetivo de identificar perdas de espessura por corrosão, com o mapeamento dos pontos medidos apresentado no relatório."),
  ]),
  b("escopo-duto", "escopo", ["duto"], [
    sub("Inspeção visual robotizada"),
    p("A inspeção visual robotizada terá a finalidade de verificar as condições internas da tubulação. Abaixo, alguns exemplos de condições internas obtidas com a inspeção:"),
    img(undefined, ["crawler-1"], ["crawler-2"], ["crawler-3"]),
  ]),
  b("escopo-pig", "escopo", ["pig"], [
    p("Estamos considerando nesta proposta que a limpeza da linha será feita com água como propelente dos pigs. Todos os resíduos resultantes da passagem dos pigs serão armazenados e descartados pela Contratante."),
    p("Precauções de segurança e de meio ambiente devem ser levadas em consideração, como o fornecimento, pela Contratante, de dispositivo de sucção dos resíduos gerados na abertura dos canhões lançadores/recebedores, assim como tanques para recebimento do fluido bombeado, quando for o caso."),
    p("Caso ocorra aprisionamento de pig, será necessária a aplicação de pressões superiores, podendo chegar ao limite máximo de operação ou de teste hidrostático do duto, conforme o caso, ficando por conta da Contratante o fornecimento dos recursos necessários à remoção dos pigs."),
    p("Em quaisquer condições, o fornecimento do sistema de bombeio e o alinhamento para as operações estão sempre a cargo da Contratante, que terá todo o apoio técnico da ASP, caso necessário."),
  ]),
  b("escopo-pig-mfl", "escopo", ["pig_inspecao"], [
    sub("Inspeção com pig instrumentado (MFL)"),
    p("A tecnologia MFL (Magnetic Flux Leakage) oferece um desempenho de inspeção de última geração. A ferramenta MFL fornece dados de alta resolução sobre toda a circunferência interna e externa do duto. O resultado é uma contagem de tubos com todas as soldas, instalações, curvas e características, tanto na superfície interna quanto na externa da parede do tubo."),
    p("As condições de bombeio da ferramenta com água serão avaliadas posteriormente, quando se determinará a vazão e a pressão adequadas para a ferramenta MFL."),
    img("Ferramenta MFL", ["pig-mfl-1"], ["pig-mfl-2"]),
    p("Após a inspeção, a ferramenta será retirada do recebedor, a ASP verificará a qualidade dos dados obtidos e preparará o relatório de campo. Em caso de defeitos severos, será emitido um relatório preliminar no prazo de 15 dias úteis após a desmobilização."),
    p("O relatório final será emitido para revisão do cliente dentro de 45 dias úteis depois que os dados estiverem disponíveis. O cliente terá um período de 4 semanas para revisar o conteúdo do relatório e fazer comentários; após esse período, o relatório será considerado revisto e aceito."),
  ]),

  // ── Premissas (as listas de todos os blocos viram uma só) ────────────────
  b("prem-geral", "premissas", ["geral"], [
    p("Para a realização dos serviços, algumas condições físicas devem estar presentes ou serem temporariamente fornecidas pelo cliente:"),
    lista(
      "A Contratante deverá disponibilizar um local seguro para a guarda dos equipamentos da Contratada;",
      "A PT (Permissão de Trabalho) deverá ser liberada com no máximo 30 minutos após a chegada da equipe ASP;",
      "Estamos considerando a integração no período da manhã, com duração máxima de 2 h e, na sequência, a liberação para a execução do trabalho;",
    ),
  ]),
  b("prem-vro", "premissas", ["vro"], [
    lista(
      "A Contratante deverá garantir a integridade da escada de acesso aos reservatórios;",
      "O trailer/contêiner contendo os controles operacionais dos VRO’s deve ficar no máximo a 20 metros do ponto de entrada do equipamento;",
      "O fundo do reservatório deve ser plano e as interferências, como anodos de sacrifício, drenos, tubulações, colunas e dispositivos, devem ser informadas antes da realização dos serviços;",
    ),
  ]),
  b("prem-inspecao", "premissas", ["vro_inspecao"], [
    lista("A qualidade da inspeção visual irá depender da turbidez da água;"),
  ]),
  b("prem-limpeza", "premissas", ["vro_limpeza"], [
    lista(
      "Para a limpeza, deverá existir pelo menos uma boca de visita superior com no mínimo 36” de diâmetro, próxima ao costado;",
      "O reservatório deverá estar em seu nível máximo e deverá ser abastecido durante a execução da limpeza;",
      "O fornecimento de energia para a limpeza será através de gerador a diesel de 30 kVA, 380 V trifásico, fornecido pela Contratada; a Contratante deverá fornecer o diesel S500 durante o período do contrato;",
      "Os dias apontados na planilha de preços são estimativos, podendo variar em função da compactação dos sedimentos e de materiais encontrados no fundo;",
    ),
  ]),
  bd("prem-limpeza-tanque", "premissas", ["limpeza_tanque"], [
    lista("A Contratante deverá determinar o local para descarte de água e resíduos a até 30 metros de distância do reservatório;"),
  ]),
  { ...bd("prem-elevacao-tanque", "premissas", ["limpeza_tanque"], [
    lista("A ASP irá fornecer o sistema de elevação (pau de carga/talha) para movimentar o VRO de limpeza do solo ao interior do reservatório; sua instalação será realizada pela Contratante, com orientação da equipe ASP;"),
  ]), ordem: ordem + 6 },
  b("prem-sanitizacao", "premissas", ["sanitizacao"], [
    lista("Os laudos de potabilidade antes e após os serviços serão de responsabilidade da Contratada;"),
  ]),
  b("prem-torre", "premissas", ["limpeza_torre"], [
    lista(
      "A Contratante deverá disponibilizar empilhadeira e caminhão munck para mobilização e desmobilização dos equipamentos da ASP;",
      "Durante o processo de batimetria e limpeza, é desejável que o ventilador e a célula acima do robô estejam fora de serviço;",
      "O local para descarte da água ou posicionamento do cagebag deverá estar no máximo a 50 metros do reservatório;",
      "Um caminhão munck deverá ser disponibilizado durante as operações de limpeza para içar os bags contendo os sedimentos;",
    ),
  ]),
  b("prem-costado", "premissas", ["costado"], [
    lista(
      "A Contratante deverá disponibilizar, próximo ao tanque (máximo 50 m de distância), um ponto de energia 220 V 50 A (3P + T) para funcionamento da bomba de pressão;",
      "A bomba de pressão deverá estar no máximo a 50 m dos reservatórios a serem limpos;",
      "A Contratante deverá fornecer água com uma vazão mínima de 50 l/min;",
      "A Contratante deverá assegurar a integridade das escadas e do teto do tanque para deslocamento da equipe ASP;",
      "Além da limpeza mecânica robotizada, serão utilizados desengraxantes biodegradáveis;",
      "A Contratada irá atender as Normas Regulamentadoras aplicáveis ao projeto (ex.: NR 35, NR 20, NR 10);",
      "A pressão de trabalho para limpeza será de até 500 bar;",
    ),
  ]),
  b("prem-duto", "premissas", ["duto"], [
    lista(
      "A Contratada encontrará o acesso aberto e limpo, não sendo necessária qualquer espera;",
      "A Contratante deverá disponibilizar um ponto de energia elétrica bifásico 220 V e 10 A;",
      "A Contratante deverá fornecer uma tenda e duas cadeiras para o acondicionamento dos equipamentos da Contratada;",
    ),
  ]),
  b("prem-pig", "premissas", ["pig"], [
    lista(
      "A Contratante deverá fornecer as dimensões dos canhões lançadores e recebedores de pig para avaliação da Contratada;",
      "A Contratante deverá fornecer a quantidade de água suficiente para a limpeza e inspeção do duto;",
      "Local para limpeza dos pigs;",
      "A Contratante deverá disponibilizar sistema de elevação, quando necessário;",
      "Caminhão vácuo para sucção dos resíduos durante as operações de abertura e fechamento dos canhões;",
      "A Contratante deverá fornecer iluminação suficiente caso haja trabalhos noturnos;",
      "Acesso livre à área de trabalho e montagem de andaimes quando necessário;",
      "A Contratante deverá fornecer todas as licenças e permissões de trabalho;",
      "Disponibilizar oficina para montagem e manutenção dos equipamentos;",
      "Os tees existentes na linha deverão ser checados através de raio-X para verificar a existência e a posição das barras que impeçam o travamento do pig passando pelo tronco principal;",
    ),
  ]),

  { ...bd("prem-torre-elevacao", "premissas", ["limpeza_torre"], [
    lista(
      "A ASP irá fornecer 2 (dois) sistemas de elevação (pau de carga, talha) para movimentar o VRO de limpeza do solo ao interior da torre; suas instalações serão realizadas pela Contratante, com orientação da equipe ASP;",
      "A Contratada irá escavar um poço de 2 m × 2 m × 1,5 m de profundidade para que a água filtrada possa ser bombeada de volta à torre;",
    ),
  ]) },

  // ── Check list (grupos com o mesmo título se juntam) ─────────────────────
  b("check-geral", "checklist", ["geral"], [
    check(["Aspectos gerais", [
      ["Transporte e mobilização dos equipamentos, ferramentas e acessórios.", "asp"],
      ["Identificação e permissão de acesso da equipe de trabalho e veículos.", "cliente"],
      ["Emissão de RDO – Registro Diário de Ocorrências.", "ambos"],
      ["Emissão do relatório das atividades.", "asp"],
    ]]),
  ]),
  b("check-vro", "checklist", ["vro"], [
    check(
      ["Local de trabalho – controle do VRO", [
        ["Fornecimento de trailer, contêiner ou veículo leve para acondicionar os equipamentos de controle do VRO.", "asp"],
        ["Disponibilizar local seguro para guarda dos equipamentos após o horário de trabalho.", "cliente"],
        ["Sistema de iluminação local para eventual trabalho noturno.", "cliente"],
      ]],
      ["Liberação do reservatório", [
        ["Disponibilizar o reservatório em seu nível máximo de água e com constante abastecimento (reposição).", "cliente"],
        ["Disponibilizar área adjacente ao reservatório, a até 20 metros do ponto de entrada, para montagem dos equipamentos.", "cliente"],
        ["Instalação de andaimes e plataformas ao redor do reservatório, se necessário.", "cliente"],
      ]],
    ),
  ]),
  b("check-limpeza", "checklist", ["vro_limpeza"], [
    check(["Preparação dos equipamentos", [
      ["Fornecimento do pau de carga e talha para elevação do VRO.", "asp"],
      ["Instalação do pau de carga e talha para elevação do VRO.", "cliente"],
      ["Determinação do local para descarte de água e resíduos próximo ao reservatório.", "cliente"],
    ]]),
  ]),
  b("check-torre", "checklist", ["limpeza_torre"], [
    check(["Local de trabalho – controle do VRO", [
      ["Fornecimento de empilhadeira e caminhão munck para mobilização/desmobilização dos equipamentos da ASP.", "cliente"],
    ]]),
  ]),
  b("check-costado", "checklist", ["costado"], [
    check(["Local de trabalho – controle do VRO", [
      ["Fornecimento de trailer, contêiner ou veículo leve para acondicionar os equipamentos de controle do VRO.", "asp"],
      ["Disponibilizar área adjacente ao reservatório, a até 10 metros, para montagem dos equipamentos.", "cliente"],
      ["Disponibilizar local seguro para guarda dos equipamentos após o horário de trabalho.", "cliente"],
      ["Sistema de iluminação local para eventual trabalho noturno.", "cliente"],
    ]]),
  ]),
  b("check-duto", "checklist", ["duto"], [
    check(
      ["Local de trabalho", [
        ["Fornecimento de ponto de energia 220 V 10 A.", "cliente"],
        ["Disponibilizar local seguro para guarda dos equipamentos.", "cliente"],
      ]],
      ["Inspeção visual", [
        ["Planejamento e ordem de inspeção dos trechos.", "ambos"],
        ["Ponto de acesso para inserção dos equipamentos.", "cliente"],
      ]],
    ),
  ]),
  b("check-pig", "checklist", ["pig"], [
    check(
      ["Lançador e recebedor de pig", [
        ["Fornecimento do canhão lançador/recebedor nos pontos de lançamento e recebimento.", "cliente"],
        ["Fornecimento das válvulas para o lançador e recebedor.", "cliente"],
        ["Fornecimento dos instrumentos dos canhões (manômetro e medidor de vazão).", "cliente"],
        ["Montagem mecânica das adaptações.", "cliente"],
        ["Fornecimento de “spools crossover”.", "cliente"],
      ]],
      ["Fluido de bombeio", [
        ["Fornecimento do fluido (água) de bombeio.", "cliente"],
        ["Tancagem para recebimento e tratamento do fluido bombeado.", "cliente"],
      ]],
      ["Tratamento de resíduos", [
        ["Coleta de resíduos gerados na abertura dos lançadores e recebedores, feita por dispositivo de sucção.", "cliente"],
        ["Contingência para tratamento e descarte dos resíduos.", "cliente"],
      ]],
      ["Operação de bombeio", [
        ["Controle do processo de bombeio.", "cliente"],
        ["Trabalhos mecânicos.", "cliente"],
        ["Rastreamento dos pigs.", "asp"],
      ]],
      ["Local de trabalho", [
        ["Disponibilizar local seguro para guarda dos equipamentos após o horário de trabalho.", "cliente"],
        ["Emissão de ART.", "asp"],
      ]],
    ),
  ]),
  b("check-seguranca", "checklist", ["geral"], [
    check(["Segurança do trabalho", [
      ["Integração da equipe de trabalho.", "cliente"],
      ["Liberação da PT – Permissão de Trabalho, com a antecedência necessária.", "cliente"],
      ["APR – Análise Preliminar de Riscos.", "ambos"],
      ["PCMSO – Programa de Controle Médico e Saúde Ocupacional.", "asp"],
      ["EPI – Equipamentos de Proteção Individual.", "asp"],
      ["DDS – Diálogo Diário de Segurança.", "asp"],
      ["Acompanhamento e supervisão dos trabalhos.", "ambos"],
    ]]),
  ]),

  // ── Observações dos preços (depois de "Considerado N dias…") ─────────────
  b("precos-limpeza", "precos", ["vro_limpeza"], [
    lista(
      "A produtividade apontada foi baseada em premissas, podendo variar em função da compactação de sedimentos, pedaços de concreto e outros materiais encontrados no fundo;",
      "O trabalho de limpeza não se baseia em “torta seca” ou “peso de sedimentos”, e sim pelo tempo de robô e equipe;",
    ),
  ]),
  bd("precos-torre", "precos", ["limpeza_torre"], [
    lista("Estamos considerando trabalho contínuo de segunda a sábado (exceto domingo);"),
  ]),
  b("precos-batimetria-limpeza", "precos", ["batimetria"], [
    lista("Após a batimetria, a Contratada irá confirmar os valores encontrados e poderá reajustar esta proposta para mais ou para menos, conforme a altura média de sedimentos encontrada;"),
  ]),
  b("precos-costado", "precos", ["costado"], [
    lista("Estimamos uma produtividade diária de 400 m², podendo variar de acordo com o grau de sujidade e a aderência do sedimento ao costado;"),
  ]),
  b("precos-geral", "precos", ["geral"], [
    lista(
      "Caso o projeto exceda o prazo estimado, por razões não motivadas pela ASP, será cobrado o valor conforme a tabela de stand by / diária extra em operação e fora de operação;",
      "Os preços acima não contemplam postagem de documentos no sistema Bancodoc.",
    ),
  ]),

  // ── Fornecimentos ────────────────────────────────────────────────────────
  b("forn-inspecao", "fornecimentos", ["vro_inspecao"], [
    p("**Inspeção visual e batimetria:**"),
    lista("01 Submarino de inspeção;", "01 Sonar;", "01 Conjunto de ferramentas diversas."),
  ]),
  b("forn-limpeza", "fornecimentos", ["vro_limpeza"], [
    p("**Limpeza:**"),
    lista("01 Veículo Remotamente Operado – VRO de limpeza;", "01 Painel de controle do VRO de limpeza;", "01 Câmera de vídeo do VRO de limpeza;", "01 Sonar;", "10 Lances de mangotes de 3” totalizando 100 m;", "01 Válvula de retenção;", "10 Flutuadores para mangotes;", "{talhas} para carga de 250 kg;", "01 Trailer/contêiner equipado;", "01 Gerador a diesel 30 kVA."),
  ]),
  b("forn-torre", "fornecimentos", ["limpeza_torre"], [
    p("**Separação de resíduos:**"),
    lista("01 Dispositivo de separação de sólidos;", "01 Estação de bombeamento de polímero;", "Bags filtrantes para {volume} de resíduos;", "Bomba de retorno da água limpa."),
  ]),
  b("forn-costado", "fornecimentos", ["costado"], [
    p("**Limpeza externa de costado:**"),
    lista("01 Robô utilitário;", "01 Braço oscilante;", "01 Bomba de alta pressão;", "150 m de mangueira de alta pressão."),
  ]),
  b("forn-duto", "fornecimentos", ["duto"], [
    p("**Inspeção visual:**"),
    lista("01 Robô crawler RI 6 – VRO de inspeção visual."),
  ]),
  b("forn-pig", "fornecimentos", ["pig"], [
    p("**Limpeza e inspeção do duto:**"),
    lista("Pigs de limpeza (espuma e escova) e pig placa;", "Sistema de rastreamento dos pigs."),
  ]),
  b("forn-pig-mfl", "fornecimentos", ["pig_inspecao"], [
    lista("Ferramenta de inspeção MFL (Magnetic Flux Leakage)."),
  ]),

  // ── Termos e condições (cláusulas fixas, depois do pagamento) ────────────
  b("termos-geral", "termos", ["geral"], [
    p("No caso de ocorrerem imprevistos que possam interromper os serviços, não motivados pela ASP, fica estabelecido que o tempo necessário para solução e retomada dos serviços será acrescido ao prazo total estimado, sendo cabível a cobrança de stand by, conforme o item Stand by / Diária extra."),
    p("Se, por algum imprevisto não motivado pela ASP Serviços Industriais, o serviço não puder ser realizado, será cobrado 50% do valor total desta proposta a título de mobilização de pessoal e equipamentos."),
  ]),

  // ── Histórico e capacidade da ASP ────────────────────────────────────────
  bd("historico-asp", "historico", ["vro"], [
    p("A ASP Serviços Industriais Ltda. atua há mais de 20 anos no segmento de serviços industriais, atendendo empresas de grande porte em todo o território nacional e também no mercado internacional. A empresa é pioneira na aplicação de tecnologias robotizadas para inspeção e limpeza robotizada de tanques, possibilitando a execução dos serviços com os ativos em operação."),
    p("Entre suas principais soluções estão a inspeção visual, batimetria e limpeza robotizada de reservatórios de água potável, água bruta, água gelada, combate a incêndio e torres de resfriamento."),
    p("Ao longo de sua trajetória, a ASP construiu uma carteira de clientes composta por empresas de referência nos segmentos químico, petroquímico, petróleo e gás, saneamento, mineração, logística e indústria, incluindo Dow, Braskem, BASF, Bayer, Alpek, Yara, Petrobras, Vibra, BRK, Sabesp, Grupo Águas do Brasil, Ultracargo, Odfjell Terminals, Ageo, Innova e Nacional Gás, entre outras."),
    p("A ASP possui contratos recorrentes com empresas de grande porte para a realização de limpeza robotizada de reservatórios de água potável. Ao longo de sua atuação, também acumulou experiência na execução de limpeza robotizada de torres de resfriamento em operação, tanques de água bruta e tanques destinados ao combate a incêndio, demonstrando sua capacidade técnica e experiência na execução de serviços em diferentes tipos de ativos e condições operacionais."),
  ]),

  // ── Fotos no final ───────────────────────────────────────────────────────
  b("anexo-vro", "anexos", ["vro_inspecao"], [
    img("VRO para inspeção visual e batimetria", ["vro-operacao-1"], ["vro-operacao-2"]),
  ]),
  b("anexo-limpeza", "anexos", ["vro_limpeza"], [
    img(undefined, ["anexo-vro-sedimento", "VRO de limpeza em cima do sedimento"], ["anexo-vro-operacao", "VRO em operação"], ["anexo-reservatorio-limpo", "Reservatório limpo"]),
  ]),
  b("anexo-torre", "anexos", ["limpeza_torre"], [
    img(undefined, ["anexo-pau-de-carga", "Exemplo de instalação do pau de carga"], ["anexo-separador", "Separador de resíduos sólidos"], ["anexo-manifold", "Manifold"]),
  ]),
  b("anexo-unidade-movel", "anexos", ["vro"], [
    img(undefined, ["unidade-movel", "Unidade móvel de inspeção/Sala de inspeção"]),
  ]),
];
