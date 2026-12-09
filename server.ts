import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  hashPassword,
  initDatabase,
  loadDb,
  saveDb,
  toPublicUser,
  verifyPassword,
  type StoredUser,
} from './server/db';
import { getMySQLStatus, isMySQLActive } from './server/mysql';
import {
  calculateShippingQuote,
  formatCep,
  formatCnpj,
  generateBoletoDigitableLine,
  generatePixBrCode,
  getEffectiveProductPrice,
  getProductWeightKg,
  isProductControlled,
  toPublicEcommerceConfig,
} from './src/ecommerceUtils';
import type {
  CalendarCategory,
  ComandaClientType,
  ConsumptionKind,
  ConsumptionSector,
  EcommerceOrder,
  EcommerceOrderItem,
  EcommerceOrderStatus,
  EcommercePaymentMethod,
  GunsmithOrderStatus,
  ShippingMethodId,
  SiteThemeId,
  StoreCategory,
  UserRole,
} from './src/types';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// In-memory signing secret fallback (never written to disk or hardcoded)
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const ADMIN_ENV_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const MERCADO_PAGO_ACCESS_TOKEN = (process.env.MERCADO_PAGO_ACCESS_TOKEN || '').trim();
const MERCADO_PAGO_WEBHOOK_SECRET = (process.env.MERCADO_PAGO_WEBHOOK_SECRET || '').trim();

app.use(express.json({ limit: '25mb' }));

// Security headers (iframe-friendly, no X-Frame-Options blocking AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    dotfiles: 'deny',
    index: false,
    maxAge: '7d',
  })
);

// ---- Token Helpers (HMAC-SHA256 signed Bearer tokens) ----
interface SessionPayload {
  uid: string;
  exp: number;
}

function signToken(uid: string): string {
  const payload: SessionPayload = {
    uid,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12h
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === payload.uid && u.ativo);
  if (!user) {
    res.status(401).json({ error: 'Usuário inativo ou não encontrado.' });
    return;
  }
  req.authUser = user;
  next();
}

function hasAnyRole(user: StoredUser, allowed: UserRole[]): boolean {
  if (user.roles.includes('administrador')) return true;
  return user.roles.some((r) => allowed.includes(r));
}

function requireRoles(...allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autenticação necessária.' });
      return;
    }
    if (!hasAnyRole(req.authUser, allowed)) {
      res.status(403).json({ error: 'Seu perfil não possui permissão para este módulo.' });
      return;
    }
    next();
  };
}

function cleanStr(val: unknown, max = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function cleanUrl(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const s = val.trim();
  if (!s) return fallback;
  // Allow safe raster image data URIs (JPEG, PNG, WebP) from uploads (never SVG)
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 2_500_000) {
    return s;
  }
  // Allow safe video data URIs (MP4, WebM, OGG, QuickTime)
  if (/^data:video\/(mp4|webm|ogg|quicktime);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 18_000_000) {
    return s;
  }
  const clipped = s.slice(0, 600);
  if (clipped.startsWith('/') && !clipped.startsWith('//')) return clipped;
  try {
    const parsed = new URL(clipped);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return clipped;
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

const ALLOWED_MEDIA_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
  'video/quicktime': 'mov',
};

function hasValidMediaSignature(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/jpeg' || mime === 'image/jpg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === 'image/webp') return buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  if (mime === 'video/mp4' || mime === 'video/quicktime') return buf.slice(4, 8).toString('ascii') === 'ftyp';
  if (mime === 'video/webm') return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  if (mime === 'video/ogg') return buf.slice(0, 4).toString('ascii') === 'OggS';
  return false;
}

function cleanNumber(val: unknown, min = 0, max = 10_000_000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function formatCpfServer(val: unknown): string {
  const digits = cleanStr(val, 32).replace(/\D/g, '').slice(0, 11);
  if (digits.length !== 11) return '';
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function formatPhoneServer(val: unknown): string {
  const d = cleanStr(val, 32).replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 3) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7, 11)}`;
}

const VALID_ROLES: UserRole[] = [
  'administrador',
  'filiado',
  'consumidor',
  'venda',
  'marketing',
  'recepcao',
  'armeiro',
  'instrutor',
];

const VALID_THEMES: SiteThemeId[] = [
  'padrao',
  'tons-de-preto',
  'natal',
  'dia-das-maes',
  'aniversario',
  'halloween',
  'pascoa',
  'dia-dos-pais',
  'independencia',
  'outubro-rosa',
  'novembro-azul',
];

const VALID_STORE_CATS: StoreCategory[] = [
  'Armas',
  'Munições',
  'Equipamentos',
  'Vestuário',
  'Cutelaria',
  'Para armas',
  'Serviços de Armaria',
  'Peças de Armaria',
];

const VALID_CAL_CATS: CalendarCategory[] = [
  'funcionamento',
  'prova',
  'competicao',
  'etapa',
  'curso',
  'feriado',
];

const VALID_GUNSMITH_STATUSES: GunsmithOrderStatus[] = [
  'Entrada',
  'Em Bancada',
  'Aguardando Peça',
  'Pronta para Retirada',
  'Entregue',
];

// =========================================================================
// PUBLIC API ROUTES
// =========================================================================

app.get('/api/public/bootstrap', (_req, res) => {
  const db = loadDb();
  const adminUser = db.users.find((u) => u.roles.includes('administrador'));
  const needsAdminClaim = !ADMIN_ENV_PASSCODE && !db.adminClaimed && (!adminUser || !adminUser.passwordHash);
  const publicSettings = {
    ...db.settings,
    infrastructureSpaces: (db.settings.infrastructureSpaces || []).filter((sp) => !sp.archived),
  };
  res.json({
    needsAdminClaim,
    settings: publicSettings,
    instructors: db.instructors.filter((i) => !i.archived),
    courses: db.courses.filter((c) => !c.archived),
    calendarEvents: db.calendarEvents.filter((e) => !e.archived),
    storeProducts: db.storeProducts.filter((p) => p.visivelNaLoja !== false),
    mediaItems: db.mediaItems.filter((m) => !m.archived),
    ecommerceConfig: toPublicEcommerceConfig(db.paymentConfig, Boolean(MERCADO_PAGO_ACCESS_TOKEN)),
  });
});

app.post('/api/public/course-enroll', (req, res) => {
  const db = loadDb();
  const courseId = cleanStr(req.body?.courseId, 64);
  const nome = cleanStr(req.body?.nome, 120);
  const cpf = cleanStr(req.body?.cpf, 24);
  const email = cleanStr(req.body?.email, 120);
  const telefone = cleanStr(req.body?.telefone, 32);
  const ehSocio = Boolean(req.body?.ehSocio);
  const numeroFiliacao = cleanStr(req.body?.numeroFiliacao, 40);

  if (!courseId || !nome || !cpf || !email || !telefone) {
    res.status(400).json({ error: 'Preencha todos os campos obrigatórios para inscrição.' });
    return;
  }
  const course = db.courses.find((c) => c.id === courseId);
  if (!course) {
    res.status(404).json({ error: 'Curso não encontrado.' });
    return;
  }
  if (course.vagasOcupadas >= course.vagasTotais) {
    res.status(400).json({ error: 'Turma sem vagas disponíveis no momento.' });
    return;
  }

  const enrollment = {
    id: `enr-${crypto.randomUUID().slice(0, 8)}`,
    courseId: course.id,
    courseTitle: course.titulo,
    nome,
    cpf,
    email,
    telefone,
    ehSocio,
    numeroFiliacao: ehSocio ? numeroFiliacao : undefined,
    createdAt: new Date().toISOString(),
  };

  course.vagasOcupadas += 1;
  db.courseEnrollments.unshift(enrollment);
  saveDb(db);
  res.status(201).json({ enrollment, course });
});

app.post('/api/public/armaria-schedule', (req, res) => {
  const db = loadDb();
  const nomeCliente = cleanStr(req.body?.nomeCliente, 120);
  const cpf = cleanStr(req.body?.cpf, 24);
  const telefone = cleanStr(req.body?.telefone, 32);
  const email = cleanStr(req.body?.email, 120);
  const modeloArma = cleanStr(req.body?.modeloArma, 120);
  const calibre = cleanStr(req.body?.calibre, 40);
  const tipoSolicitacao =
    req.body?.tipoSolicitacao === 'agendamento-envio' ? 'agendamento-envio' : 'orcamento';
  const servicoDesejado = cleanStr(req.body?.servicoDesejado, 200);
  const dataPreferencial = cleanStr(req.body?.dataPreferencial, 24);
  const observacoes = cleanStr(req.body?.observacoes, 600);

  if (!nomeCliente || !cpf || !telefone || !modeloArma || !servicoDesejado) {
    res.status(400).json({ error: 'Informe nome, CPF, telefone, modelo da arma e serviço desejado.' });
    return;
  }

  const entry = {
    id: `gsch-${crypto.randomUUID().slice(0, 8)}`,
    nomeCliente,
    cpf,
    telefone,
    email,
    modeloArma,
    calibre,
    tipoSolicitacao: tipoSolicitacao as 'orcamento' | 'agendamento-envio',
    servicoDesejado,
    dataPreferencial,
    observacoes,
    status: 'pendente' as const,
    createdAt: new Date().toISOString(),
  };

  db.gunsmithSchedules.unshift(entry);
  saveDb(db);
  res.status(201).json({ schedule: entry });
});

app.post('/api/public/contact', (req, res) => {
  const db = loadDb();
  const nome = cleanStr(req.body?.nome, 120);
  const email = cleanStr(req.body?.email, 120);
  const telefone = cleanStr(req.body?.telefone, 32);
  const assunto = cleanStr(req.body?.assunto, 140);
  const mensagem = cleanStr(req.body?.mensagem, 1200);

  if (!nome || !email || !mensagem) {
    res.status(400).json({ error: 'Preencha nome, e-mail e mensagem.' });
    return;
  }
  const msg = {
    id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
    nome,
    email,
    telefone,
    assunto: assunto || 'Contato pelo site',
    mensagem,
    createdAt: new Date().toISOString(),
  };
  db.contactMessages.unshift(msg);
  saveDb(db);
  res.status(201).json({ message: msg });
});

app.post('/api/public/newsletter', (req, res) => {
  const db = loadDb();
  const nome = cleanStr(req.body?.nome, 120);
  const email = cleanStr(req.body?.email, 120).toLowerCase();
  if (!nome || !email || !email.includes('@')) {
    res.status(400).json({ error: 'Informe seu nome e um e-mail válido.' });
    return;
  }
  if (!db.newsletterSubscribers.some((s) => s.email === email)) {
    db.newsletterSubscribers.unshift({
      id: `nws-${crypto.randomUUID().slice(0, 8)}`,
      nome,
      email,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
  }
  res.status(201).json({ ok: true });
});

// =========================================================================
// AUTHENTICATION ROUTES
// =========================================================================

app.post('/api/auth/claim-admin', (req, res) => {
  const db = loadDb();
  if (ADMIN_ENV_PASSCODE) {
    res.status(403).json({ error: 'A senha de administrador já está configurada no ambiente do servidor.' });
    return;
  }
  const adminUser = db.users.find((u) => u.roles.includes('administrador'));
  if (db.adminClaimed || (adminUser && adminUser.passwordHash)) {
    res.status(409).json({ error: 'O primeiro acesso do administrador já foi concluído. Utilize o login normal.' });
    return;
  }

  const nome = cleanStr(req.body?.nome, 120) || 'Maerllen Cezar de Carvalho Lima';
  const rawCpf = cleanStr(req.body?.cpf, 24) || '733.636.421-72';
  const cpfDigits = rawCpf.replace(/\D/g, '');
  const formattedCpf =
    cpfDigits.length === 11
      ? `${cpfDigits.slice(0, 3)}.${cpfDigits.slice(3, 6)}.${cpfDigits.slice(6, 9)}-${cpfDigits.slice(9)}`
      : '';
  const email = cleanStr(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!formattedCpf) {
    res.status(400).json({ error: 'Informe um CPF válido com 11 dígitos para o administrador.' });
    return;
  }
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Informe um e-mail válido para o administrador.' });
    return;
  }
  if (password.length < 6 || password.length > 100) {
    res.status(400).json({ error: 'Defina uma senha com no mínimo 6 caracteres.' });
    return;
  }

  const hash = hashPassword(password);
  let targetAdmin = adminUser;
  if (targetAdmin) {
    targetAdmin.nome = nome;
    targetAdmin.cpf = formattedCpf;
    targetAdmin.email = email;
    targetAdmin.passwordHash = hash;
    targetAdmin.ativo = true;
  } else {
    targetAdmin = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      nome,
      email,
      cpf: formattedCpf,
      telefone: '(31) 99702-1160',
      numeroFiliacao: 'CM-0001',
      roles: ['administrador'],
      ativo: true,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    db.users.unshift(targetAdmin);
  }

  db.adminClaimed = true;
  saveDb(db);

  const token = signToken(targetAdmin.id);
  res.status(201).json({ token, user: toPublicUser(targetAdmin) });
});

app.post('/api/auth/login', (req, res) => {
  const db = loadDb();
  const rawCpf = cleanStr(req.body?.cpf ?? req.body?.identifier, 32);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const normalizedDigits = rawCpf.replace(/\D/g, '');

  if (normalizedDigits.length !== 11 || !password) {
    res.status(400).json({ error: 'Informe um CPF válido (11 dígitos) e sua senha.' });
    return;
  }

  const user = db.users.find(
    (u) => u.ativo && u.cpf.replace(/\D/g, '') === normalizedDigits
  );

  if (!user) {
    res.status(401).json({ error: 'CPF ou senha inválidos.' });
    return;
  }

  // If ADMIN_PASSCODE is set in env, it overrides admin password verification
  if (user.roles.includes('administrador') && ADMIN_ENV_PASSCODE) {
    const a = Buffer.from(password);
    const b = Buffer.from(ADMIN_ENV_PASSCODE);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const token = signToken(user.id);
      res.json({ token, user: toPublicUser(user) });
      return;
    }
    res.status(401).json({ error: 'CPF ou senha inválidos.' });
    return;
  }

  if (!verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'CPF ou senha inválidos (ou senha ainda não definida pela recepção/admin).' });
    return;
  }

  const token = signToken(user.id);
  res.json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/register-consumer', (req, res) => {
  const db = loadDb();
  const nome = cleanStr(req.body?.nome, 140);
  const email = cleanStr(req.body?.email, 140).toLowerCase();
  const cpfDigits = cleanStr(req.body?.cpf, 32).replace(/\D/g, '');
  const telefone = formatPhoneServer(req.body?.telefone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!nome || !email || !email.includes('@')) {
    res.status(400).json({ error: 'Informe nome completo e um e-mail válido.' });
    return;
  }
  if (cpfDigits.length !== 11) {
    res.status(400).json({ error: 'Informe um CPF válido com 11 dígitos (xxx.xxx.xxx-xx).' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Defina uma senha com pelo menos 6 caracteres.' });
    return;
  }

  const cpfFormatted = formatCpfServer(cpfDigits);
  const existsCpf = db.users.some((u) => u.cpf.replace(/\D/g, '') === cpfDigits);
  if (existsCpf) {
    res.status(409).json({
      error: 'Este CPF já possui cadastro no sistema. Use a opção "Já tenho conta" para entrar.',
    });
    return;
  }
  const existsEmail = db.users.some((u) => u.email.toLowerCase() === email);
  if (existsEmail) {
    res.status(409).json({
      error: 'Este e-mail já está em uso. Use a opção "Já tenho conta" ou informe outro e-mail.',
    });
    return;
  }

  // Strictly assign ONLY 'consumidor' role server-side (never trust client roles)
  const newUser = {
    id: `usr-cons-${crypto.randomUUID().slice(0, 8)}`,
    nome,
    email,
    cpf: cpfFormatted,
    telefone,
    roles: ['consumidor'] as UserRole[],
    ativo: true,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  saveDb(db);
  const token = signToken(newUser.id);
  res.status(201).json({ token, user: toPublicUser(newUser) });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: toPublicUser(req.authUser!) });
});

// =========================================================================
// PROTECTED ADMIN / PORTAL DATA SUMMARY
// =========================================================================

app.get('/api/portal/summary', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.authUser!;
  const isAdmin = user.roles.includes('administrador');

  const canSeeUsers = hasAnyRole(user, ['recepcao', 'marketing', 'instrutor', 'armeiro', 'venda']);
  const canSeeAllComandas = hasAnyRole(user, ['recepcao', 'armeiro', 'venda']);
  const isInstructor = user.roles.includes('instrutor');
  const isFiliado = user.roles.includes('filiado');

  // Filter comandas strictly by role!
  let comandas: typeof db.comandas = [];
  if (isAdmin || canSeeAllComandas) {
    comandas = db.comandas;
  } else {
    const seen = new Set<string>();
    const add = (c: (typeof db.comandas)[number]) => {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        comandas.push(c);
      }
    };
    if (isInstructor) {
      // Open unclaimed comandas + comandas assigned to THIS instructor + closed comandas managed by THIS instructor
      for (const c of db.comandas) {
        const isUnclaimedOpen = c.status === 'aberta' && !c.assignedInstructorId;
        const isMine = c.assignedInstructorId === user.id;
        if (isUnclaimedOpen || isMine) add(c);
      }
    }
    if (isFiliado) {
      for (const c of db.comandas) {
        if (c.filiadoId === user.id || c.linkedFiliadoId === user.id) add(c);
      }
    }
  }

  const results = hasAnyRole(user, ['recepcao', 'marketing', 'instrutor'])
    ? db.competitionResults
    : db.competitionResults.filter((r) => r.filiadoId === user.id);

  const habitualidades = hasAnyRole(user, ['recepcao', 'instrutor'])
    ? db.habitualidades
    : db.habitualidades.filter((h) => h.filiadoId === user.id);

  const tickets = hasAnyRole(user, ['recepcao'])
    ? db.supportTickets
    : db.supportTickets.filter((t) => t.filiadoId === user.id);

  const documents = hasAnyRole(user, ['recepcao'])
    ? db.documents
    : db.documents.filter((d) => d.filiadoId === user.id);

  const stockEntries = isAdmin
    ? db.stockEntries
    : db.stockEntries.filter((entry) => {
        if (entry.setor === 'estande' && user.roles.includes('instrutor')) return true;
        if (entry.setor === 'armaria' && user.roles.includes('armeiro')) return true;
        return false;
      });

  const userCpfDigits = user.cpf.replace(/\D/g, '');
  const ecommerceOrders =
    isAdmin || hasAnyRole(user, ['venda', 'recepcao'])
      ? db.ecommerceOrders || []
      : (db.ecommerceOrders || []).filter(
          (o) =>
            o.userId === user.id ||
            (userCpfDigits.length === 11 && o.clienteCpf.replace(/\D/g, '') === userCpfDigits)
        );

  res.json({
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
    competitionResults: results,
    habitualidades,
    supportTickets: tickets,
    documents,
    contactMessages: hasAnyRole(user, ['recepcao', 'marketing']) ? db.contactMessages : [],
    paymentConfig: isAdmin
      ? {
          ...db.paymentConfig,
          accessTokenConfigured: Boolean(MERCADO_PAGO_ACCESS_TOKEN),
          webhookSecretConfigured: Boolean(MERCADO_PAGO_WEBHOOK_SECRET),
        }
      : null,
    ecommerceOrders,
  });
});

// =========================================================================
// MEDIA UPLOAD (FOTOS & VÍDEOS — SERVER-SIDE STORAGE)
// =========================================================================

app.post(
  '/api/uploads/media',
  requireAuth,
  requireRoles('marketing', 'recepcao', 'armeiro', 'instrutor', 'venda'),
  (req: AuthedRequest, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:([a-z0-9/.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Arquivo de mídia inválido.' });
      return;
    }
    const mime = match[1].toLowerCase();
    const ext = ALLOWED_MEDIA_MIMES[mime];
    if (!ext) {
      res.status(400).json({ error: 'Formato não permitido. Envie JPG, PNG, WEBP, MP4, WEBM, OGG ou MOV.' });
      return;
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0 || buf.length > 18 * 1024 * 1024) {
      res.status(400).json({ error: 'O arquivo deve ter no máximo 18 MB.' });
      return;
    }
    if (!hasValidMediaSignature(buf, mime)) {
      res.status(400).json({ error: 'Conteúdo do arquivo não corresponde ao formato informado.' });
      return;
    }
    const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 12)}.${ext}`;
    const targetPath = path.resolve(UPLOAD_DIR, filename);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Caminho de arquivo inválido.' });
      return;
    }
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(targetPath, buf);
    res.status(201).json({
      url: `/uploads/${filename}`,
      mediaType: mime.startsWith('video/') ? 'video' : 'image',
    });
  }
);

