<?php
declare(strict_types=1);

/**
 * Casamata Clube de Tiro e Caça — MySQL PDO Persistence Layer (Hostinger Apache + PHP 8+)
 * Reads credentials strictly from server-side .env / environment variables (never hardcoded).
 */

function casamata_load_env(): void {
  static $loaded = false;
  if ($loaded) return;
  $loaded = true;

  $envPath = dirname(__DIR__) . '/.env';
  if (!is_file($envPath) || !is_readable($envPath)) {
    return;
  }

  $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
  if (!is_array($lines)) return;

  foreach ($lines as $line) {
    $trimmed = trim($line);
    if ($trimmed === '' || str_starts_with($trimmed, '#')) continue;
    $pos = strpos($trimmed, '=');
    if ($pos === false) continue;

    $key = trim(substr($trimmed, 0, $pos));
    $val = trim(substr($trimmed, $pos + 1));
    if ($key === '') continue;

    if (
      (str_starts_with($val, '"') && str_ends_with($val, '"')) ||
      (str_starts_with($val, "'") && str_ends_with($val, "'"))
    ) {
      $val = substr($val, 1, -1);
    }

    if (getenv($key) === false && !isset($_ENV[$key])) {
      $_ENV[$key] = $val;
      $_SERVER[$key] = $val;
      putenv($key . '=' . $val);
    }
  }
}

function casamata_env(string $key, string $default = ''): string {
  casamata_load_env();
  $val = $_ENV[$key] ?? $_SERVER[$key] ?? getenv($key);
  if ($val === false || $val === null) return $default;
  return trim((string)$val);
}

function casamata_is_mysql_configured(): bool {
  return casamata_env('MYSQL_HOST') !== ''
    && casamata_env('MYSQL_DATABASE') !== ''
    && casamata_env('MYSQL_USER') !== ''
    && casamata_env('MYSQL_PASSWORD') !== '';
}

