import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  enqueueSaveToMySQL,
  initMySQLConnection,
  loadStateFromMySQL,
} from './mysql';
import { getDefaultPaymentConfig, getProductWeightKg, isProductControlled } from '../src/ecommerceUtils';
import type {
  CalendarEvent,
  Comanda,
  CompetitionResult,
  ConsumptionItem,
  ContactMessage,
  Course,
  CourseEnrollment,
  EcommerceOrder,
  GunsmithOrder,
  GunsmithSchedule,
  Habitualidade,
  Instructor,
  MediaItem,
  MemberDocument,
  NewsletterSubscriber,
  PaymentConfig,
  SiteSettings,
  StockEntry,
  StoreProduct,
  SupportTicket,
  UserPublic,
  UserRole,
} from '../src/types';

export interface StoredUser extends UserPublic {
  passwordHash: string; // scrypt salt:derivedKey, or empty string until claimed/set
}

export interface CasamataDatabase {
  adminClaimed: boolean;
  settings: SiteSettings;
  users: StoredUser[];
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

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'casamata-db.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const iterations = 100000;
  const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
  return `pbkdf2:${iterations}:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const keyHex = parts[3];
    if (!Number.isFinite(iterations) || iterations < 10000 || !salt || !keyHex) return false;
    const derived = crypto.pbkdf2Sync(password, salt, iterations, keyHex.length / 2, 'sha256');
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }
  if (!storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function toPublicUser(user: StoredUser): UserPublic {
  const { passwordHash: _ignored, ...pub } = user;
  return pub;
}

export function getDefaultSiteSettingsFields(): Omit<
  SiteSettings,
  'activeTheme' | 'announcementText' | 'clubPhone' | 'clubWhatsapp' | 'clubEmail' | 'clubAddress' | 'wolfInteractiveEnabled' | 'updatedAt'
> {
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

function normalizeDatabase(db: CasamataDatabase): CasamataDatabase {
  const defaults = getDefaultSiteSettingsFields();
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
  const defaultPayment = getDefaultPaymentConfig();
  db.paymentConfig = {
    ...defaultPayment,
    ...(db.paymentConfig || {}),
  };
  if (!Array.isArray(db.ecommerceOrders)) {
    db.ecommerceOrders = [];
  }
  if (Array.isArray(db.storeProducts)) {
    const defaultSubByCat: Record<string, string> = {
      Armas: 'Pistolas',
      Munições: '9mm',
      Equipamentos: 'Abafadores & Proteção',
      Vestuário: 'Camisas & Polos',
      Cutelaria: 'Facas Bushcraft',
      'Para armas': 'Coldres Kydex',
      'Serviços de Armaria': 'Limpeza & Revisão',
      'Peças de Armaria': 'Molas & Percussores',
    };
    db.storeProducts = db.storeProducts.map((p, idx) => ({
      ...p,
      subcategoria: p.subcategoria || defaultSubByCat[p.categoria] || 'Geral',
      galeriaMidia: Array.isArray(p.galeriaMidia) ? p.galeriaMidia : [],
      tamanhos: Array.isArray(p.tamanhos) ? p.tamanhos.filter((t) => typeof t === 'string' && t.trim()) : [],
      cores: Array.isArray(p.cores)
        ? p.cores.filter((c) => c && typeof c.nome === 'string' && typeof c.hex === 'string')
        : [],
      caracteristicas:
        Array.isArray(p.caracteristicas) && p.caracteristicas.length > 0
          ? p.caracteristicas
          : [
              { label: 'Categoria', valor: p.categoria },
              ...(p.calibreOuEspecificacao ? [{ label: 'Especificação', valor: p.calibreOuEspecificacao }] : []),
              { label: 'Disponibilidade', valor: p.categoria === 'Serviços de Armaria' ? 'Sob Agendamento' : 'Pronta Entrega' },
            ],
      garantia:
        p.garantia ||
        (p.categoria === 'Serviços de Armaria'
          ? 'Garantia técnica de 90 dias sobre a mão de obra realizada pela Armaria Casamata.'
          : 'Garantia legal de 90 dias + suporte oficial do fabricante e assistência na Loja Casamata.'),
      avaliacoes: Array.isArray(p.avaliacoes) ? p.avaliacoes : [],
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

function createSeedDatabase(): CasamataDatabase {
  const now = new Date().toISOString();
  return {
    adminClaimed: false,
    settings: {
      ...getDefaultSiteSettingsFields(),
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
        subcategoria: 'Pistolas',
        descricao: 'Sistema optic ready (T.O.R.O.), 3 carregadores de 17 tiros, acabamento Tenifer de alta resistência e gatilho de 3ª geração com reset curto. Venda mediante documentação CR/SINARM.',
        preco: 4890,
        precoPromocional: 4590,
        fotoUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
        galeriaMidia: [
          { id: 'med-p1-1', url: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg', tipo: 'foto', legenda: 'Detalhe do ferrolho Optic Ready' },
          { id: 'med-p1-2', url: '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg', tipo: 'foto', legenda: 'Teste em pista indoor Casamata' },
        ],
        caracteristicas: [
          { label: 'Calibre', valor: '9x19mm Luger' },
          { label: 'Capacidade', valor: '17+1 disparos (3 carregadores inclusos)' },
          { label: 'Comprimento do Cano', valor: '4 polegadas (101 mm)' },
          { label: 'Sistema de Mira', valor: 'T.O.R.O. Optic Ready + 4 placas adaptadoras' },
          { label: 'Acabamento', valor: 'Tenifer Preto Fosco anticorrosivo' },
        ],
        garantia: 'Garantia de fábrica de 12 meses contra defeitos de fabricação + primeira inspeção técnica gratuita na Armaria Casamata.',
        avaliacoes: [
          {
            id: 'rev-seed-1',
            userId: 'usr-filiado-1',
            autorNome: 'Carlos Eduardo Mendonça',
            nota: 5,
            titulo: 'Excelente empunhadura e precisão',
            comentario: 'Plataforma extremamente confiável nas etapas do clube. A instalação do Red Dot no sistema TORO ficou perfeita.',
            compraVerificada: true,
            createdAt: now,
          },
        ],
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
        subcategoria: '9mm',
        descricao: 'Munição original de fábrica para treino e competição esportiva, excelente constância balística e queima limpa.',
        preco: 365,
        precoPromocional: 339,
        fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        galeriaMidia: [],
        caracteristicas: [
          { label: 'Calibre', valor: '9x19mm Luger' },
          { label: 'Projétil', valor: 'ETOG 124 grains (8,03g)' },
          { label: 'Embalagem', valor: 'Caixa lacrada com 50 cartuchos' },
          { label: 'Uso indicado', valor: 'Treinamento técnico e provas de precisão/IPSC' },
        ],
        garantia: 'Lote original lacrado de fábrica com garantia legal de 90 dias contra falhas de espoletamento.',
        avaliacoes: [],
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
        subcategoria: 'Abafadores & Proteção',
        descricao: 'Amplificação de voz ambiente em alta definição com corte automático instantâneo acima de 82dB. Perfil baixo ideal para armas curtas e longas.',
        preco: 490,
        precoPromocional: 429,
        fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        galeriaMidia: [
          { id: 'med-p3-1', url: '/src/assets/images/hero_estande_tiro_1796825525225.jpg', tipo: 'foto', legenda: 'Uso no estande indoor climatizado' },
        ],
        cores: [
          { nome: 'Verde Oliva', hex: '#4B5320' },
          { nome: 'Preto Fosco', hex: '#18181B' },
          { nome: 'Coyote Tan', hex: '#A68A64' },
        ],
        caracteristicas: [
          { label: 'Atenuação (NRR)', valor: '24 dB com corte eletrônico em 0,02s' },
          { label: 'Alimentação', valor: '2 pilhas AAA (até 300h de autonomia)' },
          { label: 'Conexão Auxiliar', valor: 'Entrada P2 para rádio comunicador' },
          { label: 'Ergonomia', valor: 'Conchas Slim com arco acolchoado dobrável' },
        ],
        garantia: '12 meses de garantia contra defeitos eletrônicos e de estrutura + troca facilitada em até 7 dias.',
        avaliacoes: [
          {
            id: 'rev-seed-2',
            userId: 'usr-filiado-1',
            autorNome: 'Carlos Eduardo Mendonça',
            nota: 5,
            titulo: 'Conforto absurdo em treinos longos',
            comentario: 'Permite ouvir perfeitamente os comandos do instrutor no estande e corta o estampido com muita eficiência.',
            compraVerificada: true,
            createdAt: now,
          },
          {
            id: 'rev-seed-3',
            userId: 'usr-filiado-2',
            autorNome: 'Fernanda Alves Teixeira',
            nota: 5,
            titulo: 'Não atrapalha na coronha da carabina',
            comentario: 'O perfil slim faz toda a diferença ao atirar com arma longa. Excelente custo-benefício.',
            compraVerificada: false,
            createdAt: now,
          },
        ],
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
        subcategoria: 'Camisas & Polos',
        descricao: 'Tecido tecnológico com proteção UV50+, brasão Casamata bordado em alta definição e corte ergonômico respirável para provas e uso casual.',
        preco: 159,
        fotoUrl: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
        galeriaMidia: [],
        tamanhos: ['P', 'M', 'G', 'GG', 'XG'],
        cores: [
          { nome: 'Preto Tático', hex: '#18181B' },
          { nome: 'Verde Oliva', hex: '#4B5320' },
          { nome: 'Terracota Casamata', hex: '#C95B2B' },
        ],
        caracteristicas: [
          { label: 'Tecido', valor: 'Poliamida Dry-Fit 145g/m²' },
          { label: 'Proteção Solar', valor: 'UV50+ permanente' },
          { label: 'Acabamento', valor: 'Brasão Alcateia bordado em alta densidade' },
          { label: 'Grade', valor: 'P, M, G, GG e XG' },
        ],
        garantia: 'Garantia de 90 dias contra defeitos de costura ou bordado + primeira troca de tamanho grátis.',
        avaliacoes: [],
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
        subcategoria: 'Facas Bushcraft',
        descricao: 'Lâmina temperada de 5 polegadas com tratamento fosfatizado, empunhadura em G10 texturizado e bainha artesanal em couro bovino.',
        preco: 420,
        precoPromocional: 380,
        fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
        galeriaMidia: [],
        caracteristicas: [
          { label: 'Aço da Lâmina', valor: 'Aço Carbono SAE 1070 (58 HRC)' },
          { label: 'Construção', valor: 'Full Tang de 4,5 mm de espessura' },
          { label: 'Empunhadura', valor: 'Talas em G10 texturizado com parafusos inox' },
          { label: 'Bainha', valor: 'Couro bovino natural costurado à mão' },
        ],
        garantia: 'Garantia vitalícia contra quebra estrutural da lâmina em uso regular + 1ª afiação cortesia.',
        avaliacoes: [],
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
        subcategoria: 'Coldres Kydex',
        descricao: 'Termomoldado sob medida em Kydex 2mm importado com ajuste fino de retenção, garra de ocultação (claw) e clip metálico reforçado.',
        preco: 310,
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        galeriaMidia: [],
        caracteristicas: [
          { label: 'Material', valor: 'Kydex termoformado 2,0 mm importado' },
          { label: 'Compatibilidade', valor: 'G2C, G3, G3C, Glock G19/G17' },
          { label: 'Retenção', valor: 'Ajustável via parafusos com trava' },
          { label: 'Acompanha', valor: 'Porta carregador duplo em Kydex' },
        ],
        garantia: 'Garantia de 24 meses contra rachaduras no polímero Kydex e ferragens.',
        avaliacoes: [],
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
        subcategoria: 'Limpeza & Revisão',
        descricao: 'Desmontagem de 3º escalão, banho ultrassônico com solvente biodegradável, inspeção de molas, percussor e teste funcional em bancada.',
        preco: 220,
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        galeriaMidia: [],
        caracteristicas: [
          { label: 'Escopo', valor: 'Desmontagem completa de 3º escalão' },
          { label: 'Limpeza', valor: 'Cuba ultrassônica + descarbonização' },
          { label: 'Prazo Médio', valor: '48 horas úteis após entrega na Armaria' },
        ],
        garantia: 'Garantia técnica de 90 dias sobre os serviços executados pela Armaria Casamata.',
        avaliacoes: [],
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
        subcategoria: 'Instalação de Miras',
        descricao: 'Torque calibrado com trava química adequada, alinhamento a laser em bancada e aferição real em estande a 15 metros.',
        preco: 180,
        fotoUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
        galeriaMidia: [],
        caracteristicas: [
          { label: 'Precisão', valor: 'Torquímetro calibrado + trava química Loctite' },
          { label: 'Aferição', valor: 'Colimador laser + conferência a 15m' },
          { label: 'Compatibilidade', valor: 'Pistolas Optic Ready e trilhos Picatinny' },
        ],
        garantia: 'Garantia de 90 dias para reaperto técnico e aferição da montagem.',
        avaliacoes: [],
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
    ecommerceOrders: [
      {
        id: 'ord-seed-1',
        numero: 'PED-2026-0001',
        userId: 'usr-filiado-1',
        clienteNome: 'Carlos Eduardo Mendonça',
        clienteCpf: '123.456.789-01',
        clienteEmail: 'carlos.mendonca@exemplo.com.br',
        clienteTelefone: '(31) 98841-2201',
        numeroCr: 'CR-482910-4RM',
        cep: '32604-225',
        logradouro: 'Av. Edmeia Mattos Lazzarotti',
        numeroEndereco: '1101',
        bairro: 'Angola',
        cidade: 'Betim',
        uf: 'MG',
        freteMetodo: 'retirada',
        freteNome: 'Retirada no Clube Casamata (Betim - MG)',
        freteValor: 0,
        fretePrazo: 'Disponível em até 2 horas úteis na Recepção (Betim - MG)',
        items: [
          {
            productId: 'prd-3',
            sku: 'CM-0003',
            nome: 'Abafador Eletrônico Tático Slim Pro NRR 24dB',
            categoria: 'Equipamentos',
            fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
            quantidade: 1,
            precoUnitario: 429,
            subtotal: 429,
            pesoKg: 0.75,
          },
          {
            productId: 'prd-4',
            sku: 'CM-0004',
            nome: 'Camisa Polo Dry-Fit Oficial Casamata Alcateia',
            categoria: 'Vestuário',
            fotoUrl: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
            quantidade: 1,
            precoUnitario: 159,
            subtotal: 159,
            pesoKg: 0.35,
          },
        ],
        subtotal: 588,
        desconto: 29.4,
        total: 558.6,
        metodoPagamento: 'pix',
        parcelas: 1,
        status: 'pago',
        mercadoPagoStatus: 'approved',
        mercadoPagoPaymentId: 'MP-SEED-20260001',
        pagoEm: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

let cachedDb: CasamataDatabase | null = null;

export async function initDatabase(): Promise<void> {
  const connected = await initMySQLConnection();
  if (connected) {
    const remoteState = await loadStateFromMySQL();
    if (remoteState) {
      cachedDb = normalizeDatabase(remoteState);
      return;
    }
    const seeded = loadDb();
    await enqueueSaveToMySQL(seeded);
  } else {
    loadDb();
  }
}

export function loadDb(): CasamataDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as CasamataDatabase;
      cachedDb = normalizeDatabase(parsed);
      return cachedDb;
    }
  } catch (err) {
    console.error('Failed to read database file, initializing fresh seed:', err);
  }
  cachedDb = createSeedDatabase();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: CasamataDatabase): void {
  cachedDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn('Não foi possível gravar o cache local em disco:', err instanceof Error ? err.message : err);
  }
  enqueueSaveToMySQL(db);
}