// =========================================================================
// USERS & MULTI-ROLE MANAGEMENT
// =========================================================================

app.post('/api/users', requireAuth, requireRoles('recepcao', 'marketing'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.authUser!;
  const isAdmin = actor.roles.includes('administrador');

  const nome = cleanStr(req.body?.nome, 120);
  const email = cleanStr(req.body?.email, 120).toLowerCase();
  const formattedCpf = formatCpfServer(req.body?.cpf);
  const formattedPhone = formatPhoneServer(req.body?.telefone);
  const numeroFiliacao = cleanStr(req.body?.numeroFiliacao, 40);
  const crNumero = cleanStr(req.body?.crNumero, 40);
  const crValidade = cleanStr(req.body?.crValidade, 20);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const cpfDigits = formattedCpf.replace(/\D/g, '');
  if (!nome || !email || !email.includes('@') || cpfDigits.length !== 11) {
    res.status(400).json({ error: 'Nome, e-mail válido e CPF (xxx.xxx.xxx-xx) são obrigatórios.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Defina uma senha inicial com pelo menos 6 caracteres.' });
    return;
  }
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'Já existe um usuário cadastrado com este e-mail.' });
    return;
  }
  if (db.users.some((u) => u.cpf.replace(/\D/g, '') === cpfDigits)) {
    res.status(409).json({ error: 'Já existe um usuário cadastrado com este CPF.' });
    return;
  }

  let roles: UserRole[] = ['filiado'];
  if (isAdmin && Array.isArray(req.body?.roles)) {
    const filtered = req.body.roles.filter((r: unknown): r is UserRole =>
      typeof r === 'string' && VALID_ROLES.includes(r as UserRole)
    );
    if (filtered.length > 0) roles = Array.from(new Set(filtered));
  }

  const nextNum = db.users.length + 1090;
  const newUser: StoredUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    nome,
    email,
    cpf: formattedCpf,
    telefone: formattedPhone,
    numeroFiliacao: numeroFiliacao || (roles.includes('filiado') ? `CM-${nextNum}` : undefined),
    crNumero: crNumero || undefined,
    crValidade: crValidade || undefined,
    roles,
    ativo: true,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  db.users.unshift(newUser);
  saveDb(db);
  res.status(201).json({ user: toPublicUser(newUser) });
});

app.patch('/api/users/:id', requireAuth, requireRoles('administrador', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.authUser!;
  const isAdmin = actor.roles.includes('administrador');
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  if (!isAdmin) {
    if (!target.roles.includes('filiado') || target.roles.includes('administrador')) {
      res.status(403).json({ error: 'Recepção só pode alterar dados cadastrais de filiados.' });
      return;
    }
  }
  if (typeof req.body?.nome === 'string' && req.body.nome.trim()) target.nome = cleanStr(req.body.nome, 120);
  if (typeof req.body?.email === 'string' && req.body.email.trim()) {
    const nextEmail = cleanStr(req.body.email, 120).toLowerCase();
    if (!nextEmail.includes('@')) {
      res.status(400).json({ error: 'E-mail inválido.' });
      return;
    }
    if (db.users.some((u) => u.id !== target.id && u.email.toLowerCase() === nextEmail)) {
      res.status(409).json({ error: 'Já existe outro usuário cadastrado com este e-mail.' });
      return;
    }
    target.email = nextEmail;
  }
  if (typeof req.body?.telefone === 'string') target.telefone = formatPhoneServer(req.body.telefone);
  if (typeof req.body?.cpf === 'string' && req.body.cpf.trim()) {
    const nextCpf = formatCpfServer(req.body.cpf);
    if (!nextCpf) {
      res.status(400).json({ error: 'CPF inválido. Use o formato xxx.xxx.xxx-xx.' });
      return;
    }
    const nextDigits = nextCpf.replace(/\D/g, '');
    if (db.users.some((u) => u.id !== target.id && u.cpf.replace(/\D/g, '') === nextDigits)) {
      res.status(409).json({ error: 'Já existe outro usuário cadastrado com este CPF.' });
      return;
    }
    target.cpf = nextCpf;
  }
  if (typeof req.body?.numeroFiliacao === 'string') target.numeroFiliacao = cleanStr(req.body.numeroFiliacao, 40) || undefined;
  if (typeof req.body?.crNumero === 'string') target.crNumero = cleanStr(req.body.crNumero, 40) || undefined;
  if (typeof req.body?.crValidade === 'string') target.crValidade = cleanStr(req.body.crValidade, 20) || undefined;
  if (isAdmin && typeof req.body?.ativo === 'boolean') {
    if (target.id === req.authUser!.id && !req.body.ativo) {
      res.status(400).json({ error: 'Você não pode desativar sua própria conta de administrador.' });
      return;
    }
    target.ativo = req.body.ativo;
  }
  if (isAdmin && Array.isArray(req.body?.roles)) {
    const filtered = req.body.roles.filter((r: unknown): r is UserRole =>
      typeof r === 'string' && VALID_ROLES.includes(r as UserRole)
    );
    if (filtered.length > 0) {
      if (target.id === req.authUser!.id && !filtered.includes('administrador')) {
        res.status(400).json({ error: 'Você não pode remover seu próprio nível de administrador.' });
        return;
      }
      target.roles = Array.from(new Set(filtered));
    }
  }
  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
    target.passwordHash = hashPassword(req.body.newPassword);
  }

  saveDb(db);
  res.json({ user: toPublicUser(target) });
});

app.delete('/api/users/:id', requireAuth, requireRoles('administrador'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  if (target.id === req.authUser!.id) {
    res.status(400).json({ error: 'Você não pode excluir sua própria conta de administrador conectada.' });
    return;
  }
  db.users = db.users.filter((u) => u.id !== target.id);
  saveDb(db);
  res.json({ ok: true });
});

// =========================================================================
// MARKETING — SITE THEMES, ANNOUNCEMENTS, COURSES, INSTRUCTORS, MEDIA
// =========================================================================

app.patch('/api/settings/theme', requireAuth, requireRoles('marketing'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const activeTheme = req.body?.activeTheme;
  if (typeof activeTheme === 'string' && VALID_THEMES.includes(activeTheme as SiteThemeId)) {
    db.settings.activeTheme = activeTheme as SiteThemeId;
  }
  if (typeof req.body?.announcementText === 'string') {
    db.settings.announcementText = cleanStr(req.body.announcementText, 240);
  }
  if (typeof req.body?.wolfInteractiveEnabled === 'boolean') {
    db.settings.wolfInteractiveEnabled = req.body.wolfInteractiveEnabled;
  }
  db.settings.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ settings: db.settings });
});

app.patch('/api/settings/site', requireAuth, requireRoles('administrador'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};

  if (typeof b.announcementText === 'string') db.settings.announcementText = cleanStr(b.announcementText, 240);
  if (typeof b.clubPhone === 'string') db.settings.clubPhone = formatPhoneServer(b.clubPhone) || cleanStr(b.clubPhone, 32);
  if (typeof b.clubWhatsapp === 'string') db.settings.clubWhatsapp = cleanStr(b.clubWhatsapp, 32).replace(/\D/g, '') || db.settings.clubWhatsapp;
  if (typeof b.clubEmail === 'string' && b.clubEmail.trim()) db.settings.clubEmail = cleanStr(b.clubEmail, 140);
  if (typeof b.clubAddress === 'string') db.settings.clubAddress = cleanStr(b.clubAddress, 240);
  if (typeof b.clubHours === 'string') db.settings.clubHours = cleanStr(b.clubHours, 120);
  if (typeof b.footerDescription === 'string') db.settings.footerDescription = cleanStr(b.footerDescription, 400);

  if (typeof b.heroEyebrow === 'string') db.settings.heroEyebrow = cleanStr(b.heroEyebrow, 140);
  if (typeof b.heroTitle === 'string') db.settings.heroTitle = cleanStr(b.heroTitle, 140);
  if (typeof b.heroSubtitle === 'string') db.settings.heroSubtitle = cleanStr(b.heroSubtitle, 500);
  if (Array.isArray(b.heroStats)) {
    db.settings.heroStats = b.heroStats
      .slice(0, 8)
      .map((st: Record<string, unknown>) => ({
        value: cleanStr(st?.value, 60),
        label: cleanStr(st?.label, 140),
      }))
      .filter((st: { value: string; label: string }) => st.value || st.label);
  }

  if (typeof b.pillarsTitle === 'string') db.settings.pillarsTitle = cleanStr(b.pillarsTitle, 140);
  if (typeof b.pillarsSubtitle === 'string') db.settings.pillarsSubtitle = cleanStr(b.pillarsSubtitle, 240);
  if (typeof b.pillarInfraImageUrl === 'string') {
    db.settings.pillarInfraImageUrl = cleanUrl(b.pillarInfraImageUrl, db.settings.pillarInfraImageUrl || '/src/assets/images/hero_estande_tiro_1796825525225.jpg');
  }
  if (typeof b.pillarInfraEyebrow === 'string') db.settings.pillarInfraEyebrow = cleanStr(b.pillarInfraEyebrow, 100);
  if (typeof b.pillarInfraTitle === 'string') db.settings.pillarInfraTitle = cleanStr(b.pillarInfraTitle, 160);
  if (typeof b.pillarInfraDesc === 'string') db.settings.pillarInfraDesc = cleanStr(b.pillarInfraDesc, 450);

  if (typeof b.pillarArmariaImageUrl === 'string') {
    db.settings.pillarArmariaImageUrl = cleanUrl(b.pillarArmariaImageUrl, db.settings.pillarArmariaImageUrl || '/src/assets/images/armaria_bancada_servico_1796825526444.jpg');
  }
  if (typeof b.pillarArmariaEyebrow === 'string') db.settings.pillarArmariaEyebrow = cleanStr(b.pillarArmariaEyebrow, 100);
  if (typeof b.pillarArmariaTitle === 'string') db.settings.pillarArmariaTitle = cleanStr(b.pillarArmariaTitle, 160);
  if (typeof b.pillarArmariaDesc === 'string') db.settings.pillarArmariaDesc = cleanStr(b.pillarArmariaDesc, 450);

  if (typeof b.pillarInstructorsTitle === 'string') db.settings.pillarInstructorsTitle = cleanStr(b.pillarInstructorsTitle, 160);
  if (typeof b.pillarInstructorsDesc === 'string') db.settings.pillarInstructorsDesc = cleanStr(b.pillarInstructorsDesc, 450);

  if (typeof b.instructorsEyebrow === 'string') db.settings.instructorsEyebrow = cleanStr(b.instructorsEyebrow, 120);
  if (typeof b.instructorsTitle === 'string') db.settings.instructorsTitle = cleanStr(b.instructorsTitle, 140);
  if (typeof b.instructorsSubtitle === 'string') db.settings.instructorsSubtitle = cleanStr(b.instructorsSubtitle, 400);

  if (typeof b.infrastructureEyebrow === 'string') db.settings.infrastructureEyebrow = cleanStr(b.infrastructureEyebrow, 120);
  if (typeof b.infrastructureTitle === 'string') db.settings.infrastructureTitle = cleanStr(b.infrastructureTitle, 140);
  if (typeof b.infrastructureSubtitle === 'string') db.settings.infrastructureSubtitle = cleanStr(b.infrastructureSubtitle, 400);

  if (Array.isArray(b.infrastructureSpaces)) {
    db.settings.infrastructureSpaces = b.infrastructureSpaces
      .slice(0, 20)
      .map((sp: Record<string, unknown>, idx: number) => ({
        id: cleanStr(sp?.id, 60) || `inf-${crypto.randomUUID().slice(0, 8)}`,
        title: cleanStr(sp?.title, 160) || `Ambiente ${idx + 1}`,
        subtitle: cleanStr(sp?.subtitle, 160),
        description: cleanStr(sp?.description, 800),
        imageUrl: cleanUrl(sp?.imageUrl, '/src/assets/images/infra_clube_lounges_1796825524459.jpg'),
        archived: Boolean(sp?.archived),
      }));
  }

  if (typeof b.contactEyebrow === 'string') db.settings.contactEyebrow = cleanStr(b.contactEyebrow, 120);
  if (typeof b.contactTitle === 'string') db.settings.contactTitle = cleanStr(b.contactTitle, 140);
  if (typeof b.contactSubtitle === 'string') db.settings.contactSubtitle = cleanStr(b.contactSubtitle, 400);
  if (typeof b.mapAddressLabel === 'string') db.settings.mapAddressLabel = cleanStr(b.mapAddressLabel, 180);

  db.settings.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ settings: db.settings });
});