function casamata_pdo(): PDO {
  static $pdo = null;
  if ($pdo instanceof PDO) return $pdo;

  casamata_load_env();
  $host = casamata_env('MYSQL_HOST', 'localhost');
  $port = casamata_env('MYSQL_PORT', '3306');
  $dbName = casamata_env('MYSQL_DATABASE');
  $user = casamata_env('MYSQL_USER');
  $pass = casamata_env('MYSQL_PASSWORD');

  if ($host === '' || $dbName === '' || $user === '' || $pass === '') {
    throw new RuntimeException(
      'Banco de dados MySQL não configurado no servidor. Crie o arquivo .env na raiz da hospedagem com MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER e MYSQL_PASSWORD.'
    );
  }

  $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $dbName);
  try {
    $pdo = new PDO($dsn, $user, $pass, [
      PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
      PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
      PDO::ATTR_EMULATE_PREPARES => false,
    ]);
  } catch (Throwable $e) {
    throw new RuntimeException(
      'Não foi possível conectar ao banco de dados MySQL configurado no servidor. Verifique usuário, senha, host e nome do banco no arquivo .env.'
    );
  }

  $pdo->exec("
    CREATE TABLE IF NOT EXISTS `casamata_app_state` (
      `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY,
      `payload` LONGTEXT NOT NULL,
      `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  ");

  return $pdo;
}

function casamata_default_site_settings(): array {
  return [
    'clubHours' => 'Terça a Domingo: 09h00 às 21h00',
    'footerDescription' => 'Clube de tiro esportivo, escola de formação, armaria especializada e loja técnica em Betim — Minas Gerais.',
    'heroEyebrow' => 'Betim · Minas Gerais · Estande Indoor & Armaria',
    'heroTitle' => 'Casamata Clube de Tiro e Caça',
    'heroSubtitle' => 'Estrutura completa para tiro esportivo, formação com instrutores credenciados, armaria de precisão, loja técnica e controle integrado de habitualidades e provas.',
    'heroStats' => [
      ['value' => '10 Pistas', 'label' => 'Estande indoor climatizado com alvos automatizados'],
      ['value' => '100% Credenciado', 'label' => 'Instrutores IAT PF e arbitragem CBTP'],
      ['value' => 'Armaria Própria', 'label' => 'Manutenção, customização e rastreio completo'],
      ['value' => 'Ter a Dom', 'label' => 'Aberto das 09h às 21h em Betim — MG'],
    ],
    'pillarsTitle' => '01. Estrutura, Armaria e Formação',
    'pillarsSubtitle' => 'Serviços dedicados a filiados, competidores e iniciantes com acompanhamento técnico.',
    'pillarInfraImageUrl' => '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
    'pillarInfraEyebrow' => 'Infraestrutura · Betim / MG',
    'pillarInfraTitle' => 'Estandes Indoor, Sala de Aula e Lounge de Convivência',
    'pillarInfraDesc' => 'Acústica tratada, exaustão de alta vazão, baias individuais em aço balístico e lounge climatizado para receber atletas e familiares.',
    'pillarArmariaImageUrl' => '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
    'pillarArmariaEyebrow' => 'Armaria Especializada',
    'pillarArmariaTitle' => 'Manutenção, Customização e Agendamento de Envio',
    'pillarArmariaDesc' => 'Solicite orçamento online ou agende a entrega do seu equipamento com protocolo completo de CRAF, SIGMA e SINARM.',
    'pillarInstructorsTitle' => 'Instrutores Credenciados e Cursos Práticos',
    'pillarInstructorsDesc' => 'Conheça os currículos da nossa equipe e garanta vaga nas próximas turmas de pistola, precisão e armas longas.',
    'instructorsEyebrow' => 'Corpo Técnico Casamata',
    'instructorsTitle' => 'Instrutores Credenciados',
    'instructorsSubtitle' => 'Nossa equipe reúne profissionais credenciados pela Polícia Federal, árbitros desportivos e especialistas em segurança no estande.',
    'infrastructureEyebrow' => 'Unidade Betim · Angola',
    'infrastructureTitle' => 'Infraestrutura Casamata',
    'infrastructureSubtitle' => 'Cada ambiente foi projetado para unir rigor técnico, conforto para toda a família e segurança certificada pelos órgãos reguladores.',
    'infrastructureSpaces' => [
      [
        'id' => 'inf-1',
        'title' => '01. Estande Indoor de 10 Pistas Automatizadas',
        'subtitle' => 'Segurança balística, conforto térmico e acústico',
        'description' => 'Baias individuais revestidas em aço balístico com iluminação direcional sem reflexo, transportadores motorizados de alvos até 25 metros, piso antiderrapante e sistema contínuo de renovação e filtragem de ar.',
        'imageUrl' => '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
      ],
      [
        'id' => 'inf-2',
        'title' => '02. Lounge Climatizado, Recepção e Sala de Aula',
        'subtitle' => 'Acolhimento para filiados, convidados e familiares',
        'description' => 'Recepção integrada com controle digital de comandas, área de convivência com visão panorâmica para o ambiente de treinamento e sala de aula equipada com recursos audiovisuais para cursos teóricos e briefings.',
        'imageUrl' => '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
      ],
      [
        'id' => 'inf-3',
        'title' => '03. Oficina de Armaria e Cofre de Alta Segurança',
        'subtitle' => 'Manutenção técnica e guarda controlada',
        'description' => 'Bancada profissional equipada com paquímetros, torquímetros, cuba ultrassônica e ferramentas dedicadas. Controle rigoroso de entrada, movimentação e entrega de armas vinculadas a CRAF, SIGMA e SINARM.',
        'imageUrl' => '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
      ],
    ],
    'contactEyebrow' => 'Atendimento Casamata',
    'contactTitle' => 'Fale Conosco',
    'contactSubtitle' => 'Tire dúvidas sobre filiação, cursos, visitas acompanhadas, documentação CR ou loja virtual.',
    'mapAddressLabel' => 'Av. Edmeia Mattos Lazzarotti, 1101 · Betim - MG',
  ];
}

function casamata_default_payment_config(string $now): array {
  return [
    'razaoSocial' => 'CASAMATA CLUBE DE TIRO E CACA LTDA',
    'nomeFantasia' => 'Casamata Clube de Tiro e Caça',
    'cnpj' => '42.815.903/0001-68',
    'inscricaoEstadual' => '004281590.00-12',
    'emailFinanceiro' => 'financeiro@casamataclubedetiro.com.br',
    'telefoneFinanceiro' => '(31) 9 9702-1160',
    'cepOrigem' => '32604-225',
    'enderecoOrigem' => 'Av. Edmeia Mattos Lazzarotti, 1101 - Angola',
    'cidadeOrigem' => 'Betim',
    'ufOrigem' => 'MG',
    'bancoCodigo' => '323',
    'bancoNome' => 'Mercado Pago - IP Representações Ltda.',
    'agencia' => '0001',
    'conta' => '7845129',
    'contaDigito' => '0',
    'tipoConta' => 'corrente',
    'titularConta' => 'CASAMATA CLUBE DE TIRO E CACA LTDA',
    'chavePix' => '42.815.903/0001-68',
    'tipoChavePix' => 'cnpj',
    'mercadoPagoAtivo' => true,
    'mercadoPagoAmbiente' => 'sandbox',
    'mercadoPagoPublicKey' => '',
    'mercadoPagoCollectorId' => '',
    'mercadoPagoStatementDescriptor' => 'CASAMATA',
    'aceitaPix' => true,
    'aceitaCartao' => true,
    'aceitaBoleto' => true,
    'descontoPixPercentual' => 5,
    'maxParcelas' => 12,
    'maxParcelasSemJuros' => 6,
    'freteGratisAcimaDe' => 499,
    'retiradaLocalAtiva' => true,
    'prazoRetiradaLocal' => 'Disponível em até 2 horas úteis na Recepção (Betim - MG)',
    'freteMotoboyAtivo' => true,
    'valorMotoboyRegiao' => 24.9,
    'freteBasePacMg' => 21.9,
    'freteBaseSedexMg' => 34.9,
    'freteBasePacSudeste' => 29.9,
    'freteBaseSedexSudeste' => 49.9,
    'freteBasePacOutros' => 42.9,
    'freteBaseSedexOutros' => 74.9,
    'freteAdicionalPorKg' => 6.5,
    'updatedAt' => $now,
  ];
}

function casamata_create_seed_db(): array {
  $now = gmdate('Y-m-d\TH:i:s.000\Z');
  return [
    'adminClaimed' => false,
    'settings' => array_merge(casamata_default_site_settings(), [
      'activeTheme' => 'padrao',
      'announcementText' => 'Horário de funcionamento: Terça a Domingo das 09h às 21h — Agende sua pista ou curso!',
      'clubPhone' => '(31) 9 9702-1160',
      'clubWhatsapp' => '5531997021160',
      'clubEmail' => 'contato@casamataclubedetiro.com.br',
      'clubAddress' => 'Av. Edmeia Mattos Lazzarotti, 1101, Angola, CEP 32604-225 - Betim | Minas Gerais',
      'wolfInteractiveEnabled' => true,
      'updatedAt' => $now,
    ]),
    'users' => [
      [
        'id' => 'usr-admin-1',
        'nome' => 'Maerllen Cezar de Carvalho Lima',
        'email' => 'maerllen@gmail.com',
        'cpf' => '733.636.421-72',
        'telefone' => '(31) 9 9702-1160',
        'numeroFiliacao' => 'CM-0001',
        'crNumero' => 'CR-310001-MG',
        'crValidade' => '2029-12-31',
        'roles' => ['administrador'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
      [
        'id' => 'usr-filiado-1',
        'nome' => 'Carlos Eduardo Mendonça',
        'email' => 'carlos.mendonca@exemplo.com.br',
        'cpf' => '123.456.789-01',
        'telefone' => '(31) 9 8841-2201',
        'numeroFiliacao' => 'CM-1042',
        'crNumero' => 'CR-482910-4RM',
        'crValidade' => '2028-08-15',
        'roles' => ['filiado'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
      [
        'id' => 'usr-filiado-2',
        'nome' => 'Fernanda Alves Teixeira',
        'email' => 'fernanda.teixeira@exemplo.com.br',
        'cpf' => '234.567.890-12',
        'telefone' => '(31) 9 9120-3344',
        'numeroFiliacao' => 'CM-1088',
        'crNumero' => 'CR-519044-4RM',
        'crValidade' => '2029-03-20',
        'roles' => ['filiado'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
      [
        'id' => 'usr-instrutor-1',
        'nome' => 'Marcos Vinícius Rocha',
        'email' => 'marcos.instrutor@casamataclubedetiro.com.br',
        'cpf' => '345.678.901-23',
        'telefone' => '(31) 9 9450-1122',
        'numeroFiliacao' => 'CM-0105',
        'roles' => ['instrutor', 'filiado'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
      [
        'id' => 'usr-recepcao-1',
        'nome' => 'Juliana Costa Ribeiro',
        'email' => 'recepcao@casamataclubedetiro.com.br',
        'cpf' => '456.789.012-34',
        'telefone' => '(31) 9 9702-1161',
        'roles' => ['recepcao', 'venda'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
      [
        'id' => 'usr-armeiro-1',
        'nome' => 'Roberto Nogueira (Armaria)',
        'email' => 'armaria@casamataclubedetiro.com.br',
        'cpf' => '567.890.123-45',
        'telefone' => '(31) 9 9702-1162',
        'roles' => ['armeiro'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
      [
        'id' => 'usr-mkt-1',
        'nome' => 'Camila Duarte (Marketing)',
        'email' => 'marketing@casamataclubedetiro.com.br',
        'cpf' => '678.901.234-56',
        'telefone' => '(31) 9 9702-1163',
        'roles' => ['marketing'],
        'ativo' => true,
        'passwordHash' => '',
        'createdAt' => $now,
      ],
    ],
    'instructors' => [
      [
        'id' => 'inst-1',
        'nome' => 'Marcos Vinícius Rocha',
        'especialidade' => 'Instrutor Chefe — Pistola & Tiro Defensivo',
        'registro' => 'IAT Credenciado PF · CR 4ª RM',
        'descricao' => 'Mais de 14 anos de experiência em formação de atiradores esportivos, segurança operacional e preparação para provas de IPSC e IDSC.',
        'curriculo' => [
          'Instrutor de Armamento e Tiro (IAT) credenciado pela Polícia Federal',
          'Campeão Mineiro de IPSC Produção (2023 e 2024)',
          'Especialista em Baixa Luminosidade e Saque Velado',
          'Mais de 1.800 alunos formados em cursos básicos e avançados',
        ],
        'fotoUrl' => '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg',
      ],
      [
        'id' => 'inst-2',
        'nome' => 'Helena Vasconcelos',
        'especialidade' => 'Tiro de Precisão & Formação Feminina',
        'registro' => 'IAT Credenciado · Árbitra CBTP',
        'descricao' => 'Especializada em fundamentos de visada, controle de gatilho e capacitação para iniciantes e turmas femininas com metodologia progressiva.',
        'curriculo' => [
          'Árbitra Nacional NROI / CBTP',
          'Instrutora de Fundamentos de Precisão em Pistola e Carabina .22LR',
          'Coordenadora do Programa Alcateia Feminina no Casamata',
          'Formação em Atendimento Pré-Hospitalar Tático (APH)',
        ],
        'fotoUrl' => '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
      ],
      [
        'id' => 'inst-3',
        'nome' => 'Sgt. Ricardo Alvarenga (R/1)',
        'especialidade' => 'Armas Longas, Espingarda Cal. 12 & Combate',
        'registro' => 'Instrutor Tático · 22 anos de serviço',
        'descricao' => 'Atuação voltada para manuseio seguro de carabinas, espingardas táticas calibre 12, transições de arma e gestão de panes sob pressão.',
        'curriculo' => [
          'Curso de Operações Táticas e Manuseio de Armas Longas',
          'Instrutor de Espingarda Calibre 12 e Carabina Tática',
          'Especialista em Manutenção de 1º Escalão e Segurança de Estande',
        ],
        'fotoUrl' => '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
      ],
    ],
    'courses' => [
      [
        'id' => 'crs-1',
        'titulo' => 'Curso Básico de Pistola — Fundamentos e Segurança',
        'categoria' => 'Iniciantes',
        'data' => '2026-12-19',
        'horario' => '08:30 às 13:00',
        'cargaHoraria' => '5 horas (Teórica + Prática)',
        'instrutorNome' => 'Marcos Vinícius Rocha',
        'valorSocio' => 320,
        'valorNaoSocio' => 450,
        'vagasTotais' => 12,
        'vagasOcupadas' => 7,
        'descricao' => 'Ideal para quem busca o primeiro contato seguro com pistolas semiautomáticas. Inclui 50 disparos, alvo oficial, proteção auditiva e certificado Casamata.',
        'imagemUrl' => '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg',
        'status' => 'aberto',
      ],
      [
        'id' => 'crs-2',
        'titulo' => 'Clínica de IPSC & Transição de Alvos',
        'categoria' => 'Esportivo',
        'data' => '2026-12-26',
        'horario' => '09:00 às 15:00',
        'cargaHoraria' => '6 horas',
        'instrutorNome' => 'Helena Vasconcelos',
        'valorSocio' => 480,
        'valorNaoSocio' => 620,
        'vagasTotais' => 10,
        'vagasOcupadas' => 6,
        'descricao' => 'Otimize deslocamento, leitura de pistas, recarga emergencial e cadência de tiros em pistas padronizadas CBTP.',
        'imagemUrl' => '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        'status' => 'aberto',
      ],
      [
        'id' => 'crs-3',
        'titulo' => 'Operação de Carabina & Espingarda Calibre 12',
        'categoria' => 'Armas Longas',
        'data' => '2027-01-09',
        'horario' => '08:00 às 14:00',
        'cargaHoraria' => '6 horas',
        'instrutorNome' => 'Sgt. Ricardo Alvarenga (R/1)',
        'valorSocio' => 540,
        'valorNaoSocio' => 690,
        'vagasTotais' => 8,
        'vagasOcupadas' => 3,
        'descricao' => 'Posturas de tiro com arma longa, recarga tática, zeragem de mira óptica e solução de panes em pista fechada.',
        'imagemUrl' => '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        'status' => 'em-breve',
      ],
    ],
    'courseEnrollments' => [],
    'calendarEvents' => [
      [
        'id' => 'evt-1',
        'titulo' => 'Funcionamento Normal do Estande',
        'categoria' => 'funcionamento',
        'data' => '2026-12-10',
        'horarioInicio' => '09:00',
        'horarioFim' => '21:00',
        'local' => 'Estandes Indoor 1 a 10',
        'descricao' => 'Pistas abertas para filiados, convidados acompanhados e visitantes agendados.',
        'createdBy' => 'Recepção Casamata',
      ],
      [
        'id' => 'evt-2',
        'titulo' => '5ª Etapa Campeonato Mineiro de Precisão',
        'categoria' => 'etapa',
        'data' => '2026-12-12',
        'horarioInicio' => '08:00',
        'horarioFim' => '17:00',
        'local' => 'Estande Principal Casamata — Betim',
        'descricao' => 'Etapa oficial válida para ranking anual e comprovação de habitualidade de nível II.',
        'createdBy' => 'Marketing Casamata',
      ],
    ],
    'storeProducts' => [
      [
        'id' => 'prd-1',
        'nome' => 'Pistola G3 Toro Cal. 9x19mm — Preta Fosca',
        'categoria' => 'Armas',
        'descricao' => 'Sistema optic ready, 3 carregadores de 17 tiros, acabamento Tenifer de alta resistência. Venda mediante documentação CR/SINARM.',
        'preco' => 4890,
        'precoPromocional' => 4590,
        'fotoUrl' => '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        'formasPagamento' => ['PIX (5% desc.)', 'Cartão até 12x', 'Débito', 'Transferência'],
        'estoque' => 4,
        'destaque' => true,
        'calibreOuEspecificacao' => '9x19mm · Cano 4"',
        'sku' => 'CM-0001',
        'pesoKg' => 1.8,
        'alturaCm' => 12,
        'larguraCm' => 18,
        'comprimentoCm' => 24,
        'produtoControlado' => true,
        'visivelNaLoja' => true,
        'criadoPorRole' => 'venda',
        'createdAt' => $now,
      ],
      [
        'id' => 'prd-2',
        'nome' => 'Caixa Munição 9x19mm Luger ETOG 124gr (50 un.)',
        'categoria' => 'Munições',
        'descricao' => 'Munição original de fábrica para treino e competição esportiva, excelente constância balística.',
        'preco' => 365,
        'precoPromocional' => 339,
        'fotoUrl' => '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        'formasPagamento' => ['PIX', 'Cartão até 6x', 'Débito', 'Dinheiro'],
        'estoque' => 42,
        'destaque' => true,
        'calibreOuEspecificacao' => '9x19mm · 50 unidades',
        'sku' => 'CM-0002',
        'pesoKg' => 0.9,
        'alturaCm' => 12,
        'larguraCm' => 18,
        'comprimentoCm' => 24,
        'produtoControlado' => true,
        'visivelNaLoja' => true,
        'criadoPorRole' => 'venda',
        'createdAt' => $now,
      ],
      [
        'id' => 'prd-3',
        'nome' => 'Abafador Eletrônico Tático Slim Pro NRR 24dB',
        'categoria' => 'Equipamentos',
        'descricao' => 'Amplificação de voz ambiente com corte automático instantâneo acima de 82dB. Perfil baixo para armas longas.',
        'preco' => 490,
        'precoPromocional' => 429,
        'fotoUrl' => '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        'formasPagamento' => ['PIX', 'Cartão até 10x', 'Débito'],
        'estoque' => 15,
        'destaque' => true,
        'calibreOuEspecificacao' => 'NRR 24dB · Verde Oliva',
        'sku' => 'CM-0003',
        'pesoKg' => 0.75,
        'alturaCm' => 12,
        'larguraCm' => 18,
        'comprimentoCm' => 24,
        'produtoControlado' => false,
        'visivelNaLoja' => true,
        'criadoPorRole' => 'venda',
        'createdAt' => $now,
      ],
      [
        'id' => 'prd-4',
        'nome' => 'Camisa Polo Dry-Fit Oficial Casamata Alcateia',
        'categoria' => 'Vestuário',
        'descricao' => 'Tecido tecnológico com proteção UV50+, brasão Casamata bordado em alta definição e corte ergonômico.',
        'preco' => 159,
        'fotoUrl' => '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
        'formasPagamento' => ['PIX', 'Cartão até 4x', 'Débito', 'Dinheiro'],
        'estoque' => 28,
        'calibreOuEspecificacao' => 'Tamanhos P ao GG',
        'sku' => 'CM-0004',
        'pesoKg' => 0.35,
        'alturaCm' => 12,
        'larguraCm' => 18,
        'comprimentoCm' => 24,
        'produtoControlado' => false,
        'visivelNaLoja' => true,
        'criadoPorRole' => 'venda',
        'createdAt' => $now,
      ],
      [
        'id' => 'prd-7',
        'nome' => 'Revisão Completa + Limpeza Ultrassônica e Lubrificação',
        'categoria' => 'Serviços de Armaria',
        'descricao' => 'Desmontagem de 3º escalão, banho ultrassônico, inspeção de molas, percussor e teste funcional em bancada.',
        'preco' => 220,
        'fotoUrl' => '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        'formasPagamento' => ['PIX', 'Cartão até 3x', 'Débito', 'Dinheiro'],
        'estoque' => 99,
        'calibreOuEspecificacao' => 'Prazo médio: 48h úteis',
        'sku' => 'CM-0005',
        'pesoKg' => 0.2,
        'alturaCm' => 12,
        'larguraCm' => 18,
        'comprimentoCm' => 24,
        'produtoControlado' => false,
        'visivelNaLoja' => true,
        'criadoPorRole' => 'armeiro',
        'createdAt' => $now,
      ],
    ],
    'mediaItems' => [
      [
        'id' => 'med-1',
        'titulo' => 'Etapa Regional IPSC — Melhores Momentos',
        'tipo' => 'foto',
        'categoria' => 'competicao',
        'url' => '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        'data' => '2026-11-22',
        'descricao' => 'Registro das pistas dinâmicas disputadas no estande principal em Betim.',
      ],
    ],
    'gunsmithSchedules' => [],
    'gunsmithOrders' => [],
    'consumptionItems' => [
      [
        'id' => 'cit-1',
        'nome' => 'Munição 9x19mm Recarregada',
        'setor' => 'estande',
        'tipoRegistro' => 'consumo',
        'valorSocio' => 5.5,
        'valorVisitante' => 6.5,
        'valorConvidado' => 5.5,
        'estoque' => 2500,
        'consumivel' => true,
        'categoria' => 'Munição',
        'createdBy' => 'Diretoria Casamata',
      ],
      [
        'id' => 'cit-4',
        'nome' => 'Alvo Oficial 4 Cores / IPSC Papelão',
        'setor' => 'estande',
        'tipoRegistro' => 'consumo',
        'valorSocio' => 8.0,
        'valorVisitante' => 12.0,
        'valorConvidado' => 10.0,
        'estoque' => 400,
        'consumivel' => true,
        'categoria' => 'Alvos',
        'createdBy' => 'Recepção Casamata',
      ],
      [
        'id' => 'cit-8',
        'nome' => 'Kit Limpeza e Lubrificação Técnica (Insumos Armaria)',
        'setor' => 'armaria',
        'tipoRegistro' => 'consumo',
        'valorSocio' => 65.0,
        'valorVisitante' => 85.0,
        'valorConvidado' => 75.0,
        'estoque' => 40,
        'consumivel' => true,
        'categoria' => 'Insumos de Armaria',
        'fotoUrl' => '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        'createdBy' => 'Roberto Nogueira (Armaria)',
      ],
      [
        'id' => 'cit-9',
        'nome' => 'Limpeza Completa & Inspeção de Bancada',
        'setor' => 'armaria',
        'tipoRegistro' => 'servico',
        'valorSocio' => 120.0,
        'valorVisitante' => 160.0,
        'valorConvidado' => 140.0,
        'estoque' => 999,
        'consumivel' => false,
        'categoria' => 'Serviço de Armaria',
        'fotoUrl' => '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        'createdBy' => 'Roberto Nogueira (Armaria)',
      ],
    ],
    'stockEntries' => [],
    'comandas' => [],
    'competitionResults' => [],
    'habitualidades' => [],
    'supportTickets' => [],
    'documents' => [],
    'contactMessages' => [],
    'newsletterSubscribers' => [],
    'paymentConfig' => casamata_default_payment_config($now),
    'ecommerceOrders' => [],
  ];
}

function casamata_normalize_db(array $db): array {
  $now = gmdate('Y-m-d\TH:i:s.000\Z');
  $defaults = casamata_default_site_settings();
  $settings = is_array($db['settings'] ?? null) ? $db['settings'] : [];
  $db['settings'] = array_merge($defaults, $settings);
  if (empty($db['settings']['heroStats']) || !is_array($db['settings']['heroStats'])) {
    $db['settings']['heroStats'] = $defaults['heroStats'];
  }
  if (!isset($db['settings']['infrastructureSpaces']) || !is_array($db['settings']['infrastructureSpaces'])) {
    $db['settings']['infrastructureSpaces'] = $defaults['infrastructureSpaces'];
  }

  $arrayKeys = [
    'users', 'instructors', 'courses', 'courseEnrollments', 'calendarEvents',
    'storeProducts', 'mediaItems', 'gunsmithSchedules', 'gunsmithOrders',
    'consumptionItems', 'stockEntries', 'comandas', 'competitionResults',
    'habitualidades', 'supportTickets', 'documents', 'contactMessages',
    'newsletterSubscribers', 'ecommerceOrders',
  ];
  foreach ($arrayKeys as $k) {
    if (!isset($db[$k]) || !is_array($db[$k])) {
      $db[$k] = [];
    }
  }

  $db['paymentConfig'] = array_merge(
    casamata_default_payment_config($now),
    is_array($db['paymentConfig'] ?? null) ? $db['paymentConfig'] : []
  );

  foreach ($db['consumptionItems'] as &$item) {
    $item['setor'] = (($item['setor'] ?? '') === 'armaria') ? 'armaria' : 'estande';
    if (($item['tipoRegistro'] ?? '') !== 'consumo' && ($item['tipoRegistro'] ?? '') !== 'servico') {
      $item['tipoRegistro'] = !empty($item['consumivel']) ? 'consumo' : 'servico';
    }
  }
  unset($item);

  $defaultSubByCat = [
    'Armas' => 'Pistolas',
    'Munições' => '9mm',
    'Equipamentos' => 'Abafadores & Proteção',
    'Vestuário' => 'Camisas & Polos',
    'Cutelaria' => 'Facas Bushcraft',
    'Para armas' => 'Coldres Kydex',
    'Serviços de Armaria' => 'Limpeza & Revisão',
    'Peças de Armaria' => 'Molas & Percussores',
  ];
  foreach ($db['storeProducts'] as $idx => &$p) {
    $cat = $p['categoria'] ?? '';
    if (empty($p['subcategoria'])) $p['subcategoria'] = $defaultSubByCat[$cat] ?? 'Geral';
    if (!isset($p['galeriaMidia']) || !is_array($p['galeriaMidia'])) $p['galeriaMidia'] = [];
    if (!isset($p['tamanhos']) || !is_array($p['tamanhos'])) $p['tamanhos'] = [];
    if (!isset($p['cores']) || !is_array($p['cores'])) $p['cores'] = [];
    if (!isset($p['caracteristicas']) || !is_array($p['caracteristicas'])) {
      $p['caracteristicas'] = [
        ['label' => 'Categoria', 'valor' => $cat],
      ];
    }
    if (empty($p['garantia'])) {
      $p['garantia'] = ($cat === 'Serviços de Armaria')
        ? 'Garantia técnica de 90 dias sobre a mão de obra realizada pela Armaria Casamata.'
        : 'Garantia legal de 90 dias + suporte oficial do fabricante e assistência na Loja Casamata.';
    }
    if (!isset($p['avaliacoes']) || !is_array($p['avaliacoes'])) $p['avaliacoes'] = [];
    if (empty($p['sku'])) $p['sku'] = 'CM-' . str_pad((string)($idx + 1), 4, '0', STR_PAD_LEFT);
    if (!isset($p['pesoKg']) || (float)$p['pesoKg'] <= 0) $p['pesoKg'] = 0.5;
    if (!isset($p['alturaCm'])) $p['alturaCm'] = 12;
    if (!isset($p['larguraCm'])) $p['larguraCm'] = 18;
    if (!isset($p['comprimentoCm'])) $p['comprimentoCm'] = 24;
    if (!isset($p['produtoControlado'])) {
      $p['produtoControlado'] = ($cat === 'Armas' || $cat === 'Munições');
    }
  }
  unset($p);

  $db['adminClaimed'] = !empty($db['adminClaimed']);
  return $db;
}

function casamata_load_db(PDO $pdo, bool $forUpdate = false): array {
  $sql = 'SELECT payload FROM casamata_app_state WHERE id = ? LIMIT 1' . ($forUpdate ? ' FOR UPDATE' : '');
  $stmt = $pdo->prepare($sql);
  $stmt->execute([1]);
  $row = $stmt->fetch();

  if ($row && isset($row['payload']) && is_string($row['payload'])) {
    $decoded = json_decode($row['payload'], true);
    if (is_array($decoded)) {
      return casamata_normalize_db($decoded);
    }
  }

  $seed = casamata_normalize_db(casamata_create_seed_db());
  casamata_save_db($pdo, $seed);
  return $seed;
}

function casamata_mysql_date(?string $val): ?string {
  if (!$val) return null;
  $s = trim($val);
  if (preg_match('/^\d{4}-\d{2}-\d{2}/', $s)) return substr($s, 0, 10);
  return null;
}

function casamata_mysql_time(?string $val, string $fallback = '09:00:00'): string {
  if (!$val) return $fallback;
  if (preg_match('/^(\d{2}):(\d{2})(?::(\d{2}))?/', trim($val), $m)) {
    return $m[1] . ':' . $m[2] . ':' . ($m[3] ?? '00');
  }
  return $fallback;
}

function casamata_mysql_datetime(?string $val): ?string {
  if (!$val) return null;
  $s = trim($val);
  if (preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/', $s)) {
    return strlen($s) === 16 ? $s . ':00' : $s;
  }
  $ts = strtotime($s);
  if ($ts === false) return null;
  return gmdate('Y-m-d H:i:s', $ts);
}

function casamata_delete_missing(PDO $pdo, string $table, array $keepIds): void {
  $allowed = [
    'ecommerce_pedido_itens', 'ecommerce_pedidos', 'comanda_itens', 'comandas',
    'estoque_entradas', 'itens_consumo', 'armaria_movimentacoes', 'armaria_ordens',
    'armaria_agendamentos', 'curso_inscricoes', 'cursos', 'chamado_mensagens',
    'chamados', 'resultados_provas', 'habitualidades', 'documentos',
    'calendario_eventos', 'midias', 'instrutores', 'loja_produto_avaliacoes', 'loja_produtos',
    'fale_conosco', 'newsletter', 'usuarios',
  ];
  if (!in_array($table, $allowed, true)) {
    throw new RuntimeException('Tabela inválida para sincronização.');
  }
  $ids = array_values(array_unique(array_filter(array_map('strval', $keepIds), fn($v) => $v !== '')));
  if (count($ids) === 0) {
    $pdo->exec("DELETE FROM `{$table}`");
    return;
  }
  $placeholders = implode(', ', array_fill(0, count($ids), '?'));
  $stmt = $pdo->prepare("DELETE FROM `{$table}` WHERE id NOT IN ({$placeholders})");
  $stmt->execute($ids);
}

function casamata_try_sync(callable $fn): void {
  try {
    $fn();
  } catch (Throwable $e) {
    // Ignore missing optional table; casamata_app_state keeps atomic source of truth
  }
}

function casamata_save_db(PDO $pdo, array $db): void {
  $serialized = json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  if ($serialized === false) {
    throw new RuntimeException('Falha ao serializar dados para o banco MySQL.');
  }

  $stmt = $pdo->prepare(
    'INSERT INTO casamata_app_state (id, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)'
  );
  $stmt->execute([1, $serialized]);

  casamata_sync_normalized_tables($pdo, $db);
}

function casamata_sync_normalized_tables(PDO $pdo, array $db): void {
  $userIds = array_flip(array_map(fn($u) => (string)$u['id'], $db['users'] ?? []));
  $courseIds = array_flip(array_map(fn($c) => (string)$c['id'], $db['courses'] ?? []));
  $itemIds = array_flip(array_map(fn($i) => (string)$i['id'], $db['consumptionItems'] ?? []));
  $storeIds = array_flip(array_map(fn($p) => (string)$p['id'], $db['storeProducts'] ?? []));

  casamata_try_sync(function () use ($pdo, $db) {
    $s = $db['settings'];
    $stmt = $pdo->prepare(
      'INSERT INTO configuracoes_site
        (id, tema_ativo, texto_aviso_topo, telefone_clube, whatsapp_clube, email_clube, endereco_clube,
         horario_clube, descricao_rodape, hero_eyebrow, hero_titulo, hero_subtitulo, hero_stats_json,
         pilares_json, instrutores_eyebrow, instrutores_titulo, instrutores_subtitulo,
         infraestrutura_eyebrow, infraestrutura_titulo, infraestrutura_subtitulo, infraestrutura_espacos_json,
         contato_eyebrow, contato_titulo, contato_subtitulo, mapa_legenda, lobo_interativo_ativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        tema_ativo = VALUES(tema_ativo),
        texto_aviso_topo = VALUES(texto_aviso_topo),
        telefone_clube = VALUES(telefone_clube),
        whatsapp_clube = VALUES(whatsapp_clube),
        email_clube = VALUES(email_clube),
        endereco_clube = VALUES(endereco_clube),
        horario_clube = VALUES(horario_clube),
        descricao_rodape = VALUES(descricao_rodape),
        hero_eyebrow = VALUES(hero_eyebrow),
        hero_titulo = VALUES(hero_titulo),
        hero_subtitulo = VALUES(hero_subtitulo),
        hero_stats_json = VALUES(hero_stats_json),
        pilares_json = VALUES(pilares_json),
        instrutores_eyebrow = VALUES(instrutores_eyebrow),
        instrutores_titulo = VALUES(instrutores_titulo),
        instrutores_subtitulo = VALUES(instrutores_subtitulo),
        infraestrutura_eyebrow = VALUES(infraestrutura_eyebrow),
        infraestrutura_titulo = VALUES(infraestrutura_titulo),
        infraestrutura_subtitulo = VALUES(infraestrutura_subtitulo),
        infraestrutura_espacos_json = VALUES(infraestrutura_espacos_json),
        contato_eyebrow = VALUES(contato_eyebrow),
        contato_titulo = VALUES(contato_titulo),
        contato_subtitulo = VALUES(contato_subtitulo),
        mapa_legenda = VALUES(mapa_legenda),
        lobo_interativo_ativo = VALUES(lobo_interativo_ativo)'
    );
    $stmt->execute([
      1,
      $s['activeTheme'] ?? 'padrao',
      $s['announcementText'] ?? '',
      $s['clubPhone'] ?? '',
      $s['clubWhatsapp'] ?? '',
      $s['clubEmail'] ?? '',
      $s['clubAddress'] ?? '',
      $s['clubHours'] ?? '',
      $s['footerDescription'] ?? null,
      $s['heroEyebrow'] ?? null,
      $s['heroTitle'] ?? null,
      $s['heroSubtitle'] ?? null,
      json_encode($s['heroStats'] ?? [], JSON_UNESCAPED_UNICODE),
      json_encode([
        'pillarsTitle' => $s['pillarsTitle'] ?? '',
        'pillarsSubtitle' => $s['pillarsSubtitle'] ?? '',
        'pillarInfraImageUrl' => $s['pillarInfraImageUrl'] ?? '',
        'pillarInfraEyebrow' => $s['pillarInfraEyebrow'] ?? '',
        'pillarInfraTitle' => $s['pillarInfraTitle'] ?? '',
        'pillarInfraDesc' => $s['pillarInfraDesc'] ?? '',
        'pillarArmariaImageUrl' => $s['pillarArmariaImageUrl'] ?? '',
        'pillarArmariaEyebrow' => $s['pillarArmariaEyebrow'] ?? '',
        'pillarArmariaTitle' => $s['pillarArmariaTitle'] ?? '',
        'pillarArmariaDesc' => $s['pillarArmariaDesc'] ?? '',
        'pillarInstructorsTitle' => $s['pillarInstructorsTitle'] ?? '',
        'pillarInstructorsDesc' => $s['pillarInstructorsDesc'] ?? '',
      ], JSON_UNESCAPED_UNICODE),
      $s['instructorsEyebrow'] ?? null,
      $s['instructorsTitle'] ?? null,
      $s['instructorsSubtitle'] ?? null,
      $s['infrastructureEyebrow'] ?? null,
      $s['infrastructureTitle'] ?? null,
      $s['infrastructureSubtitle'] ?? null,
      json_encode($s['infrastructureSpaces'] ?? [], JSON_UNESCAPED_UNICODE),
      $s['contactEyebrow'] ?? null,
      $s['contactTitle'] ?? null,
      $s['contactSubtitle'] ?? null,
      $s['mapAddressLabel'] ?? null,
      !empty($s['wolfInteractiveEnabled']) ? 1 : 0,
    ]);
  });

  casamata_try_sync(function () use ($pdo) {
    $stmt = $pdo->prepare('INSERT IGNORE INTO perfis (codigo, descricao) VALUES (?, ?)');
    foreach (['administrador', 'filiado', 'consumidor', 'venda', 'marketing', 'recepcao', 'armeiro', 'instrutor'] as $r) {
      $stmt->execute([$r, 'Perfil ' . $r]);
    }
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $uStmt = $pdo->prepare(
      'INSERT INTO usuarios
        (id, nome, email, cpf, telefone, numero_filiacao, cr_numero, cr_validade, senha_hash, ativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nome = VALUES(nome), email = VALUES(email), cpf = VALUES(cpf), telefone = VALUES(telefone),
        numero_filiacao = VALUES(numero_filiacao), cr_numero = VALUES(cr_numero),
        cr_validade = VALUES(cr_validade), senha_hash = VALUES(senha_hash), ativo = VALUES(ativo)'
    );
    $delRole = $pdo->prepare('DELETE FROM usuario_perfis WHERE usuario_id = ?');
    $addRole = $pdo->prepare('INSERT IGNORE INTO usuario_perfis (usuario_id, perfil_codigo) VALUES (?, ?)');
    foreach ($db['users'] as $u) {
      $uStmt->execute([
        $u['id'], $u['nome'], $u['email'], $u['cpf'],
        $u['telefone'] ?? null, $u['numeroFiliacao'] ?? null,
        $u['crNumero'] ?? null, casamata_mysql_date($u['crValidade'] ?? null),
        $u['passwordHash'] ?? '', !empty($u['ativo']) ? 1 : 0,
      ]);
      $delRole->execute([$u['id']]);
      foreach ($u['roles'] ?? [] as $role) {
        $addRole->execute([$u['id'], $role]);
      }
    }
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare(
      'INSERT INTO instrutores (id, nome, especialidade, registro, descricao, curriculo_json, foto_url, ativo, arquivado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nome = VALUES(nome), especialidade = VALUES(especialidade), registro = VALUES(registro),
        descricao = VALUES(descricao), curriculo_json = VALUES(curriculo_json),
        foto_url = VALUES(foto_url), ativo = VALUES(ativo), arquivado = VALUES(arquivado)'
    );
    foreach ($db['instructors'] as $i) {
      $arch = !empty($i['archived']);
      $stmt->execute([
        $i['id'], $i['nome'], $i['especialidade'] ?? '', $i['registro'] ?? null,
        $i['descricao'] ?? '', json_encode($i['curriculo'] ?? [], JSON_UNESCAPED_UNICODE),
        $i['fotoUrl'] ?? null, $arch ? 0 : 1, $arch ? 1 : 0,
      ]);
    }
    casamata_delete_missing($pdo, 'instrutores', array_column($db['instructors'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db, $courseIds) {
    $cStmt = $pdo->prepare(
      'INSERT INTO cursos (id, titulo, categoria, data_curso, horario, carga_horaria, instrutor_nome,
        valor_socio, valor_nao_socio, vagas_totais, vagas_ocupadas, descricao, imagem_url, status, arquivado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        titulo = VALUES(titulo), categoria = VALUES(categoria), data_curso = VALUES(data_curso),
        horario = VALUES(horario), carga_horaria = VALUES(carga_horaria), instrutor_nome = VALUES(instrutor_nome),
        valor_socio = VALUES(valor_socio), valor_nao_socio = VALUES(valor_nao_socio),
        vagas_totais = VALUES(vagas_totais), vagas_ocupadas = VALUES(vagas_ocupadas),
        descricao = VALUES(descricao), imagem_url = VALUES(imagem_url),
        status = VALUES(status), arquivado = VALUES(arquivado)'
    );
    foreach ($db['courses'] as $c) {
      $cStmt->execute([
        $c['id'], $c['titulo'], $c['categoria'], casamata_mysql_date($c['data'] ?? null) ?? '2026-12-31',
        $c['horario'] ?? '', $c['cargaHoraria'] ?? '', $c['instrutorNome'] ?? '',
        $c['valorSocio'] ?? 0, $c['valorNaoSocio'] ?? 0, $c['vagasTotais'] ?? 12, $c['vagasOcupadas'] ?? 0,
        $c['descricao'] ?? '', $c['imagemUrl'] ?? null, $c['status'] ?? 'aberto', !empty($c['archived']) ? 1 : 0,
      ]);
    }
    $eStmt = $pdo->prepare(
      'INSERT INTO curso_inscricoes (id, curso_id, nome, cpf, email, telefone, eh_socio, numero_filiacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE nome = VALUES(nome), email = VALUES(email), telefone = VALUES(telefone)'
    );
    $keepEnr = [];
    foreach ($db['courseEnrollments'] as $e) {
      if (!isset($courseIds[$e['courseId'] ?? ''])) continue;
      $keepEnr[] = $e['id'];
      $eStmt->execute([
        $e['id'], $e['courseId'], $e['nome'], $e['cpf'], $e['email'], $e['telefone'],
        !empty($e['ehSocio']) ? 1 : 0, $e['numeroFiliacao'] ?? null,
      ]);
    }
    casamata_delete_missing($pdo, 'curso_inscricoes', $keepEnr);
    casamata_delete_missing($pdo, 'cursos', array_column($db['courses'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare(
      'INSERT INTO calendario_eventos (id, titulo, categoria, data_evento, horario_inicio, horario_fim, local_evento, descricao, arquivado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        titulo = VALUES(titulo), categoria = VALUES(categoria), data_evento = VALUES(data_evento),
        horario_inicio = VALUES(horario_inicio), horario_fim = VALUES(horario_fim),
        local_evento = VALUES(local_evento), descricao = VALUES(descricao), arquivado = VALUES(arquivado)'
    );
    foreach ($db['calendarEvents'] as $ev) {
      $stmt->execute([
        $ev['id'], $ev['titulo'], $ev['categoria'], casamata_mysql_date($ev['data'] ?? null) ?? '2026-12-31',
        casamata_mysql_time($ev['horarioInicio'] ?? null, '09:00:00'),
        casamata_mysql_time($ev['horarioFim'] ?? null, '18:00:00'),
        $ev['local'] ?? 'Casamata Betim', $ev['descricao'] ?? null, !empty($ev['archived']) ? 1 : 0,
      ]);
    }
    casamata_delete_missing($pdo, 'calendario_eventos', array_column($db['calendarEvents'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare(
      'INSERT INTO loja_produtos
        (id, nome, categoria, subcategoria, descricao, preco, preco_promocional, foto_url,
         galeria_midia_json, caracteristicas_json, tamanhos_json, cores_json, garantia, formas_pagamento_json,
         estoque, destaque, calibre_ou_especificacao, sku, peso_kg, altura_cm, largura_cm, comprimento_cm,
         produto_controlado, visivel_na_loja, criado_por_perfil)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nome = VALUES(nome), categoria = VALUES(categoria), subcategoria = VALUES(subcategoria),
        descricao = VALUES(descricao), preco = VALUES(preco), preco_promocional = VALUES(preco_promocional),
        foto_url = VALUES(foto_url), galeria_midia_json = VALUES(galeria_midia_json),
        caracteristicas_json = VALUES(caracteristicas_json), tamanhos_json = VALUES(tamanhos_json),
        cores_json = VALUES(cores_json), garantia = VALUES(garantia),
        formas_pagamento_json = VALUES(formas_pagamento_json), estoque = VALUES(estoque),
        destaque = VALUES(destaque), calibre_ou_especificacao = VALUES(calibre_ou_especificacao),
        sku = VALUES(sku), peso_kg = VALUES(peso_kg), altura_cm = VALUES(altura_cm),
        largura_cm = VALUES(largura_cm), comprimento_cm = VALUES(comprimento_cm),
        produto_controlado = VALUES(produto_controlado), visivel_na_loja = VALUES(visivel_na_loja)'
    );
    foreach ($db['storeProducts'] as $p) {
      $stmt->execute([
        $p['id'], $p['nome'], $p['categoria'], $p['subcategoria'] ?? null, $p['descricao'] ?? '', $p['preco'] ?? 0,
        $p['precoPromocional'] ?? null, $p['fotoUrl'] ?? null,
        json_encode($p['galeriaMidia'] ?? [], JSON_UNESCAPED_UNICODE),
        json_encode($p['caracteristicas'] ?? [], JSON_UNESCAPED_UNICODE),
        json_encode($p['tamanhos'] ?? [], JSON_UNESCAPED_UNICODE),
        json_encode($p['cores'] ?? [], JSON_UNESCAPED_UNICODE),
        $p['garantia'] ?? null,
        json_encode($p['formasPagamento'] ?? [], JSON_UNESCAPED_UNICODE),
        $p['estoque'] ?? 0, !empty($p['destaque']) ? 1 : 0, $p['calibreOuEspecificacao'] ?? null,
        $p['sku'] ?? null, $p['pesoKg'] ?? 0.5, $p['alturaCm'] ?? 12, $p['larguraCm'] ?? 18, $p['comprimentoCm'] ?? 24,
        !empty($p['produtoControlado']) ? 1 : 0, ($p['visivelNaLoja'] ?? true) === false ? 0 : 1,
        $p['criadoPorRole'] ?? 'venda',
      ]);
    }
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds) {
    $stmt = $pdo->prepare(
      'INSERT INTO loja_produto_avaliacoes
        (id, produto_id, usuario_id, autor_nome, nota, titulo, comentario, compra_verificada, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        autor_nome = VALUES(autor_nome), nota = VALUES(nota), titulo = VALUES(titulo),
        comentario = VALUES(comentario), compra_verificada = VALUES(compra_verificada)'
    );
    $keepRev = [];
    foreach ($db['storeProducts'] as $p) {
      foreach ($p['avaliacoes'] ?? [] as $rev) {
        $keepRev[] = $rev['id'];
        $uid = (isset($rev['userId']) && isset($userIds[(string)$rev['userId']])) ? $rev['userId'] : null;
        $stmt->execute([
          $rev['id'],
          $p['id'],
          $uid,
          $rev['autorNome'] ?? 'Cliente',
          max(1, min(5, (int)round((float)($rev['nota'] ?? 5)))),
          $rev['titulo'] ?? null,
          $rev['comentario'] ?? '',
          !empty($rev['compraVerificada']) ? 1 : 0,
          casamata_mysql_datetime($rev['createdAt'] ?? null) ?? gmdate('Y-m-d H:i:s'),
        ]);
      }
    }
    casamata_delete_missing($pdo, 'loja_produto_avaliacoes', $keepRev);
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare(
      'INSERT INTO midias (id, titulo, tipo, categoria, url, thumbnail_url, data_publicacao, descricao, arquivado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        titulo = VALUES(titulo), tipo = VALUES(tipo), categoria = VALUES(categoria),
        url = VALUES(url), thumbnail_url = VALUES(thumbnail_url), data_publicacao = VALUES(data_publicacao),
        descricao = VALUES(descricao), arquivado = VALUES(arquivado)'
    );
    foreach ($db['mediaItems'] as $m) {
      $stmt->execute([
        $m['id'], $m['titulo'], $m['tipo'] ?? 'foto', $m['categoria'] ?? 'evento',
        $m['url'] ?? '', $m['thumbnailUrl'] ?? null,
        casamata_mysql_date($m['data'] ?? null) ?? '2026-12-01',
        $m['descricao'] ?? null, !empty($m['archived']) ? 1 : 0,
      ]);
    }
    casamata_delete_missing($pdo, 'midias', array_column($db['mediaItems'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare(
      'INSERT INTO armaria_agendamentos
        (id, nome_cliente, cpf, telefone, email, modelo_arma, calibre, tipo_solicitacao,
         servico_desejado, data_preferencial, observacoes, status, valor_estimado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        modelo_arma = VALUES(modelo_arma), calibre = VALUES(calibre), servico_desejado = VALUES(servico_desejado),
        data_preferencial = VALUES(data_preferencial), observacoes = VALUES(observacoes),
        status = VALUES(status), valor_estimado = VALUES(valor_estimado)'
    );
    foreach ($db['gunsmithSchedules'] as $gs) {
      $stmt->execute([
        $gs['id'], $gs['nomeCliente'], $gs['cpf'], $gs['telefone'], $gs['email'] ?? null,
        $gs['modeloArma'], $gs['calibre'] ?? null, $gs['tipoSolicitacao'] ?? 'orcamento',
        $gs['servicoDesejado'], casamata_mysql_date($gs['dataPreferencial'] ?? null),
        $gs['observacoes'] ?? null, $gs['status'] ?? 'pendente', $gs['valorEstimado'] ?? null,
      ]);
    }
    casamata_delete_missing($pdo, 'armaria_agendamentos', array_column($db['gunsmithSchedules'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare(
      'INSERT INTO armaria_ordens
        (id, data_entrada, hora_entrada, cpf, nome_proprietario, acessorios_inseridos, carregadores,
         craf, sigma, sinarm, guia, porte, servicos, valor_servico, descricao_servico, foto_url, data_entrega, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        data_entrada = VALUES(data_entrada), hora_entrada = VALUES(hora_entrada), cpf = VALUES(cpf),
        nome_proprietario = VALUES(nome_proprietario), acessorios_inseridos = VALUES(acessorios_inseridos),
        carregadores = VALUES(carregadores), craf = VALUES(craf), sigma = VALUES(sigma), sinarm = VALUES(sinarm),
        guia = VALUES(guia), porte = VALUES(porte), servicos = VALUES(servicos),
        valor_servico = VALUES(valor_servico), descricao_servico = VALUES(descricao_servico),
        foto_url = VALUES(foto_url), data_entrega = VALUES(data_entrega), status = VALUES(status)'
    );
    $delMov = $pdo->prepare('DELETE FROM armaria_movimentacoes WHERE ordem_id = ?');
    $addMov = $pdo->prepare('INSERT INTO armaria_movimentacoes (ordem_id, data_hora, status, observacao) VALUES (?, ?, ?, ?)');
    foreach ($db['gunsmithOrders'] as $ord) {
      $stmt->execute([
        $ord['id'], casamata_mysql_date($ord['dataEntrada'] ?? null) ?? '2026-12-01',
        casamata_mysql_time($ord['horaEntrada'] ?? null, '10:00:00'),
        $ord['cpf'], $ord['nomeProprietario'], $ord['acessoriosInseridos'] ?? null, $ord['carregadores'] ?? null,
        $ord['craf'] ?? null, $ord['sigma'] ?? null, $ord['sinarm'] ?? null, $ord['guia'] ?? null, $ord['porte'] ?? null,
        $ord['servicos'], $ord['valorServico'] ?? 0, $ord['descricaoServico'] ?? null,
        $ord['fotoUrl'] ?? null, casamata_mysql_date($ord['dataEntrega'] ?? null), $ord['status'] ?? 'Entrada',
      ]);
      $delMov->execute([$ord['id']]);
      foreach ($ord['movimentacoes'] ?? [] as $mov) {
        $addMov->execute([
          $ord['id'],
          casamata_mysql_datetime($mov['dataHora'] ?? null) ?? gmdate('Y-m-d H:i:s'),
          $mov['status'] ?? 'Entrada',
          $mov['observacao'] ?? null,
        ]);
      }
    }
    casamata_delete_missing($pdo, 'armaria_ordens', array_column($db['gunsmithOrders'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db, $itemIds, $userIds) {
    $stmt = $pdo->prepare(
      'INSERT INTO itens_consumo
        (id, nome, setor, tipo_registro, categoria, valor_socio, valor_visitante, valor_convidado,
         estoque, consumivel, foto_url, descricao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        nome = VALUES(nome), setor = VALUES(setor), tipo_registro = VALUES(tipo_registro),
        categoria = VALUES(categoria), valor_socio = VALUES(valor_socio),
        valor_visitante = VALUES(valor_visitante), valor_convidado = VALUES(valor_convidado),
        estoque = VALUES(estoque), consumivel = VALUES(consumivel), foto_url = VALUES(foto_url),
        descricao = VALUES(descricao)'
    );
    foreach ($db['consumptionItems'] as $it) {
      $stmt->execute([
        $it['id'], $it['nome'], ($it['setor'] ?? '') === 'armaria' ? 'armaria' : 'estande',
        ($it['tipoRegistro'] ?? '') === 'servico' ? 'servico' : 'consumo',
        $it['categoria'] ?? 'Geral', $it['valorSocio'] ?? 0, $it['valorVisitante'] ?? 0, $it['valorConvidado'] ?? 0,
        $it['estoque'] ?? 0, !empty($it['consumivel']) ? 1 : 0, $it['fotoUrl'] ?? null, $it['descricao'] ?? null,
      ]);
    }
    $seStmt = $pdo->prepare(
      'INSERT IGNORE INTO estoque_entradas
        (id, item_consumo_id, item_nome, setor, quantidade, estoque_anterior, estoque_novo,
         data_entrada, hora_entrada, observacao, usuario_id, usuario_nome)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $keepEntries = [];
    foreach ($db['stockEntries'] as $se) {
      if (!isset($itemIds[$se['itemId'] ?? ''])) continue;
      $keepEntries[] = $se['id'];
      $uid = isset($userIds[$se['usuarioId'] ?? '']) ? $se['usuarioId'] : null;
      $seStmt->execute([
        $se['id'], $se['itemId'], $se['itemNome'], ($se['setor'] ?? '') === 'armaria' ? 'armaria' : 'estande',
        $se['quantidade'], $se['estoqueAnterior'], $se['estoqueNovo'],
        casamata_mysql_date($se['data'] ?? null) ?? gmdate('Y-m-d'),
        casamata_mysql_time($se['hora'] ?? null, '12:00:00'),
        $se['observacao'] ?? null, $uid, $se['usuarioNome'] ?? '',
      ]);
    }
    casamata_delete_missing($pdo, 'estoque_entradas', $keepEntries);
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds, $itemIds, $storeIds) {
    $fallbackUser = $db['users'][0]['id'] ?? null;
    $cStmt = $pdo->prepare(
      'INSERT INTO comandas
        (id, numero, tipo_cliente, filiado_id, cliente_nome, cliente_cpf, cliente_telefone, cliente_documento,
         numero_filiacao, filiado_vinculado_id, aberta_em, aberta_por_usuario_id, status,
         instrutor_responsavel_id, assumida_em, fechada_em, fechada_por_usuario_id, forma_pagamento, total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        status = VALUES(status), instrutor_responsavel_id = VALUES(instrutor_responsavel_id),
        assumida_em = VALUES(assumida_em), fechada_em = VALUES(fechada_em),
        fechada_por_usuario_id = VALUES(fechada_por_usuario_id),
        forma_pagamento = VALUES(forma_pagamento), total = VALUES(total)'
    );
    $liStmt = $pdo->prepare(
      'INSERT INTO comanda_itens
        (id, comanda_id, origem_item, item_consumo_id, loja_produto_id, nome_produto,
         quantidade, valor_unitario, subtotal, consumivel, lancado_por_usuario_id, lancado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        quantidade = VALUES(quantidade), valor_unitario = VALUES(valor_unitario), subtotal = VALUES(subtotal)'
    );
    $allLineIds = [];
    foreach ($db['comandas'] as $cmd) {
      $openedBy = isset($userIds[$cmd['openedByUserId'] ?? '']) ? $cmd['openedByUserId'] : $fallbackUser;
      if (!$openedBy) continue;
      $cStmt->execute([
        $cmd['id'], $cmd['numero'], $cmd['clientType'],
        isset($userIds[$cmd['filiadoId'] ?? '']) ? $cmd['filiadoId'] : null,
        $cmd['clienteNome'], $cmd['clienteCpf'], $cmd['clienteTelefone'] ?? null, $cmd['clienteDocumento'] ?? null,
        $cmd['numeroFiliacao'] ?? null,
        isset($userIds[$cmd['linkedFiliadoId'] ?? '']) ? $cmd['linkedFiliadoId'] : null,
        casamata_mysql_datetime($cmd['openedAt'] ?? null) ?? gmdate('Y-m-d H:i:s'),
        $openedBy, $cmd['status'],
        isset($userIds[$cmd['assignedInstructorId'] ?? '']) ? $cmd['assignedInstructorId'] : null,
        casamata_mysql_datetime($cmd['assignedAt'] ?? null),
        casamata_mysql_datetime($cmd['closedAt'] ?? null),
        isset($userIds[$cmd['closedByUserId'] ?? '']) ? $cmd['closedByUserId'] : null,
        $cmd['formaPagamento'] ?? null, $cmd['total'] ?? 0,
      ]);
      foreach ($cmd['items'] ?? [] as $li) {
        $allLineIds[] = $li['id'];
        $addedBy = isset($userIds[$li['addedByUserId'] ?? '']) ? $li['addedByUserId'] : $openedBy;
        $consId = (!empty($li['consumptionItemId']) && isset($itemIds[$li['consumptionItemId']])) ? $li['consumptionItemId'] : null;
        $prodId = (!empty($li['storeProductId']) && isset($storeIds[$li['storeProductId']])) ? $li['storeProductId'] : null;
        $liStmt->execute([
          $li['id'], $cmd['id'], ($li['sourceType'] ?? '') === 'store' ? 'store' : 'consumption',
          $consId, $prodId, $li['nomeProduto'], $li['quantidade'], $li['valorUnitario'], $li['subtotal'],
          !empty($li['consumivel']) ? 1 : 0, $addedBy,
          casamata_mysql_datetime($li['addedAt'] ?? null) ?? gmdate('Y-m-d H:i:s'),
        ]);
      }
    }
    casamata_delete_missing($pdo, 'comanda_itens', $allLineIds);
    casamata_delete_missing($pdo, 'comandas', array_column($db['comandas'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    casamata_delete_missing($pdo, 'itens_consumo', array_column($db['consumptionItems'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds) {
    $stmt = $pdo->prepare(
      'INSERT INTO resultados_provas (id, filiado_id, campeonato, etapa, modalidade, calibre, pontuacao, colocacao, data_prova)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE pontuacao = VALUES(pontuacao), colocacao = VALUES(colocacao)'
    );
    $keep = [];
    foreach ($db['competitionResults'] as $r) {
      if (!isset($userIds[$r['filiadoId'] ?? ''])) continue;
      $keep[] = $r['id'];
      $stmt->execute([
        $r['id'], $r['filiadoId'], $r['campeonato'], $r['etapa'], $r['modalidade'],
        $r['calibre'], $r['pontuacao'], $r['colocacao'], casamata_mysql_date($r['data'] ?? null) ?? '2026-12-01',
      ]);
    }
    casamata_delete_missing($pdo, 'resultados_provas', $keep);
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds) {
    $stmt = $pdo->prepare(
      'INSERT INTO habitualidades (id, filiado_id, data_pratica, estande, calibre, arma_utilizada, quantidade_disparos, instrutor_responsavel, protocolo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantidade_disparos = VALUES(quantidade_disparos)'
    );
    $keep = [];
    foreach ($db['habitualidades'] as $h) {
      if (!isset($userIds[$h['filiadoId'] ?? ''])) continue;
      $keep[] = $h['id'];
      $stmt->execute([
        $h['id'], $h['filiadoId'], casamata_mysql_date($h['data'] ?? null) ?? '2026-12-01',
        $h['estande'], $h['calibre'], $h['armaUtilizada'], $h['quantidadeDisparos'],
        $h['instrutorResponsavel'], $h['protocolo'],
      ]);
    }
    casamata_delete_missing($pdo, 'habitualidades', $keep);
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds) {
    $tStmt = $pdo->prepare(
      'INSERT INTO chamados (id, filiado_id, assunto, categoria, status) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)'
    );
    $mStmt = $pdo->prepare(
      'INSERT INTO chamado_mensagens (id, chamado_id, remetente_id, remetente_perfil, texto) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE texto = VALUES(texto)'
    );
    $keepT = [];
    $keepM = [];
    foreach ($db['supportTickets'] as $t) {
      if (!isset($userIds[$t['filiadoId'] ?? ''])) continue;
      $keepT[] = $t['id'];
      $tStmt->execute([$t['id'], $t['filiadoId'], $t['assunto'], $t['categoria'], $t['status']]);
      foreach ($t['mensagens'] ?? [] as $msg) {
        $keepM[] = $msg['id'];
        $sid = isset($userIds[$msg['senderId'] ?? '']) ? $msg['senderId'] : $t['filiadoId'];
        $mStmt->execute([$msg['id'], $t['id'], $sid, $msg['senderRole'] ?? 'Filiado', $msg['texto']]);
      }
    }
    casamata_delete_missing($pdo, 'chamado_mensagens', $keepM);
    casamata_delete_missing($pdo, 'chamados', $keepT);
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds) {
    $stmt = $pdo->prepare(
      'INSERT INTO documentos (id, filiado_id, titulo, tipo, direcao, nome_arquivo, caminho_ou_conteudo, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)'
    );
    $keep = [];
    foreach ($db['documents'] as $d) {
      if (!isset($userIds[$d['filiadoId'] ?? ''])) continue;
      $keep[] = $d['id'];
      $stmt->execute([
        $d['id'], $d['filiadoId'], $d['titulo'], $d['tipo'], $d['direcao'],
        $d['nomeArquivo'], $d['conteudoTexto'], $d['status'],
      ]);
    }
    casamata_delete_missing($pdo, 'documentos', $keep);
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare('INSERT IGNORE INTO fale_conosco (id, nome, email, telefone, assunto, mensagem) VALUES (?, ?, ?, ?, ?, ?)');
    foreach ($db['contactMessages'] as $cm) {
      $stmt->execute([$cm['id'], $cm['nome'], $cm['email'], $cm['telefone'] ?? null, $cm['assunto'] ?? null, $cm['mensagem']]);
    }
    casamata_delete_missing($pdo, 'fale_conosco', array_column($db['contactMessages'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $stmt = $pdo->prepare('INSERT IGNORE INTO newsletter (id, nome, email) VALUES (?, ?, ?)');
    foreach ($db['newsletterSubscribers'] as $ns) {
      $stmt->execute([$ns['id'], $ns['nome'], $ns['email']]);
    }
    casamata_delete_missing($pdo, 'newsletter', array_column($db['newsletterSubscribers'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    $pc = $db['paymentConfig'] ?? null;
    if (!is_array($pc)) return;
    $stmt = $pdo->prepare(
      'INSERT INTO configuracoes_pagamento
        (id, razao_social, nome_fantasia, cnpj, inscricao_estadual, email_financeiro, telefone_financeiro,
         cep_origem, endereco_origem, cidade_origem, uf_origem,
         banco_codigo, banco_nome, agencia, conta, conta_digito, tipo_conta, titular_conta, chave_pix, tipo_chave_pix,
         mercado_pago_ativo, mercado_pago_ambiente, mercado_pago_public_key, mercado_pago_collector_id, mercado_pago_statement_descriptor,
         aceita_pix, aceita_cartao, aceita_boleto, desconto_pix_percentual, max_parcelas, max_parcelas_sem_juros,
         frete_gratis_acima_de, retirada_local_ativa, prazo_retirada_local, frete_motoboy_ativo, valor_motoboy_regiao,
         frete_base_pac_mg, frete_base_sedex_mg, frete_base_pac_sudeste, frete_base_sedex_sudeste,
         frete_base_pac_outros, frete_base_sedex_outros, frete_adicional_por_kg, atualizado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        razao_social = VALUES(razao_social), nome_fantasia = VALUES(nome_fantasia), cnpj = VALUES(cnpj),
        inscricao_estadual = VALUES(inscricao_estadual), email_financeiro = VALUES(email_financeiro),
        telefone_financeiro = VALUES(telefone_financeiro), cep_origem = VALUES(cep_origem),
        endereco_origem = VALUES(endereco_origem), cidade_origem = VALUES(cidade_origem), uf_origem = VALUES(uf_origem),
        banco_codigo = VALUES(banco_codigo), banco_nome = VALUES(banco_nome), agencia = VALUES(agencia),
        conta = VALUES(conta), conta_digito = VALUES(conta_digito), tipo_conta = VALUES(tipo_conta),
        titular_conta = VALUES(titular_conta), chave_pix = VALUES(chave_pix), tipo_chave_pix = VALUES(tipo_chave_pix),
        mercado_pago_ativo = VALUES(mercado_pago_ativo), mercado_pago_ambiente = VALUES(mercado_pago_ambiente),
        mercado_pago_public_key = VALUES(mercado_pago_public_key), mercado_pago_collector_id = VALUES(mercado_pago_collector_id),
        mercado_pago_statement_descriptor = VALUES(mercado_pago_statement_descriptor),
        aceita_pix = VALUES(aceita_pix), aceita_cartao = VALUES(aceita_cartao), aceita_boleto = VALUES(aceita_boleto),
        desconto_pix_percentual = VALUES(desconto_pix_percentual), max_parcelas = VALUES(max_parcelas),
        max_parcelas_sem_juros = VALUES(max_parcelas_sem_juros), frete_gratis_acima_de = VALUES(frete_gratis_acima_de),
        retirada_local_ativa = VALUES(retirada_local_ativa), prazo_retirada_local = VALUES(prazo_retirada_local),
        frete_motoboy_ativo = VALUES(frete_motoboy_ativo), valor_motoboy_regiao = VALUES(valor_motoboy_regiao),
        frete_base_pac_mg = VALUES(frete_base_pac_mg), frete_base_sedex_mg = VALUES(frete_base_sedex_mg),
        frete_base_pac_sudeste = VALUES(frete_base_pac_sudeste), frete_base_sedex_sudeste = VALUES(frete_base_sedex_sudeste),
        frete_base_pac_outros = VALUES(frete_base_pac_outros), frete_base_sedex_outros = VALUES(frete_base_sedex_outros),
        frete_adicional_por_kg = VALUES(frete_adicional_por_kg), atualizado_por = VALUES(atualizado_por)'
    );
    $stmt->execute([
      1, $pc['razaoSocial'], $pc['nomeFantasia'], $pc['cnpj'], $pc['inscricaoEstadual'] ?? null,
      $pc['emailFinanceiro'] ?? null, $pc['telefoneFinanceiro'] ?? null, $pc['cepOrigem'],
      $pc['enderecoOrigem'] ?? null, $pc['cidadeOrigem'], $pc['ufOrigem'],
      $pc['bancoCodigo'] ?? null, $pc['bancoNome'] ?? null, $pc['agencia'] ?? null,
      $pc['conta'] ?? null, $pc['contaDigito'] ?? null, $pc['tipoConta'] ?? 'corrente',
      $pc['titularConta'] ?? null, $pc['chavePix'] ?? null, $pc['tipoChavePix'] ?? 'cnpj',
      !empty($pc['mercadoPagoAtivo']) ? 1 : 0, $pc['mercadoPagoAmbiente'] ?? 'sandbox',
      $pc['mercadoPagoPublicKey'] ?? null, $pc['mercadoPagoCollectorId'] ?? null,
      $pc['mercadoPagoStatementDescriptor'] ?? 'CASAMATA',
      !empty($pc['aceitaPix']) ? 1 : 0, !empty($pc['aceitaCartao']) ? 1 : 0, !empty($pc['aceitaBoleto']) ? 1 : 0,
      $pc['descontoPixPercentual'] ?? 5, $pc['maxParcelas'] ?? 12, $pc['maxParcelasSemJuros'] ?? 6,
      $pc['freteGratisAcimaDe'] ?? 499, !empty($pc['retiradaLocalAtiva']) ? 1 : 0,
      $pc['prazoRetiradaLocal'] ?? null, !empty($pc['freteMotoboyAtivo']) ? 1 : 0,
      $pc['valorMotoboyRegiao'] ?? 24.9, $pc['freteBasePacMg'] ?? 21.9, $pc['freteBaseSedexMg'] ?? 34.9,
      $pc['freteBasePacSudeste'] ?? 29.9, $pc['freteBaseSedexSudeste'] ?? 49.9,
      $pc['freteBasePacOutros'] ?? 42.9, $pc['freteBaseSedexOutros'] ?? 74.9,
      $pc['freteAdicionalPorKg'] ?? 6.5, $pc['updatedBy'] ?? null,
    ]);
  });

  casamata_try_sync(function () use ($pdo, $db, $userIds, $storeIds) {
    $oStmt = $pdo->prepare(
      'INSERT INTO ecommerce_pedidos
        (id, numero, usuario_id, cliente_nome, cliente_cpf, cliente_email, cliente_telefone, numero_cr,
         cep, logradouro, numero_endereco, complemento, bairro, cidade, uf,
         frete_metodo, frete_nome, frete_valor, frete_prazo, codigo_rastreio,
         subtotal, desconto, total, metodo_pagamento, parcelas, status,
         mercado_pago_status, mercado_pago_preference_id, mercado_pago_payment_id, mercado_pago_checkout_url,
         pix_copia_e_cola, boleto_linha_digitavel, observacoes, pago_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        status = VALUES(status), codigo_rastreio = VALUES(codigo_rastreio),
        mercado_pago_status = VALUES(mercado_pago_status), mercado_pago_payment_id = VALUES(mercado_pago_payment_id),
        observacoes = VALUES(observacoes), pago_em = VALUES(pago_em)'
    );
    $iStmt = $pdo->prepare(
      'INSERT INTO ecommerce_pedido_itens
        (id, pedido_id, produto_id, sku, nome_produto, categoria, quantidade, preco_unitario, subtotal, peso_kg)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantidade = VALUES(quantidade), preco_unitario = VALUES(preco_unitario), subtotal = VALUES(subtotal)'
    );
    $allItemIds = [];
    foreach ($db['ecommerceOrders'] as $ord) {
      $oStmt->execute([
        $ord['id'], $ord['numero'], isset($userIds[$ord['userId'] ?? '']) ? $ord['userId'] : null,
        $ord['clienteNome'], $ord['clienteCpf'], $ord['clienteEmail'], $ord['clienteTelefone'],
        $ord['numeroCr'] ?? null, $ord['cep'], $ord['logradouro'], $ord['numeroEndereco'],
        $ord['complemento'] ?? null, $ord['bairro'], $ord['cidade'], $ord['uf'],
        $ord['freteMetodo'], $ord['freteNome'], $ord['freteValor'], $ord['fretePrazo'],
        $ord['codigoRastreio'] ?? null, $ord['subtotal'], $ord['desconto'], $ord['total'],
        $ord['metodoPagamento'], $ord['parcelas'], $ord['status'],
        $ord['mercadoPagoStatus'] ?? 'pending', $ord['mercadoPagoPreferenceId'] ?? null,
        $ord['mercadoPagoPaymentId'] ?? null, $ord['mercadoPagoCheckoutUrl'] ?? null,
        $ord['pixCopiaECola'] ?? null, $ord['boletoLinhaDigitavel'] ?? null,
        $ord['observacoes'] ?? null, casamata_mysql_datetime($ord['pagoEm'] ?? null),
      ]);
      foreach ($ord['items'] ?? [] as $idx => $it) {
        $rowId = $ord['id'] . '-it-' . ($idx + 1);
        $allItemIds[] = $rowId;
        $iStmt->execute([
          $rowId, $ord['id'], isset($storeIds[$it['productId'] ?? '']) ? $it['productId'] : null,
          $it['sku'] ?? null, $it['nome'], $it['categoria'], $it['quantidade'],
          $it['precoUnitario'], $it['subtotal'], $it['pesoKg'] ?? 0.5,
        ]);
      }
    }
    casamata_delete_missing($pdo, 'ecommerce_pedido_itens', $allItemIds);
    casamata_delete_missing($pdo, 'ecommerce_pedidos', array_column($db['ecommerceOrders'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    casamata_delete_missing($pdo, 'loja_produtos', array_column($db['storeProducts'], 'id'));
  });

  casamata_try_sync(function () use ($pdo, $db) {
    casamata_delete_missing($pdo, 'usuarios', array_column($db['users'], 'id'));
  });
}
