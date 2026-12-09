import {
  calculateShippingQuote,
  formatCep,
  formatCnpj,
  generateBoletoDigitableLine,
  generatePixBrCode,
  getDefaultPaymentConfig,
  getEffectiveProductPrice,
  getProductWeightKg,
  isProductControlled,
  toPublicEcommerceConfig,
} from './ecommerceUtils';
import type {
  CalendarCategory,
  CalendarEvent,
  Comanda,
  ComandaClientType,
  CompetitionResult,
  ConsumptionItem,
  ConsumptionKind,
  ConsumptionSector,
  ContactMessage,
  Course,
  CourseEnrollment,
  EcommerceOrder,
  EcommerceOrderItem,
  EcommerceOrderStatus,
  EcommercePaymentMethod,
  GunsmithOrder,
  GunsmithOrderStatus,
  GunsmithSchedule,
  Habitualidade,
  Instructor,
  MediaItem,
  MemberDocument,
  NewsletterSubscriber,
  PaymentConfig,
  ShippingMethodId,
  SiteSettings,
  SiteThemeId,
  StockEntry,
  StoreCategory,
  StoreProduct,
  SupportTicket,
  UserPublic,
  UserRole,
} from './types';

interface LocalStoredUser extends UserPublic {
  passwordHash: string;
}

interface LocalDatabase {
  adminClaimed: boolean;
  settings: SiteSettings;
  users: LocalStoredUser[];
  instructors: Instructor[];
  courses: Course[];
  courseEnrollments: CourseEnrollment[];
  calendarEvents: CalendarEvent[];
  storeProducts: StoreProduct[];
  mediaItems: MediaItem[];
  gunsmithSchedules: GunsmithSchedule[];
  gunsmithOrders: GunsmithOrder[];
  consumptionItems: ConsumptionItem[];
  stockEntries: StockEntry[];
  comandas: Comanda[];
  competitionResults: CompetitionResult[];
  habitualidades: Habitualidade[];
  supportTickets: SupportTicket[];
  documents: MemberDocument[];
  contactMessages: ContactMessage[];
  newsletterSubscribers: NewsletterSubscriber[];
  paymentConfig: PaymentConfig;
  ecommerceOrders: EcommerceOrder[];
}

const STORAGE_KEY = 'casamata_static_db_v1';
let staticModeEnabled = false;
let staticSessionUserId: string | null = null;
let memoryFallbackDb: LocalDatabase | null = null;

export function isStaticFallbackActive(): boolean {
  return staticModeEnabled;
}

export function activateStaticFallback(): void {
  staticModeEnabled = true;
}

export function clearStaticSession(): void {
  staticSessionUserId = null;
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

async function hashLocalPassword(password: string, existingSalt?: string): Promise<string> {
  const salt = existingSalt || makeId('slt');
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`${salt}:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${salt}:${hex}`;
  }
  return `${salt}:${btoa(unescape(encodeURIComponent(password)))}`;
}

async function verifyLocalPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt] = storedHash.split(':');
  if (!salt) return false;
  const computed = await hashLocalPassword(password, salt);
  return computed === storedHash;
}

function toPublicUser(user: LocalStoredUser): UserPublic {
  const { passwordHash: _ignored, ...pub } = user;
  return pub;
}

function getDefaultStaticSiteFields() {
  return {
    clubHours: 'Terça a Domingo: 09h00 às 21h00',
    footerDescription:
      'Clube de tiro esportivo, escola de formação, armaria especializada e loja técnica em Betim — Minas Gerais.',
    heroEyebrow: 'Betim · Minas Gerais · Estande Indoor & Armaria',
    heroTitle: 'Casamata Clube de Tiro e Caça',
    heroSubtitle:
      'Estrutura completa para tiro esportivo, formação com instrutores credenciados, armaria de precisão, loja técnica e controle integrado de habitualidades e provas.',
    heroStats: [
      { value: '10 Pistas', label: 'Estande indoor climatizado com alvos automatizados' },
      { value: '100% Credenciado', label: 'Instrutores IAT PF e arbitragem CBTP' },
      { value: 'Armaria Própria', label: 'Manutenção, customização e rastreio completo' },
      { value: 'Ter a Dom', label: 'Aberto das 09h às 21h em Betim — MG' },
    ],
    pillarsTitle: '01. Estrutura, Armaria e Formação',
    pillarsSubtitle: 'Serviços dedicados a filiados, competidores e iniciantes com acompanhamento técnico.',
    pillarInfraImageUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
    pillarInfraEyebrow: 'Infraestrutura · Betim / MG',
    pillarInfraTitle: 'Estandes Indoor, Sala de Aula e Lounge de Convivência',
    pillarInfraDesc:
      'Acústica tratada, exaustão de alta vazão, baias individuais em aço balístico e lounge climatizado para receber atletas e familiares.',
    pillarArmariaImageUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
    pillarArmariaEyebrow: 'Armaria Especializada',
    pillarArmariaTitle: 'Manutenção, Customização e Agendamento de Envio',
    pillarArmariaDesc:
      'Solicite orçamento online ou agende a entrega do seu equipamento com protocolo completo de CRAF, SIGMA e SINARM.',
    pillarInstructorsTitle: 'Instrutores Credenciados e Cursos Práticos',
    pillarInstructorsDesc:
      'Conheça os currículos da nossa equipe e garanta vaga nas próximas turmas de pistola, precisão e armas longas.',
    instructorsEyebrow: 'Corpo Técnico Casamata',
    instructorsTitle: 'Instrutores Credenciados',
    instructorsSubtitle:
      'Nossa equipe reúne profissionais credenciados pela Polícia Federal, árbitros desportivos e especialistas em segurança no estande.',
    infrastructureEyebrow: 'Unidade Betim · Angola',
    infrastructureTitle: 'Infraestrutura Casamata',
    infrastructureSubtitle:
      'Cada ambiente foi projetado para unir rigor técnico, conforto para toda a família e segurança certificada pelos órgãos reguladores.',
    infrastructureSpaces: [
      {
        id: 'inf-1',
        title: '01. Estande Indoor de 10 Pistas Automatizadas',
        subtitle: 'Segurança balística, conforto térmico e acústico',
        description:
          'Baias individuais revestidas em aço balístico com iluminação direcional sem reflexo, transportadores motorizados de alvos até 25 metros, piso antiderrapante e sistema contínuo de renovação e filtragem de ar.',
        imageUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
      },
      {
        id: 'inf-2',
        title: '02. Lounge Climatizado, Recepção e Sala de Aula',
        subtitle: 'Acolhimento para filiados, convidados e familiares',
        description:
          'Recepção integrada com controle digital de comandas, área de convivência com visão panorâmica para o ambiente de treinamento e sala de aula equipada com recursos audiovisuais para cursos teóricos e briefings.',
        imageUrl: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
      },
      {
        id: 'inf-3',
        title: '03. Oficina de Armaria e Cofre de Alta Segurança',
        subtitle: 'Manutenção técnica e guarda controlada',
        description:
          'Bancada profissional equipada com paquímetros, torquímetros, cuba ultrassônica e ferramentas dedicadas. Controle rigoroso de entrada, movimentação e entrega de armas vinculadas a CRAF, SIGMA e SINARM.',
        imageUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
      },
    ],
    contactEyebrow: 'Atendimento Casamata',
    contactTitle: 'Fale Conosco',
    contactSubtitle:
      'Tire dúvidas sobre filiação, cursos, visitas acompanhadas, documentação CR ou loja virtual.',
    mapAddressLabel: 'Av. Edmeia Mattos Lazzarotti, 1101 · Betim - MG',
  };
}

function normalizeStaticDb(db: LocalDatabase): LocalDatabase {
  const defaults = getDefaultStaticSiteFields();
  db.settings = {
    ...defaults,
    ...db.settings,
    heroStats:
      Array.isArray(db.settings?.heroStats) && db.settings.heroStats.length > 0
        ? db.settings.heroStats
        : defaults.heroStats,
    infrastructureSpaces:
      Array.isArray(db.settings?.infrastructureSpaces)
        ? db.settings.infrastructureSpaces
        : defaults.infrastructureSpaces,
  };
  if (Array.isArray(db.consumptionItems)) {
    db.consumptionItems = db.consumptionItems.map((item) => ({
      ...item,
      setor: item.setor === 'armaria' ? 'armaria' : 'estande',
      tipoRegistro:
        item.tipoRegistro === 'consumo' || item.tipoRegistro === 'servico'
          ? item.tipoRegistro
          : item.consumivel
            ? 'consumo'
            : 'servico',
    }));
  } else {
    db.consumptionItems = [];
  }
  if (!Array.isArray(db.stockEntries)) {
    db.stockEntries = [];
  }
  db.paymentConfig = {
    ...getDefaultPaymentConfig(),
    ...(db.paymentConfig || {}),
  };
  if (!Array.isArray(db.ecommerceOrders)) {
    db.ecommerceOrders = [];
  }
  if (Array.isArray(db.storeProducts)) {
    db.storeProducts = db.storeProducts.map((p, idx) => ({
      ...p,
      sku: p.sku || `CM-${String(idx + 1).padStart(4, '0')}`,
      pesoKg: typeof p.pesoKg === 'number' && p.pesoKg > 0 ? p.pesoKg : getProductWeightKg(p),
      alturaCm: p.alturaCm || 12,
      larguraCm: p.larguraCm || 18,
      comprimentoCm: p.comprimentoCm || 24,
      produtoControlado: typeof p.produtoControlado === 'boolean' ? p.produtoControlado : isProductControlled(p),
    }));
  }
  return db;
}

