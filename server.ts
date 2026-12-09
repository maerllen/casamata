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
import { isMySQLActive } from './server/mysql';
import type {
  CalendarCategory,
  ComandaClientType,
  GunsmithOrderStatus,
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

app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-friendly, no X-Frame-Options blocking AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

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
  const s = cleanStr(val, 500);
  if (!s) return fallback;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return s;
  } catch {
    // ignore invalid URL
  }
  return fallback;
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
  res.json({
    needsAdminClaim,
    settings: db.settings,
    instructors: db.instructors,
    courses: db.courses,
    calendarEvents: db.calendarEvents,
    storeProducts: db.storeProducts,
    mediaItems: db.mediaItems,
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

  const canSeeUsers = hasAnyRole(user, ['recepcao', 'marketing', 'instrutor', 'armeiro']);
  const canSeeAllComandas = hasAnyRole(user, ['recepcao']);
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
        if (c.filiadoId === user.id) add(c);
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

  res.json({
    user: toPublicUser(user),
    settings: db.settings,
    users: canSeeUsers ? db.users.map(toPublicUser) : [toPublicUser(user)],
    comandas,
    consumptionItems: hasAnyRole(user, ['instrutor', 'armeiro', 'recepcao']) ? db.consumptionItems : [],
    storeProducts: hasAnyRole(user, ['venda', 'armeiro']) ? db.storeProducts : [],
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
  });
});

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

app.patch('/api/users/:id', requireAuth, requireRoles('administrador'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  if (typeof req.body?.nome === 'string' && req.body.nome.trim()) target.nome = cleanStr(req.body.nome, 120);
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
  if (typeof req.body?.ativo === 'boolean') {
    if (target.id === req.authUser!.id && !req.body.ativo) {
      res.status(400).json({ error: 'Você não pode desativar sua própria conta de administrador.' });
      return;
    }
    target.ativo = req.body.ativo;
  }
  if (Array.isArray(req.body?.roles)) {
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
  };
  db.courses.unshift(course);
  saveDb(db);
  res.status(201).json({ course });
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
  const item = {
    id: `med-${crypto.randomUUID().slice(0, 8)}`,
    titulo,
    tipo: (req.body?.tipo === 'video' ? 'video' : 'foto') as 'foto' | 'video',
    categoria: (['evento', 'armaria', 'estande', 'competicao'].includes(req.body?.categoria)
      ? req.body.categoria
      : 'evento') as 'evento' | 'armaria' | 'estande' | 'competicao',
    url: cleanUrl(req.body?.url, '/src/assets/images/hero_estande_tiro_1796825525225.jpg'),
    thumbnailUrl: cleanUrl(req.body?.thumbnailUrl, '/src/assets/images/hero_estande_tiro_1796825525225.jpg'),
    data: cleanStr(req.body?.data, 20) || new Date().toISOString().slice(0, 10),
    descricao: cleanStr(req.body?.descricao, 400),
  };
  db.mediaItems.unshift(item);
  saveDb(db);
  res.status(201).json({ mediaItem: item });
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
  };
  db.calendarEvents.push(evt);
  db.calendarEvents.sort((a, b) => a.data.localeCompare(b.data));
  saveDb(db);
  res.status(201).json({ event: evt });
});