app.patch('/api/settings/instructors-header', requireAuth, requireRoles('administrador', 'instrutor'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const b = req.body || {};
  if (typeof b.instructorsEyebrow === 'string') db.settings.instructorsEyebrow = cleanStr(b.instructorsEyebrow, 120);
  if (typeof b.instructorsTitle === 'string') db.settings.instructorsTitle = cleanStr(b.instructorsTitle, 140);
  if (typeof b.instructorsSubtitle === 'string') db.settings.instructorsSubtitle = cleanStr(b.instructorsSubtitle, 400);
  db.settings.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ settings: db.settings });
});

app.post('/api/instructors', requireAuth, requireRoles('administrador', 'instrutor'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const nome = cleanStr(req.body?.nome, 120);
  if (!nome) {
    res.status(400).json({ error: 'Informe o nome do instrutor.' });
    return;
  }
  const curriculo = Array.isArray(req.body?.curriculo)
    ? req.body.curriculo.map((item: unknown) => cleanStr(item, 220)).filter(Boolean)
    : [];
  const instructor = {
    id: `inst-${crypto.randomUUID().slice(0, 8)}`,
    nome,
    especialidade: cleanStr(req.body?.especialidade, 160) || 'Instrutor de Tiro',
    registro: cleanStr(req.body?.registro, 120) || 'IAT Credenciado',
    descricao: cleanStr(req.body?.descricao, 800),
    curriculo,
    fotoUrl: cleanUrl(req.body?.fotoUrl, '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg'),
    archived: false,
  };
  db.instructors.push(instructor);
  saveDb(db);
  res.status(201).json({ instructor });
});

app.patch('/api/instructors/:id', requireAuth, requireRoles('administrador', 'instrutor'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const instructor = db.instructors.find((i) => i.id === req.params.id);
  if (!instructor) {
    res.status(404).json({ error: 'Instrutor não encontrado.' });
    return;
  }
  if (typeof req.body?.nome === 'string' && req.body.nome.trim()) instructor.nome = cleanStr(req.body.nome, 120);
  if (typeof req.body?.especialidade === 'string') instructor.especialidade = cleanStr(req.body.especialidade, 160);
  if (typeof req.body?.registro === 'string') instructor.registro = cleanStr(req.body.registro, 120);
  if (typeof req.body?.descricao === 'string') instructor.descricao = cleanStr(req.body.descricao, 800);
  if (Array.isArray(req.body?.curriculo)) {
    instructor.curriculo = req.body.curriculo.map((item: unknown) => cleanStr(item, 220)).filter(Boolean);
  }
  if (typeof req.body?.fotoUrl === 'string' && req.body.fotoUrl.trim()) {
    instructor.fotoUrl = cleanUrl(req.body.fotoUrl, instructor.fotoUrl);
  }
  if (typeof req.body?.archived === 'boolean') {
    instructor.archived = req.body.archived;
  }
  saveDb(db);
  res.json({ instructor });
});

app.post('/api/courses', requireAuth, requireRoles('marketing'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const titulo = cleanStr(req.body?.titulo, 140);
  const data = cleanStr(req.body?.data, 20);
  if (!titulo || !data) {
    res.status(400).json({ error: 'Título e data do curso são obrigatórios.' });
    return;
  }
  const course = {
    id: `crs-${crypto.randomUUID().slice(0, 8)}`,
    titulo,
    categoria: cleanStr(req.body?.categoria, 60) || 'Formação',
    data,
    horario: cleanStr(req.body?.horario, 40) || '08:30 às 13:00',
    cargaHoraria: cleanStr(req.body?.cargaHoraria, 40) || '5 horas',
    instrutorNome: cleanStr(req.body?.instrutorNome, 100) || 'Equipe Casamata',
    valorSocio: cleanNumber(req.body?.valorSocio, 0),
    valorNaoSocio: cleanNumber(req.body?.valorNaoSocio, 0),
    vagasTotais: cleanNumber(req.body?.vagasTotais, 1, 200),
    vagasOcupadas: 0,
    descricao: cleanStr(req.body?.descricao, 600),
    imagemUrl: cleanUrl(req.body?.imagemUrl, '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg'),
    status: (['aberto', 'encerrado', 'em-breve'].includes(req.body?.status) ? req.body.status : 'aberto') as
      | 'aberto'
      | 'encerrado'
      | 'em-breve',
    archived: false,
  };
  db.courses.unshift(course);
  saveDb(db);
  res.status(201).json({ course });
});

app.patch('/api/courses/:id', requireAuth, requireRoles('marketing'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const course = db.courses.find((c) => c.id === req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Curso não encontrado.' });
    return;
  }
  if (typeof req.body?.titulo === 'string' && req.body.titulo.trim()) course.titulo = cleanStr(req.body.titulo, 140);
  if (typeof req.body?.categoria === 'string') course.categoria = cleanStr(req.body.categoria, 60) || course.categoria;
  if (typeof req.body?.data === 'string' && req.body.data.trim()) course.data = cleanStr(req.body.data, 20);
  if (typeof req.body?.horario === 'string') course.horario = cleanStr(req.body.horario, 40);
  if (typeof req.body?.cargaHoraria === 'string') course.cargaHoraria = cleanStr(req.body.cargaHoraria, 40);
  if (typeof req.body?.instrutorNome === 'string') course.instrutorNome = cleanStr(req.body.instrutorNome, 100);
  if (req.body?.valorSocio !== undefined) course.valorSocio = cleanNumber(req.body.valorSocio, 0);
  if (req.body?.valorNaoSocio !== undefined) course.valorNaoSocio = cleanNumber(req.body.valorNaoSocio, 0);
  if (req.body?.vagasTotais !== undefined) course.vagasTotais = cleanNumber(req.body.vagasTotais, 1, 200);
  if (typeof req.body?.descricao === 'string') course.descricao = cleanStr(req.body.descricao, 600);
  if (typeof req.body?.imagemUrl === 'string' && req.body.imagemUrl.trim()) {
    course.imagemUrl = cleanUrl(req.body.imagemUrl, course.imagemUrl);
  }
  if (['aberto', 'encerrado', 'em-breve'].includes(req.body?.status)) {
    course.status = req.body.status;
  }
  if (typeof req.body?.archived === 'boolean') {
    course.archived = req.body.archived;
  }
  saveDb(db);
  res.json({ course });
});

app.delete('/api/courses/:id', requireAuth, requireRoles('marketing'), (req, res) => {
  const db = loadDb();
  db.courses = db.courses.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/media', requireAuth, requireRoles('marketing', 'armeiro'), (req, res) => {
  const db = loadDb();
  const titulo = cleanStr(req.body?.titulo, 140);
  if (!titulo) {
    res.status(400).json({ error: 'Título da mídia é obrigatório.' });
    return;
  }
  const url = cleanUrl(req.body?.url, '/src/assets/images/hero_estande_tiro_1796825525225.jpg');
  const item = {
    id: `med-${crypto.randomUUID().slice(0, 8)}`,
    titulo,
    tipo: (req.body?.tipo === 'video' ? 'video' : 'foto') as 'foto' | 'video',
    categoria: (['evento', 'armaria', 'estande', 'competicao'].includes(req.body?.categoria)
      ? req.body.categoria
      : 'evento') as 'evento' | 'armaria' | 'estande' | 'competicao',
    url,
    thumbnailUrl: cleanUrl(req.body?.thumbnailUrl, url),
    data: cleanStr(req.body?.data, 20) || new Date().toISOString().slice(0, 10),
    descricao: cleanStr(req.body?.descricao, 400),
    archived: false,
  };
  db.mediaItems.unshift(item);
  saveDb(db);
  res.status(201).json({ mediaItem: item });
});

app.patch('/api/media/:id', requireAuth, requireRoles('marketing', 'armeiro'), (req, res) => {
  const db = loadDb();
  const item = db.mediaItems.find((m) => m.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Mídia não encontrada.' });
    return;
  }
  if (typeof req.body?.titulo === 'string' && req.body.titulo.trim()) item.titulo = cleanStr(req.body.titulo, 140);
  if (req.body?.tipo === 'foto' || req.body?.tipo === 'video') item.tipo = req.body.tipo;
  if (['evento', 'armaria', 'estande', 'competicao'].includes(req.body?.categoria)) {
    item.categoria = req.body.categoria;
  }
  if (typeof req.body?.url === 'string' && req.body.url.trim()) {
    const nextUrl = cleanUrl(req.body.url, item.url);
    item.url = nextUrl;
    if (!req.body?.thumbnailUrl) item.thumbnailUrl = nextUrl;
  }
  if (typeof req.body?.thumbnailUrl === 'string' && req.body.thumbnailUrl.trim()) {
    item.thumbnailUrl = cleanUrl(req.body.thumbnailUrl, item.thumbnailUrl || item.url);
  }
  if (typeof req.body?.data === 'string' && req.body.data.trim()) item.data = cleanStr(req.body.data, 20);
  if (typeof req.body?.descricao === 'string') item.descricao = cleanStr(req.body.descricao, 400);
  if (typeof req.body?.archived === 'boolean') item.archived = req.body.archived;
  saveDb(db);
  res.json({ mediaItem: item });
});