function createInitialStaticDb(): LocalDatabase {
  const now = new Date().toISOString();
  return {
    adminClaimed: false,
    settings: {
      ...getDefaultStaticSiteFields(),
      activeTheme: 'padrao',
      announcementText: 'Horário de funcionamento: Terça a Domingo das 09h às 21h — Agende sua pista ou curso!',
      clubPhone: '(31) 9 9702-1160',
      clubWhatsapp: '5531997021160',
      clubEmail: 'contato@casamataclubedetiro.com.br',
      clubAddress: 'Av. Edmeia Mattos Lazzarotti, 1101, Angola, CEP 32604-225 - Betim | Minas Gerais',
      wolfInteractiveEnabled: true,
      updatedAt: now,
    },
    users: [
      {
        id: 'usr-admin-1',
        nome: 'Maerllen Cezar de Carvalho Lima',
        email: 'maerllen@gmail.com',
        cpf: '733.636.421-72',
        telefone: '(31) 99702-1160',
        numeroFiliacao: 'CM-0001',
        crNumero: 'CR-310001-MG',
        crValidade: '2029-12-31',
        roles: ['administrador'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
      {
        id: 'usr-filiado-1',
        nome: 'Carlos Eduardo Mendonça',
        email: 'carlos.mendonca@exemplo.com.br',
        cpf: '123.456.789-01',
        telefone: '(31) 98841-2201',
        numeroFiliacao: 'CM-1042',
        crNumero: 'CR-482910-4RM',
        crValidade: '2028-08-15',
        roles: ['filiado'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
      {
        id: 'usr-filiado-2',
        nome: 'Fernanda Alves Teixeira',
        email: 'fernanda.teixeira@exemplo.com.br',
        cpf: '234.567.890-12',
        telefone: '(31) 99120-3344',
        numeroFiliacao: 'CM-1088',
        crNumero: 'CR-519044-4RM',
        crValidade: '2029-03-20',
        roles: ['filiado'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
      {
        id: 'usr-instrutor-1',
        nome: 'Marcos Vinícius Rocha',
        email: 'marcos.instrutor@casamataclubedetiro.com.br',
        cpf: '345.678.901-23',
        telefone: '(31) 99450-1122',
        numeroFiliacao: 'CM-0105',
        roles: ['instrutor', 'filiado'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
      {
        id: 'usr-recepcao-1',
        nome: 'Juliana Costa Ribeiro',
        email: 'recepcao@casamataclubedetiro.com.br',
        cpf: '456.789.012-34',
        telefone: '(31) 99702-1161',
        roles: ['recepcao', 'venda'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
      {
        id: 'usr-armeiro-1',
        nome: 'Roberto Nogueira (Armaria)',
        email: 'armaria@casamataclubedetiro.com.br',
        cpf: '567.890.123-45',
        telefone: '(31) 99702-1162',
        roles: ['armeiro'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
      {
        id: 'usr-mkt-1',
        nome: 'Camila Duarte (Marketing)',
        email: 'marketing@casamataclubedetiro.com.br',
        cpf: '678.901.234-56',
        telefone: '(31) 99702-1163',
        roles: ['marketing'],
        ativo: true,
        passwordHash: '',
        createdAt: now,
      },
    ],
    instructors: [
      {
        id: 'inst-1',
        nome: 'Marcos Vinícius Rocha',
        especialidade: 'Instrutor Chefe — Pistola & Tiro Defensivo',
        registro: 'IAT Credenciado PF · CR 4ª RM',
        descricao:
          'Mais de 14 anos de experiência em formação de atiradores esportivos, segurança operacional e preparação para provas de IPSC e IDSC.',
        curriculo: [
          'Instrutor de Armamento e Tiro (IAT) credenciado pela Polícia Federal',
          'Campeão Mineiro de IPSC Produção (2023 e 2024)',
          'Especialista em Baixa Luminosidade e Saque Velado',
          'Mais de 1.800 alunos formados em cursos básicos e avançados',
        ],
        fotoUrl: '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg',
      },
      {
        id: 'inst-2',
        nome: 'Helena Vasconcelos',
        especialidade: 'Tiro de Precisão & Formação Feminina',
        registro: 'IAT Credenciado · Árbitra CBTP',
        descricao:
          'Especializada em fundamentos de visada, controle de gatilho e capacitação para iniciantes e turmas femininas com metodologia progressiva.',
        curriculo: [
          'Árbitra Nacional NROI / CBTP',
          'Instrutora de Fundamentos de Precisão em Pistola e Carabina .22LR',
          'Coordenadora do Programa Alcateia Feminina no Casamata',
          'Formação em Atendimento Pré-Hospitalar Tático (APH)',
        ],
        fotoUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
      },
      {
        id: 'inst-3',
        nome: 'Sgt. Ricardo Alvarenga (R/1)',
        especialidade: 'Armas Longas, Espingarda Cal. 12 & Combate',
        registro: 'Instrutor Tático · 22 anos de serviço',
        descricao:
          'Atuação voltada para manuseio seguro de carabinas, espingardas táticas calibre 12, transições de arma e gestão de panes sob pressão.',
        curriculo: [
          'Curso de Operações Táticas e Manuseio de Armas Longas',
          'Instrutor de Espingarda Calibre 12 e Carabina Tática',
          'Especialista em Manutenção de 1º Escalão e Segurança de Estande',
        ],
        fotoUrl: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
      },
    ],
    courses: [
      {
        id: 'crs-1',
        titulo: 'Curso Básico de Pistola — Fundamentos e Segurança',
        categoria: 'Iniciantes',
        data: '2026-12-19',
        horario: '08:30 às 13:00',
        cargaHoraria: '5 horas (Teórica + Prática)',
        instrutorNome: 'Marcos Vinícius Rocha',
        valorSocio: 320,
        valorNaoSocio: 450,
        vagasTotais: 12,
        vagasOcupadas: 7,
        descricao:
          'Ideal para quem busca o primeiro contato seguro com pistolas semiautomáticas. Inclui 50 disparos, alvo oficial, proteção auditiva e certificado Casamata.',
        imagemUrl: '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg',
        status: 'aberto',
      },
      {
        id: 'crs-2',
        titulo: 'Clínica de IPSC & Transição de Alvos',
        categoria: 'Esportivo',
        data: '2026-12-26',
        horario: '09:00 às 15:00',
        cargaHoraria: '6 horas',
        instrutorNome: 'Helena Vasconcelos',
        valorSocio: 480,
        valorNaoSocio: 620,
        vagasTotais: 10,
        vagasOcupadas: 6,
        descricao:
          'Otimize deslocamento, leitura de pistas, recarga emergencial e cadência de tiros em pistas padronizadas CBTP.',
        imagemUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        status: 'aberto',
      },
      {
        id: 'crs-3',
        titulo: 'Operação de Carabina & Espingarda Calibre 12',
        categoria: 'Armas Longas',
        data: '2027-01-09',
        horario: '08:00 às 14:00',
        cargaHoraria: '6 horas',
        instrutorNome: 'Sgt. Ricardo Alvarenga (R/1)',
        valorSocio: 540,
        valorNaoSocio: 690,
        vagasTotais: 8,
        vagasOcupadas: 3,
        descricao:
          'Posturas de tiro com arma longa, recarga tática, zeragem de mira óptica e solução de panes em pista fechada.',
        imagemUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        status: 'em-breve',
      },
    ],
    courseEnrollments: [
      {
        id: 'enr-1',
        courseId: 'crs-1',
        courseTitle: 'Curso Básico de Pistola — Fundamentos e Segurança',
        nome: 'Lucas Henrique Soares',
        cpf: '312.654.987-00',
        email: 'lucas.soares@exemplo.com.br',
        telefone: '(31) 99812-4455',
        ehSocio: false,
        createdAt: now,
      },
    ],
    calendarEvents: [
      {
        id: 'evt-1',
        titulo: 'Funcionamento Normal do Estande',
        categoria: 'funcionamento',
        data: '2026-12-10',
        horarioInicio: '09:00',
        horarioFim: '21:00',
        local: 'Estandes Indoor 1 a 10',
        descricao: 'Pistas abertas para filiados, convidados acompanhados e visitantes agendados.',
        createdBy: 'Recepção Casamata',
      },
      {
        id: 'evt-2',
        titulo: '5ª Etapa Campeonato Mineiro de Precisão',
        categoria: 'etapa',
        data: '2026-12-12',
        horarioInicio: '08:00',
        horarioFim: '17:00',
        local: 'Estande Principal Casamata — Betim',
        descricao: 'Etapa oficial válida para ranking anual e comprovação de habitualidade de nível II.',
        createdBy: 'Marketing Casamata',
      },
      {
        id: 'evt-3',
        titulo: 'Prova Interna Alcateia — Pistola 9mm e .380',
        categoria: 'prova',
        data: '2026-12-15',
        horarioInicio: '14:00',
        horarioFim: '20:00',
        local: 'Pistas 1 a 6',
        descricao: 'Prova de precisão 10 metros (20 disparos). Premiação para 1º, 2º e 3º lugares.',
        createdBy: 'Marketing Casamata',
      },
      {
        id: 'evt-4',
        titulo: 'Curso Básico de Pistola — Turma Dezembro',
        categoria: 'curso',
        data: '2026-12-19',
        horarioInicio: '08:30',
        horarioFim: '13:00',
        local: 'Sala de Aula + Estande 2',
        descricao: 'Formação completa de fundamentos e segurança com instrutor credenciado.',
        createdBy: 'Marketing Casamata',
      },
      {
        id: 'evt-5',
        titulo: 'Torneio de Confraternização Casamata',
        categoria: 'competicao',
        data: '2026-12-20',
        horarioInicio: '08:30',
        horarioFim: '16:30',
        local: 'Clube Completo — Betim',
        descricao: 'Competição festiva com pistas dinâmicas, aço reativo e premiação para a alcateia.',
        createdBy: 'Marketing Casamata',
      },
      {
        id: 'evt-6',
        titulo: 'Recesso de Natal — Clube Fechado',
        categoria: 'feriado',
        data: '2026-12-25',
        horarioInicio: '00:00',
        horarioFim: '23:59',
        local: 'Todas as unidades',
        descricao: 'Comunicado oficial: clube fechado no feriado de Natal. Retornamos dia 26/12 às 09h.',
        createdBy: 'Marketing Casamata',
      },
    ],
    storeProducts: [
      {
        id: 'prd-1',
        nome: 'Pistola G3 Toro Cal. 9x19mm — Preta Fosca',
        categoria: 'Armas',
        descricao: 'Sistema optic ready, 3 carregadores de 17 tiros, acabamento Tenifer de alta resistência. Venda mediante documentação CR/SINARM.',
        preco: 4890,
        precoPromocional: 4590,
        fotoUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        formasPagamento: ['PIX (5% desc.)', 'Cartão até 12x', 'Débito', 'Transferência'],
        estoque: 4,
        destaque: true,
        calibreOuEspecificacao: '9x19mm · Cano 4"',
        criadoPorRole: 'venda',
        createdAt: now,
      },
      {
        id: 'prd-2',
        nome: 'Caixa Munição 9x19mm Luger ETOG 124gr (50 un.)',
        categoria: 'Munições',
        descricao: 'Munição original de fábrica para treino e competição esportiva, excelente constância balística.',
        preco: 365,
        precoPromocional: 339,
        fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        formasPagamento: ['PIX', 'Cartão até 6x', 'Débito', 'Dinheiro'],
        estoque: 42,
        destaque: true,
        calibreOuEspecificacao: '9x19mm · 50 unidades',
        criadoPorRole: 'venda',
        createdAt: now,
      },
      {
        id: 'prd-3',
        nome: 'Abafador Eletrônico Tático Slim Pro NRR 24dB',
        categoria: 'Equipamentos',
        descricao: 'Amplificação de voz ambiente com corte automático instantâneo acima de 82dB. Perfil baixo para armas longas.',
        preco: 490,
        precoPromocional: 429,
        fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        formasPagamento: ['PIX', 'Cartão até 10x', 'Débito'],
        estoque: 15,
        destaque: true,
        calibreOuEspecificacao: 'NRR 24dB · Verde Oliva',
        criadoPorRole: 'venda',
        createdAt: now,
      },
      {
        id: 'prd-4',
        nome: 'Camisa Polo Dry-Fit Oficial Casamata Alcateia',
        categoria: 'Vestuário',
        descricao: 'Tecido tecnológico com proteção UV50+, brasão Casamata bordado em alta definição e corte ergonômico.',
        preco: 159,
        fotoUrl: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
        formasPagamento: ['PIX', 'Cartão até 4x', 'Débito', 'Dinheiro'],
        estoque: 28,
        calibreOuEspecificacao: 'Tamanhos P ao GG',
        criadoPorRole: 'venda',
        createdAt: now,
      },
      {
        id: 'prd-5',
        nome: 'Faca Bushcraft Full Tang Aço 1070 + Bainha Couro',
        categoria: 'Cutelaria',
        descricao: 'Lâmina temperada de 5 polegadas com tratamento fosfatizado, empunhadura em G10 texturizado e bainha artesanal.',
        preco: 420,
        precoPromocional: 380,
        fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        formasPagamento: ['PIX', 'Cartão até 6x', 'Débito'],
        estoque: 9,
        calibreOuEspecificacao: 'Aço Carbono 1070 · 5"',
        criadoPorRole: 'venda',
        createdAt: now,
      },
      {
        id: 'prd-6',
        nome: 'Coldre Kydex Velado + Porta Carregador Duplo',
        categoria: 'Para armas',
        descricao: 'Termomoldado sob medida em Kydex 2mm importado com ajuste de retenção e clip metálico reforçado.',
        preco: 310,
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        formasPagamento: ['PIX', 'Cartão até 6x', 'Débito'],
        estoque: 18,
        calibreOuEspecificacao: 'Compatível G2C / G3 / Glock',
        criadoPorRole: 'venda',
        createdAt: now,
      },
      {
        id: 'prd-7',
        nome: 'Revisão Completa + Limpeza Ultrassônica e Lubrificação',
        categoria: 'Serviços de Armaria',
        descricao: 'Desmontagem de 3º escalão, banho ultrassônico, inspeção de molas, percussor e teste funcional em bancada.',
        preco: 220,
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        formasPagamento: ['PIX', 'Cartão até 3x', 'Débito', 'Dinheiro'],
        estoque: 99,
        calibreOuEspecificacao: 'Prazo médio: 48h úteis',
        criadoPorRole: 'armeiro',
        createdAt: now,
      },
      {
        id: 'prd-8',
        nome: 'Instalação e Zeragem de Red Dot / Mira de Trítio',
        categoria: 'Serviços de Armaria',
        descricao: 'Torque calibrado com trava química adequada, alinhamento a laser e aferição em estande a 15 metros.',
        preco: 180,
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        formasPagamento: ['PIX', 'Cartão até 3x', 'Débito'],
        estoque: 99,
        calibreOuEspecificacao: 'Incluso teste em pista',
        criadoPorRole: 'armeiro',
        createdAt: now,
      },
    ],
    mediaItems: [
      {
        id: 'med-1',
        titulo: 'Etapa Regional IPSC — Melhores Momentos',
        tipo: 'foto',
        categoria: 'competicao',
        url: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        data: '2026-11-22',
        descricao: 'Registro das pistas dinâmicas disputadas no estande principal em Betim.',
      },
      {
        id: 'med-2',
        titulo: 'Turma de Formação Básica — Prática em Linha',
        tipo: 'foto',
        categoria: 'evento',
        url: '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg',
        data: '2026-11-28',
        descricao: 'Instrução individualizada de empunhadura, respiração e controle de gatilho.',
      },
      {
        id: 'med-3',
        titulo: 'Bastidores da Armaria — Alívio de Gatilho e Polimento',
        tipo: 'video',
        categoria: 'armaria',
        url: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        thumbnailUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        data: '2026-12-02',
        descricao: 'Clipe curto (0:45) demonstrando o processo de polimento de rampa e aferição de peso de gatilho na bancada Casamata.',
      },
      {
        id: 'med-4',
        titulo: 'Inauguração do Novo Lounge e Sala de Aula',
        tipo: 'foto',
        categoria: 'estande',
        url: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
        data: '2026-12-05',
        descricao: 'Espaço climatizado para recepção de filiados, familiares e briefings teóricos.',
      },
    ],
    gunsmithSchedules: [
      {
        id: 'gsch-1',
        nomeCliente: 'Carlos Eduardo Mendonça',
        cpf: '123.456.789-01',
        telefone: '(31) 98841-2201',
        email: 'carlos.mendonca@exemplo.com.br',
        modeloArma: 'Taurus TS9 9mm',
        calibre: '9x19mm',
        tipoSolicitacao: 'agendamento-envio',
        servicoDesejado: 'Instalação de mira de trítio + limpeza ultrassônica',
        dataPreferencial: '2026-12-14',
        observacoes: 'Levarei com 2 carregadores e maleta rígida.',
        status: 'agendado',
        valorEstimado: 360,
        createdAt: now,
      },
    ],
    gunsmithOrders: [
      {
        id: 'gord-1',
        dataEntrada: '2026-12-07',
        horaEntrada: '10:30',
        cpf: '123.456.789-01',
        nomeProprietario: 'Carlos Eduardo Mendonça',
        acessoriosInseridos: 'Maleta rígida preta, cadeado e lanterna tática acoplada',
        carregadores: '2 carregadores 17T',
        craf: 'CRAF-MG-992841',
        sigma: 'SIGMA-4RM-77821',
        sinarm: 'N/A',
        guia: 'GT-2026-88412',
        porte: 'Porte de Trânsito (CAC)',
        servicos: 'Revisão 3º Escalão + Polimento de Rampa + Troca de Mola Recuperadora',
        valorServico: 340,
        descricaoServico: 'Limpeza completa em cuba ultrassônica, troca do kit de molas de 15lbs e aferição em estande.',
        dataEntrega: '2026-12-11',
        status: 'Em Bancada',
        movimentacoes: [
          {
            dataHora: '2026-12-07 10:30',
            status: 'Entrada',
            observacao: 'Recebida na armaria com documentação conferida.',
            responsavel: 'Roberto Nogueira (Armaria)',
          },
          {
            dataHora: '2026-12-08 14:15',
            status: 'Em Bancada',
            observacao: 'Desmontagem iniciada e banho ultrassônico concluído.',
            responsavel: 'Roberto Nogueira (Armaria)',
          },
        ],
        createdAt: now,
      },
    ],
    consumptionItems: [
      {
        id: 'cit-1',
        nome: 'Munição 9x19mm Recarregada',
        setor: 'estande',
        tipoRegistro: 'consumo',
        valorSocio: 5.5,
        valorVisitante: 6.5,
        valorConvidado: 5.5,
        estoque: 2500,
        consumivel: true,
        categoria: 'Munição',
        createdBy: 'Diretoria Casamata',
      },
      {
        id: 'cit-2',
        nome: 'Munição .380 ACP Recarregada',
        setor: 'estande',
        tipoRegistro: 'consumo',
        valorSocio: 5.2,
        valorVisitante: 6.2,
        valorConvidado: 5.2,
        estoque: 1800,
        consumivel: true,
        categoria: 'Munição',
        createdBy: 'Diretoria Casamata',
      },
      {
        id: 'cit-3',
        nome: 'Munição .38 SPL Recarregada',
        setor: 'estande',
        tipoRegistro: 'consumo',
        valorSocio: 5.0,
        valorVisitante: 6.0,
        valorConvidado: 5.0,
        estoque: 1200,
        consumivel: true,
        categoria: 'Munição',
        createdBy: 'Diretoria Casamata',
      },
      {
        id: 'cit-4',
        nome: 'Alvo Oficial 4 Cores / IPSC Papelão',
        setor: 'estande',
        tipoRegistro: 'consumo',
        valorSocio: 8.0,
        valorVisitante: 12.0,
        valorConvidado: 10.0,
        estoque: 400,
        consumivel: true,
        categoria: 'Alvos',
        createdBy: 'Recepção Casamata',
      },
      {
        id: 'cit-5',
        nome: 'Locação de Pistola do Clube (por sessão)',
        setor: 'estande',
        tipoRegistro: 'servico',
        valorSocio: 40.0,
        valorVisitante: 90.0,
        valorConvidado: 60.0,
        estoque: 14,
        consumivel: false,
        categoria: 'Equipamento / Locação',
        createdBy: 'Instrutor Casamata',
      },
      {
        id: 'cit-6',
        nome: 'Kit Proteção (Abafador + Óculos Balístico)',
        setor: 'estande',
        tipoRegistro: 'servico',
        valorSocio: 0,
        valorVisitante: 25.0,
        valorConvidado: 15.0,
        estoque: 30,
        consumivel: false,
        categoria: 'Equipamento / Locação',
        createdBy: 'Recepção Casamata',
      },
      {
        id: 'cit-7',
        nome: 'Diária de Pista / Estande',
        setor: 'estande',
        tipoRegistro: 'servico',
        valorSocio: 0,
        valorVisitante: 120.0,
        valorConvidado: 60.0,
        estoque: 999,
        consumivel: false,
        categoria: 'Pista',
        createdBy: 'Diretoria Casamata',
      },
      {
        id: 'cit-8',
        nome: 'Kit Limpeza e Lubrificação Técnica (Insumos Armaria)',
        setor: 'armaria',
        tipoRegistro: 'consumo',
        valorSocio: 65.0,
        valorVisitante: 85.0,
        valorConvidado: 75.0,
        estoque: 40,
        consumivel: true,
        categoria: 'Insumos de Armaria',
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        descricao: 'Solvente, óleo lubrificante sintético e escovas consumíveis aplicadas na bancada.',
        createdBy: 'Roberto Nogueira (Armaria)',
      },
      {
        id: 'cit-9',
        nome: 'Limpeza Completa & Inspeção de Bancada',
        setor: 'armaria',
        tipoRegistro: 'servico',
        valorSocio: 120.0,
        valorVisitante: 160.0,
        valorConvidado: 140.0,
        estoque: 999,
        consumivel: false,
        categoria: 'Serviço de Armaria',
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        descricao: 'Desmontagem de 2º escalão, limpeza em cuba ultrassônica e inspeção funcional.',
        createdBy: 'Roberto Nogueira (Armaria)',
      },
    ],
    stockEntries: [],
    comandas: [
      {
        id: 'cmd-1',
        numero: 'CMD-2026-0101',
        clientType: 'filiado',
        filiadoId: 'usr-filiado-1',
        clienteNome: 'Carlos Eduardo Mendonça',
        clienteCpf: '123.456.789-01',
        clienteTelefone: '(31) 98841-2201',
        numeroFiliacao: 'CM-1042',
        openedAt: '2026-12-08T15:10:00.000Z',
        openedByUserId: 'usr-recepcao-1',
        openedByName: 'Juliana Costa Ribeiro',
        status: 'fechada',
        assignedInstructorId: 'usr-instrutor-1',
        assignedInstructorName: 'Marcos Vinícius Rocha',
        assignedAt: '2026-12-08T15:14:00.000Z',
        closedAt: '2026-12-08T16:45:00.000Z',
        closedByUserId: 'usr-recepcao-1',
        closedByName: 'Juliana Costa Ribeiro',
        formaPagamento: 'PIX',
        items: [
          {
            id: 'cli-1',
            consumptionItemId: 'cit-1',
            nomeProduto: 'Munição 9x19mm Recarregada',
            quantidade: 50,
            valorUnitario: 5.5,
            subtotal: 275,
            consumivel: true,
            addedByUserId: 'usr-instrutor-1',
            addedByName: 'Marcos Vinícius Rocha',
            addedAt: '2026-12-08T15:20:00.000Z',
          },
          {
            id: 'cli-2',
            consumptionItemId: 'cit-4',
            nomeProduto: 'Alvo Oficial 4 Cores / IPSC Papelão',
            quantidade: 2,
            valorUnitario: 8.0,
            subtotal: 16,
            consumivel: true,
            addedByUserId: 'usr-instrutor-1',
            addedByName: 'Marcos Vinícius Rocha',
            addedAt: '2026-12-08T15:20:00.000Z',
          },
        ],
        total: 291,
      },
      {
        id: 'cmd-2',
        numero: 'CMD-2026-0102',
        clientType: 'filiado',
        filiadoId: 'usr-filiado-2',
        clienteNome: 'Fernanda Alves Teixeira',
        clienteCpf: '234.567.890-12',
        clienteTelefone: '(31) 99120-3344',
        numeroFiliacao: 'CM-1088',
        openedAt: '2026-12-09T13:30:00.000Z',
        openedByUserId: 'usr-recepcao-1',
        openedByName: 'Juliana Costa Ribeiro',
        status: 'aberta',
        items: [],
        total: 0,
      },
    ],
    competitionResults: [
      {
        id: 'res-1',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        campeonato: 'Campeonato Mineiro Casamata 2026',
        etapa: '4ª Etapa — Precisão 10m',
        modalidade: 'Pistola Production',
        calibre: '9x19mm',
        pontuacao: 188,
        colocacao: '2º Lugar Geral',
        data: '2026-11-14',
      },
      {
        id: 'res-2',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        campeonato: 'Copa Betim de Tiro Esportivo',
        etapa: 'Etapa Única',
        modalidade: 'Duelo 20 Segundos',
        calibre: '9x19mm',
        pontuacao: 194,
        colocacao: '1º Lugar Categoria',
        data: '2026-10-18',
      },
      {
        id: 'res-3',
        filiadoId: 'usr-filiado-2',
        filiadoNome: 'Fernanda Alves Teixeira',
        campeonato: 'Campeonato Mineiro Casamata 2026',
        etapa: '4ª Etapa — Precisão 10m',
        modalidade: 'Pistola Damas',
        calibre: '.380 ACP',
        pontuacao: 184,
        colocacao: '1º Lugar Damas',
        data: '2026-11-14',
      },
    ],
    habitualidades: [
      {
        id: 'hab-1',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        data: '2026-12-08',
        estande: 'Estande Indoor Casamata — Pista 4',
        calibre: '9x19mm',
        armaUtilizada: 'Pistola G3 Toro (CRAF-MG-992841)',
        quantidadeDisparos: 50,
        instrutorResponsavel: 'Marcos Vinícius Rocha',
        protocolo: 'HAB-2026-4410',
      },
      {
        id: 'hab-2',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        data: '2026-11-14',
        estande: 'Estande Principal Casamata',
        calibre: '9x19mm',
        armaUtilizada: 'Pistola G3 Toro (CRAF-MG-992841)',
        quantidadeDisparos: 80,
        instrutorResponsavel: 'Helena Vasconcelos',
        protocolo: 'HAB-2026-4198',
      },
      {
        id: 'hab-3',
        filiadoId: 'usr-filiado-2',
        filiadoNome: 'Fernanda Alves Teixeira',
        data: '2026-11-29',
        estande: 'Estande Indoor Casamata — Pista 2',
        calibre: '.380 ACP',
        armaUtilizada: 'Pistola PT-838C',
        quantidadeDisparos: 60,
        instrutorResponsavel: 'Helena Vasconcelos',
        protocolo: 'HAB-2026-4302',
      },
    ],
    supportTickets: [
      {
        id: 'tkt-1',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        assunto: 'Solicitação de Declaração de Habitualidade 2026',
        categoria: 'Habitualidade',
        status: 'em-atendimento',
        mensagens: [
          {
            id: 'msg-1',
            senderId: 'usr-filiado-1',
            senderName: 'Carlos Eduardo Mendonça',
            senderRole: 'Filiado',
            texto: 'Olá! Gostaria de solicitar a emissão consolidada das minhas habitualidades de 2026 para atualização no SisGCorp.',
            createdAt: '2026-12-07T14:00:00.000Z',
          },
          {
            id: 'msg-2',
            senderId: 'usr-recepcao-1',
            senderName: 'Juliana Costa Ribeiro',
            senderRole: 'Recepção',
            texto: 'Olá Carlos! Já conferimos seus registros de treino e etapas. O documento consolidado já foi disponibilizado na sua aba Documentos.',
            createdAt: '2026-12-07T15:20:00.000Z',
          },
        ],
        createdAt: '2026-12-07T14:00:00.000Z',
        updatedAt: '2026-12-07T15:20:00.000Z',
      },
    ],
    documents: [
      {
        id: 'doc-1',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        titulo: 'Declaração de Filiação Ativa — 2026',
        tipo: 'Declaração de Filiação',
        direcao: 'enviado-pelo-clube',
        nomeArquivo: 'declaracao_filiacao_CM1042.txt',
        conteudoTexto:
          'CASAMATA CLUBE DE TIRO E CAÇA - BETIM/MG\nDECLARAÇÃO OFICIAL DE FILIAÇÃO\nDeclaramos que Carlos Eduardo Mendonça (CPF 123.456.789-01, Filiação CM-1042) encontra-se regularmente filiado e ativo junto a esta entidade para fins de comprovação perante a 4ª Região Militar.',
        status: 'disponivel',
        enviadoPorNome: 'Juliana Costa Ribeiro (Recepção)',
        createdAt: '2026-12-05T11:00:00.000Z',
      },
      {
        id: 'doc-2',
        filiadoId: 'usr-filiado-1',
        filiadoNome: 'Carlos Eduardo Mendonça',
        titulo: 'Relatório de Habitualidades Consolidado 2026',
        tipo: 'Habitualidade',
        direcao: 'enviado-pelo-clube',
        nomeArquivo: 'habitualidades_2026_CM1042.txt',
        conteudoTexto:
          'CASAMATA CLUBE DE TIRO E CAÇA\nEXTRATO DE HABITUALIDADES\nFiliado: Carlos Eduardo Mendonça (CR-482910-4RM)\nRegistros Validados: 08/12/2026 (50 disparos 9mm) · 14/11/2026 (80 disparos 9mm)\nAutenticação: Diretoria Técnica Casamata.',
        status: 'disponivel',
        enviadoPorNome: 'Juliana Costa Ribeiro (Recepção)',
        createdAt: '2026-12-07T15:18:00.000Z',
      },
    ],
    contactMessages: [],
    newsletterSubscribers: [],
    paymentConfig: getDefaultPaymentConfig(now),
    ecommerceOrders: [],
  };
}

function loadStaticDb(): LocalDatabase {
  if (memoryFallbackDb) return memoryFallbackDb;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDatabase;
      if (parsed && parsed.settings && Array.isArray(parsed.users)) {
        memoryFallbackDb = normalizeStaticDb(parsed);
        return memoryFallbackDb;
      }
    }
  } catch {
    // Ignore storage unavailability
  }
  memoryFallbackDb = createInitialStaticDb();
  saveStaticDb(memoryFallbackDb);
  return memoryFallbackDb;
}

function saveStaticDb(db: LocalDatabase): void {
  memoryFallbackDb = db;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

function getAuthedUser(db: LocalDatabase): LocalStoredUser {
  if (!staticSessionUserId) {
    throw new Error('Autenticação necessária.');
  }
  const user = db.users.find((u) => u.id === staticSessionUserId && u.ativo);
  if (!user) {
    throw new Error('Sessão expirada.');
  }
  return user;
}

function hasAnyRole(user: LocalStoredUser, allowed: UserRole[]): boolean {
  if (user.roles.includes('administrador')) return true;
  return user.roles.some((r) => allowed.includes(r));
}

export async function handleStaticFallbackRequest<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {}
): Promise<T> {
  const method = options.method || 'GET';
  const body = (options.body || {}) as Record<string, unknown>;
  const db = loadStaticDb();
  const path = url.split('?')[0];

  // PUBLIC ROUTES
  if (method === 'GET' && path === '/api/public/bootstrap') {
    const adminUser = db.users.find((u) => u.roles.includes('administrador'));
    const needsAdminClaim = !db.adminClaimed && (!adminUser || !adminUser.passwordHash);
    return {
      needsAdminClaim,
      settings: {
        ...db.settings,
        infrastructureSpaces: (db.settings.infrastructureSpaces || []).filter((sp) => !sp.archived),
      },
      instructors: db.instructors.filter((i) => !i.archived),
      courses: db.courses.filter((c) => !c.archived),
      calendarEvents: db.calendarEvents.filter((e) => !e.archived),
      storeProducts: db.storeProducts.filter((p) => p.visivelNaLoja !== false),
      mediaItems: db.mediaItems.filter((m) => !m.archived),
      ecommerceConfig: toPublicEcommerceConfig(db.paymentConfig, false),
    } as T;
  }

  if (method === 'POST' && path === '/api/public/course-enroll') {
    const course = db.courses.find((c) => c.id === body.courseId);
    if (!course) throw new Error('Curso não encontrado.');
    if (course.vagasOcupadas >= course.vagasTotais) throw new Error('Turma sem vagas disponíveis.');
    const enrollment: CourseEnrollment = {
      id: makeId('enr'),
      courseId: course.id,
      courseTitle: course.titulo,
      nome: String(body.nome || '').trim(),
      cpf: String(body.cpf || '').trim(),
      email: String(body.email || '').trim(),
      telefone: String(body.telefone || '').trim(),
      ehSocio: Boolean(body.ehSocio),
      numeroFiliacao: body.ehSocio ? String(body.numeroFiliacao || '').trim() : undefined,
      createdAt: new Date().toISOString(),
    };
    course.vagasOcupadas += 1;
    db.courseEnrollments.unshift(enrollment);
    saveStaticDb(db);
    return { enrollment, course } as T;
  }

  if (method === 'POST' && path === '/api/public/armaria-schedule') {
    const entry: GunsmithSchedule = {
      id: makeId('gsch'),
      nomeCliente: String(body.nomeCliente || '').trim(),
      cpf: String(body.cpf || '').trim(),
      telefone: String(body.telefone || '').trim(),
      email: String(body.email || '').trim(),
      modeloArma: String(body.modeloArma || '').trim(),
      calibre: String(body.calibre || '').trim(),
      tipoSolicitacao: body.tipoSolicitacao === 'agendamento-envio' ? 'agendamento-envio' : 'orcamento',
      servicoDesejado: String(body.servicoDesejado || '').trim(),
      dataPreferencial: String(body.dataPreferencial || '').trim(),
      observacoes: String(body.observacoes || '').trim(),
      status: 'pendente',
      createdAt: new Date().toISOString(),
    };
    db.gunsmithSchedules.unshift(entry);
    saveStaticDb(db);
    return { schedule: entry } as T;
  }

  if (method === 'POST' && path === '/api/public/contact') {
    const msg: ContactMessage = {
      id: makeId('cnt'),
      nome: String(body.nome || '').trim(),
      email: String(body.email || '').trim(),
      telefone: String(body.telefone || '').trim(),
      assunto: String(body.assunto || 'Contato pelo site').trim(),
      mensagem: String(body.mensagem || '').trim(),
      createdAt: new Date().toISOString(),
    };
    db.contactMessages.unshift(msg);
    saveStaticDb(db);
    return { message: msg } as T;
  }

  if (method === 'POST' && path === '/api/public/newsletter') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!db.newsletterSubscribers.some((s) => s.email === email)) {
      db.newsletterSubscribers.unshift({
        id: makeId('nws'),
        nome: String(body.nome || '').trim(),
        email,
        createdAt: new Date().toISOString(),
      });
      saveStaticDb(db);
    }
    return { ok: true } as T;
  }

  // AUTH ROUTES (STATIC PREVIEW MODE)
  if (method === 'POST' && path === '/api/auth/claim-admin') {
    const rawCpf = String(body.cpf || '733.636.421-72').trim();
    const cpfDigits = rawCpf.replace(/\D/g, '');
    if (cpfDigits.length !== 11) throw new Error('Informe um CPF válido com 11 dígitos.');
    const formattedCpf = `${cpfDigits.slice(0, 3)}.${cpfDigits.slice(3, 6)}.${cpfDigits.slice(6, 9)}-${cpfDigits.slice(9)}`;
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !email.includes('@')) throw new Error('Informe um e-mail válido.');
    if (password.length < 6) throw new Error('Defina uma senha com no mínimo 6 caracteres.');
    const hash = await hashLocalPassword(password);
    let admin = db.users.find((u) => u.roles.includes('administrador'));
    if (admin) {
      admin.nome = String(body.nome || '').trim() || admin.nome;
      admin.cpf = formattedCpf;
      admin.email = email;
      admin.passwordHash = hash;
      admin.ativo = true;
    } else {
      admin = {
        id: makeId('usr'),
        nome: String(body.nome || '').trim() || 'Maerllen Cezar de Carvalho Lima',
        email,
        cpf: formattedCpf,
        telefone: '(31) 99702-1160',
        numeroFiliacao: 'CM-0001',
        roles: ['administrador'],
        ativo: true,
        passwordHash: hash,
        createdAt: new Date().toISOString(),
      };
      db.users.unshift(admin);
    }
    db.adminClaimed = true;
    saveStaticDb(db);
    staticSessionUserId = admin.id;
    return { token: `static-${makeId('tok')}`, user: toPublicUser(admin) } as T;
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const rawCpf = String(body.cpf ?? body.identifier ?? '').trim();
    const password = String(body.password || '');
    const normalizedDigits = rawCpf.replace(/\D/g, '');
    if (normalizedDigits.length !== 11 || !password) {
      throw new Error('Informe um CPF válido (11 dígitos) e sua senha.');
    }
    const user = db.users.find(
      (u) => u.ativo && u.cpf.replace(/\D/g, '') === normalizedDigits
    );
    if (!user || !(await verifyLocalPassword(password, user.passwordHash))) {
      throw new Error('CPF ou senha inválidos.');
    }
    staticSessionUserId = user.id;
    return { token: `static-${makeId('tok')}`, user: toPublicUser(user) } as T;
  }

  if (method === 'GET' && path === '/api/auth/me') {
    const user = getAuthedUser(db);
    return { user: toPublicUser(user) } as T;
  }

  // PORTAL SUMMARY
  if (method === 'GET' && path === '/api/portal/summary') {
    const user = getAuthedUser(db);
    const isAdmin = user.roles.includes('administrador');
    const canSeeUsers = hasAnyRole(user, ['recepcao', 'marketing', 'instrutor', 'armeiro', 'venda']);
    const canSeeAllComandas = hasAnyRole(user, ['recepcao', 'armeiro', 'venda']);
    let comandas: Comanda[] = [];
    if (isAdmin || canSeeAllComandas) {
      comandas = db.comandas;
    } else {
      const seen = new Set<string>();
      for (const c of db.comandas) {
        const allowInstructor =
          user.roles.includes('instrutor') &&
          ((c.status === 'aberta' && !c.assignedInstructorId) || c.assignedInstructorId === user.id);
        const allowFiliado =
          user.roles.includes('filiado') &&
          (c.filiadoId === user.id || c.linkedFiliadoId === user.id);
        if ((allowInstructor || allowFiliado) && !seen.has(c.id)) {
          seen.add(c.id);
          comandas.push(c);
        }
      }
    }
    const stockEntries = isAdmin
      ? db.stockEntries
      : db.stockEntries.filter((e) => {
          if (e.setor === 'estande' && user.roles.includes('instrutor')) return true;
          if (e.setor === 'armaria' && user.roles.includes('armeiro')) return true;
          return false;
        });
    return {
      user: toPublicUser(user),
      settings: db.settings,
      users: canSeeUsers ? db.users.map(toPublicUser) : [toPublicUser(user)],
      comandas,
      consumptionItems: hasAnyRole(user, ['instrutor', 'armeiro', 'recepcao']) ? db.consumptionItems : [],
      stockEntries,
      storeProducts: hasAnyRole(user, ['venda', 'armeiro', 'recepcao']) ? db.storeProducts : [],
      calendarEvents: db.calendarEvents,
      courses: db.courses,
      courseEnrollments: hasAnyRole(user, ['marketing', 'recepcao']) ? db.courseEnrollments : [],
      instructors: db.instructors,
      mediaItems: db.mediaItems,
      gunsmithSchedules: hasAnyRole(user, ['armeiro']) ? db.gunsmithSchedules : [],
      gunsmithOrders: hasAnyRole(user, ['armeiro']) ? db.gunsmithOrders : [],
      competitionResults: hasAnyRole(user, ['recepcao', 'marketing', 'instrutor'])
        ? db.competitionResults
        : db.competitionResults.filter((r) => r.filiadoId === user.id),
      habitualidades: hasAnyRole(user, ['recepcao', 'instrutor'])
        ? db.habitualidades
        : db.habitualidades.filter((h) => h.filiadoId === user.id),
      supportTickets: hasAnyRole(user, ['recepcao'])
        ? db.supportTickets
        : db.supportTickets.filter((t) => t.filiadoId === user.id),
      documents: hasAnyRole(user, ['recepcao'])
        ? db.documents
        : db.documents.filter((d) => d.filiadoId === user.id),
      contactMessages: hasAnyRole(user, ['recepcao', 'marketing']) ? db.contactMessages : [],
      paymentConfig: isAdmin
        ? { ...db.paymentConfig, accessTokenConfigured: false, webhookSecretConfigured: false }
        : null,
      ecommerceOrders:
        isAdmin || hasAnyRole(user, ['venda', 'recepcao'])
          ? db.ecommerceOrders
          : db.ecommerceOrders.filter(
              (o) => o.userId === user.id || o.clienteCpf.replace(/\D/g, '') === user.cpf.replace(/\D/g, '')
            ),
    } as T;
  }

  // MEDIA UPLOAD FALLBACK
  if (method === 'POST' && path === '/api/uploads/media') {
    getAuthedUser(db);
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    if (!/^data:(image\/(jpeg|jpg|png|webp)|video\/(mp4|webm|ogg|quicktime));base64,/.test(dataUrl)) {
      throw new Error('Formato não suportado. Envie JPG, PNG, WEBP, MP4, WEBM, OGG ou MOV.');
    }
    return {
      url: dataUrl,
      mediaType: dataUrl.startsWith('data:video/') ? 'video' : 'image',
    } as T;
  }

  // THEME & SETTINGS
  if (method === 'PATCH' && path === '/api/settings/theme') {
    getAuthedUser(db);
    if (typeof body.activeTheme === 'string') db.settings.activeTheme = body.activeTheme as SiteThemeId;
    if (typeof body.announcementText === 'string') db.settings.announcementText = body.announcementText.trim();
    if (typeof body.wolfInteractiveEnabled === 'boolean') db.settings.wolfInteractiveEnabled = body.wolfInteractiveEnabled;
    db.settings.updatedAt = new Date().toISOString();
    saveStaticDb(db);
    return { settings: db.settings } as T;
  }

  if (method === 'PATCH' && path === '/api/settings/site') {
    const actor = getAuthedUser(db);
    if (!actor.roles.includes('administrador')) throw new Error('Apenas administradores podem editar o site.');
    db.settings = {
      ...db.settings,
      ...(body as Partial<SiteSettings>),
      updatedAt: new Date().toISOString(),
    };
    saveStaticDb(db);
    return { settings: db.settings } as T;
  }

  if (method === 'PATCH' && path === '/api/settings/instructors-header') {
    const actor = getAuthedUser(db);
    if (!hasAnyRole(actor, ['instrutor'])) throw new Error('Sem permissão para editar o Corpo Técnico.');
    if (typeof body.instructorsEyebrow === 'string') db.settings.instructorsEyebrow = body.instructorsEyebrow.trim();
    if (typeof body.instructorsTitle === 'string') db.settings.instructorsTitle = body.instructorsTitle.trim();
    if (typeof body.instructorsSubtitle === 'string') db.settings.instructorsSubtitle = body.instructorsSubtitle.trim();
    db.settings.updatedAt = new Date().toISOString();
    saveStaticDb(db);
    return { settings: db.settings } as T;
  }

  // INSTRUCTORS
  if (method === 'POST' && path === '/api/instructors') {
    const actor = getAuthedUser(db);
    if (!hasAnyRole(actor, ['instrutor'])) throw new Error('Sem permissão para gerenciar instrutores.');
    const instructor: Instructor = {
      id: makeId('inst'),
      nome: String(body.nome || '').trim(),
      especialidade: String(body.especialidade || 'Instrutor de Tiro').trim(),
      registro: String(body.registro || 'IAT Credenciado').trim(),
      descricao: String(body.descricao || '').trim(),
      curriculo: Array.isArray(body.curriculo) ? body.curriculo.map(String).filter(Boolean) : [],
      fotoUrl: String(body.fotoUrl || '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg'),
      archived: false,
    };
    db.instructors.push(instructor);
    saveStaticDb(db);
    return { instructor } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/instructors/')) {
    const actor = getAuthedUser(db);
    if (!hasAnyRole(actor, ['instrutor'])) throw new Error('Sem permissão para gerenciar instrutores.');
    const id = path.slice('/api/instructors/'.length);
    const inst = db.instructors.find((i) => i.id === id);
    if (!inst) throw new Error('Instrutor não encontrado.');
    if (typeof body.nome === 'string' && body.nome.trim()) inst.nome = body.nome.trim();
    if (typeof body.especialidade === 'string') inst.especialidade = body.especialidade.trim();
    if (typeof body.registro === 'string') inst.registro = body.registro.trim();
    if (typeof body.descricao === 'string') inst.descricao = body.descricao.trim();
    if (Array.isArray(body.curriculo)) inst.curriculo = body.curriculo.map(String).filter(Boolean);
    if (typeof body.fotoUrl === 'string' && body.fotoUrl.trim()) inst.fotoUrl = body.fotoUrl.trim();
    if (typeof body.archived === 'boolean') inst.archived = body.archived;
    saveStaticDb(db);
    return { instructor: inst } as T;
  }

  // USERS
  if (method === 'POST' && path === '/api/users') {
    const actor = getAuthedUser(db);
    const password = String(body.password || '');
    const cpfDigits = String(body.cpf || '').replace(/\D/g, '').slice(0, 11);
    if (cpfDigits.length !== 11) throw new Error('Informe um CPF válido (xxx.xxx.xxx-xx).');
    const formattedCpf = `${cpfDigits.slice(0, 3)}.${cpfDigits.slice(3, 6)}.${cpfDigits.slice(6, 9)}-${cpfDigits.slice(9)}`;
    if (db.users.some((u) => u.cpf.replace(/\D/g, '') === cpfDigits)) {
      throw new Error('Já existe um usuário cadastrado com este CPF.');
    }
    const phoneDigits = String(body.telefone || '').replace(/\D/g, '').slice(0, 11);
    const formattedPhone =
      phoneDigits.length === 0
        ? ''
        : phoneDigits.length <= 2
          ? `(${phoneDigits}`
          : phoneDigits.length <= 3
            ? `(${phoneDigits.slice(0, 2)}) ${phoneDigits.slice(2)}`
            : phoneDigits.length <= 7
              ? `(${phoneDigits.slice(0, 2)}) ${phoneDigits.slice(2, 3)} ${phoneDigits.slice(3)}`
              : `(${phoneDigits.slice(0, 2)}) ${phoneDigits.slice(2, 3)} ${phoneDigits.slice(3, 7)}-${phoneDigits.slice(7, 11)}`;
    const hash = await hashLocalPassword(password);
    const roles: UserRole[] =
      actor.roles.includes('administrador') && Array.isArray(body.roles) && body.roles.length > 0
        ? (body.roles as UserRole[])
        : ['filiado'];
    const newUser: LocalStoredUser = {
      id: makeId('usr'),
      nome: String(body.nome || '').trim(),
      email: String(body.email || '').trim().toLowerCase(),
      cpf: formattedCpf,
      telefone: formattedPhone,
      numeroFiliacao: String(body.numeroFiliacao || '').trim() || `CM-${db.users.length + 1090}`,
      crNumero: String(body.crNumero || '').trim() || undefined,
      crValidade: String(body.crValidade || '').trim() || undefined,
      roles,
      ativo: true,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.users.unshift(newUser);
    saveStaticDb(db);
    return { user: toPublicUser(newUser) } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/users/')) {
    const actor = getAuthedUser(db);
    const isAdmin = actor.roles.includes('administrador');
    if (!hasAnyRole(actor, ['recepcao'])) throw new Error('Sem permissão para alterar usuário.');
    const id = path.slice('/api/users/'.length);
    const target = db.users.find((u) => u.id === id);
    if (!target) throw new Error('Usuário não encontrado.');
    if (!isAdmin && (!target.roles.includes('filiado') || target.roles.includes('administrador'))) {
      throw new Error('Recepção só pode alterar dados cadastrais de filiados.');
    }
    if (typeof body.nome === 'string' && body.nome.trim()) target.nome = body.nome.trim();
    if (typeof body.email === 'string' && body.email.trim()) target.email = body.email.trim().toLowerCase();
    if (typeof body.cpf === 'string' && body.cpf.trim()) {
      const digits = body.cpf.replace(/\D/g, '').slice(0, 11);
      if (digits.length !== 11) throw new Error('CPF inválido. Use xxx.xxx.xxx-xx.');
      target.cpf = `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
    }
    if (typeof body.telefone === 'string') {
      const d = body.telefone.replace(/\D/g, '').slice(0, 11);
      target.telefone =
        d.length === 0
          ? ''
          : d.length <= 2
            ? `(${d}`
            : d.length <= 3
              ? `(${d.slice(0, 2)}) ${d.slice(2)}`
              : d.length <= 7
                ? `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3)}`
                : `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7, 11)}`;
    }
    if (typeof body.numeroFiliacao === 'string') target.numeroFiliacao = body.numeroFiliacao.trim() || undefined;
    if (typeof body.crNumero === 'string') target.crNumero = body.crNumero.trim() || undefined;
    if (typeof body.crValidade === 'string') target.crValidade = body.crValidade.trim() || undefined;
    if (isAdmin && typeof body.ativo === 'boolean') target.ativo = body.ativo;
    if (isAdmin && Array.isArray(body.roles) && body.roles.length > 0) target.roles = body.roles as UserRole[];
    if (typeof body.newPassword === 'string' && body.newPassword.length >= 6) {
      target.passwordHash = await hashLocalPassword(body.newPassword);
    }
    saveStaticDb(db);
    return { user: toPublicUser(target) } as T;
  }

  if (method === 'DELETE' && path.startsWith('/api/users/')) {
    const actor = getAuthedUser(db);
    if (!actor.roles.includes('administrador')) throw new Error('Apenas administradores podem excluir usuários.');
    const id = path.slice('/api/users/'.length);
    if (id === actor.id) throw new Error('Você não pode excluir sua própria conta conectada.');
    db.users = db.users.filter((u) => u.id !== id);
    saveStaticDb(db);
    return { ok: true } as T;
  }

  // CALENDAR
  if (method === 'POST' && path === '/api/calendar') {
    const actor = getAuthedUser(db);
    const evt: CalendarEvent = {
      id: makeId('evt'),
      titulo: String(body.titulo || '').trim(),
      categoria: (body.categoria as CalendarCategory) || 'funcionamento',
      data: String(body.data || ''),
      horarioInicio: String(body.horarioInicio || '09:00'),
      horarioFim: String(body.horarioFim || '18:00'),
      local: String(body.local || 'Casamata Betim'),
      descricao: String(body.descricao || ''),
      createdBy: actor.nome,
    };
    db.calendarEvents.push(evt);
    db.calendarEvents.sort((a, b) => a.data.localeCompare(b.data));
    saveStaticDb(db);
    return { event: evt } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/calendar/')) {
    getAuthedUser(db);
    const id = path.slice('/api/calendar/'.length);
    const evt = db.calendarEvents.find((e) => e.id === id);
    if (!evt) throw new Error('Evento não encontrado.');
    if (typeof body.titulo === 'string' && body.titulo.trim()) evt.titulo = body.titulo.trim();
    if (typeof body.categoria === 'string') evt.categoria = body.categoria as CalendarCategory;
    if (typeof body.data === 'string' && body.data.trim()) evt.data = body.data.trim();
    if (typeof body.horarioInicio === 'string') evt.horarioInicio = body.horarioInicio.trim();
    if (typeof body.horarioFim === 'string') evt.horarioFim = body.horarioFim.trim();
    if (typeof body.local === 'string') evt.local = body.local.trim();
    if (typeof body.descricao === 'string') evt.descricao = body.descricao.trim();
    if (typeof body.archived === 'boolean') evt.archived = body.archived;
    db.calendarEvents.sort((a, b) => a.data.localeCompare(b.data));
    saveStaticDb(db);
    return { event: evt } as T;
  }

  if (method === 'DELETE' && path.startsWith('/api/calendar/')) {
    getAuthedUser(db);
    const id = path.slice('/api/calendar/'.length);
    db.calendarEvents = db.calendarEvents.filter((e) => e.id !== id);
    saveStaticDb(db);
    return { ok: true } as T;
  }

  // COURSES
  if (method === 'POST' && path === '/api/courses') {
    getAuthedUser(db);
    const course: Course = {
      id: makeId('crs'),
      titulo: String(body.titulo || '').trim(),
      categoria: String(body.categoria || 'Formação'),
      data: String(body.data || ''),
      horario: String(body.horario || '08:30 às 13:00'),
      cargaHoraria: String(body.cargaHoraria || '5 horas'),
      instrutorNome: String(body.instrutorNome || 'Equipe Casamata'),
      valorSocio: Number(body.valorSocio) || 0,
      valorNaoSocio: Number(body.valorNaoSocio) || 0,
      vagasTotais: Number(body.vagasTotais) || 10,
      vagasOcupadas: 0,
      descricao: String(body.descricao || ''),
      imagemUrl: String(body.imagemUrl || '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg'),
      status: (['aberto', 'encerrado', 'em-breve'].includes(String(body.status)) ? body.status : 'aberto') as Course['status'],
      archived: false,
    };
    db.courses.unshift(course);
    saveStaticDb(db);
    return { course } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/courses/')) {
    getAuthedUser(db);
    const id = path.slice('/api/courses/'.length);
    const course = db.courses.find((c) => c.id === id);
    if (!course) throw new Error('Curso não encontrado.');
    if (typeof body.titulo === 'string' && body.titulo.trim()) course.titulo = body.titulo.trim();
    if (typeof body.categoria === 'string') course.categoria = body.categoria.trim();
    if (typeof body.data === 'string' && body.data.trim()) course.data = body.data.trim();
    if (typeof body.horario === 'string') course.horario = body.horario.trim();
    if (typeof body.cargaHoraria === 'string') course.cargaHoraria = body.cargaHoraria.trim();
    if (typeof body.instrutorNome === 'string') course.instrutorNome = body.instrutorNome.trim();
    if (body.valorSocio !== undefined) course.valorSocio = Number(body.valorSocio) || 0;
    if (body.valorNaoSocio !== undefined) course.valorNaoSocio = Number(body.valorNaoSocio) || 0;
    if (body.vagasTotais !== undefined) course.vagasTotais = Number(body.vagasTotais) || course.vagasTotais;
    if (typeof body.descricao === 'string') course.descricao = body.descricao.trim();
    if (typeof body.imagemUrl === 'string' && body.imagemUrl.trim()) course.imagemUrl = body.imagemUrl.trim();
    if (['aberto', 'encerrado', 'em-breve'].includes(String(body.status))) {
      course.status = body.status as Course['status'];
    }
    if (typeof body.archived === 'boolean') course.archived = body.archived;
    saveStaticDb(db);
    return { course } as T;
  }

  if (method === 'DELETE' && path.startsWith('/api/courses/')) {
    getAuthedUser(db);
    const id = path.slice('/api/courses/'.length);
    db.courses = db.courses.filter((c) => c.id !== id);
    saveStaticDb(db);
    return { ok: true } as T;
  }

  // MEDIA
  if (method === 'POST' && path === '/api/media') {
    getAuthedUser(db);
    const urlStr = String(body.url || '/src/assets/images/hero_estande_tiro_1796825525225.jpg');
    const item: MediaItem = {
      id: makeId('med'),
      titulo: String(body.titulo || '').trim(),
      tipo: body.tipo === 'video' ? 'video' : 'foto',
      categoria: (body.categoria as MediaItem['categoria']) || 'evento',
      url: urlStr,
      thumbnailUrl: String(body.thumbnailUrl || urlStr),
      data: String(body.data || new Date().toISOString().slice(0, 10)),
      descricao: String(body.descricao || ''),
      archived: false,
    };
    db.mediaItems.unshift(item);
    saveStaticDb(db);
    return { mediaItem: item } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/media/')) {
    getAuthedUser(db);
    const id = path.slice('/api/media/'.length);
    const item = db.mediaItems.find((m) => m.id === id);
    if (!item) throw new Error('Mídia não encontrada.');
    if (typeof body.titulo === 'string' && body.titulo.trim()) item.titulo = body.titulo.trim();
    if (body.tipo === 'foto' || body.tipo === 'video') item.tipo = body.tipo;
    if (['evento', 'armaria', 'estande', 'competicao'].includes(String(body.categoria))) {
      item.categoria = body.categoria as MediaItem['categoria'];
    }
    if (typeof body.url === 'string' && body.url.trim()) {
      item.url = body.url.trim();
      if (!body.thumbnailUrl) item.thumbnailUrl = item.url;
    }
    if (typeof body.thumbnailUrl === 'string' && body.thumbnailUrl.trim()) item.thumbnailUrl = body.thumbnailUrl.trim();
    if (typeof body.data === 'string' && body.data.trim()) item.data = body.data.trim();
    if (typeof body.descricao === 'string') item.descricao = body.descricao.trim();
    if (typeof body.archived === 'boolean') item.archived = body.archived;
    saveStaticDb(db);
    return { mediaItem: item } as T;
  }

  if (method === 'DELETE' && path.startsWith('/api/media/')) {
    getAuthedUser(db);
    const id = path.slice('/api/media/'.length);
    db.mediaItems = db.mediaItems.filter((m) => m.id !== id);
    saveStaticDb(db);
    return { ok: true } as T;
  }

  // STORE
  if (method === 'POST' && path === '/api/store') {
    const actor = getAuthedUser(db);
    const canAnyCategory =
      actor.roles.includes('administrador') ||
      actor.roles.includes('venda') ||
      actor.roles.includes('recepcao');
    let categoria = (body.categoria as StoreCategory) || 'Equipamentos';
    if (!canAnyCategory && actor.roles.includes('armeiro')) {
      categoria = body.categoria === 'Peças de Armaria' ? 'Peças de Armaria' : 'Serviços de Armaria';
    }
    const visivelNaLoja = body.visivelNaLoja === undefined ? true : Boolean(body.visivelNaLoja);
    const product: StoreProduct = {
      id: makeId('prd'),
      nome: String(body.nome || '').trim(),
      categoria,
      descricao: String(body.descricao || ''),
      preco: Number(body.preco) || 0,
      precoPromocional: body.precoPromocional ? Number(body.precoPromocional) : undefined,
      fotoUrl: String(body.fotoUrl || '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg'),
      formasPagamento: Array.isArray(body.formasPagamento) ? (body.formasPagamento as string[]) : ['PIX', 'Cartão'],
      estoque: Number(body.estoque) || 0,
      destaque: visivelNaLoja ? Boolean(body.destaque) : false,
      visivelNaLoja,
      calibreOuEspecificacao: String(body.calibreOuEspecificacao || ''),
      criadoPorRole: actor.roles.includes('administrador')
        ? 'administrador'
        : actor.roles.includes('venda')
          ? 'venda'
          : actor.roles.includes('recepcao')
            ? 'recepcao'
            : 'armeiro',
      createdAt: new Date().toISOString(),
    };
    db.storeProducts.unshift(product);
    saveStaticDb(db);
    return { product } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/store/')) {
    const actor = getAuthedUser(db);
    const id = path.slice('/api/store/'.length);
    const product = db.storeProducts.find((p) => p.id === id);
    if (!product) throw new Error('Item não encontrado.');
    const canAnyCategory =
      actor.roles.includes('administrador') ||
      actor.roles.includes('venda') ||
      actor.roles.includes('recepcao');
    const isArmariaItem =
      product.categoria === 'Serviços de Armaria' || product.categoria === 'Peças de Armaria';
    if (!canAnyCategory && !isArmariaItem) {
      throw new Error('Armeiro só pode editar serviços e peças de armaria.');
    }
    if (typeof body.nome === 'string' && body.nome.trim()) product.nome = body.nome.trim();
    if (typeof body.categoria === 'string') {
      const nextCat = body.categoria as StoreCategory;
      if (canAnyCategory || nextCat === 'Serviços de Armaria' || nextCat === 'Peças de Armaria') {
        product.categoria = nextCat;
      }
    }
    if (typeof body.calibreOuEspecificacao === 'string') {
      product.calibreOuEspecificacao = body.calibreOuEspecificacao;
    }
    if (typeof body.descricao === 'string') product.descricao = body.descricao;
    if (body.preco !== undefined) product.preco = Number(body.preco) || 0;
    if (body.precoPromocional !== undefined) {
      product.precoPromocional =
        body.precoPromocional === '' || body.precoPromocional === null || Number(body.precoPromocional) <= 0
          ? undefined
          : Number(body.precoPromocional);
    }
    if (body.estoque !== undefined) product.estoque = Number(body.estoque) || 0;
    if (typeof body.visivelNaLoja === 'boolean') {
      product.visivelNaLoja = body.visivelNaLoja;
      if (!body.visivelNaLoja) product.destaque = false;
    }
    if (typeof body.destaque === 'boolean') {
      product.destaque = product.visivelNaLoja === false ? false : body.destaque;
    }
    if (Array.isArray(body.formasPagamento) && body.formasPagamento.length > 0) {
      product.formasPagamento = body.formasPagamento as string[];
    }
    if (typeof body.fotoUrl === 'string' && body.fotoUrl.trim()) {
      product.fotoUrl = body.fotoUrl.trim();
    }
    saveStaticDb(db);
    return { product } as T;
  }

  if (method === 'DELETE' && path.startsWith('/api/store/')) {
    getAuthedUser(db);
    const id = path.slice('/api/store/'.length);
    db.storeProducts = db.storeProducts.filter((p) => p.id !== id);
    saveStaticDb(db);
    return { ok: true } as T;
  }

  // CONSUMPTION ITEMS & STOCK ENTRIES
  if (method === 'POST' && path === '/api/consumption-items') {
    const actor = getAuthedUser(db);
    const defaultSector: ConsumptionSector =
      actor.roles.includes('armeiro') && !actor.roles.includes('instrutor') && !actor.roles.includes('administrador')
        ? 'armaria'
        : 'estande';
    const setor: ConsumptionSector =
      body.setor === 'armaria' || body.setor === 'estande' ? body.setor : defaultSector;
    if (
      !actor.roles.includes('administrador') &&
      ((setor === 'armaria' && !actor.roles.includes('armeiro')) ||
        (setor === 'estande' && !actor.roles.includes('instrutor')))
    ) {
      throw new Error('Sem permissão para cadastrar materiais ou serviços neste setor.');
    }
    const tipoRegistro: ConsumptionKind =
      body.tipoRegistro === 'servico' || body.tipoRegistro === 'consumo'
        ? body.tipoRegistro
        : body.consumivel === false
          ? 'servico'
          : 'consumo';
    const item: ConsumptionItem = {
      id: makeId('cit'),
      nome: String(body.nome || '').trim(),
      setor,
      tipoRegistro,
      valorSocio: Number(body.valorSocio) || 0,
      valorVisitante: Number(body.valorVisitante) || 0,
      valorConvidado: Number(body.valorConvidado) || 0,
      estoque: Math.floor(Number(body.estoque) || 0),
      consumivel: tipoRegistro === 'consumo',
      categoria: String(body.categoria || 'Geral'),
      fotoUrl: typeof body.fotoUrl === 'string' && body.fotoUrl.trim() ? body.fotoUrl.trim() : undefined,
      descricao: typeof body.descricao === 'string' && body.descricao.trim() ? body.descricao.trim() : undefined,
      createdBy: actor.nome,
    };
    db.consumptionItems.unshift(item);
    saveStaticDb(db);
    return { item } as T;
  }

  if (method === 'POST' && /^\/api\/consumption-items\/[^/]+\/stock-entries$/.test(path)) {
    const actor = getAuthedUser(db);
    const id = path.split('/')[3];
    const item = db.consumptionItems.find((i) => i.id === id);
    if (!item) throw new Error('Produto não encontrado.');
    const setor: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    if (
      !actor.roles.includes('administrador') &&
      ((setor === 'armaria' && !actor.roles.includes('armeiro')) ||
        (setor === 'estande' && !actor.roles.includes('instrutor')))
    ) {
      throw new Error('Sem permissão para dar entrada no estoque deste setor.');
    }
    const quantidade = Math.floor(Number(body.quantidade) || 0);
    if (quantidade < 1) throw new Error('Informe uma quantidade mínima de 1.');
    const estoqueAnterior = Number(item.estoque) || 0;
    const estoqueNovo = estoqueAnterior + quantidade;
    item.estoque = estoqueNovo;
    const now = new Date();
    const brNow = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const entry: StockEntry = {
      id: makeId('ste'),
      itemId: item.id,
      itemNome: item.nome,
      setor,
      quantidade,
      estoqueAnterior,
      estoqueNovo,
      data: brNow.toISOString().slice(0, 10),
      hora: brNow.toISOString().slice(11, 19),
      observacao: typeof body.observacao === 'string' && body.observacao.trim() ? body.observacao.trim() : undefined,
      usuarioId: actor.id,
      usuarioNome: actor.nome,
      createdAt: now.toISOString(),
    };
    db.stockEntries.unshift(entry);
    saveStaticDb(db);
    return { entry, item } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/consumption-items/')) {
    const actor = getAuthedUser(db);
    const id = path.slice('/api/consumption-items/'.length);
    const item = db.consumptionItems.find((i) => i.id === id);
    if (!item) throw new Error('Material ou serviço não encontrado.');
    const setor: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    if (
      !actor.roles.includes('administrador') &&
      ((setor === 'armaria' && !actor.roles.includes('armeiro')) ||
        (setor === 'estande' && !actor.roles.includes('instrutor')))
    ) {
      throw new Error('Sem permissão para editar itens deste setor.');
    }
    if (body.setor === 'armaria' || body.setor === 'estande') item.setor = body.setor;
    if (typeof body.nome === 'string' && body.nome.trim()) item.nome = body.nome.trim();
    if (typeof body.categoria === 'string' && body.categoria.trim()) item.categoria = body.categoria.trim();
    if (body.valorSocio !== undefined) item.valorSocio = Number(body.valorSocio) || 0;
    if (body.valorVisitante !== undefined) item.valorVisitante = Number(body.valorVisitante) || 0;
    if (body.valorConvidado !== undefined) item.valorConvidado = Number(body.valorConvidado) || 0;
    if (body.estoque !== undefined) item.estoque = Math.floor(Number(body.estoque) || 0);
    if (body.tipoRegistro === 'consumo' || body.tipoRegistro === 'servico') {
      item.tipoRegistro = body.tipoRegistro;
      item.consumivel = body.tipoRegistro === 'consumo';
    } else if (typeof body.consumivel === 'boolean') {
      item.consumivel = body.consumivel;
      item.tipoRegistro = body.consumivel ? 'consumo' : 'servico';
    }
    if (typeof body.fotoUrl === 'string') item.fotoUrl = body.fotoUrl.trim() || undefined;
    if (typeof body.descricao === 'string') item.descricao = body.descricao.trim() || undefined;
    saveStaticDb(db);
    return { item } as T;
  }

  if (method === 'DELETE' && path.startsWith('/api/consumption-items/')) {
    const actor = getAuthedUser(db);
    const id = path.slice('/api/consumption-items/'.length);
    const item = db.consumptionItems.find((i) => i.id === id);
    if (item && !actor.roles.includes('administrador')) {
      const setor: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
      if (
        (setor === 'armaria' && !actor.roles.includes('armeiro')) ||
        (setor === 'estande' && !actor.roles.includes('instrutor'))
      ) {
        throw new Error('Sem permissão para excluir itens deste setor.');
      }
    }
    db.consumptionItems = db.consumptionItems.filter((i) => i.id !== id);
    saveStaticDb(db);
    return { ok: true } as T;
  }

  // COMANDAS
  if (method === 'POST' && path === '/api/comandas') {
    const actor = getAuthedUser(db);
    const clientType = (body.clientType as ComandaClientType) || 'filiado';
    const filiado = clientType === 'filiado' ? db.users.find((u) => u.id === body.filiadoId) : undefined;
    const sponsor = clientType === 'convidado' ? db.users.find((u) => u.id === body.linkedFiliadoId) : undefined;
    const comanda: Comanda = {
      id: makeId('cmd'),
      numero: `CMD-${new Date().getFullYear()}-${String(db.comandas.length + 101).padStart(4, '0')}`,
      clientType,
      filiadoId: filiado?.id,
      clienteNome: filiado ? filiado.nome : String(body.clienteNome || ''),
      clienteCpf: filiado ? filiado.cpf : String(body.clienteCpf || ''),
      clienteTelefone: filiado ? filiado.telefone : String(body.clienteTelefone || ''),
      numeroFiliacao: filiado?.numeroFiliacao,
      linkedFiliadoId: sponsor?.id,
      linkedFiliadoNome: sponsor?.nome,
      openedAt: new Date().toISOString(),
      openedByUserId: actor.id,
      openedByName: actor.nome,
      status: 'aberta',
      items: [],
      total: 0,
    };
    db.comandas.unshift(comanda);
    saveStaticDb(db);
    return { comanda } as T;
  }

  if (method === 'POST' && /^\/api\/comandas\/[^/]+\/(claim|release|items|close)$/.test(path)) {
    const actor = getAuthedUser(db);
    const isAdmin = actor.roles.includes('administrador');
    const [, , , id, action] = path.split('/');
    const comanda = db.comandas.find((c) => c.id === id);
    if (!comanda) throw new Error('Comanda não encontrada.');
    if (action === 'claim') {
      comanda.status = 'em-atendimento';
      comanda.assignedInstructorId = actor.id;
      comanda.assignedInstructorName = actor.nome;
      comanda.assignedAt = new Date().toISOString();
    } else if (action === 'release') {
      comanda.status = 'aberta';
      comanda.assignedInstructorId = undefined;
      comanda.assignedInstructorName = undefined;
      comanda.assignedAt = undefined;
    } else if (action === 'items') {
      const quantidade = Math.max(1, Math.floor(Number(body.quantidade) || 1));
      const storeProductId = typeof body.storeProductId === 'string' ? body.storeProductId.trim() : '';
      if (storeProductId) {
        const product = db.storeProducts.find((p) => p.id === storeProductId);
        if (!product) throw new Error('Produto, peça ou serviço não encontrado.');
        const isArmariaStoreItem =
          product.categoria === 'Serviços de Armaria' || product.categoria === 'Peças de Armaria';
        if (
          !isAdmin &&
          !actor.roles.includes('venda') &&
          !actor.roles.includes('recepcao') &&
          !(actor.roles.includes('armeiro') && isArmariaStoreItem)
        ) {
          throw new Error('Sem permissão para lançar este produto da loja online.');
        }
        const isService = product.categoria === 'Serviços de Armaria';
        if (!isService && product.estoque < quantidade) {
          throw new Error(`Estoque insuficiente para ${product.nome} (disponível: ${product.estoque}).`);
        }
        const valorUnitario =
          product.precoPromocional && product.precoPromocional > 0 ? product.precoPromocional : product.preco;
        const subtotal = Number((valorUnitario * quantidade).toFixed(2));
        if (!isService) product.estoque = Math.max(0, product.estoque - quantidade);
        comanda.items.push({
          id: makeId('cli'),
          consumptionItemId: '',
          storeProductId: product.id,
          sourceType: 'store',
          nomeProduto: `${product.nome} (${product.categoria})`,
          quantidade,
          valorUnitario,
          subtotal,
          consumivel: !isService,
          addedByUserId: actor.id,
          addedByName: actor.nome,
          addedAt: new Date().toISOString(),
        });
        comanda.total = Number(comanda.items.reduce((acc, l) => acc + l.subtotal, 0).toFixed(2));
      } else {
        if (!hasAnyRole(actor, ['instrutor', 'armeiro', 'recepcao'])) {
          throw new Error('Seu perfil só pode lançar produtos da Loja Online na comanda.');
        }
        const item = db.consumptionItems.find((i) => i.id === body.consumptionItemId);
        if (!item) throw new Error('Produto ou serviço não encontrado.');
        const isPureInstructor =
          !isAdmin &&
          actor.roles.includes('instrutor') &&
          !actor.roles.includes('armeiro') &&
          !actor.roles.includes('recepcao');
        if (isPureInstructor && item.setor !== 'estande') {
          throw new Error('Instrutores podem lançar apenas produtos e serviços do Estande.');
        }
        const isStockTracked = item.tipoRegistro === 'consumo' || item.consumivel;
        if (isStockTracked && item.estoque < quantidade) {
          throw new Error(`Estoque insuficiente para ${item.nome} (disponível: ${item.estoque}).`);
        }
        const valorUnitario =
          comanda.clientType === 'filiado'
            ? item.valorSocio
            : comanda.clientType === 'convidado'
              ? item.valorConvidado
              : item.valorVisitante;
        const subtotal = Number((valorUnitario * quantidade).toFixed(2));
        if (isStockTracked) item.estoque = Math.max(0, item.estoque - quantidade);
        comanda.items.push({
          id: makeId('cli'),
          consumptionItemId: item.id,
          sourceType: 'consumption',
          nomeProduto: item.nome,
          quantidade,
          valorUnitario,
          subtotal,
          consumivel: isStockTracked,
          addedByUserId: actor.id,
          addedByName: actor.nome,
          addedAt: new Date().toISOString(),
        });
        comanda.total = Number(comanda.items.reduce((acc, l) => acc + l.subtotal, 0).toFixed(2));
      }
    } else if (action === 'close') {
      comanda.status = 'fechada';
      comanda.closedAt = new Date().toISOString();
      comanda.closedByUserId = actor.id;
      comanda.closedByName = actor.nome;
      comanda.formaPagamento = String(body.formaPagamento || 'PIX');
    }
    saveStaticDb(db);
    return { comanda } as T;
  }

  // ARMARIA
  if (method === 'POST' && path === '/api/armaria/orders') {
    const actor = getAuthedUser(db);
    const order: GunsmithOrder = {
      id: makeId('gord'),
      dataEntrada: String(body.dataEntrada || new Date().toISOString().slice(0, 10)),
      horaEntrada: String(body.horaEntrada || '09:00'),
      cpf: String(body.cpf || ''),
      nomeProprietario: String(body.nomeProprietario || ''),
      acessoriosInseridos: String(body.acessoriosInseridos || ''),
      carregadores: String(body.carregadores || ''),
      craf: String(body.craf || ''),
      sigma: String(body.sigma || ''),
      sinarm: String(body.sinarm || ''),
      guia: String(body.guia || ''),
      porte: String(body.porte || ''),
      servicos: String(body.servicos || ''),
      valorServico: Number(body.valorServico) || 0,
      descricaoServico: String(body.descricaoServico || ''),
      dataEntrega: String(body.dataEntrega || ''),
      fotoUrl: typeof body.fotoUrl === 'string' && body.fotoUrl.trim() ? body.fotoUrl.trim() : undefined,
      status: 'Entrada',
      movimentacoes: [
        {
          dataHora: `${String(body.dataEntrada || new Date().toISOString().slice(0, 10))} ${String(body.horaEntrada || '09:00')}`,
          status: 'Entrada',
          observacao: 'Registro inicial de entrada na armaria.',
          responsavel: actor.nome,
        },
      ],
      createdAt: new Date().toISOString(),
    };
    db.gunsmithOrders.unshift(order);
    saveStaticDb(db);
    return { order } as T;
  }

  if (method === 'PATCH' && /^\/api\/armaria\/orders\/[^/]+\/move$/.test(path)) {
    const actor = getAuthedUser(db);
    const id = path.split('/')[4];
    const order = db.gunsmithOrders.find((o) => o.id === id);
    if (!order) throw new Error('Ordem não encontrada.');
    const status = (body.status as GunsmithOrderStatus) || order.status;
    order.status = status;
    order.movimentacoes.push({
      dataHora: new Date().toISOString().replace('T', ' ').slice(0, 16),
      status,
      observacao: String(body.observacao || `Status atualizado para ${status}.`),
      responsavel: actor.nome,
    });
    saveStaticDb(db);
    return { order } as T;
  }

  if (method === 'PATCH' && /^\/api\/armaria\/orders\/[^/]+$/.test(path)) {
    const actor = getAuthedUser(db);
    const id = path.slice('/api/armaria/orders/'.length);
    const order = db.gunsmithOrders.find((o) => o.id === id);
    if (!order) throw new Error('Ordem não encontrada.');
    if (typeof body.dataEntrada === 'string' && body.dataEntrada.trim()) order.dataEntrada = body.dataEntrada.trim();
    if (typeof body.horaEntrada === 'string' && body.horaEntrada.trim()) order.horaEntrada = body.horaEntrada.trim();
    if (typeof body.cpf === 'string' && body.cpf.trim()) order.cpf = body.cpf.trim();
    if (typeof body.nomeProprietario === 'string' && body.nomeProprietario.trim()) order.nomeProprietario = body.nomeProprietario.trim();
    if (typeof body.acessoriosInseridos === 'string') order.acessoriosInseridos = body.acessoriosInseridos;
    if (typeof body.carregadores === 'string') order.carregadores = body.carregadores;
    if (typeof body.craf === 'string') order.craf = body.craf;
    if (typeof body.sigma === 'string') order.sigma = body.sigma;
    if (typeof body.sinarm === 'string') order.sinarm = body.sinarm;
    if (typeof body.guia === 'string') order.guia = body.guia;
    if (typeof body.porte === 'string') order.porte = body.porte;
    if (typeof body.servicos === 'string' && body.servicos.trim()) order.servicos = body.servicos.trim();
    if (body.valorServico !== undefined) order.valorServico = Number(body.valorServico) || 0;
    if (typeof body.descricaoServico === 'string') order.descricaoServico = body.descricaoServico;
    if (typeof body.dataEntrega === 'string') order.dataEntrega = body.dataEntrega;
    if (typeof body.fotoUrl === 'string') {
      order.fotoUrl = body.fotoUrl.trim() ? body.fotoUrl.trim() : undefined;
    }
    order.movimentacoes.push({
      dataHora: new Date().toISOString().replace('T', ' ').slice(0, 16),
      status: order.status,
      observacao: 'Dados da ordem de serviço / arma atualizados.',
      responsavel: actor.nome,
    });
    saveStaticDb(db);
    return { order } as T;
  }

  if (method === 'PATCH' && path.startsWith('/api/armaria/schedules/')) {
    getAuthedUser(db);
    const id = path.slice('/api/armaria/schedules/'.length);
    const sch = db.gunsmithSchedules.find((s) => s.id === id);
    if (!sch) throw new Error('Agendamento não encontrado.');
    if (typeof body.status === 'string') sch.status = body.status as GunsmithSchedule['status'];
    if (typeof body.servicoDesejado === 'string' && body.servicoDesejado.trim()) sch.servicoDesejado = body.servicoDesejado.trim();
    if (typeof body.modeloArma === 'string' && body.modeloArma.trim()) sch.modeloArma = body.modeloArma.trim();
    if (typeof body.calibre === 'string') sch.calibre = body.calibre;
    if (typeof body.dataPreferencial === 'string') sch.dataPreferencial = body.dataPreferencial;
    if (typeof body.observacoes === 'string') sch.observacoes = body.observacoes;
    if (body.valorEstimado !== undefined) sch.valorEstimado = Number(body.valorEstimado) || 0;
    saveStaticDb(db);
    return { schedule: sch } as T;
  }

  // RESULTS, HABITUALIDADES, TICKETS, DOCUMENTS
  if (method === 'POST' && path === '/api/results') {
    getAuthedUser(db);
    const filiado = db.users.find((u) => u.id === body.filiadoId);
    if (!filiado) throw new Error('Filiado não encontrado.');
    const result: CompetitionResult = {
      id: makeId('res'),
      filiadoId: filiado.id,
      filiadoNome: filiado.nome,
      campeonato: String(body.campeonato || 'Campeonato Casamata'),
      etapa: String(body.etapa || 'Etapa Oficial'),
      modalidade: String(body.modalidade || 'Pistola'),
      calibre: String(body.calibre || '9x19mm'),
      pontuacao: Number(body.pontuacao) || 0,
      colocacao: String(body.colocacao || 'Classificado'),
      data: String(body.data || new Date().toISOString().slice(0, 10)),
    };
    db.competitionResults.unshift(result);
    saveStaticDb(db);
    return { result } as T;
  }

  if (method === 'POST' && path === '/api/habitualidades') {
    const actor = getAuthedUser(db);
    const filiado = db.users.find((u) => u.id === body.filiadoId);
    if (!filiado) throw new Error('Filiado não encontrado.');
    const hab: Habitualidade = {
      id: makeId('hab'),
      filiadoId: filiado.id,
      filiadoNome: filiado.nome,
      data: String(body.data || new Date().toISOString().slice(0, 10)),
      estande: String(body.estande || 'Estande Casamata'),
      calibre: String(body.calibre || '9x19mm'),
      armaUtilizada: String(body.armaUtilizada || 'Acervo Pessoal'),
      quantidadeDisparos: Number(body.quantidadeDisparos) || 50,
      instrutorResponsavel: String(body.instrutorResponsavel || actor.nome),
      protocolo: `HAB-${new Date().getFullYear()}-${db.habitualidades.length + 4500}`,
    };
    db.habitualidades.unshift(hab);
    saveStaticDb(db);
    return { habitualidade: hab } as T;
  }

  if (method === 'POST' && path === '/api/tickets') {
    const actor = getAuthedUser(db);
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: makeId('tkt'),
      filiadoId: actor.id,
      filiadoNome: actor.nome,
      assunto: String(body.assunto || 'Chamado'),
      categoria: (body.categoria as SupportTicket['categoria']) || 'Outros',
      status: 'aberto',
      mensagens: [
        {
          id: makeId('msg'),
          senderId: actor.id,
          senderName: actor.nome,
          senderRole: hasAnyRole(actor, ['recepcao']) ? 'Recepção' : 'Filiado',
          texto: String(body.texto || ''),
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.supportTickets.unshift(ticket);
    saveStaticDb(db);
    return { ticket } as T;
  }

  if (method === 'POST' && /^\/api\/tickets\/[^/]+\/reply$/.test(path)) {
    const actor = getAuthedUser(db);
    const id = path.split('/')[3];
    const ticket = db.supportTickets.find((t) => t.id === id);
    if (!ticket) throw new Error('Chamado não encontrado.');
    const now = new Date().toISOString();
    ticket.mensagens.push({
      id: makeId('msg'),
      senderId: actor.id,
      senderName: actor.nome,
      senderRole: hasAnyRole(actor, ['recepcao']) ? 'Recepção' : 'Filiado',
      texto: String(body.texto || ''),
      createdAt: now,
    });
    if (typeof body.status === 'string') ticket.status = body.status as SupportTicket['status'];
    ticket.updatedAt = now;
    saveStaticDb(db);
    return { ticket } as T;
  }

  if (method === 'POST' && path === '/api/documents') {
    const actor = getAuthedUser(db);
    const isStaff = hasAnyRole(actor, ['recepcao']);
    const target = isStaff && body.filiadoId ? db.users.find((u) => u.id === body.filiadoId) || actor : actor;
    const doc: MemberDocument = {
      id: makeId('doc'),
      filiadoId: target.id,
      filiadoNome: target.nome,
      titulo: String(body.titulo || 'Documento'),
      tipo: (body.tipo as MemberDocument['tipo']) || 'Outro',
      direcao: isStaff ? 'enviado-pelo-clube' : 'enviado-pelo-filiado',
      nomeArquivo: String(body.nomeArquivo || 'documento_casamata.txt'),
      conteudoTexto: String(body.conteudoTexto || ''),
      status: isStaff ? 'disponivel' : 'pendente',
      enviadoPorNome: actor.nome,
      createdAt: new Date().toISOString(),
    };
    db.documents.unshift(doc);
    saveStaticDb(db);
    return { document: doc } as T;
  }

  if (method === 'PATCH' && /^\/api\/documents\/[^/]+\/status$/.test(path)) {
    getAuthedUser(db);
    const id = path.split('/')[3];
    const doc = db.documents.find((d) => d.id === id);
    if (!doc) throw new Error('Documento não encontrado.');
    if (typeof body.status === 'string') doc.status = body.status as MemberDocument['status'];
    saveStaticDb(db);
    return { document: doc } as T;
  }

  // ADMIN GLOBAL DELETES
  if (method === 'DELETE') {
    const actor = getAuthedUser(db);
    if (!actor.roles.includes('administrador')) {
      throw new Error('Apenas administradores podem excluir este registro.');
    }
    if (/^\/api\/comandas\/[^/]+\/items\/[^/]+$/.test(path)) {
      const parts = path.split('/');
      const comanda = db.comandas.find((c) => c.id === parts[3]);
      if (comanda) {
        comanda.items = comanda.items.filter((l) => l.id !== parts[5]);
        comanda.total = Number(comanda.items.reduce((acc, l) => acc + l.subtotal, 0).toFixed(2));
        saveStaticDb(db);
        return { comanda } as T;
      }
    }
    if (path.startsWith('/api/comandas/')) {
      const id = path.slice('/api/comandas/'.length);
      db.comandas = db.comandas.filter((c) => c.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/armaria/orders/')) {
      const id = path.slice('/api/armaria/orders/'.length);
      db.gunsmithOrders = db.gunsmithOrders.filter((o) => o.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/armaria/schedules/')) {
      const id = path.slice('/api/armaria/schedules/'.length);
      db.gunsmithSchedules = db.gunsmithSchedules.filter((s) => s.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/results/')) {
      const id = path.slice('/api/results/'.length);
      db.competitionResults = db.competitionResults.filter((r) => r.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/habitualidades/')) {
      const id = path.slice('/api/habitualidades/'.length);
      db.habitualidades = db.habitualidades.filter((h) => h.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/tickets/')) {
      const id = path.slice('/api/tickets/'.length);
      db.supportTickets = db.supportTickets.filter((t) => t.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/documents/')) {
      const id = path.slice('/api/documents/'.length);
      db.documents = db.documents.filter((d) => d.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/course-enrollments/')) {
      const id = path.slice('/api/course-enrollments/'.length);
      const enr = db.courseEnrollments.find((e) => e.id === id);
      if (enr) {
        const course = db.courses.find((c) => c.id === enr.courseId);
        if (course && course.vagasOcupadas > 0) course.vagasOcupadas -= 1;
      }
      db.courseEnrollments = db.courseEnrollments.filter((e) => e.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/contact-messages/')) {
      const id = path.slice('/api/contact-messages/'.length);
      db.contactMessages = db.contactMessages.filter((m) => m.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/instructors/')) {
      const id = path.slice('/api/instructors/'.length);
      db.instructors = db.instructors.filter((i) => i.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
    if (path.startsWith('/api/ecommerce/orders/')) {
      const id = path.slice('/api/ecommerce/orders/'.length);
      db.ecommerceOrders = db.ecommerceOrders.filter((o) => o.id !== id);
      saveStaticDb(db);
      return { ok: true } as T;
    }
  }

  // E-COMMERCE SHIPPING QUOTE
  if (method === 'POST' && path === '/api/ecommerce/shipping/quote') {
    const cepDigits = String(body.cep || '').replace(/\D/g, '');
    if (cepDigits.length !== 8) throw new Error('Informe um CEP válido com 8 dígitos.');
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) throw new Error('Adicione itens ao carrinho para calcular o frete.');
    const resolved = rawItems.map((row: unknown) => {
      const r = row as { productId?: string; quantidade?: number };
      const product = db.storeProducts.find((p) => p.id === r.productId && p.visivelNaLoja !== false);
      if (!product) throw new Error('Produto indisponível.');
      return { product, quantidade: Math.max(1, Math.floor(Number(r.quantidade) || 1)) };
    });
    return calculateShippingQuote(cepDigits, resolved, db.paymentConfig) as T;
  }

  // E-COMMERCE CREATE ORDER
  if (method === 'POST' && path === '/api/ecommerce/orders') {
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) throw new Error('Seu carrinho está vazio.');
    const cpfDigits = String(body.clienteCpf || '').replace(/\D/g, '');
    if (cpfDigits.length !== 11) throw new Error('Informe um CPF válido (11 dígitos).');
    const freteMetodo = String(body.freteMetodo || 'retirada') as ShippingMethodId;
    const metodoPagamento = String(body.metodoPagamento || 'pix') as EcommercePaymentMethod;
    const cepDigits = String(body.cep || '').replace(/\D/g, '') || db.paymentConfig.cepOrigem.replace(/\D/g, '');
    const resolved = rawItems.map((row: unknown) => {
      const r = row as { productId?: string; quantidade?: number };
      const product = db.storeProducts.find((p) => p.id === r.productId && p.visivelNaLoja !== false);
      if (!product) throw new Error('Produto indisponível.');
      const qty = Math.max(1, Math.floor(Number(r.quantidade) || 1));
      if (product.categoria !== 'Serviços de Armaria' && product.estoque < qty) {
        throw new Error(`Estoque insuficiente para ${product.nome}.`);
      }
      return { product, quantidade: qty };
    });
    const quote = calculateShippingQuote(cepDigits, resolved, db.paymentConfig);
    const ship = quote.opcoes.find((o) => o.id === freteMetodo);
    if (!ship) throw new Error('Modalidade de frete indisponível para estes itens.');
    for (const { product, quantidade } of resolved) {
      if (product.categoria !== 'Serviços de Armaria') {
        product.estoque = Math.max(0, product.estoque - quantidade);
      }
    }
    const items: EcommerceOrderItem[] = resolved.map(({ product, quantidade }) => {
      const pu = getEffectiveProductPrice(product);
      return {
        productId: product.id,
        sku: product.sku,
        nome: product.nome,
        categoria: product.categoria,
        fotoUrl: product.fotoUrl,
        quantidade,
        precoUnitario: pu,
        subtotal: Number((pu * quantidade).toFixed(2)),
        pesoKg: getProductWeightKg(product),
      };
    });
    const subtotal = Number(items.reduce((a, b) => a + b.subtotal, 0).toFixed(2));
    const desc =
      metodoPagamento === 'pix'
        ? Number(((subtotal * (db.paymentConfig.descontoPixPercentual || 0)) / 100).toFixed(2))
        : 0;
    const total = Number(Math.max(0.01, subtotal - desc + ship.valor).toFixed(2));
    const now = new Date().toISOString();
    const numero = `PED-${new Date().getFullYear()}-${String(db.ecommerceOrders.length + 1).padStart(4, '0')}`;
    const order: EcommerceOrder = {
      id: makeId('ord'),
      numero,
      userId: staticSessionUserId || undefined,
      clienteNome: String(body.clienteNome || '').trim(),
      clienteCpf: `${cpfDigits.slice(0, 3)}.${cpfDigits.slice(3, 6)}.${cpfDigits.slice(6, 9)}-${cpfDigits.slice(9)}`,
      clienteEmail: String(body.clienteEmail || '').trim(),
      clienteTelefone: String(body.clienteTelefone || '').trim(),
      numeroCr: String(body.numeroCr || '').trim() || undefined,
      cep: formatCep(cepDigits),
      logradouro: freteMetodo === 'retirada' ? db.paymentConfig.enderecoOrigem : String(body.logradouro || ''),
      numeroEndereco: freteMetodo === 'retirada' ? 'S/N' : String(body.numeroEndereco || ''),
      complemento: String(body.complemento || '') || undefined,
      bairro: freteMetodo === 'retirada' ? 'Angola' : String(body.bairro || ''),
      cidade: freteMetodo === 'retirada' ? db.paymentConfig.cidadeOrigem : String(body.cidade || ''),
      uf: freteMetodo === 'retirada' ? db.paymentConfig.ufOrigem : String(body.uf || '').toUpperCase(),
      freteMetodo,
      freteNome: ship.nome,
      freteValor: ship.valor,
      fretePrazo: ship.prazoDiasUteis,
      items,
      subtotal,
      desconto: desc,
      total,
      metodoPagamento,
      parcelas: metodoPagamento === 'cartao_credito' ? Math.max(1, Number(body.parcelas) || 1) : 1,
      status: 'aguardando_pagamento',
      mercadoPagoStatus: 'pending',
      mercadoPagoPreferenceId: `MP-SBX-${makeId('ref').toUpperCase()}`,
      pixCopiaECola:
        metodoPagamento === 'pix'
          ? generatePixBrCode({
              chavePix: db.paymentConfig.chavePix || db.paymentConfig.cnpj.replace(/\D/g, ''),
              nomeRecebedor: db.paymentConfig.nomeFantasia,
              cidade: db.paymentConfig.cidadeOrigem,
              valor: total,
              txid: numero,
            })
          : undefined,
      boletoLinhaDigitavel:
        metodoPagamento === 'boleto' ? generateBoletoDigitableLine(numero, total) : undefined,
      createdAt: now,
      updatedAt: now,
    };
    db.ecommerceOrders.unshift(order);
    saveStaticDb(db);
    return { order } as T;
  }

  // E-COMMERCE TRACK ORDER
  if (method === 'GET' && path.startsWith('/api/ecommerce/orders/track/')) {
    const numero = decodeURIComponent(path.slice('/api/ecommerce/orders/track/'.length)).toUpperCase();
    const qs = new URLSearchParams(url.split('?')[1] || '');
    const cpfDigits = (qs.get('cpf') || '').replace(/\D/g, '');
    const order = db.ecommerceOrders.find(
      (o) => o.numero.toUpperCase() === numero && o.clienteCpf.replace(/\D/g, '') === cpfDigits
    );
    if (!order) throw new Error('Pedido não encontrado para este número e CPF.');
    return { order } as T;
  }

  // E-COMMERCE SANDBOX CONFIRM
  if (method === 'POST' && path.startsWith('/api/ecommerce/orders/') && path.endsWith('/confirm-sandbox')) {
    const id = path.slice('/api/ecommerce/orders/'.length, -'/confirm-sandbox'.length);
    const order = db.ecommerceOrders.find((o) => o.id === id);
    if (!order) throw new Error('Pedido não encontrado.');
    const now = new Date().toISOString();
    order.status = 'pago';
    order.mercadoPagoStatus = 'approved';
    order.mercadoPagoPaymentId = `MP-PAY-${Date.now().toString().slice(-8)}`;
    order.pagoEm = now;
    order.updatedAt = now;
    saveStaticDb(db);
    return { order } as T;
  }

  // E-COMMERCE UPDATE ORDER STATUS
  if (method === 'PATCH' && path.startsWith('/api/ecommerce/orders/')) {
    const user = getAuthedUser(db);
    if (!hasAnyRole(user, ['venda', 'recepcao'])) throw new Error('Sem permissão.');
    const id = path.slice('/api/ecommerce/orders/'.length);
    const order = db.ecommerceOrders.find((o) => o.id === id);
    if (!order) throw new Error('Pedido não encontrado.');
    const prev = order.status;
    if (typeof body.status === 'string') {
      order.status = body.status as EcommerceOrderStatus;
      if (order.status === 'cancelado' && prev !== 'cancelado') {
        for (const it of order.items) {
          const prod = db.storeProducts.find((p) => p.id === it.productId);
          if (prod && prod.categoria !== 'Serviços de Armaria') prod.estoque += it.quantidade;
        }
      }
    }
    if (typeof body.codigoRastreio === 'string') order.codigoRastreio = body.codigoRastreio.trim() || undefined;
    if (typeof body.observacoes === 'string') order.observacoes = body.observacoes.trim() || undefined;
    order.updatedAt = new Date().toISOString();
    saveStaticDb(db);
    return { order } as T;
  }

  // ADMIN PAYMENT CONFIG
  if (path === '/api/admin/payment-config') {
    const user = getAuthedUser(db);
    if (!user.roles.includes('administrador')) throw new Error('Acesso restrito ao Administrador.');
    if (method === 'GET') {
      return {
        paymentConfig: { ...db.paymentConfig, accessTokenConfigured: false, webhookSecretConfigured: false },
      } as T;
    }
    if (method === 'PATCH') {
      const next = { ...db.paymentConfig, ...(body as Partial<PaymentConfig>) };
      if (next.cnpj) next.cnpj = formatCnpj(next.cnpj);
      if (next.cepOrigem) next.cepOrigem = formatCep(next.cepOrigem);
      next.updatedAt = new Date().toISOString();
      next.updatedBy = user.nome;
      db.paymentConfig = next;
      saveStaticDb(db);
      return {
        paymentConfig: { ...next, accessTokenConfigured: false, webhookSecretConfigured: false },
      } as T;
    }
  }

  throw new Error('Operação indisponível no modo estático. Ative o servidor Node.js na Hostinger para este recurso.');
}