app.delete('/api/calendar/:id', requireAuth, requireRoles('marketing', 'recepcao'), (req, res) => {
  const db = loadDb();
  db.calendarEvents = db.calendarEvents.filter((e) => e.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// =========================================================================
// VIRTUAL STORE (VENDA & ARMEIRO)
// =========================================================================

app.post('/api/store', requireAuth, requireRoles('venda', 'armeiro'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const actor = req.authUser!;
  const isAdmin = actor.roles.includes('administrador');
  const isVenda = actor.roles.includes('venda');
  const isArmeiro = actor.roles.includes('armeiro');

  let categoria: StoreCategory = VALID_STORE_CATS.includes(req.body?.categoria)
    ? (req.body.categoria as StoreCategory)
    : 'Equipamentos';

  // Pure armeiro (without venda/admin) creates Serviços de Armaria
  if (!isAdmin && !isVenda && isArmeiro) {
    categoria = 'Serviços de Armaria';
  }

  const nome = cleanStr(req.body?.nome, 140);
  const preco = cleanNumber(req.body?.preco, 0);
  if (!nome || preco <= 0) {
    res.status(400).json({ error: 'Informe nome do produto/serviço e preço válido.' });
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

  const product = {
    id: `prd-${crypto.randomUUID().slice(0, 8)}`,
    nome,
    categoria,
    descricao: cleanStr(req.body?.descricao, 600),
    preco,
    precoPromocional,
    fotoUrl: cleanUrl(
      req.body?.fotoUrl,
      categoria === 'Serviços de Armaria'
        ? '/src/assets/images/armaria_bancada_servico_1796825526444.jpg'
        : '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg'
    ),
    formasPagamento: formasPagamento.length > 0 ? formasPagamento : ['PIX', 'Cartão'],
    estoque: cleanNumber(req.body?.estoque, 0, 100000),
    destaque: Boolean(req.body?.destaque),
    calibreOuEspecificacao: cleanStr(req.body?.calibreOuEspecificacao, 80),
    criadoPorRole: (isAdmin ? 'administrador' : isVenda ? 'venda' : 'armeiro') as
      | 'venda'
      | 'armeiro'
      | 'administrador',
    createdAt: new Date().toISOString(),
  };

  db.storeProducts.unshift(product);
  saveDb(db);
  res.status(201).json({ product });
});

app.patch('/api/store/:id', requireAuth, requireRoles('venda', 'armeiro'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const product = db.storeProducts.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Item não encontrado.' });
    return;
  }
  const actor = req.authUser!;
  if (
    !actor.roles.includes('administrador') &&
    !actor.roles.includes('venda') &&
    product.categoria !== 'Serviços de Armaria'
  ) {
    res.status(403).json({ error: 'Armeiro só pode editar serviços de armaria.' });
    return;
  }

  if (typeof req.body?.nome === 'string' && req.body.nome.trim()) product.nome = cleanStr(req.body.nome, 140);
  if (typeof req.body?.descricao === 'string') product.descricao = cleanStr(req.body.descricao, 600);
  if (req.body?.preco !== undefined) product.preco = cleanNumber(req.body.preco, 0);
  if (req.body?.precoPromocional !== undefined) {
    product.precoPromocional =
      req.body.precoPromocional === '' || Number(req.body.precoPromocional) <= 0
        ? undefined
        : cleanNumber(req.body.precoPromocional, 0);
  }
  if (req.body?.estoque !== undefined) product.estoque = cleanNumber(req.body.estoque, 0, 100000);
  if (Array.isArray(req.body?.formasPagamento)) {
    product.formasPagamento = req.body.formasPagamento.map((f: unknown) => cleanStr(f, 40)).filter(Boolean);
  }
  if (typeof req.body?.fotoUrl === 'string' && req.body.fotoUrl.trim()) {
    product.fotoUrl = cleanUrl(req.body.fotoUrl, product.fotoUrl);
  }
  saveDb(db);
  res.json({ product });
});

app.delete('/api/store/:id', requireAuth, requireRoles('venda', 'armeiro'), (req: AuthedRequest, res) => {
  const db = loadDb();
  const product = db.storeProducts.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Item não encontrado.' });
    return;
  }
  const actor = req.authUser!;
  if (
    !actor.roles.includes('administrador') &&
    !actor.roles.includes('venda') &&
    product.categoria !== 'Serviços de Armaria'
  ) {
    res.status(403).json({ error: 'Armeiro só pode remover serviços de armaria.' });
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
// ITENS DE CONSUMO (ADMIN, INSTRUTOR, ARMEIRO, RECEPÇÃO)
// =========================================================================

app.post(
  '/api/consumption-items',
  requireAuth,
  requireRoles('instrutor', 'armeiro', 'recepcao'),
  (req: AuthedRequest, res) => {
    const db = loadDb();
    const nome = cleanStr(req.body?.nome, 140);
    if (!nome) {
      res.status(400).json({ error: 'Informe o nome do produto de consumo.' });
      return;
    }
    const item = {
      id: `cit-${crypto.randomUUID().slice(0, 8)}`,
      nome,
      valorSocio: cleanNumber(req.body?.valorSocio, 0),
      valorVisitante: cleanNumber(req.body?.valorVisitante, 0),
      valorConvidado: cleanNumber(req.body?.valorConvidado, 0),
      estoque: cleanNumber(req.body?.estoque, 0, 1_000_000),
      consumivel: Boolean(req.body?.consumivel),
      categoria: cleanStr(req.body?.categoria, 60) || 'Geral',
      createdBy: req.authUser!.nome,
    };
    db.consumptionItems.unshift(item);
    saveDb(db);
    res.status(201).json({ item });
  }
);

app.patch(
  '/api/consumption-items/:id',
  requireAuth,
  requireRoles('instrutor', 'armeiro', 'recepcao'),
  (req, res) => {
    const db = loadDb();
    const item = db.consumptionItems.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item de consumo não encontrado.' });
      return;
    }
    if (typeof req.body?.nome === 'string' && req.body.nome.trim()) item.nome = cleanStr(req.body.nome, 140);
    if (req.body?.valorSocio !== undefined) item.valorSocio = cleanNumber(req.body.valorSocio, 0);
    if (req.body?.valorVisitante !== undefined) item.valorVisitante = cleanNumber(req.body.valorVisitante, 0);
    if (req.body?.valorConvidado !== undefined) item.valorConvidado = cleanNumber(req.body.valorConvidado, 0);
    if (req.body?.estoque !== undefined) item.estoque = cleanNumber(req.body.estoque, 0, 1_000_000);
    if (typeof req.body?.consumivel === 'boolean') item.consumivel = req.body.consumivel;
    saveDb(db);
    res.json({ item });
  }
);

app.delete(
  '/api/consumption-items/:id',
  requireAuth,
  requireRoles('instrutor', 'armeiro', 'recepcao'),
  (req, res) => {
    const db = loadDb();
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
  requireRoles('instrutor', 'recepcao'),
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
    if (
      comanda.assignedInstructorId &&
      comanda.assignedInstructorId !== actor.id &&
      !hasAnyRole(actor, ['recepcao'])
    ) {
      res.status(403).json({ error: 'Comanda atribuída a outro instrutor.' });
      return;
    }

    const item = db.consumptionItems.find((i) => i.id === req.body?.consumptionItemId);
    if (!item) {
      res.status(404).json({ error: 'Produto de consumo não encontrado.' });
      return;
    }
    const quantidade = Math.floor(cleanNumber(req.body?.quantidade, 1, 5000));
    if (item.consumivel && item.estoque < quantidade) {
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
    if (item.consumivel) {
      item.estoque -= quantidade;
    }

    // Auto-assign instructor if unclaimed and actor is instructor
    if (!comanda.assignedInstructorId && actor.roles.includes('instrutor')) {
      comanda.assignedInstructorId = actor.id;
      comanda.assignedInstructorName = actor.nome;
      comanda.assignedAt = new Date().toISOString();
      comanda.status = 'em-atendimento';
    }

    comanda.items.push({
      id: `cli-${crypto.randomUUID().slice(0, 8)}`,
      consumptionItemId: item.id,
      nomeProduto: item.nome,
      quantidade,
      valorUnitario,
      subtotal,
      consumivel: item.consumivel,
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

app.get('/api/admin/env-template', requireAuth, requireRoles('administrador'), (_req, res) => {
  const envFile = path.resolve(process.cwd(), '.env.example');
  if (!fs.existsSync(envFile)) {
    res.status(404).json({ error: 'Arquivo modelo .env não encontrado.' });
    return;
  }
  const content = fs.readFileSync(envFile, 'utf-8');
  res.json({ filename: '.env.example', content });
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    databaseMode: isMySQLActive() ? 'mysql' : 'local-persistent',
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