app.delete('/api/media/:id', requireAuth, requireRoles('marketing', 'armeiro'), (req, res) => {
  const db = loadDb();
  db.mediaItems = db.mediaItems.filter((m) => m.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// =========================================================================
// CALENDAR (MARKETING & RECEPÇÃO)
// =========================================================================

app.post('/api/calendar', requireAuth, requireRoles('marketing', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const titulo = cleanStr(req.body?.titulo, 140);
  const data = cleanStr(req.body?.data, 20);
  const categoria = VALID_CAL_CATS.includes(req.body?.categoria)
    ? (req.body.categoria as CalendarCategory)
    : 'funcionamento';

  if (!titulo || !data) {
    res.status(400).json({ error: 'Informe título e data do evento.' });
    return;
  }
  const evt = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    titulo,
    categoria,
    data,
    horarioInicio: cleanStr(req.body?.horarioInicio, 10) || '09:00',
    horarioFim: cleanStr(req.body?.horarioFim, 10) || '18:00',
    local: cleanStr(req.body?.local, 120) || 'Casamata Betim',
    descricao: cleanStr(req.body?.descricao, 500),
    createdBy: req.authUser!.nome,
    archived: false,
  };
  db.calendarEvents.push(evt);
  db.calendarEvents.sort((a, b) => a.data.localeCompare(b.data));
  saveDb(db);
  res.status(201).json({ event: evt });
});

app.patch('/api/calendar/:id', requireAuth, requireRoles('marketing', 'recepcao'), (req, res) => {
  const db = loadDb();
  const evt = db.calendarEvents.find((e) => e.id === req.params.id);
  if (!evt) {
    res.status(404).json({ error: 'Evento não encontrado no calendário.' });
    return;
  }
  if (typeof req.body?.titulo === 'string' && req.body.titulo.trim()) evt.titulo = cleanStr(req.body.titulo, 140);
  if (VALID_CAL_CATS.includes(req.body?.categoria)) evt.categoria = req.body.categoria as CalendarCategory;
  if (typeof req.body?.data === 'string' && req.body.data.trim()) evt.data = cleanStr(req.body.data, 20);
  if (typeof req.body?.horarioInicio === 'string') evt.horarioInicio = cleanStr(req.body.horarioInicio, 10);
  if (typeof req.body?.horarioFim === 'string') evt.horarioFim = cleanStr(req.body.horarioFim, 10);
  if (typeof req.body?.local === 'string') evt.local = cleanStr(req.body.local, 120);
  if (typeof req.body?.descricao === 'string') evt.descricao = cleanStr(req.body.descricao, 500);
  if (typeof req.body?.archived === 'boolean') evt.archived = req.body.archived;
  db.calendarEvents.sort((a, b) => a.data.localeCompare(b.data));
  saveDb(db);
  res.json({ event: evt });
});

app.delete('/api/calendar/:id', requireAuth, requireRoles('marketing', 'recepcao'), (req, res) => {
  const db = loadDb();
  db.calendarEvents = db.calendarEvents.filter((e) => e.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// =========================================================================
// VIRTUAL STORE & ARMARIA PARTS (VENDA, RECEPÇÃO, ARMEIRO & ADMIN)
// =========================================================================

function sanitizeProductGallery(raw: unknown): { id: string; url: string; tipo: 'foto' | 'video'; legenda?: string }[] {
  if (!Array.isArray(raw)) return [];
  const out: { id: string; url: string; tipo: 'foto' | 'video'; legenda?: string }[] = [];
  for (const item of raw.slice(0, 16)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = cleanUrl(obj.url, '');
    if (!url) continue;
    const tipo: 'foto' | 'video' =
      obj.tipo === 'video' || /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(url) || url.startsWith('data:video/')
        ? 'video'
        : 'foto';
    const legenda = cleanStr(obj.legenda, 120) || undefined;
    out.push({
      id: cleanStr(obj.id, 40) || `gmed-${crypto.randomUUID().slice(0, 8)}`,
      url,
      tipo,
      legenda,
    });
  }
  return out;
}

function sanitizeProductFeatures(raw: unknown): { label: string; valor: string }[] {
  if (!Array.isArray(raw)) return [];
  const out: { label: string; valor: string }[] = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = cleanStr(obj.label, 80);
    const valor = cleanStr(obj.valor, 220);
    if (label && valor) out.push({ label, valor });
  }
  return out;
}

function sanitizeProductSizes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw.slice(0, 24)) {
    const val = cleanStr(item, 28);
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  return out;
}

function sanitizeProductColors(raw: unknown): { nome: string; hex: string }[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: { nome: string; hex: string }[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const nome = cleanStr(obj.nome, 48);
    const hexRaw = cleanStr(obj.hex, 12);
    const hex = /^#[0-9A-Fa-f]{6}$/.test(hexRaw) ? hexRaw.toUpperCase() : '#18181B';
    if (!nome) continue;
    const key = `${nome.toLowerCase()}|${hex}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ nome, hex });
  }
  return out;
}

app.post('/api/store', requireAuth, requireRoles('venda', 'armeiro', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.authUser!;
  const isAdmin = actor.roles.includes('administrador');
  const isVenda = actor.roles.includes('venda');
  const isRecepcao = actor.roles.includes('recepcao');
  const isArmeiro = actor.roles.includes('armeiro');
  const canAnyCategory = isAdmin || isVenda || isRecepcao;

  let categoria: StoreCategory = VALID_STORE_CATS.includes(req.body?.categoria)
    ? (req.body.categoria as StoreCategory)
    : 'Equipamentos';

  // Pure armeiro (without venda/recepcao/admin) creates Serviços de Armaria or Peças de Armaria
  if (!canAnyCategory && isArmeiro) {
    categoria =
      req.body?.categoria === 'Peças de Armaria' ? 'Peças de Armaria' : 'Serviços de Armaria';
  }

  const nome = cleanStr(req.body?.nome, 140);
  const preco = cleanNumber(req.body?.preco, 0);
  if (!nome || preco < 0) {
    res.status(400).json({ error: 'Informe nome do produto/serviço/peça e preço válido.' });
    return;
  }
  if (preco <= 0 && req.body?.visivelNaLoja !== false) {
    res.status(400).json({ error: 'Informe um preço maior que zero para itens visíveis na loja.' });
    return;
  }

  const promoRaw = req.body?.precoPromocional;
  const precoPromocional =
    promoRaw !== undefined && promoRaw !== '' && Number(promoRaw) > 0
      ? cleanNumber(promoRaw, 0)
      : undefined;

  const formasPagamento = Array.isArray(req.body?.formasPagamento)
    ? req.body.formasPagamento.map((f: unknown) => cleanStr(f, 40)).filter(Boolean)
    : ['PIX', 'Cartão de Crédito', 'Débito'];

  const visivelNaLoja = req.body?.visivelNaLoja === undefined ? true : Boolean(req.body.visivelNaLoja);

  const product = {
    id: `prd-${crypto.randomUUID().slice(0, 8)}`,
    nome,
    categoria,
    subcategoria: cleanStr(req.body?.subcategoria, 80) || undefined,
    descricao: cleanStr(req.body?.descricao, 2500),
    preco,
    precoPromocional,
    fotoUrl: cleanUrl(
      req.body?.fotoUrl,
      categoria === 'Serviços de Armaria' || categoria === 'Peças de Armaria'
        ? '/src/assets/images/armaria_bancada_servico_1796825526444.jpg'
        : '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg'
    ),
    galeriaMidia: sanitizeProductGallery(req.body?.galeriaMidia),
    caracteristicas: sanitizeProductFeatures(req.body?.caracteristicas),
    tamanhos: sanitizeProductSizes(req.body?.tamanhos),
    cores: sanitizeProductColors(req.body?.cores),
    garantia:
      cleanStr(req.body?.garantia, 1200) ||
      'Garantia legal de 90 dias + suporte técnico oficial Casamata.',
    avaliacoes: [],
    formasPagamento: formasPagamento.length > 0 ? formasPagamento : ['PIX', 'Cartão'],
    estoque: cleanNumber(req.body?.estoque, 0, 100000),
    destaque: visivelNaLoja ? Boolean(req.body?.destaque) : false,
    visivelNaLoja,
    calibreOuEspecificacao: cleanStr(req.body?.calibreOuEspecificacao, 80),
    sku: cleanStr(req.body?.sku, 40) || `CM-${String(db.storeProducts.length + 1).padStart(4, '0')}`,
    pesoKg: cleanNumber(req.body?.pesoKg, 0.05, 500) || (categoria === 'Armas' ? 1.8 : 0.5),
    alturaCm: cleanNumber(req.body?.alturaCm, 1, 200) || 12,
    larguraCm: cleanNumber(req.body?.larguraCm, 1, 200) || 18,
    comprimentoCm: cleanNumber(req.body?.comprimentoCm, 1, 200) || 24,
    produtoControlado:
      typeof req.body?.produtoControlado === 'boolean'
        ? req.body.produtoControlado
        : categoria === 'Armas' || categoria === 'Munições',
    criadoPorRole: (isAdmin ? 'administrador' : isVenda ? 'venda' : isRecepcao ? 'recepcao' : 'armeiro') as
      | 'venda'
      | 'armeiro'
      | 'recepcao'
      | 'administrador',
    createdAt: new Date().toISOString(),
  };

  db.storeProducts.unshift(product);
  saveDb(db);
  res.status(201).json({ product });
});

app.patch('/api/store/:id', requireAuth, requireRoles('venda', 'armeiro', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const product = db.storeProducts.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Item não encontrado.' });
    return;
  }
  const actor = req.authUser!;
  const canAnyCategory =
    actor.roles.includes('administrador') ||
    actor.roles.includes('venda') ||
    actor.roles.includes('recepcao');
  const isArmariaItem =
    product.categoria === 'Serviços de Armaria' || product.categoria === 'Peças de Armaria';

  if (!canAnyCategory && !isArmariaItem) {
    res.status(403).json({ error: 'Armeiro só pode editar serviços e peças de armaria.' });
    return;
  }

  if (typeof req.body?.nome === 'string' && req.body.nome.trim()) product.nome = cleanStr(req.body.nome, 140);
  if (typeof req.body?.categoria === 'string' && VALID_STORE_CATS.includes(req.body.categoria as StoreCategory)) {
    const nextCat = req.body.categoria as StoreCategory;
    if (canAnyCategory || nextCat === 'Serviços de Armaria' || nextCat === 'Peças de Armaria') {
      product.categoria = nextCat;
    }
  }
  if (typeof req.body?.subcategoria === 'string') {
    product.subcategoria = cleanStr(req.body.subcategoria, 80) || undefined;
  }
  if (typeof req.body?.calibreOuEspecificacao === 'string') {
    product.calibreOuEspecificacao = cleanStr(req.body.calibreOuEspecificacao, 80);
  }
  if (typeof req.body?.sku === 'string' && req.body.sku.trim()) {
    product.sku = cleanStr(req.body.sku, 40);
  }
  if (req.body?.pesoKg !== undefined) product.pesoKg = cleanNumber(req.body.pesoKg, 0.05, 500);
  if (req.body?.alturaCm !== undefined) product.alturaCm = cleanNumber(req.body.alturaCm, 1, 200);
  if (req.body?.larguraCm !== undefined) product.larguraCm = cleanNumber(req.body.larguraCm, 1, 200);
  if (req.body?.comprimentoCm !== undefined) product.comprimentoCm = cleanNumber(req.body.comprimentoCm, 1, 200);
  if (typeof req.body?.produtoControlado === 'boolean') {
    product.produtoControlado = req.body.produtoControlado;
  }
  if (typeof req.body?.descricao === 'string') product.descricao = cleanStr(req.body.descricao, 2500);
  if (typeof req.body?.garantia === 'string') product.garantia = cleanStr(req.body.garantia, 1200);
  if (Array.isArray(req.body?.galeriaMidia)) {
    product.galeriaMidia = sanitizeProductGallery(req.body.galeriaMidia);
  }
  if (Array.isArray(req.body?.caracteristicas)) {
    product.caracteristicas = sanitizeProductFeatures(req.body.caracteristicas);
  }
  if (Array.isArray(req.body?.tamanhos)) {
    product.tamanhos = sanitizeProductSizes(req.body.tamanhos);
  }
  if (Array.isArray(req.body?.cores)) {
    product.cores = sanitizeProductColors(req.body.cores);
  }
  if (req.body?.preco !== undefined) product.preco = cleanNumber(req.body.preco, 0);
  if (req.body?.precoPromocional !== undefined) {
    product.precoPromocional =
      req.body.precoPromocional === '' || req.body.precoPromocional === null || Number(req.body.precoPromocional) <= 0
        ? undefined
        : cleanNumber(req.body.precoPromocional, 0);
  }
  if (req.body?.estoque !== undefined) product.estoque = cleanNumber(req.body.estoque, 0, 100000);
  if (typeof req.body?.visivelNaLoja === 'boolean') {
    product.visivelNaLoja = req.body.visivelNaLoja;
    if (!req.body.visivelNaLoja) product.destaque = false;
  }
  if (typeof req.body?.destaque === 'boolean') {
    product.destaque = product.visivelNaLoja === false ? false : req.body.destaque;
  }
  if (Array.isArray(req.body?.formasPagamento)) {
    const nextPayments = req.body.formasPagamento.map((f: unknown) => cleanStr(f, 40)).filter(Boolean);
    if (nextPayments.length > 0) product.formasPagamento = nextPayments;
  }
  if (typeof req.body?.fotoUrl === 'string' && req.body.fotoUrl.trim()) {
    product.fotoUrl = cleanUrl(req.body.fotoUrl, product.fotoUrl);
  }
  saveDb(db);
  res.json({ product });
});

app.post('/api/store/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const product = db.storeProducts.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const actor = req.authUser!;
  const notaRaw = Number(req.body?.nota);
  const nota = Number.isFinite(notaRaw) ? Math.max(1, Math.min(5, Math.round(notaRaw))) : 0;
  const titulo = cleanStr(req.body?.titulo, 120) || undefined;
  const comentario = cleanStr(req.body?.comentario, 1000);

  if (nota < 1 || nota > 5) {
    res.status(400).json({ error: 'Selecione uma nota entre 1 e 5 estrelas.' });
    return;
  }
  if (comentario.length < 4) {
    res.status(400).json({ error: 'Escreva um comentário com pelo menos 4 caracteres.' });
    return;
  }

  const cpfDigits = actor.cpf.replace(/\D/g, '');
  const compraVerificada = (db.ecommerceOrders || []).some(
    (ord) =>
      ord.status !== 'cancelado' &&
      (ord.userId === actor.id || (cpfDigits.length === 11 && ord.clienteCpf.replace(/\D/g, '') === cpfDigits)) &&
      ord.items.some((it) => it.productId === product.id)
  );

  const review = {
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    userId: actor.id,
    autorNome: actor.nome,
    nota,
    titulo,
    comentario,
    compraVerificada,
    createdAt: new Date().toISOString(),
  };

  if (!Array.isArray(product.avaliacoes)) product.avaliacoes = [];
  product.avaliacoes.unshift(review);
  saveDb(db);
  res.status(201).json({ review, product });
});

app.delete(
  '/api/store/:id/reviews/:reviewId',
  requireAuth,
  requireRoles('administrador', 'venda'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const product = db.storeProducts.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }
    product.avaliacoes = (product.avaliacoes || []).filter((r) => r.id !== req.params.reviewId);
    saveDb(db);
    res.json({ ok: true, product });
  }
);

app.delete('/api/store/:id', requireAuth, requireRoles('venda', 'armeiro', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const product = db.storeProducts.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Item não encontrado.' });
    return;
  }
  const actor = req.authUser!;
  const canAnyCategory =
    actor.roles.includes('administrador') ||
    actor.roles.includes('venda') ||
    actor.roles.includes('recepcao');
  const isArmariaItem =
    product.categoria === 'Serviços de Armaria' || product.categoria === 'Peças de Armaria';

  if (!canAnyCategory && !isArmariaItem) {
    res.status(403).json({ error: 'Armeiro só pode remover serviços e peças de armaria.' });
    return;
  }
  db.storeProducts = db.storeProducts.filter((p) => p.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// =========================================================================
// ARMEIRO — AGENDAMENTOS & ENTRADA/MOVIMENTAÇÃO/SAÍDA DE ARMAS
// =========================================================================

app.patch('/api/armaria/schedules/:id', requireAuth, requireRoles('armeiro'), (req, res) => {
  const db = loadDb();
  const sch = db.gunsmithSchedules.find((s) => s.id === req.params.id);
  if (!sch) {
    res.status(404).json({ error: 'Agendamento não encontrado.' });
    return;
  }
  if (['pendente', 'orcado', 'agendado', 'concluido'].includes(req.body?.status)) {
    sch.status = req.body.status;
  }
  if (typeof req.body?.servicoDesejado === 'string' && req.body.servicoDesejado.trim()) {
    sch.servicoDesejado = cleanStr(req.body.servicoDesejado, 200);
  }
  if (typeof req.body?.modeloArma === 'string' && req.body.modeloArma.trim()) {
    sch.modeloArma = cleanStr(req.body.modeloArma, 120);
  }
  if (typeof req.body?.calibre === 'string') {
    sch.calibre = cleanStr(req.body.calibre, 40);
  }
  if (typeof req.body?.dataPreferencial === 'string') {
    sch.dataPreferencial = cleanStr(req.body.dataPreferencial, 20);
  }
  if (typeof req.body?.observacoes === 'string') {
    sch.observacoes = cleanStr(req.body.observacoes, 500);
  }
  if (req.body?.valorEstimado !== undefined) {
    sch.valorEstimado = cleanNumber(req.body.valorEstimado, 0);
  }
  saveDb(db);
  res.json({ schedule: sch });
});

app.post('/api/armaria/orders', requireAuth, requireRoles('armeiro'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const dataEntrada = cleanStr(req.body?.dataEntrada, 20) || new Date().toISOString().slice(0, 10);
  const horaEntrada = cleanStr(req.body?.horaEntrada, 10) || new Date().toTimeString().slice(0, 5);
  const cpf = cleanStr(req.body?.cpf, 24);
  const nomeProprietario = cleanStr(req.body?.nomeProprietario, 140);
  const servicos = cleanStr(req.body?.servicos, 200);

  if (!cpf || !nomeProprietario || !servicos) {
    res.status(400).json({ error: 'CPF, Nome do Proprietário da Arma e Serviços são obrigatórios.' });
    return;
  }

  const rawFoto = typeof req.body?.fotoUrl === 'string' ? req.body.fotoUrl.trim() : '';
  const fotoUrl = rawFoto ? cleanUrl(rawFoto, '') || undefined : undefined;

  const order = {
    id: `gord-${crypto.randomUUID().slice(0, 8)}`,
    dataEntrada,
    horaEntrada,
    cpf,
    nomeProprietario,
    acessoriosInseridos: cleanStr(req.body?.acessoriosInseridos, 300),
    carregadores: cleanStr(req.body?.carregadores, 100),
    craf: cleanStr(req.body?.craf, 80),
    sigma: cleanStr(req.body?.sigma, 80),
    sinarm: cleanStr(req.body?.sinarm, 80),
    guia: cleanStr(req.body?.guia, 80),
    porte: cleanStr(req.body?.porte, 80),
    servicos,
    valorServico: cleanNumber(req.body?.valorServico, 0),
    descricaoServico: cleanStr(req.body?.descricaoServico, 800),
    dataEntrega: cleanStr(req.body?.dataEntrega, 20),
    fotoUrl,
    status: 'Entrada' as GunsmithOrderStatus,
    movimentacoes: [
      {
        dataHora: `${dataEntrada} ${horaEntrada}`,
        status: 'Entrada' as GunsmithOrderStatus,
        observacao: 'Registro inicial de entrada na armaria.',
        responsavel: req.authUser!.nome,
      },
    ],
    createdAt: new Date().toISOString(),
  };

  db.gunsmithOrders.unshift(order);
  saveDb(db);
  res.status(201).json({ order });
});

app.patch('/api/armaria/orders/:id', requireAuth, requireRoles('armeiro'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const order = db.gunsmithOrders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Ordem de armaria não encontrada.' });
    return;
  }
  if (typeof req.body?.dataEntrada === 'string' && req.body.dataEntrada.trim()) {
    order.dataEntrada = cleanStr(req.body.dataEntrada, 20);
  }
  if (typeof req.body?.horaEntrada === 'string' && req.body.horaEntrada.trim()) {
    order.horaEntrada = cleanStr(req.body.horaEntrada, 10);
  }
  if (typeof req.body?.cpf === 'string' && req.body.cpf.trim()) {
    order.cpf = formatCpfServer(req.body.cpf) || cleanStr(req.body.cpf, 24);
  }
  if (typeof req.body?.nomeProprietario === 'string' && req.body.nomeProprietario.trim()) {
    order.nomeProprietario = cleanStr(req.body.nomeProprietario, 140);
  }
  if (typeof req.body?.acessoriosInseridos === 'string') {
    order.acessoriosInseridos = cleanStr(req.body.acessoriosInseridos, 300);
  }
  if (typeof req.body?.carregadores === 'string') {
    order.carregadores = cleanStr(req.body.carregadores, 100);
  }
  if (typeof req.body?.craf === 'string') order.craf = cleanStr(req.body.craf, 80);
  if (typeof req.body?.sigma === 'string') order.sigma = cleanStr(req.body.sigma, 80);
  if (typeof req.body?.sinarm === 'string') order.sinarm = cleanStr(req.body.sinarm, 80);
  if (typeof req.body?.guia === 'string') order.guia = cleanStr(req.body.guia, 80);
  if (typeof req.body?.porte === 'string') order.porte = cleanStr(req.body.porte, 80);
  if (typeof req.body?.servicos === 'string' && req.body.servicos.trim()) {
    order.servicos = cleanStr(req.body.servicos, 200);
  }
  if (req.body?.valorServico !== undefined) {
    order.valorServico = cleanNumber(req.body.valorServico, 0);
  }
  if (typeof req.body?.descricaoServico === 'string') {
    order.descricaoServico = cleanStr(req.body.descricaoServico, 800);
  }
  if (typeof req.body?.dataEntrega === 'string') {
    order.dataEntrega = cleanStr(req.body.dataEntrega, 20);
  }
  if (typeof req.body?.fotoUrl === 'string') {
    const trimmed = req.body.fotoUrl.trim();
    order.fotoUrl = trimmed ? cleanUrl(trimmed, order.fotoUrl || '') || undefined : undefined;
  }
  order.movimentacoes.push({
    dataHora: new Date().toISOString().replace('T', ' ').slice(0, 16),
    status: order.status,
    observacao: 'Dados da ordem de serviço / arma atualizados.',
    responsavel: req.authUser!.nome,
  });
  saveDb(db);
  res.json({ order });
});

app.patch('/api/armaria/orders/:id/move', requireAuth, requireRoles('armeiro'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const order = db.gunsmithOrders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Ordem de armaria não encontrada.' });
    return;
  }
  const status = VALID_GUNSMITH_STATUSES.includes(req.body?.status)
    ? (req.body.status as GunsmithOrderStatus)
    : order.status;
  const observacao = cleanStr(req.body?.observacao, 300) || `Status atualizado para ${status}.`;
  if (typeof req.body?.dataEntrega === 'string' && req.body.dataEntrega.trim()) {
    order.dataEntrega = cleanStr(req.body.dataEntrega, 20);
  }
  order.status = status;
  order.movimentacoes.push({
    dataHora: new Date().toISOString().replace('T', ' ').slice(0, 16),
    status,
    observacao,
    responsavel: req.authUser!.nome,
  });
  saveDb(db);
  res.json({ order });
});

// =========================================================================
// MATERIAIS E SERVIÇOS — ESTANDE (INSTRUTOR) & ARMARIA (ARMEIRO) + ENTRADAS
// =========================================================================

function canManageConsumptionSector(user: StoredUser, setor: ConsumptionSector): boolean {
  if (user.roles.includes('administrador')) return true;
  if (setor === 'estande') return user.roles.includes('instrutor');
  if (setor === 'armaria') return user.roles.includes('armeiro');
  return false;
}

app.post(
  '/api/consumption-items',
  requireAuth,
  requireRoles('instrutor', 'armeiro'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const nome = cleanStr(req.body?.nome, 140);
    if (!nome) {
      res.status(400).json({ error: 'Informe o nome do material ou serviço.' });
      return;
    }

    const defaultSector: ConsumptionSector =
      actor.roles.includes('armeiro') && !actor.roles.includes('instrutor') && !actor.roles.includes('administrador')
        ? 'armaria'
        : 'estande';
    const setor: ConsumptionSector =
      req.body?.setor === 'armaria' || req.body?.setor === 'estande' ? req.body.setor : defaultSector;

    if (!canManageConsumptionSector(actor, setor)) {
      res.status(403).json({
        error:
          setor === 'armaria'
            ? 'Apenas o Armeiro ou Administrador podem cadastrar produtos e serviços da Armaria.'
            : 'Apenas Instrutores ou Administrador podem cadastrar produtos e serviços do Estande.',
      });
      return;
    }

    const tipoRegistro: ConsumptionKind =
      req.body?.tipoRegistro === 'servico' || req.body?.tipoRegistro === 'consumo'
        ? req.body.tipoRegistro
        : req.body?.consumivel === false
          ? 'servico'
          : 'consumo';
    const consumivel = tipoRegistro === 'consumo';

    const item = {
      id: `cit-${crypto.randomUUID().slice(0, 8)}`,
      nome,
      setor,
      tipoRegistro,
      valorSocio: cleanNumber(req.body?.valorSocio, 0),
      valorVisitante: cleanNumber(req.body?.valorVisitante, 0),
      valorConvidado: cleanNumber(req.body?.valorConvidado, 0),
      estoque: Math.floor(cleanNumber(req.body?.estoque, 0, 1_000_000)),
      consumivel,
      categoria:
        cleanStr(req.body?.categoria, 60) ||
        (setor === 'armaria'
          ? tipoRegistro === 'servico'
            ? 'Serviço de Armaria'
            : 'Insumos de Armaria'
          : tipoRegistro === 'servico'
            ? 'Serviço de Estande'
            : 'Munição'),
      fotoUrl: cleanUrl(req.body?.fotoUrl, '') || undefined,
      descricao: cleanStr(req.body?.descricao, 500) || undefined,
      createdBy: actor.nome,
    };
    db.consumptionItems.unshift(item);
    saveDb(db);
    res.status(201).json({ item });
  }
);

app.patch(
  '/api/consumption-items/:id',
  requireAuth,
  requireRoles('instrutor', 'armeiro'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const item = db.consumptionItems.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Material ou serviço não encontrado.' });
      return;
    }
    const currentSector: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    if (!canManageConsumptionSector(actor, currentSector)) {
      res.status(403).json({
        error:
          currentSector === 'armaria'
            ? 'Apenas o Armeiro ou Administrador podem editar itens da Armaria.'
            : 'Apenas Instrutores ou Administrador podem editar itens do Estande.',
      });
      return;
    }
    if (req.body?.setor === 'armaria' || req.body?.setor === 'estande') {
      if (!canManageConsumptionSector(actor, req.body.setor)) {
        res.status(403).json({ error: 'Você não possui permissão para mover este item para o setor selecionado.' });
        return;
      }
      item.setor = req.body.setor;
    }
    if (typeof req.body?.nome === 'string' && req.body.nome.trim()) item.nome = cleanStr(req.body.nome, 140);
    if (typeof req.body?.categoria === 'string' && req.body.categoria.trim()) item.categoria = cleanStr(req.body.categoria, 60);
    if (req.body?.valorSocio !== undefined) item.valorSocio = cleanNumber(req.body.valorSocio, 0);
    if (req.body?.valorVisitante !== undefined) item.valorVisitante = cleanNumber(req.body.valorVisitante, 0);
    if (req.body?.valorConvidado !== undefined) item.valorConvidado = cleanNumber(req.body.valorConvidado, 0);
    if (req.body?.estoque !== undefined) item.estoque = Math.floor(cleanNumber(req.body.estoque, 0, 1_000_000));
    if (req.body?.tipoRegistro === 'consumo' || req.body?.tipoRegistro === 'servico') {
      item.tipoRegistro = req.body.tipoRegistro;
      item.consumivel = req.body.tipoRegistro === 'consumo';
    } else if (typeof req.body?.consumivel === 'boolean') {
      item.consumivel = req.body.consumivel;
      item.tipoRegistro = req.body.consumivel ? 'consumo' : 'servico';
    }
    if (typeof req.body?.fotoUrl === 'string') {
      item.fotoUrl = cleanUrl(req.body.fotoUrl, '') || undefined;
    }
    if (typeof req.body?.descricao === 'string') {
      item.descricao = cleanStr(req.body.descricao, 500) || undefined;
    }
    saveDb(db);
    res.json({ item });
  }
);

app.post(
  '/api/consumption-items/:id/stock-entries',
  requireAuth,
  requireRoles('instrutor', 'armeiro'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const item = db.consumptionItems.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Produto não encontrado para entrada de estoque.' });
      return;
    }
    const sector: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    if (!canManageConsumptionSector(actor, sector)) {
      res.status(403).json({
        error:
          sector === 'armaria'
            ? 'Apenas o Armeiro ou Administrador podem dar entrada em itens da Armaria.'
            : 'Apenas Instrutores ou Administrador podem dar entrada em itens do Estande.',
      });
      return;
    }
    const quantidade = Math.floor(Number(req.body?.quantidade));
    if (!Number.isFinite(quantidade) || quantidade < 1 || quantidade > 100_000) {
      res.status(400).json({ error: 'Informe uma quantidade válida (mínimo 1) para dar entrada no estoque.' });
      return;
    }

    const estoqueAnterior = Number(item.estoque) || 0;
    const estoqueNovo = estoqueAnterior + quantidade;
    item.estoque = estoqueNovo;

    const now = new Date();
    const brNow = new Date(now.getTime() - 3 * 60 * 60 * 1000); // America/Sao_Paulo UTC-3
    const data = brNow.toISOString().slice(0, 10);
    const hora = brNow.toISOString().slice(11, 19);

    const entry = {
      id: `ste-${crypto.randomUUID().slice(0, 8)}`,
      itemId: item.id,
      itemNome: item.nome,
      setor: sector,
      quantidade,
      estoqueAnterior,
      estoqueNovo,
      data,
      hora,
      observacao: cleanStr(req.body?.observacao, 240) || undefined,
      usuarioId: actor.id,
      usuarioNome: actor.nome,
      createdAt: now.toISOString(),
    };
    db.stockEntries.unshift(entry);
    saveDb(db);
    res.status(201).json({ entry, item });
  }
);

app.delete(
  '/api/consumption-items/:id',
  requireAuth,
  requireRoles('instrutor', 'armeiro'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const actor = req.authUser!;
    const item = db.consumptionItems.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item não encontrado.' });
      return;
    }
    const sector: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    if (!canManageConsumptionSector(actor, sector)) {
      res.status(403).json({ error: 'Sem permissão para excluir itens deste setor.' });
      return;
    }
    db.consumptionItems = db.consumptionItems.filter((i) => i.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  }
);

// =========================================================================
// COMANDAS (RECEPÇÃO ABRE/FECHA, INSTRUTOR ASSUME E LANÇA CONSUMO)
// =========================================================================

app.post('/api/comandas', requireAuth, requireRoles('recepcao', 'instrutor'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const clientType: ComandaClientType = ['filiado', 'visitante', 'convidado'].includes(req.body?.clientType)
    ? req.body.clientType
    : 'filiado';

  let clienteNome = '';
  let clienteCpf = '';
  let clienteTelefone = '';
  let clienteDocumento = '';
  let filiadoId: string | undefined;
  let numeroFiliacao: string | undefined;
  let linkedFiliadoId: string | undefined;
  let linkedFiliadoNome: string | undefined;

  if (clientType === 'filiado') {
    const targetFiliado = db.users.find((u) => u.id === req.body?.filiadoId && u.roles.includes('filiado'));
    if (!targetFiliado) {
      res.status(400).json({ error: 'Selecione um filiado válido.' });
      return;
    }
    filiadoId = targetFiliado.id;
    clienteNome = targetFiliado.nome;
    clienteCpf = targetFiliado.cpf;
    clienteTelefone = targetFiliado.telefone;
    numeroFiliacao = targetFiliado.numeroFiliacao;
  } else {
    clienteNome = cleanStr(req.body?.clienteNome, 120);
    clienteCpf = cleanStr(req.body?.clienteCpf, 24);
    clienteTelefone = cleanStr(req.body?.clienteTelefone, 32);
    clienteDocumento = cleanStr(req.body?.clienteDocumento, 40);
    if (!clienteNome || !clienteCpf) {
      res.status(400).json({ error: 'Informe nome completo e CPF do visitante/convidado.' });
      return;
    }
    if (clientType === 'convidado') {
      const sponsor = db.users.find((u) => u.id === req.body?.linkedFiliadoId && u.roles.includes('filiado'));
      if (!sponsor) {
        res.status(400).json({ error: 'Convidados devem obrigatoriamente estar vinculados a um filiado.' });
        return;
      }
      linkedFiliadoId = sponsor.id;
      linkedFiliadoNome = sponsor.nome;
    }
  }

  const nextNumber = `CMD-${new Date().getFullYear()}-${String(db.comandas.length + 101).padStart(4, '0')}`;
  const comanda = {
    id: `cmd-${crypto.randomUUID().slice(0, 8)}`,
    numero: nextNumber,
    clientType,
    filiadoId,
    clienteNome,
    clienteCpf,
    clienteTelefone,
    clienteDocumento: clienteDocumento || undefined,
    numeroFiliacao,
    linkedFiliadoId,
    linkedFiliadoNome,
    openedAt: new Date().toISOString(),
    openedByUserId: req.authUser!.id,
    openedByName: req.authUser!.nome,
    status: 'aberta' as const,
    items: [],
    total: 0,
  };

  db.comandas.unshift(comanda);
  saveDb(db);
  res.status(201).json({ comanda });
});

app.post('/api/comandas/:id/claim', requireAuth, requireRoles('instrutor'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const comanda = db.comandas.find((c) => c.id === req.params.id);
  if (!comanda) {
    res.status(404).json({ error: 'Comanda não encontrada.' });
    return;
  }
  if (comanda.status === 'fechada') {
    res.status(400).json({ error: 'Esta comanda já foi fechada.' });
    return;
  }
  if (comanda.assignedInstructorId && comanda.assignedInstructorId !== req.authUser!.id && !req.authUser!.roles.includes('administrador')) {
    res.status(409).json({ error: 'Esta comanda já está sob gestão de outro instrutor.' });
    return;
  }

  comanda.status = 'em-atendimento';
  comanda.assignedInstructorId = req.authUser!.id;
  comanda.assignedInstructorName = req.authUser!.nome;
  comanda.assignedAt = new Date().toISOString();
  saveDb(db);
  res.json({ comanda });
});

app.post('/api/comandas/:id/release', requireAuth, requireRoles('instrutor', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const comanda = db.comandas.find((c) => c.id === req.params.id);
  if (!comanda || comanda.status === 'fechada') {
    res.status(404).json({ error: 'Comanda aberta não encontrada.' });
    return;
  }
  if (
    comanda.assignedInstructorId &&
    comanda.assignedInstructorId !== req.authUser!.id &&
    !hasAnyRole(req.authUser!, ['recepcao'])
  ) {
    res.status(403).json({ error: 'Apenas o instrutor responsável ou a recepção podem liberar esta comanda.' });
    return;
  }
  comanda.status = 'aberta';
  comanda.assignedInstructorId = undefined;
  comanda.assignedInstructorName = undefined;
  comanda.assignedAt = undefined;
  saveDb(db);
  res.json({ comanda });
});

app.post(
  '/api/comandas/:id/items',
  requireAuth,
  requireRoles('instrutor', 'recepcao', 'armeiro', 'venda'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const comanda = db.comandas.find((c) => c.id === req.params.id);
    if (!comanda) {
      res.status(404).json({ error: 'Comanda não encontrada.' });
      return;
    }
    if (comanda.status === 'fechada') {
      res.status(400).json({ error: 'Não é possível lançar itens em uma comanda fechada.' });
      return;
    }
    const actor = req.authUser!;
    const isAdmin = actor.roles.includes('administrador');
    const canBypassInstructorLock = hasAnyRole(actor, ['recepcao', 'armeiro', 'venda']);
    if (
      comanda.assignedInstructorId &&
      comanda.assignedInstructorId !== actor.id &&
      !canBypassInstructorLock
    ) {
      res.status(403).json({ error: 'Comanda atribuída a outro instrutor.' });
      return;
    }

    const quantidade = Math.floor(cleanNumber(req.body?.quantidade, 1, 5000));
    const storeProductId = typeof req.body?.storeProductId === 'string' ? req.body.storeProductId.trim() : '';

    if (storeProductId) {
      const product = db.storeProducts.find((p) => p.id === storeProductId);
      if (!product) {
        res.status(404).json({ error: 'Produto, peça ou serviço da loja/armaria não encontrado.' });
        return;
      }
      const isArmariaStoreItem =
        product.categoria === 'Serviços de Armaria' || product.categoria === 'Peças de Armaria';
      const canBillStoreItem =
        isAdmin ||
        actor.roles.includes('venda') ||
        actor.roles.includes('recepcao') ||
        (actor.roles.includes('armeiro') && isArmariaStoreItem);

      if (!canBillStoreItem) {
        res.status(403).json({
          error:
            'Apenas Venda, Recepção ou Administrador podem lançar produtos da Loja Online na comanda (e Armeiro para peças/serviços de armaria).',
        });
        return;
      }

      const isService = product.categoria === 'Serviços de Armaria';
      if (!isService && product.estoque < quantidade) {
        res.status(400).json({ error: `Estoque insuficiente para ${product.nome} (disponível: ${product.estoque}).` });
        return;
      }
      const valorUnitario =
        product.precoPromocional && product.precoPromocional > 0 ? product.precoPromocional : product.preco;
      const subtotal = Number((valorUnitario * quantidade).toFixed(2));
      if (!isService) {
        product.estoque = Math.max(0, product.estoque - quantidade);
      }

      comanda.items.push({
        id: `cli-${crypto.randomUUID().slice(0, 8)}`,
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
      saveDb(db);
      res.status(201).json({ comanda, storeProduct: product });
      return;
    }

    // Consumption / Service item (Estande or Armaria)
    if (!hasAnyRole(actor, ['instrutor', 'armeiro', 'recepcao'])) {
      res.status(403).json({
        error: 'Seu perfil pode lançar apenas produtos do estoque da Loja Online na comanda.',
      });
      return;
    }

    const item = db.consumptionItems.find((i) => i.id === req.body?.consumptionItemId);
    if (!item) {
      res.status(404).json({ error: 'Produto ou serviço não encontrado.' });
      return;
    }

    const itemSector: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    // Instrutor (without admin/armeiro/recepcao) is strictly restricted to Estande items!
    const isPureInstructor =
      !isAdmin &&
      actor.roles.includes('instrutor') &&
      !actor.roles.includes('armeiro') &&
      !actor.roles.includes('recepcao');
    if (isPureInstructor && itemSector !== 'estande') {
      res.status(403).json({
        error: 'Instrutores podem lançar apenas produtos e serviços do Estande na comanda.',
      });
      return;
    }

    const isStockTracked = item.tipoRegistro === 'consumo' || item.consumivel;
    if (isStockTracked && item.estoque < quantidade) {
      res.status(400).json({ error: `Estoque insuficiente para ${item.nome} (disponível: ${item.estoque}).` });
      return;
    }

    // Automatically select price tier based on clientType chosen at opening!
    const valorUnitario =
      comanda.clientType === 'filiado'
        ? item.valorSocio
        : comanda.clientType === 'convidado'
          ? item.valorConvidado
          : item.valorVisitante;

    const subtotal = Number((valorUnitario * quantidade).toFixed(2));
    if (isStockTracked) {
      item.estoque = Math.max(0, item.estoque - quantidade);
    }

    // Auto-assign instructor ONLY if unclaimed and actor is purely instructor (not armeiro/recepcao/venda operating independently)
    if (
      !comanda.assignedInstructorId &&
      actor.roles.includes('instrutor') &&
      !actor.roles.includes('armeiro') &&
      !actor.roles.includes('recepcao') &&
      !actor.roles.includes('venda')
    ) {
      comanda.assignedInstructorId = actor.id;
      comanda.assignedInstructorName = actor.nome;
      comanda.assignedAt = new Date().toISOString();
      comanda.status = 'em-atendimento';
    }

    comanda.items.push({
      id: `cli-${crypto.randomUUID().slice(0, 8)}`,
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
    saveDb(db);
    res.status(201).json({ comanda, consumptionItem: item });
  }
);

app.post('/api/comandas/:id/close', requireAuth, requireRoles('recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const comanda = db.comandas.find((c) => c.id === req.params.id);
  if (!comanda) {
    res.status(404).json({ error: 'Comanda não encontrada.' });
    return;
  }
  if (comanda.status === 'fechada') {
    res.status(400).json({ error: 'Comanda já está fechada.' });
    return;
  }

  comanda.status = 'fechada';
  comanda.closedAt = new Date().toISOString();
  comanda.closedByUserId = req.authUser!.id;
  comanda.closedByName = req.authUser!.nome;
  comanda.formaPagamento = cleanStr(req.body?.formaPagamento, 60) || 'PIX';
  saveDb(db);
  res.json({ comanda });
});

// =========================================================================
// FILIADO — RESULTADOS, HABITUALIDADES, CHAMADOS, DOCUMENTOS
// =========================================================================

app.post('/api/results', requireAuth, requireRoles('marketing', 'recepcao', 'instrutor'), (req, res) => {
  const db = loadDb();
  const filiado = db.users.find((u) => u.id === req.body?.filiadoId);
  if (!filiado) {
    res.status(404).json({ error: 'Filiado não encontrado.' });
    return;
  }
  const result = {
    id: `res-${crypto.randomUUID().slice(0, 8)}`,
    filiadoId: filiado.id,
    filiadoNome: filiado.nome,
    campeonato: cleanStr(req.body?.campeonato, 120) || 'Campeonato Casamata',
    etapa: cleanStr(req.body?.etapa, 80) || 'Etapa Oficial',
    modalidade: cleanStr(req.body?.modalidade, 80) || 'Pistola Precisão',
    calibre: cleanStr(req.body?.calibre, 40) || '9x19mm',
    pontuacao: cleanNumber(req.body?.pontuacao, 0, 10000),
    colocacao: cleanStr(req.body?.colocacao, 60) || 'Classificado',
    data: cleanStr(req.body?.data, 20) || new Date().toISOString().slice(0, 10),
  };
  db.competitionResults.unshift(result);
  saveDb(db);
  res.status(201).json({ result });
});

app.post('/api/habitualidades', requireAuth, requireRoles('recepcao', 'instrutor'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const filiado = db.users.find((u) => u.id === req.body?.filiadoId);
  if (!filiado) {
    res.status(404).json({ error: 'Filiado não encontrado.' });
    return;
  }
  const hab = {
    id: `hab-${crypto.randomUUID().slice(0, 8)}`,
    filiadoId: filiado.id,
    filiadoNome: filiado.nome,
    data: cleanStr(req.body?.data, 20) || new Date().toISOString().slice(0, 10),
    estande: cleanStr(req.body?.estande, 120) || 'Estande Indoor Casamata',
    calibre: cleanStr(req.body?.calibre, 40) || '9x19mm',
    armaUtilizada: cleanStr(req.body?.armaUtilizada, 120) || 'Acervo Pessoal',
    quantidadeDisparos: Math.floor(cleanNumber(req.body?.quantidadeDisparos, 1, 5000)),
    instrutorResponsavel: cleanStr(req.body?.instrutorResponsavel, 100) || req.authUser!.nome,
    protocolo: `HAB-${new Date().getFullYear()}-${String(db.habitualidades.length + 4500)}`,
  };
  db.habitualidades.unshift(hab);
  saveDb(db);
  res.status(201).json({ habitualidade: hab });
});

app.post('/api/tickets', requireAuth, requireRoles('filiado', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.authUser!;
  const isStaff = hasAnyRole(actor, ['recepcao']);
  const targetFiliado =
    isStaff && req.body?.filiadoId
      ? db.users.find((u) => u.id === req.body.filiadoId) || actor
      : actor;

  const assunto = cleanStr(req.body?.assunto, 140);
  const texto = cleanStr(req.body?.texto, 1000);
  if (!assunto || !texto) {
    res.status(400).json({ error: 'Informe assunto e mensagem para abrir o chamado.' });
    return;
  }

  const now = new Date().toISOString();
  const ticket = {
    id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
    filiadoId: targetFiliado.id,
    filiadoNome: targetFiliado.nome,
    assunto,
    categoria: (['Documentação', 'Financeiro', 'Habitualidade', 'Provas', 'Outros'].includes(req.body?.categoria)
      ? req.body.categoria
      : 'Outros') as 'Documentação' | 'Financeiro' | 'Habitualidade' | 'Provas' | 'Outros',
    status: 'aberto' as const,
    mensagens: [
      {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        senderId: actor.id,
        senderName: actor.nome,
        senderRole: isStaff ? 'Recepção' : 'Filiado',
        texto,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  db.supportTickets.unshift(ticket);
  saveDb(db);
  res.status(201).json({ ticket });
});

app.post('/api/tickets/:id/reply', requireAuth, requireRoles('filiado', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const ticket = db.supportTickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Chamado não encontrado.' });
    return;
  }
  const actor = req.authUser!;
  const isStaff = hasAnyRole(actor, ['recepcao']);
  if (!isStaff && ticket.filiadoId !== actor.id) {
    res.status(403).json({ error: 'Acesso negado a este chamado.' });
    return;
  }
  const texto = cleanStr(req.body?.texto, 1000);
  if (!texto) {
    res.status(400).json({ error: 'Escreva uma mensagem.' });
    return;
  }
  const now = new Date().toISOString();
  ticket.mensagens.push({
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    senderId: actor.id,
    senderName: actor.nome,
    senderRole: isStaff ? 'Recepção' : 'Filiado',
    texto,
    createdAt: now,
  });
  if (isStaff && ['aberto', 'em-atendimento', 'resolvido'].includes(req.body?.status)) {
    ticket.status = req.body.status;
  } else if (isStaff && ticket.status === 'aberto') {
    ticket.status = 'em-atendimento';
  }
  ticket.updatedAt = now;
  saveDb(db);
  res.json({ ticket });
});

app.post('/api/documents', requireAuth, requireRoles('filiado', 'recepcao'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.authUser!;
  const isStaff = hasAnyRole(actor, ['recepcao']);
  const targetFiliado =
    isStaff && req.body?.filiadoId
      ? db.users.find((u) => u.id === req.body.filiadoId) || actor
      : actor;

  const titulo = cleanStr(req.body?.titulo, 140);
  const nomeArquivo = cleanStr(req.body?.nomeArquivo, 120) || 'documento_casamata.txt';
  const conteudoTexto = cleanStr(req.body?.conteudoTexto, 12000);
  if (!titulo) {
    res.status(400).json({ error: 'Informe o título do documento.' });
    return;
  }

  const doc = {
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    filiadoId: targetFiliado.id,
    filiadoNome: targetFiliado.nome,
    titulo,
    tipo: (['CR', 'CRAF', 'Habitualidade', 'Declaração de Filiação', 'Guia de Tráfego', 'Outro'].includes(
      req.body?.tipo
    )
      ? req.body.tipo
      : 'Outro') as 'CR' | 'CRAF' | 'Habitualidade' | 'Declaração de Filiação' | 'Guia de Tráfego' | 'Outro',
    direcao: (isStaff ? 'enviado-pelo-clube' : 'enviado-pelo-filiado') as
      | 'enviado-pelo-filiado'
      | 'enviado-pelo-clube',
    nomeArquivo,
    conteudoTexto:
      conteudoTexto ||
      `CASAMATA CLUBE DE TIRO E CAÇA\nDocumento: ${titulo}\nFiliado: ${targetFiliado.nome}\nRegistrado em: ${new Date().toLocaleString('pt-BR')}`,
    status: (isStaff ? 'disponivel' : 'pendente') as 'pendente' | 'aprovado' | 'disponivel',
    enviadoPorNome: actor.nome,
    createdAt: new Date().toISOString(),
  };

  db.documents.unshift(doc);
  saveDb(db);
  res.status(201).json({ document: doc });
});

app.patch('/api/documents/:id/status', requireAuth, requireRoles('recepcao'), (req, res) => {
  const db = loadDb();
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Documento não encontrado.' });
    return;
  }
  if (['pendente', 'aprovado', 'disponivel'].includes(req.body?.status)) {
    doc.status = req.body.status;
  }
  saveDb(db);
  res.json({ document: doc });
});

// =========================================================================
// ADMIN — GLOBAL DELETE PERMISSIONS FOR EVERY SYSTEM RECORD
// =========================================================================

app.delete('/api/comandas/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.comandas = db.comandas.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/comandas/:comandaId/items/:itemId', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  const comanda = db.comandas.find((c) => c.id === req.params.comandaId);
  if (!comanda) {
    res.status(404).json({ error: 'Comanda não encontrada.' });
    return;
  }
  comanda.items = comanda.items.filter((l) => l.id !== req.params.itemId);
  comanda.total = Number(comanda.items.reduce((acc, l) => acc + l.subtotal, 0).toFixed(2));
  saveDb(db);
  res.json({ comanda });
});

app.delete('/api/armaria/orders/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.gunsmithOrders = db.gunsmithOrders.filter((o) => o.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/armaria/schedules/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.gunsmithSchedules = db.gunsmithSchedules.filter((s) => s.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/results/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.competitionResults = db.competitionResults.filter((r) => r.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/habitualidades/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.habitualidades = db.habitualidades.filter((h) => h.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/tickets/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.supportTickets = db.supportTickets.filter((t) => t.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/documents/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.documents = db.documents.filter((d) => d.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/course-enrollments/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  const enr = db.courseEnrollments.find((e) => e.id === req.params.id);
  if (enr) {
    const course = db.courses.find((c) => c.id === enr.courseId);
    if (course && course.vagasOcupadas > 0) course.vagasOcupadas -= 1;
  }
  db.courseEnrollments = db.courseEnrollments.filter((e) => e.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/contact-messages/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.contactMessages = db.contactMessages.filter((m) => m.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

app.delete('/api/instructors/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  db.instructors = db.instructors.filter((i) => i.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// =========================================================================
// E-COMMERCE: SHIPPING QUOTE, CHECKOUT, ORDERS & MERCADO PAGO
// =========================================================================

const VALID_SHIPPING_METHODS: ShippingMethodId[] = ['retirada', 'motoboy', 'pac', 'sedex'];
const VALID_PAYMENT_METHODS: EcommercePaymentMethod[] = [
  'pix',
  'cartao_credito',
  'boleto',
  'mercado_pago_checkout',
];
const VALID_ORDER_STATUSES: EcommerceOrderStatus[] = [
  'aguardando_pagamento',
  'pago',
  'em_separacao',
  'enviado',
  'entregue',
  'cancelado',
];

function getOptionalAuthUser(req: Request): StoredUser | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const payload = verifyToken(header.slice(7).trim());
  if (!payload) return null;
  const db = loadDb();
  const user = db.users.find((u) => u.id === payload.uid && u.ativo);
  return user || null;
}

// 1. Public Shipping Quote Calculator (strictly server-calculated from real DB products & weights)
app.post('/api/ecommerce/shipping/quote', (req, res) => {
  const db = loadDb();
  const cepDigits = cleanStr(req.body?.cep, 16).replace(/\D/g, '');
  if (cepDigits.length !== 8) {
    res.status(400).json({ error: 'Informe um CEP válido com 8 dígitos.' });
    return;
  }

  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length === 0 || rawItems.length > 50) {
    res.status(400).json({ error: 'Adicione ao menos um item ao carrinho para calcular o frete.' });
    return;
  }

  const resolved: { product: (typeof db.storeProducts)[number]; quantidade: number }[] = [];
  for (const row of rawItems) {
    const productId = cleanStr(row?.productId, 64);
    const quantidade = Math.floor(Number(row?.quantidade) || 0);
    if (!productId || quantidade < 1 || quantidade > 999) {
      res.status(400).json({ error: 'Item ou quantidade inválida para cálculo de frete.' });
      return;
    }
    const product = db.storeProducts.find((p) => p.id === productId && p.visivelNaLoja !== false);
    if (!product) {
      res.status(404).json({ error: 'Um dos produtos do carrinho não está disponível na loja.' });
      return;
    }
    resolved.push({ product, quantidade });
  }

  const quote = calculateShippingQuote(cepDigits, resolved, db.paymentConfig);
  res.json(quote);
});

// 2. Public/Authenticated Checkout — Create Order & Mercado Pago Payment/Preference
app.post('/api/ecommerce/orders', async (req, res) => {
  const db = loadDb();
  const authUser = getOptionalAuthUser(req);

  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length === 0 || rawItems.length > 50) {
    res.status(400).json({ error: 'Seu carrinho está vazio.' });
    return;
  }

  const clienteNome = cleanStr(req.body?.clienteNome, 120);
  const rawCpfDigits = cleanStr(req.body?.clienteCpf, 24).replace(/\D/g, '');
  const clienteEmail = cleanStr(req.body?.clienteEmail, 120).toLowerCase();
  const rawTelDigits = cleanStr(req.body?.clienteTelefone, 32).replace(/\D/g, '');
  const numeroCr = cleanStr(req.body?.numeroCr, 48);
  const observacoes = cleanStr(req.body?.observacoes, 400);

  if (!clienteNome || rawCpfDigits.length !== 11 || !clienteEmail.includes('@') || rawTelDigits.length < 10) {
    res.status(400).json({ error: 'Preencha nome completo, CPF válido (11 dígitos), e-mail e telefone.' });
    return;
  }

  const clienteCpf = `${rawCpfDigits.slice(0, 3)}.${rawCpfDigits.slice(3, 6)}.${rawCpfDigits.slice(6, 9)}-${rawCpfDigits.slice(9)}`;
  const clienteTelefone =
    rawTelDigits.length === 11
      ? `(${rawTelDigits.slice(0, 2)}) ${rawTelDigits.slice(2, 3)} ${rawTelDigits.slice(3, 7)}-${rawTelDigits.slice(7)}`
      : `(${rawTelDigits.slice(0, 2)}) ${rawTelDigits.slice(2, 6)}-${rawTelDigits.slice(6, 10)}`;

  const freteMetodoRaw = cleanStr(req.body?.freteMetodo, 24) as ShippingMethodId;
  if (!VALID_SHIPPING_METHODS.includes(freteMetodoRaw)) {
    res.status(400).json({ error: 'Selecione uma opção de frete válida.' });
    return;
  }

  const metodoPagamentoRaw = cleanStr(req.body?.metodoPagamento, 32) as EcommercePaymentMethod;
  if (!VALID_PAYMENT_METHODS.includes(metodoPagamentoRaw)) {
    res.status(400).json({ error: 'Selecione uma forma de pagamento válida.' });
    return;
  }

  const cfg = db.paymentConfig;
  if (metodoPagamentoRaw === 'pix' && !cfg.aceitaPix) {
    res.status(400).json({ error: 'Pagamento via PIX não está habilitado no momento.' });
    return;
  }
  if (metodoPagamentoRaw === 'cartao_credito' && !cfg.aceitaCartao) {
    res.status(400).json({ error: 'Pagamento via Cartão de Crédito não está habilitado no momento.' });
    return;
  }
  if (metodoPagamentoRaw === 'boleto' && !cfg.aceitaBoleto) {
    res.status(400).json({ error: 'Pagamento via Boleto não está habilitado no momento.' });
    return;
  }

  const cepDigits = cleanStr(req.body?.cep, 16).replace(/\D/g, '') || cfg.cepOrigem.replace(/\D/g, '');
  if (freteMetodoRaw !== 'retirada' && cepDigits.length !== 8) {
    res.status(400).json({ error: 'Informe um CEP válido com 8 dígitos para entrega.' });
    return;
  }
  const logradouro = cleanStr(req.body?.logradouro, 160);
  const numeroEndereco = cleanStr(req.body?.numeroEndereco, 30);
  const complemento = cleanStr(req.body?.complemento, 80);
  const bairro = cleanStr(req.body?.bairro, 100);
  const cidade = cleanStr(req.body?.cidade, 100);
  const uf = cleanStr(req.body?.uf, 2).toUpperCase();

  if (freteMetodoRaw !== 'retirada' && (!logradouro || !numeroEndereco || !bairro || !cidade || uf.length !== 2)) {
    res.status(400).json({ error: 'Preencha o endereço completo de entrega (rua, número, bairro, cidade e UF).' });
    return;
  }

  // Merge duplicate (productId + variant) entries and validate real DB products & stock
  const mergedLines = new Map<
    string,
    { productId: string; tamanhoSelecionado?: string; corSelecionada?: string; quantidade: number }
  >();
  const totalQtyByProduct = new Map<string, number>();
  for (const row of rawItems) {
    const productId = cleanStr(row?.productId, 64);
    const quantidade = Math.floor(Number(row?.quantidade) || 0);
    const tamanhoSelecionado = cleanStr(row?.tamanhoSelecionado, 28) || undefined;
    const corSelecionada = cleanStr(row?.corSelecionada, 48) || undefined;
    if (!productId || quantidade < 1 || quantidade > 999) {
      res.status(400).json({ error: 'Quantidade inválida no carrinho.' });
      return;
    }
    const lineKey = `${productId}||${tamanhoSelecionado || ''}||${corSelecionada || ''}`;
    const existingLine = mergedLines.get(lineKey);
    if (existingLine) {
      existingLine.quantidade += quantidade;
    } else {
      mergedLines.set(lineKey, { productId, tamanhoSelecionado, corSelecionada, quantidade });
    }
    totalQtyByProduct.set(productId, (totalQtyByProduct.get(productId) || 0) + quantidade);
  }

  for (const [productId, totalQty] of totalQtyByProduct.entries()) {
    const product = db.storeProducts.find((p) => p.id === productId && p.visivelNaLoja !== false);
    if (!product) {
      res.status(404).json({ error: 'Um produto do carrinho não está mais disponível na loja.' });
      return;
    }
    const isService = product.categoria === 'Serviços de Armaria';
    if (!isService && product.estoque < totalQty) {
      res.status(400).json({
        error: `Estoque insuficiente para "${product.nome}". Disponível: ${product.estoque}.`,
      });
      return;
    }
  }

  const resolved: {
    product: (typeof db.storeProducts)[number];
    quantidade: number;
    tamanhoSelecionado?: string;
    corSelecionada?: string;
  }[] = [];
  for (const line of mergedLines.values()) {
    const product = db.storeProducts.find((p) => p.id === line.productId && p.visivelNaLoja !== false)!;
    resolved.push({
      product,
      quantidade: line.quantidade,
      tamanhoSelecionado: line.tamanhoSelecionado,
      corSelecionada: line.corSelecionada,
    });
  }

  // Re-calculate shipping quote strictly on the server
  const quote = calculateShippingQuote(cepDigits, resolved, cfg);
  const selectedShipping = quote.opcoes.find((o) => o.id === freteMetodoRaw);
  if (!selectedShipping) {
    res.status(400).json({
      error: quote.possuiItemControlado
        ? 'Produtos controlados (Armas/Munições) exigem Retirada Presencial no Clube Casamata com documentação.'
        : 'A modalidade de frete escolhida não está disponível para este CEP.',
    });
    return;
  }

  const orderItems: EcommerceOrderItem[] = resolved.map(
    ({ product, quantidade, tamanhoSelecionado, corSelecionada }) => {
      const precoUnitario = getEffectiveProductPrice(product);
      return {
        productId: product.id,
        sku: product.sku,
        nome: product.nome,
        categoria: product.categoria,
        fotoUrl: product.fotoUrl,
        ...(tamanhoSelecionado ? { tamanhoSelecionado } : {}),
        ...(corSelecionada ? { corSelecionada } : {}),
        quantidade,
        precoUnitario,
        subtotal: Number((precoUnitario * quantidade).toFixed(2)),
        pesoKg: getProductWeightKg(product),
      };
    }
  );

  const subtotal = Number(orderItems.reduce((acc, i) => acc + i.subtotal, 0).toFixed(2));
  const pixDiscountRate = metodoPagamentoRaw === 'pix' ? Math.max(0, Math.min(30, cfg.descontoPixPercentual || 0)) : 0;
  const desconto = Number(((subtotal * pixDiscountRate) / 100).toFixed(2));
  const freteValor = Number(selectedShipping.valor.toFixed(2));
  const total = Number(Math.max(0.01, subtotal - desconto + freteValor).toFixed(2));

  const maxParc = Math.max(1, Math.min(24, cfg.maxParcelas || 12));
  const parcelas =
    metodoPagamentoRaw === 'cartao_credito'
      ? Math.max(1, Math.min(maxParc, Math.floor(Number(req.body?.parcelas) || 1)))
      : 1;

  // Atomically deduct stock for physical products
  for (const { product, quantidade } of resolved) {
    if (product.categoria !== 'Serviços de Armaria') {
      product.estoque = Math.max(0, product.estoque - quantidade);
    }
  }

  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const nextSeq = (db.ecommerceOrders?.length || 0) + 1;
  const orderId = `ord-${crypto.randomUUID().slice(0, 8)}`;
  const numero = `PED-${year}-${String(nextSeq).padStart(4, '0')}`;

  let mercadoPagoPreferenceId: string | undefined;
  let mercadoPagoPaymentId: string | undefined;
  let mercadoPagoCheckoutUrl: string | undefined;
  let pixCopiaECola: string | undefined;
  let boletoLinhaDigitavel: string | undefined;
  let mercadoPagoStatus = 'pending';

  // Real Mercado Pago API integration when MERCADO_PAGO_ACCESS_TOKEN is set on the server
  if (cfg.mercadoPagoAtivo && MERCADO_PAGO_ACCESS_TOKEN) {
    try {
      const appBaseUrl = (process.env.APP_URL || '').replace(/\/$/, '');
      const mpItems = orderItems.map((it) => ({
        id: it.productId,
        title: it.nome.slice(0, 120),
        quantity: it.quantidade,
        currency_id: 'BRL',
        unit_price: Number(
          (pixDiscountRate > 0 ? it.precoUnitario * (1 - pixDiscountRate / 100) : it.precoUnitario).toFixed(2)
        ),
      }));
      if (freteValor > 0) {
        mpItems.push({
          id: 'frete',
          title: `Frete — ${selectedShipping.nome}`.slice(0, 120),
          quantity: 1,
          currency_id: 'BRL',
          unit_price: freteValor,
        });
      }

      const prefPayload: Record<string, unknown> = {
        items: mpItems,
        payer: {
          name: clienteNome,
          email: clienteEmail,
          identification: { type: 'CPF', number: rawCpfDigits },
        },
        external_reference: orderId,
        statement_descriptor: (cfg.mercadoPagoStatementDescriptor || 'CASAMATA').slice(0, 13),
        payment_methods: {
          installments: maxParc,
        },
      };
      if (appBaseUrl && appBaseUrl.startsWith('https://')) {
        prefPayload.notification_url = `${appBaseUrl}/api/webhooks/mercado-pago`;
        prefPayload.back_urls = {
          success: `${appBaseUrl}/?pedido=${numero}&status=aprovado`,
          pending: `${appBaseUrl}/?pedido=${numero}&status=pendente`,
          failure: `${appBaseUrl}/?pedido=${numero}&status=falha`,
        };
        prefPayload.auto_return = 'approved';
      }

      const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${MERCADO_PAGO_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(prefPayload),
      });
      if (mpRes.ok) {
        const mpData = (await mpRes.json()) as {
          id?: string;
          init_point?: string;
          sandbox_init_point?: string;
        };
        mercadoPagoPreferenceId = mpData.id;
        const candidateUrl =
          cfg.mercadoPagoAmbiente === 'producao' ? mpData.init_point : mpData.sandbox_init_point || mpData.init_point;
        if (candidateUrl && /^https:\/\/([a-z0-9-]+\.)?mercadopago\.com(\.br)?\//i.test(candidateUrl)) {
          mercadoPagoCheckoutUrl = candidateUrl;
        }
      }
    } catch (err) {
      console.warn('Mercado Pago preference fallback:', err instanceof Error ? err.message : '');
    }
  }

  // Always provide ready-to-use PIX BR Code / Boleto line for transparent checkout
  if (metodoPagamentoRaw === 'pix') {
    pixCopiaECola = generatePixBrCode({
      chavePix: cfg.chavePix || cfg.cnpj.replace(/\D/g, ''),
      nomeRecebedor: cfg.nomeFantasia || cfg.razaoSocial,
      cidade: cfg.cidadeOrigem || 'Betim',
      valor: total,
      txid: numero,
    });
  } else if (metodoPagamentoRaw === 'boleto') {
    boletoLinhaDigitavel = generateBoletoDigitableLine(numero, total);
  }
  if (!mercadoPagoPreferenceId) {
    mercadoPagoPreferenceId = `MP-${cfg.mercadoPagoAmbiente === 'producao' ? 'PRD' : 'SBX'}-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
  }

  const order: EcommerceOrder = {
    id: orderId,
    numero,
    userId: authUser?.id,
    clienteNome,
    clienteCpf,
    clienteEmail,
    clienteTelefone,
    numeroCr: numeroCr || undefined,
    cep: formatCep(cepDigits),
    logradouro: freteMetodoRaw === 'retirada' ? cfg.enderecoOrigem : logradouro,
    numeroEndereco: freteMetodoRaw === 'retirada' ? 'S/N' : numeroEndereco,
    complemento: complemento || undefined,
    bairro: freteMetodoRaw === 'retirada' ? 'Angola' : bairro,
    cidade: freteMetodoRaw === 'retirada' ? cfg.cidadeOrigem : cidade,
    uf: freteMetodoRaw === 'retirada' ? cfg.ufOrigem : uf,
    freteMetodo: freteMetodoRaw,
    freteNome: selectedShipping.nome,
    freteValor,
    fretePrazo: selectedShipping.prazoDiasUteis,
    items: orderItems,
    subtotal,
    desconto,
    total,
    metodoPagamento: metodoPagamentoRaw,
    parcelas,
    status: 'aguardando_pagamento',
    mercadoPagoStatus,
    mercadoPagoPreferenceId,
    mercadoPagoPaymentId,
    mercadoPagoCheckoutUrl,
    pixCopiaECola,
    boletoLinhaDigitavel,
    observacoes: observacoes || undefined,
    createdAt: now,
    updatedAt: now,
  };

  if (!Array.isArray(db.ecommerceOrders)) db.ecommerceOrders = [];
  db.ecommerceOrders.unshift(order);
  saveDb(db);
  res.status(201).json({ order });
});

// 3. Public Order Tracking (requires both Order Number AND matching CPF)
app.get('/api/ecommerce/orders/track/:numero', (req, res) => {
  const db = loadDb();
  const numero = cleanStr(req.params.numero, 32).toUpperCase();
  const cpfDigits = cleanStr(req.query?.cpf, 24).replace(/\D/g, '');
  if (!numero || cpfDigits.length !== 11) {
    res.status(400).json({ error: 'Informe o número do pedido e o CPF (11 dígitos) utilizados na compra.' });
    return;
  }
  const order = (db.ecommerceOrders || []).find(
    (o) => o.numero.toUpperCase() === numero && o.clienteCpf.replace(/\D/g, '') === cpfDigits
  );
  if (!order) {
    res.status(404).json({ error: 'Pedido não encontrado para este número e CPF.' });
    return;
  }
  res.json({ order });
});

// 4. Sandbox Payment Confirmation (only allowed when running in Sandbox or without live MP token)
app.post('/api/ecommerce/orders/:id/confirm-sandbox', (req, res) => {
  const db = loadDb();
  const authUser = getOptionalAuthUser(req);
  const isStaff = Boolean(authUser && hasAnyRole(authUser, ['administrador', 'venda', 'recepcao']));
  if (MERCADO_PAGO_ACCESS_TOKEN && db.paymentConfig.mercadoPagoAmbiente === 'producao' && !isStaff) {
    res.status(403).json({ error: 'Confirmação direta desabilitada em produção; aguarde o retorno do Mercado Pago.' });
    return;
  }
  const order = (db.ecommerceOrders || []).find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Pedido não encontrado.' });
    return;
  }
  const cpfDigits = cleanStr(req.body?.cpf, 24).replace(/\D/g, '');
  if (!isStaff && order.clienteCpf.replace(/\D/g, '') !== cpfDigits) {
    res.status(403).json({ error: 'CPF não confere com o titular do pedido.' });
    return;
  }
  if (order.status === 'cancelado') {
    res.status(400).json({ error: 'Este pedido foi cancelado.' });
    return;
  }
  const now = new Date().toISOString();
  order.status = 'pago';
  order.mercadoPagoStatus = 'approved';
  order.mercadoPagoPaymentId = order.mercadoPagoPaymentId || `MP-PAY-${Date.now().toString().slice(-8)}`;
  order.pagoEm = now;
  order.updatedAt = now;
  saveDb(db);
  res.json({ order });
});

// 5. Mercado Pago Webhook Receiver (verifies signature + queries Mercado Pago API server-side)
app.post('/api/webhooks/mercado-pago', async (req, res) => {
  try {
    const paymentId = cleanStr(req.body?.data?.id ?? req.query?.['data.id'], 40);
    if (!paymentId || !/^\d+$/.test(paymentId)) {
      res.status(200).json({ received: true });
      return;
    }

    // Verify x-signature HMAC-SHA256 when webhook secret is configured
    if (MERCADO_PAGO_WEBHOOK_SECRET) {
      const sigHeader = String(req.headers['x-signature'] || '');
      const requestId = String(req.headers['x-request-id'] || '');
      const parts = Object.fromEntries(
        sigHeader.split(',').map((kv) => {
          const [k, v] = kv.trim().split('=');
          return [k, v];
        })
      );
      if (!parts.ts || !parts.v1) {
        res.status(401).json({ error: 'Assinatura Mercado Pago ausente.' });
        return;
      }
      const manifest = `id:${paymentId};request-id:${requestId};ts:${parts.ts};`;
      const expected = crypto
        .createHmac('sha256', MERCADO_PAGO_WEBHOOK_SECRET)
        .update(manifest)
        .digest('hex');
      const expectedBuf = Buffer.from(expected, 'hex');
      const providedBuf = Buffer.from(parts.v1, 'hex');
      if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
        res.status(401).json({ error: 'Assinatura Mercado Pago inválida.' });
        return;
      }
    }

    if (!MERCADO_PAGO_ACCESS_TOKEN) {
      res.status(200).json({ received: true, verified: false });
      return;
    }

    // Always verify authoritative payment status directly from Mercado Pago API (fixed domain)
    const verifyRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${MERCADO_PAGO_ACCESS_TOKEN}` },
    });
    if (!verifyRes.ok) {
      res.status(200).json({ received: true });
      return;
    }
    const payment = (await verifyRes.json()) as {
      id?: number | string;
      status?: string;
      external_reference?: string;
    };

    if (payment.external_reference) {
      const db = loadDb();
      const order = (db.ecommerceOrders || []).find((o) => o.id === payment.external_reference);
      if (order) {
        order.mercadoPagoPaymentId = String(payment.id || paymentId);
        order.mercadoPagoStatus = String(payment.status || 'pending');
        if (payment.status === 'approved' && order.status === 'aguardando_pagamento') {
          order.status = 'pago';
          order.pagoEm = new Date().toISOString();
        } else if (
          (payment.status === 'rejected' || payment.status === 'cancelled' || payment.status === 'refunded') &&
          order.status !== 'cancelado'
        ) {
          order.status = 'cancelado';
          // Restore stock when payment is rejected/refunded
          for (const it of order.items) {
            const prod = db.storeProducts.find((p) => p.id === it.productId);
            if (prod && prod.categoria !== 'Serviços de Armaria') {
              prod.estoque += it.quantidade;
            }
          }
        }
        order.updatedAt = new Date().toISOString();
        saveDb(db);
      }
    }
    res.status(200).json({ received: true });
  } catch {
    res.status(200).json({ received: true });
  }
});

// 6. Portal Orders Management (Venda, Recepção, Admin; Filiado sees own orders)
app.get('/api/ecommerce/orders', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const user = req.authUser!;
  if (hasAnyRole(user, ['administrador', 'venda', 'recepcao'])) {
    res.json({ orders: db.ecommerceOrders || [] });
    return;
  }
  const cpfDigits = user.cpf.replace(/\D/g, '');
  const own = (db.ecommerceOrders || []).filter(
    (o) => o.userId === user.id || (cpfDigits.length === 11 && o.clienteCpf.replace(/\D/g, '') === cpfDigits)
  );
  res.json({ orders: own });
});

app.patch(
  '/api/ecommerce/orders/:id',
  requireAuth,
  requireRoles('venda', 'recepcao'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = (db.ecommerceOrders || []).find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    const prevStatus = order.status;
    if (typeof req.body?.status === 'string' && VALID_ORDER_STATUSES.includes(req.body.status as EcommerceOrderStatus)) {
      const nextStatus = req.body.status as EcommerceOrderStatus;
      order.status = nextStatus;
      if (nextStatus === 'pago' && !order.pagoEm) {
        order.pagoEm = new Date().toISOString();
        order.mercadoPagoStatus = 'approved';
      }
      // Restore stock automatically if order transitions into cancelado
      if (nextStatus === 'cancelado' && prevStatus !== 'cancelado') {
        order.mercadoPagoStatus = 'cancelled';
        for (const it of order.items) {
          const prod = db.storeProducts.find((p) => p.id === it.productId);
          if (prod && prod.categoria !== 'Serviços de Armaria') {
            prod.estoque += it.quantidade;
          }
        }
      }
    }
    if (typeof req.body?.codigoRastreio === 'string') {
      order.codigoRastreio = cleanStr(req.body.codigoRastreio, 64) || undefined;
    }
    if (typeof req.body?.observacoes === 'string') {
      order.observacoes = cleanStr(req.body.observacoes, 400) || undefined;
    }
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ order });
  }
);

app.delete('/api/ecommerce/orders/:id', requireAuth, requireRoles('administrador'), (req, res) => {
  const db = loadDb();
  const order = (db.ecommerceOrders || []).find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Pedido não encontrado.' });
    return;
  }
  db.ecommerceOrders = (db.ecommerceOrders || []).filter((o) => o.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// 7. Admin-Only Payment, CNPJ, Bank & Mercado Pago Configuration
app.get('/api/admin/payment-config', requireAuth, requireRoles('administrador'), (_req, res) => {
  const db = loadDb();
  res.json({
    paymentConfig: {
      ...db.paymentConfig,
      accessTokenConfigured: Boolean(MERCADO_PAGO_ACCESS_TOKEN),
      webhookSecretConfigured: Boolean(MERCADO_PAGO_WEBHOOK_SECRET),
    },
  });
});

app.patch('/api/admin/payment-config', requireAuth, requireRoles('administrador'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const pc = db.paymentConfig;
  const b = req.body || {};

  if (typeof b.razaoSocial === 'string' && b.razaoSocial.trim()) pc.razaoSocial = cleanStr(b.razaoSocial, 160);
  if (typeof b.nomeFantasia === 'string' && b.nomeFantasia.trim()) pc.nomeFantasia = cleanStr(b.nomeFantasia, 160);
  if (typeof b.cnpj === 'string' && b.cnpj.trim()) {
    const cnpjDigits = b.cnpj.replace(/\D/g, '');
    if (cnpjDigits.length !== 14) {
      res.status(400).json({ error: 'Informe um CNPJ válido com 14 dígitos.' });
      return;
    }
    pc.cnpj = formatCnpj(cnpjDigits);
  }
  if (typeof b.inscricaoEstadual === 'string') pc.inscricaoEstadual = cleanStr(b.inscricaoEstadual, 40);
  if (typeof b.emailFinanceiro === 'string') pc.emailFinanceiro = cleanStr(b.emailFinanceiro, 120).toLowerCase();
  if (typeof b.telefoneFinanceiro === 'string') pc.telefoneFinanceiro = cleanStr(b.telefoneFinanceiro, 32);

  if (typeof b.cepOrigem === 'string' && b.cepOrigem.trim()) {
    const cepDigits = b.cepOrigem.replace(/\D/g, '');
    if (cepDigits.length !== 8) {
      res.status(400).json({ error: 'Informe um CEP de origem válido com 8 dígitos.' });
      return;
    }
    pc.cepOrigem = formatCep(cepDigits);
  }
  if (typeof b.enderecoOrigem === 'string') pc.enderecoOrigem = cleanStr(b.enderecoOrigem, 180);
  if (typeof b.cidadeOrigem === 'string' && b.cidadeOrigem.trim()) pc.cidadeOrigem = cleanStr(b.cidadeOrigem, 80);
  if (typeof b.ufOrigem === 'string' && b.ufOrigem.trim()) pc.ufOrigem = cleanStr(b.ufOrigem, 2).toUpperCase();

  // Banking details (Admin-only)
  if (typeof b.bancoCodigo === 'string') pc.bancoCodigo = cleanStr(b.bancoCodigo, 10);
  if (typeof b.bancoNome === 'string') pc.bancoNome = cleanStr(b.bancoNome, 120);
  if (typeof b.agencia === 'string') pc.agencia = cleanStr(b.agencia, 20);
  if (typeof b.conta === 'string') pc.conta = cleanStr(b.conta, 30);
  if (typeof b.contaDigito === 'string') pc.contaDigito = cleanStr(b.contaDigito, 5);
  if (b.tipoConta === 'corrente' || b.tipoConta === 'poupanca') pc.tipoConta = b.tipoConta;
  if (typeof b.titularConta === 'string') pc.titularConta = cleanStr(b.titularConta, 160);
  if (typeof b.chavePix === 'string') pc.chavePix = cleanStr(b.chavePix, 140);
  if (['cnpj', 'email', 'telefone', 'aleatoria'].includes(b.tipoChavePix)) {
    pc.tipoChavePix = b.tipoChavePix;
  }

  // Mercado Pago public/business settings (private access token stays strictly in .env)
  if (typeof b.mercadoPagoAtivo === 'boolean') pc.mercadoPagoAtivo = b.mercadoPagoAtivo;
  if (b.mercadoPagoAmbiente === 'sandbox' || b.mercadoPagoAmbiente === 'producao') {
    pc.mercadoPagoAmbiente = b.mercadoPagoAmbiente;
  }
  if (typeof b.mercadoPagoPublicKey === 'string') {
    pc.mercadoPagoPublicKey = cleanStr(b.mercadoPagoPublicKey, 120);
  }
  if (typeof b.mercadoPagoCollectorId === 'string') {
    pc.mercadoPagoCollectorId = cleanStr(b.mercadoPagoCollectorId, 60);
  }
  if (typeof b.mercadoPagoStatementDescriptor === 'string') {
    pc.mercadoPagoStatementDescriptor = cleanStr(b.mercadoPagoStatementDescriptor, 13).toUpperCase();
  }
  if (typeof b.aceitaPix === 'boolean') pc.aceitaPix = b.aceitaPix;
  if (typeof b.aceitaCartao === 'boolean') pc.aceitaCartao = b.aceitaCartao;
  if (typeof b.aceitaBoleto === 'boolean') pc.aceitaBoleto = b.aceitaBoleto;
  if (b.descontoPixPercentual !== undefined) pc.descontoPixPercentual = cleanNumber(b.descontoPixPercentual, 0, 30);
  if (b.maxParcelas !== undefined) pc.maxParcelas = Math.round(cleanNumber(b.maxParcelas, 1, 24));
  if (b.maxParcelasSemJuros !== undefined) {
    pc.maxParcelasSemJuros = Math.min(pc.maxParcelas, Math.round(cleanNumber(b.maxParcelasSemJuros, 1, 24)));
  }

  // Shipping rules
  if (b.freteGratisAcimaDe !== undefined) pc.freteGratisAcimaDe = cleanNumber(b.freteGratisAcimaDe, 0, 100000);
  if (typeof b.retiradaLocalAtiva === 'boolean') pc.retiradaLocalAtiva = b.retiradaLocalAtiva;
  if (typeof b.prazoRetiradaLocal === 'string') pc.prazoRetiradaLocal = cleanStr(b.prazoRetiradaLocal, 140);
  if (typeof b.freteMotoboyAtivo === 'boolean') pc.freteMotoboyAtivo = b.freteMotoboyAtivo;
  if (b.valorMotoboyRegiao !== undefined) pc.valorMotoboyRegiao = cleanNumber(b.valorMotoboyRegiao, 0, 5000);
  if (b.freteBasePacMg !== undefined) pc.freteBasePacMg = cleanNumber(b.freteBasePacMg, 0, 5000);
  if (b.freteBaseSedexMg !== undefined) pc.freteBaseSedexMg = cleanNumber(b.freteBaseSedexMg, 0, 5000);
  if (b.freteBasePacSudeste !== undefined) pc.freteBasePacSudeste = cleanNumber(b.freteBasePacSudeste, 0, 5000);
  if (b.freteBaseSedexSudeste !== undefined) pc.freteBaseSedexSudeste = cleanNumber(b.freteBaseSedexSudeste, 0, 5000);
  if (b.freteBasePacOutros !== undefined) pc.freteBasePacOutros = cleanNumber(b.freteBasePacOutros, 0, 5000);
  if (b.freteBaseSedexOutros !== undefined) pc.freteBaseSedexOutros = cleanNumber(b.freteBaseSedexOutros, 0, 5000);
  if (b.freteAdicionalPorKg !== undefined) pc.freteAdicionalPorKg = cleanNumber(b.freteAdicionalPorKg, 0, 500);

  pc.updatedAt = new Date().toISOString();
  pc.updatedBy = req.authUser!.nome;
  saveDb(db);
  res.json({
    paymentConfig: {
      ...pc,
      accessTokenConfigured: Boolean(MERCADO_PAGO_ACCESS_TOKEN),
      webhookSecretConfigured: Boolean(MERCADO_PAGO_WEBHOOK_SECRET),
    },
  });
});

// =========================================================================
// ADMIN — DOWNLOAD MYSQL SCHEMA SCRIPT
// =========================================================================

app.get('/api/admin/mysql-script', requireAuth, requireRoles('administrador'), (_req, res) => {
  const sqlFile = path.resolve(process.cwd(), 'database', 'casamata_mysql.sql');
  if (!fs.existsSync(sqlFile)) {
    res.status(404).json({ error: 'Arquivo SQL não encontrado.' });
    return;
  }
  const content = fs.readFileSync(sqlFile, 'utf-8');
  res.json({ filename: 'casamata_mysql.sql', sql: content });
});

app.get('/api/admin/mysql-migration-script', requireAuth, requireRoles('administrador'), (_req, res) => {
  const sqlFile = path.resolve(
    process.cwd(),
    'database',
    'migracao_loja_subcategorias_avaliacoes_consumidor.sql'
  );
  if (!fs.existsSync(sqlFile)) {
    res.status(404).json({ error: 'Arquivo de migração SQL não encontrado.' });
    return;
  }
  const content = fs.readFileSync(sqlFile, 'utf-8');
  res.json({ filename: 'migracao_loja_subcategorias_avaliacoes_consumidor.sql', sql: content });
});

app.get('/api/admin/env-template', requireAuth, requireRoles('administrador'), (_req, res) => {
  const envFile = path.resolve(process.cwd(), '.env.example');
  if (!fs.existsSync(envFile)) {
    res.status(404).json({ error: 'Arquivo modelo .env não encontrado.' });
    return;
  }
  const content = fs.readFileSync(envFile, 'utf-8');
  res.json({ filename: '.env.example', content });
});

app.get('/api/admin/db-status', requireAuth, requireRoles('administrador'), (_req, res) => {
  res.json({ mysql: getMySQLStatus() });
});

app.get('/api/health', (_req, res) => {
  const status = getMySQLStatus();
  res.json({
    status: 'ok',
    databaseMode: isMySQLActive() ? 'mysql' : 'local-persistent',
    mysqlConfigured: status.configured,
    mysqlConnected: status.connected,
    lastSyncAt: status.lastSyncAt,
  });
});

// Ensure unknown /api/* routes always return JSON (never HTML index.html)
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Rota de API não encontrada.' });
});

// =========================================================================
// VITE DEV MIDDLEWARE OR PRODUCTION STATIC SERVING
// =========================================================================

async function startServer() {
  await initDatabase();

  const distPath = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const isDevCommand =
    process.env.npm_lifecycle_event === 'dev' || process.env.NODE_ENV === 'development';
  const isProd =
    fs.existsSync(distIndex) &&
    (process.env.NODE_ENV === 'production' ||
      process.argv.includes('--prod') ||
      !isDevCommand);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Casamata server listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
