import mysql, { type Pool, type PoolConnection } from 'mysql2/promise';
import type { CasamataDatabase } from './db';

let pool: Pool | null = null;
let mysqlConnected = false;
let lastSyncAt: string | null = null;
let lastSyncError: string | null = null;

export interface MySQLStatus {
  configured: boolean;
  connected: boolean;
  host: string;
  database: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
}

const ALLOWED_DELETE_TABLES = new Set([
  'ecommerce_pedido_itens',
  'ecommerce_pedidos',
  'comanda_itens',
  'comandas',
  'estoque_entradas',
  'itens_consumo',
  'armaria_movimentacoes',
  'armaria_ordens',
  'armaria_agendamentos',
  'curso_inscricoes',
  'cursos',
  'chamado_mensagens',
  'chamados',
  'resultados_provas',
  'habitualidades',
  'documentos',
  'calendario_eventos',
  'midias',
  'instrutores',
  'loja_produto_avaliacoes',
  'loja_produtos',
  'fale_conosco',
  'newsletter',
  'usuarios',
]);

export function isMySQLConfigured(): boolean {
  return Boolean(
    process.env.MYSQL_HOST &&
      process.env.MYSQL_DATABASE &&
      process.env.MYSQL_USER &&
      process.env.MYSQL_PASSWORD
  );
}

export function isMySQLActive(): boolean {
  return mysqlConnected && pool !== null;
}

export function getMySQLStatus(): MySQLStatus {
  return {
    configured: isMySQLConfigured(),
    connected: isMySQLActive(),
    host: process.env.MYSQL_HOST || '',
    database: process.env.MYSQL_DATABASE || '',
    lastSyncAt,
    lastSyncError,
  };
}

export async function initMySQLConnection(): Promise<boolean> {
  if (!isMySQLConfigured()) {
    lastSyncError = null;
    return false;
  }

  try {
    if (pool) {
      await pool.end().catch(() => {});
      pool = null;
    }

    pool = mysql.createPool({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT) || 3306,
      database: process.env.MYSQL_DATABASE,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      connectTimeout: 10000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
    });

    await pool.query('SELECT 1');

    // Ensure authoritative full-state snapshot table exists automatically
    await pool.query(`
      CREATE TABLE IF NOT EXISTS casamata_app_state (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        payload LONGTEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    mysqlConnected = true;
    lastSyncError = null;
    console.log(`MySQL conectado com sucesso (${process.env.MYSQL_DATABASE}).`);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido ao conectar no MySQL.';
    lastSyncError = msg;
    console.warn('MySQL não acessível neste ambiente:', msg);
    mysqlConnected = false;
    if (pool) {
      await pool.end().catch(() => {});
      pool = null;
    }
    return false;
  }
}

export async function loadStateFromMySQL(): Promise<CasamataDatabase | null> {
  if (!pool || !mysqlConnected) return null;
  try {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT payload FROM casamata_app_state WHERE id = ? LIMIT 1',
      [1]
    );
    if (rows.length > 0 && typeof rows[0].payload === 'string') {
      return JSON.parse(rows[0].payload) as CasamataDatabase;
    }
    return null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    lastSyncError = msg;
    console.error('Erro ao ler estado do MySQL:', msg);
    return null;
  }
}

function toMysqlDate(val?: string | null): string | null {
  if (!val) return null;
  const s = val.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

function toMysqlDateTime(val?: string | null): string | null {
  if (!val) return null;
  const s = val.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return s.length === 16 ? `${s}:00` : s;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function toMysqlTime(val?: string | null, fallback = '09:00:00'): string {
  if (!val) return fallback;
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(val.trim());
  if (!m) return fallback;
  return `${m[1]}:${m[2]}:${m[3] || '00'}`;
}

async function deleteMissingRows(
  conn: PoolConnection,
  tableName: string,
  keepIds: string[]
): Promise<void> {
  if (!ALLOWED_DELETE_TABLES.has(tableName)) {
    throw new Error(`Tabela não autorizada para sincronização: ${tableName}`);
  }
  if (keepIds.length === 0) {
    await conn.execute(`DELETE FROM \`${tableName}\``);
    return;
  }
  const placeholders = keepIds.map(() => '?').join(', ');
  await conn.execute(`DELETE FROM \`${tableName}\` WHERE id NOT IN (${placeholders})`, keepIds);
}

async function runTableSyncStep(label: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    // Missing optional table (ER_NO_SUCH_TABLE = 1146) is skipped silently; other errors are logged
    const code = (err as { errno?: number; code?: string })?.errno;
    if (code !== 1146) {
      console.warn(`[MySQL sync:${label}]`, err instanceof Error ? err.message : err);
    }
  }
}

let writeQueue: Promise<void> = Promise.resolve();

export function enqueueSaveToMySQL(db: CasamataDatabase): Promise<void> {
  if (!pool || !mysqlConnected) return Promise.resolve();
  const serialized = JSON.stringify(db);
  const snapshot = JSON.parse(serialized) as CasamataDatabase;

  writeQueue = writeQueue
    .then(async () => {
      if (!pool || !mysqlConnected) return;
      await pool.execute(
        'INSERT INTO casamata_app_state (id, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)',
        [1, serialized]
      );
      await syncAllNormalizedTables(pool, snapshot);
      lastSyncAt = new Date().toISOString();
      lastSyncError = null;
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      lastSyncError = msg;
      console.error('Falha ao sincronizar com MySQL:', msg);
    });

  return writeQueue;
}

export async function flushMySQLWrites(): Promise<void> {
  await writeQueue;
}

/**
 * Mirrors ALL entities (creates, updates AND deletes) into the normalized relational tables
 * defined in database/casamata_mysql.sql using strictly parameterized prepared statements.
 */
async function syncAllNormalizedTables(activePool: Pool, db: CasamataDatabase): Promise<void> {
  const conn = await activePool.getConnection();
  try {
    const userIds = new Set(db.users.map((u) => u.id));
    const courseIds = new Set(db.courses.map((c) => c.id));
    const itemIds = new Set(db.consumptionItems.map((i) => i.id));
    const storeIds = new Set(db.storeProducts.map((p) => p.id));

    // 1. Site settings & CMS
    await runTableSyncStep('configuracoes_site', async () => {
      const s = db.settings;
      await conn.execute(
        `INSERT INTO configuracoes_site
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
          lobo_interativo_ativo = VALUES(lobo_interativo_ativo)`,
        [
          1,
          s.activeTheme,
          s.announcementText || '',
          s.clubPhone || '',
          s.clubWhatsapp || '',
          s.clubEmail || '',
          s.clubAddress || '',
          s.clubHours || '',
          s.footerDescription || null,
          s.heroEyebrow || null,
          s.heroTitle || null,
          s.heroSubtitle || null,
          JSON.stringify(s.heroStats || []),
          JSON.stringify({
            pillarsTitle: s.pillarsTitle,
            pillarsSubtitle: s.pillarsSubtitle,
            pillarInfraImageUrl: s.pillarInfraImageUrl,
            pillarInfraEyebrow: s.pillarInfraEyebrow,
            pillarInfraTitle: s.pillarInfraTitle,
            pillarInfraDesc: s.pillarInfraDesc,
            pillarArmariaImageUrl: s.pillarArmariaImageUrl,
            pillarArmariaEyebrow: s.pillarArmariaEyebrow,
            pillarArmariaTitle: s.pillarArmariaTitle,
            pillarArmariaDesc: s.pillarArmariaDesc,
            pillarInstructorsTitle: s.pillarInstructorsTitle,
            pillarInstructorsDesc: s.pillarInstructorsDesc,
          }),
          s.instructorsEyebrow || null,
          s.instructorsTitle || null,
          s.instructorsSubtitle || null,
          s.infrastructureEyebrow || null,
          s.infrastructureTitle || null,
          s.infrastructureSubtitle || null,
          JSON.stringify(s.infrastructureSpaces || []),
          s.contactEyebrow || null,
          s.contactTitle || null,
          s.contactSubtitle || null,
          s.mapAddressLabel || null,
          s.wolfInteractiveEnabled ? 1 : 0,
        ]
      );
    });

    // 2. Perfis (seed lookup)
    await runTableSyncStep('perfis', async () => {
      const roles = [
        ['administrador', 'Acesso irrestrito a todos os módulos do sistema e site'],
        ['filiado', 'Área do filiado, histórico de consumo, convidados e comanda'],
        ['consumidor', 'Conta exclusiva da Loja Virtual para compras, acompanhamento de pedidos e avaliações'],
        ['venda', 'Gestão da loja virtual e vendas'],
        ['marketing', 'Calendário, mídias, cursos e temas do site'],
        ['recepcao', 'Cadastro de filiados, visitantes, convidados e comandas'],
        ['armeiro', 'Armaria, peças, serviços, ordens de serviço e comandas'],
        ['instrutor', 'Corpo técnico, materiais/serviços do estande e comandas'],
      ];
      for (const [codigo, descricao] of roles) {
        await conn.execute(
          'INSERT IGNORE INTO perfis (codigo, descricao) VALUES (?, ?)',
          [codigo, descricao]
        );
      }
    });

    // 3. Users & Roles (upsert)
    await runTableSyncStep('usuarios', async () => {
      for (const u of db.users) {
        await conn.execute(
          `INSERT INTO usuarios
            (id, nome, email, cpf, telefone, numero_filiacao, cr_numero, cr_validade, senha_hash, ativo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nome = VALUES(nome),
            email = VALUES(email),
            cpf = VALUES(cpf),
            telefone = VALUES(telefone),
            numero_filiacao = VALUES(numero_filiacao),
            cr_numero = VALUES(cr_numero),
            cr_validade = VALUES(cr_validade),
            senha_hash = VALUES(senha_hash),
            ativo = VALUES(ativo)`,
          [
            u.id,
            u.nome,
            u.email,
            u.cpf,
            u.telefone || null,
            u.numeroFiliacao || null,
            u.crNumero || null,
            toMysqlDate(u.crValidade),
            u.passwordHash || '',
            u.ativo ? 1 : 0,
          ]
        );

        await conn.execute('DELETE FROM usuario_perfis WHERE usuario_id = ?', [u.id]);
        for (const role of u.roles) {
          await conn.execute(
            'INSERT IGNORE INTO usuario_perfis (usuario_id, perfil_codigo) VALUES (?, ?)',
            [u.id, role]
          );
        }
      }
    });

    // 4. Instructors
    await runTableSyncStep('instrutores', async () => {
      for (const i of db.instructors) {
        await conn.execute(
          `INSERT INTO instrutores
            (id, nome, especialidade, registro, descricao, curriculo_json, foto_url, ativo, arquivado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nome = VALUES(nome),
            especialidade = VALUES(especialidade),
            registro = VALUES(registro),
            descricao = VALUES(descricao),
            curriculo_json = VALUES(curriculo_json),
            foto_url = VALUES(foto_url),
            ativo = VALUES(ativo),
            arquivado = VALUES(arquivado)`,
          [
            i.id,
            i.nome,
            i.especialidade,
            i.registro || null,
            i.descricao || '',
            JSON.stringify(i.curriculo || []),
            i.fotoUrl || null,
            i.archived ? 0 : 1,
            i.archived ? 1 : 0,
          ]
        );
      }
      await deleteMissingRows(conn, 'instrutores', db.instructors.map((i) => i.id));
    });

    // 5. Courses & Course Enrollments
    await runTableSyncStep('cursos', async () => {
      for (const c of db.courses) {
        await conn.execute(
          `INSERT INTO cursos
            (id, titulo, categoria, data_curso, horario, carga_horaria, instrutor_nome,
             valor_socio, valor_nao_socio, vagas_totais, vagas_ocupadas, descricao, imagem_url, status, arquivado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            titulo = VALUES(titulo),
            categoria = VALUES(categoria),
            data_curso = VALUES(data_curso),
            horario = VALUES(horario),
            carga_horaria = VALUES(carga_horaria),
            instrutor_nome = VALUES(instrutor_nome),
            valor_socio = VALUES(valor_socio),
            valor_nao_socio = VALUES(valor_nao_socio),
            vagas_totais = VALUES(vagas_totais),
            vagas_ocupadas = VALUES(vagas_ocupadas),
            descricao = VALUES(descricao),
            imagem_url = VALUES(imagem_url),
            status = VALUES(status),
            arquivado = VALUES(arquivado)`,
          [
            c.id,
            c.titulo,
            c.categoria,
            toMysqlDate(c.data) || '2026-12-31',
            c.horario,
            c.cargaHoraria,
            c.instrutorNome,
            c.valorSocio,
            c.valorNaoSocio,
            c.vagasTotais,
            c.vagasOcupadas,
            c.descricao || '',
            c.imagemUrl || null,
            c.status,
            c.archived ? 1 : 0,
          ]
        );
      }

      const validEnrollments = db.courseEnrollments.filter((e) => courseIds.has(e.courseId));
      for (const e of validEnrollments) {
        await conn.execute(
          `INSERT INTO curso_inscricoes
            (id, curso_id, nome, cpf, email, telefone, eh_socio, numero_filiacao)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nome = VALUES(nome),
            cpf = VALUES(cpf),
            email = VALUES(email),
            telefone = VALUES(telefone),
            eh_socio = VALUES(eh_socio),
            numero_filiacao = VALUES(numero_filiacao)`,
          [
            e.id,
            e.courseId,
            e.nome,
            e.cpf,
            e.email,
            e.telefone,
            e.ehSocio ? 1 : 0,
            e.numeroFiliacao || null,
          ]
        );
      }
      await deleteMissingRows(conn, 'curso_inscricoes', validEnrollments.map((e) => e.id));
      await deleteMissingRows(conn, 'cursos', db.courses.map((c) => c.id));
    });

    // 6. Calendar Events
    await runTableSyncStep('calendario_eventos', async () => {
      for (const ev of db.calendarEvents) {
        await conn.execute(
          `INSERT INTO calendario_eventos
            (id, titulo, categoria, data_evento, horario_inicio, horario_fim, local_evento, descricao, arquivado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            titulo = VALUES(titulo),
            categoria = VALUES(categoria),
            data_evento = VALUES(data_evento),
            horario_inicio = VALUES(horario_inicio),
            horario_fim = VALUES(horario_fim),
            local_evento = VALUES(local_evento),
            descricao = VALUES(descricao),
            arquivado = VALUES(arquivado)`,
          [
            ev.id,
            ev.titulo,
            ev.categoria,
            toMysqlDate(ev.data) || '2026-12-31',
            toMysqlTime(ev.horarioInicio, '09:00:00'),
            toMysqlTime(ev.horarioFim, '18:00:00'),
            ev.local || 'Casamata Betim',
            ev.descricao || null,
            ev.archived ? 1 : 0,
          ]
        );
      }
      await deleteMissingRows(conn, 'calendario_eventos', db.calendarEvents.map((e) => e.id));
    });

    // 7. Store Products & Reviews
    await runTableSyncStep('loja_produtos', async () => {
      for (const p of db.storeProducts) {
        await conn.execute(
          `INSERT INTO loja_produtos
            (id, nome, categoria, subcategoria, descricao, preco, preco_promocional, foto_url,
             galeria_midia_json, caracteristicas_json, tamanhos_json, cores_json, garantia, formas_pagamento_json,
             estoque, destaque, calibre_ou_especificacao, sku, peso_kg, altura_cm, largura_cm, comprimento_cm,
             produto_controlado, visivel_na_loja, criado_por_perfil)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nome = VALUES(nome),
            categoria = VALUES(categoria),
            subcategoria = VALUES(subcategoria),
            descricao = VALUES(descricao),
            preco = VALUES(preco),
            preco_promocional = VALUES(preco_promocional),
            foto_url = VALUES(foto_url),
            galeria_midia_json = VALUES(galeria_midia_json),
            caracteristicas_json = VALUES(caracteristicas_json),
            tamanhos_json = VALUES(tamanhos_json),
            cores_json = VALUES(cores_json),
            garantia = VALUES(garantia),
            formas_pagamento_json = VALUES(formas_pagamento_json),
            estoque = VALUES(estoque),
            destaque = VALUES(destaque),
            calibre_ou_especificacao = VALUES(calibre_ou_especificacao),
            sku = VALUES(sku),
            peso_kg = VALUES(peso_kg),
            altura_cm = VALUES(altura_cm),
            largura_cm = VALUES(largura_cm),
            comprimento_cm = VALUES(comprimento_cm),
            produto_controlado = VALUES(produto_controlado),
            visivel_na_loja = VALUES(visivel_na_loja)`,
          [
            p.id,
            p.nome,
            p.categoria,
            p.subcategoria || null,
            p.descricao || '',
            p.preco,
            p.precoPromocional ?? null,
            p.fotoUrl || null,
            JSON.stringify(p.galeriaMidia || []),
            JSON.stringify(p.caracteristicas || []),
            JSON.stringify(p.tamanhos || []),
            JSON.stringify(p.cores || []),
            p.garantia || null,
            JSON.stringify(p.formasPagamento || []),
            p.estoque,
            p.destaque ? 1 : 0,
            p.calibreOuEspecificacao || null,
            p.sku || null,
            p.pesoKg ?? 0.5,
            p.alturaCm ?? 12,
            p.larguraCm ?? 18,
            p.comprimentoCm ?? 24,
            p.produtoControlado ? 1 : 0,
            p.visivelNaLoja === false ? 0 : 1,
            p.criadoPorRole || 'venda',
          ]
        );
      }
    });

    await runTableSyncStep('loja_produto_avaliacoes', async () => {
      const keepReviewIds: string[] = [];
      for (const p of db.storeProducts) {
        for (const rev of p.avaliacoes || []) {
          keepReviewIds.push(rev.id);
          await conn.execute(
            `INSERT INTO loja_produto_avaliacoes
              (id, produto_id, usuario_id, autor_nome, nota, titulo, comentario, compra_verificada, criado_em)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              autor_nome = VALUES(autor_nome),
              nota = VALUES(nota),
              titulo = VALUES(titulo),
              comentario = VALUES(comentario),
              compra_verificada = VALUES(compra_verificada)`,
            [
              rev.id,
              p.id,
              rev.userId && userIds.has(rev.userId) ? rev.userId : null,
              rev.autorNome,
              Math.max(1, Math.min(5, Math.round(rev.nota || 5))),
              rev.titulo || null,
              rev.comentario || '',
              rev.compraVerificada ? 1 : 0,
              toMysqlDateTime(rev.createdAt) || new Date().toISOString().replace('T', ' ').slice(0, 19),
            ]
          );
        }
      }
      await deleteMissingRows(conn, 'loja_produto_avaliacoes', keepReviewIds);
    });

    // 8. Media Items
    await runTableSyncStep('midias', async () => {
      for (const m of db.mediaItems) {
        await conn.execute(
          `INSERT INTO midias
            (id, titulo, tipo, categoria, url, thumbnail_url, data_publicacao, descricao, arquivado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            titulo = VALUES(titulo),
            tipo = VALUES(tipo),
            categoria = VALUES(categoria),
            url = VALUES(url),
            thumbnail_url = VALUES(thumbnail_url),
            data_publicacao = VALUES(data_publicacao),
            descricao = VALUES(descricao),
            arquivado = VALUES(arquivado)`,
          [
            m.id,
            m.titulo,
            m.tipo,
            m.categoria,
            m.url,
            m.thumbnailUrl || null,
            toMysqlDate(m.data) || '2026-12-01',
            m.descricao || null,
            m.archived ? 1 : 0,
          ]
        );
      }
      await deleteMissingRows(conn, 'midias', db.mediaItems.map((m) => m.id));
    });

    // 9. Gunsmith Schedules & Orders
    await runTableSyncStep('armaria_agendamentos', async () => {
      for (const gs of db.gunsmithSchedules) {
        await conn.execute(
          `INSERT INTO armaria_agendamentos
            (id, nome_cliente, cpf, telefone, email, modelo_arma, calibre, tipo_solicitacao,
             servico_desejado, data_preferencial, observacoes, status, valor_estimado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nome_cliente = VALUES(nome_cliente),
            telefone = VALUES(telefone),
            modelo_arma = VALUES(modelo_arma),
            calibre = VALUES(calibre),
            servico_desejado = VALUES(servico_desejado),
            data_preferencial = VALUES(data_preferencial),
            observacoes = VALUES(observacoes),
            status = VALUES(status),
            valor_estimado = VALUES(valor_estimado)`,
          [
            gs.id,
            gs.nomeCliente,
            gs.cpf,
            gs.telefone,
            gs.email || null,
            gs.modeloArma,
            gs.calibre || null,
            gs.tipoSolicitacao,
            gs.servicoDesejado,
            toMysqlDate(gs.dataPreferencial),
            gs.observacoes || null,
            gs.status,
            gs.valorEstimado ?? null,
          ]
        );
      }
      await deleteMissingRows(conn, 'armaria_agendamentos', db.gunsmithSchedules.map((s) => s.id));
    });

    await runTableSyncStep('armaria_ordens', async () => {
      for (const ord of db.gunsmithOrders) {
        await conn.execute(
          `INSERT INTO armaria_ordens
            (id, data_entrada, hora_entrada, cpf, nome_proprietario, acessorios_inseridos, carregadores,
             craf, sigma, sinarm, guia, porte, servicos, valor_servico, descricao_servico, foto_url, data_entrega, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            data_entrada = VALUES(data_entrada),
            hora_entrada = VALUES(hora_entrada),
            cpf = VALUES(cpf),
            nome_proprietario = VALUES(nome_proprietario),
            acessorios_inseridos = VALUES(acessorios_inseridos),
            carregadores = VALUES(carregadores),
            craf = VALUES(craf),
            sigma = VALUES(sigma),
            sinarm = VALUES(sinarm),
            guia = VALUES(guia),
            porte = VALUES(porte),
            servicos = VALUES(servicos),
            valor_servico = VALUES(valor_servico),
            descricao_servico = VALUES(descricao_servico),
            foto_url = VALUES(foto_url),
            data_entrega = VALUES(data_entrega),
            status = VALUES(status)`,
          [
            ord.id,
            toMysqlDate(ord.dataEntrada) || '2026-12-01',
            toMysqlTime(ord.horaEntrada, '10:00:00'),
            ord.cpf,
            ord.nomeProprietario,
            ord.acessoriosInseridos || null,
            ord.carregadores || null,
            ord.craf || null,
            ord.sigma || null,
            ord.sinarm || null,
            ord.guia || null,
            ord.porte || null,
            ord.servicos,
            ord.valorServico,
            ord.descricaoServico || null,
            ord.fotoUrl || null,
            toMysqlDate(ord.dataEntrega),
            ord.status,
          ]
        );

        await conn.execute('DELETE FROM armaria_movimentacoes WHERE ordem_id = ?', [ord.id]);
        for (const mov of ord.movimentacoes || []) {
          await conn.execute(
            `INSERT INTO armaria_movimentacoes (ordem_id, data_hora, status, observacao)
             VALUES (?, ?, ?, ?)`,
            [
              ord.id,
              toMysqlDateTime(mov.dataHora) || new Date().toISOString().replace('T', ' ').slice(0, 19),
              mov.status,
              mov.observacao || null,
            ]
          );
        }
      }
      await deleteMissingRows(conn, 'armaria_ordens', db.gunsmithOrders.map((o) => o.id));
    });

    // 10. Consumption Items & Stock Entries
    await runTableSyncStep('itens_consumo', async () => {
      for (const it of db.consumptionItems) {
        await conn.execute(
          `INSERT INTO itens_consumo
            (id, nome, setor, tipo_registro, categoria, valor_socio, valor_visitante, valor_convidado,
             estoque, consumivel, foto_url, descricao)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            nome = VALUES(nome),
            setor = VALUES(setor),
            tipo_registro = VALUES(tipo_registro),
            categoria = VALUES(categoria),
            valor_socio = VALUES(valor_socio),
            valor_visitante = VALUES(valor_visitante),
            valor_convidado = VALUES(valor_convidado),
            estoque = VALUES(estoque),
            consumivel = VALUES(consumivel),
            foto_url = VALUES(foto_url),
            descricao = VALUES(descricao)`,
          [
            it.id,
            it.nome,
            it.setor === 'armaria' ? 'armaria' : 'estande',
            it.tipoRegistro === 'servico' ? 'servico' : 'consumo',
            it.categoria,
            it.valorSocio,
            it.valorVisitante,
            it.valorConvidado,
            it.estoque,
            it.consumivel ? 1 : 0,
            it.fotoUrl || null,
            it.descricao || null,
          ]
        );
      }

      const validEntries = (db.stockEntries || []).filter((se) => itemIds.has(se.itemId));
      for (const se of validEntries) {
        await conn.execute(
          `INSERT IGNORE INTO estoque_entradas
            (id, item_consumo_id, item_nome, setor, quantidade, estoque_anterior, estoque_novo,
             data_entrada, hora_entrada, observacao, usuario_id, usuario_nome)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            se.id,
            se.itemId,
            se.itemNome,
            se.setor === 'armaria' ? 'armaria' : 'estande',
            se.quantidade,
            se.estoqueAnterior,
            se.estoqueNovo,
            toMysqlDate(se.data) || '2026-12-01',
            toMysqlTime(se.hora, '12:00:00'),
            se.observacao || null,
            se.usuarioId && userIds.has(se.usuarioId) ? se.usuarioId : null,
            se.usuarioNome,
          ]
        );
      }
      await deleteMissingRows(conn, 'estoque_entradas', validEntries.map((e) => e.id));
    });

    // 11. Comandas & Comanda Items
    await runTableSyncStep('comandas', async () => {
      const fallbackUserId = db.users[0]?.id || null;
      const allLineIds: string[] = [];

      for (const cmd of db.comandas) {
        const openedBy = userIds.has(cmd.openedByUserId) ? cmd.openedByUserId : fallbackUserId;
        if (!openedBy) continue;
        await conn.execute(
          `INSERT INTO comandas
            (id, numero, tipo_cliente, filiado_id, cliente_nome, cliente_cpf, cliente_telefone, cliente_documento,
             numero_filiacao, filiado_vinculado_id, aberta_em, aberta_por_usuario_id, status,
             instrutor_responsavel_id, assumida_em, fechada_em, fechada_por_usuario_id, forma_pagamento, total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            instrutor_responsavel_id = VALUES(instrutor_responsavel_id),
            assumida_em = VALUES(assumida_em),
            fechada_em = VALUES(fechada_em),
            fechada_por_usuario_id = VALUES(fechada_por_usuario_id),
            forma_pagamento = VALUES(forma_pagamento),
            total = VALUES(total)`,
          [
            cmd.id,
            cmd.numero,
            cmd.clientType,
            cmd.filiadoId && userIds.has(cmd.filiadoId) ? cmd.filiadoId : null,
            cmd.clienteNome,
            cmd.clienteCpf,
            cmd.clienteTelefone || null,
            cmd.clienteDocumento || null,
            cmd.numeroFiliacao || null,
            cmd.linkedFiliadoId && userIds.has(cmd.linkedFiliadoId) ? cmd.linkedFiliadoId : null,
            toMysqlDateTime(cmd.openedAt) || new Date().toISOString().replace('T', ' ').slice(0, 19),
            openedBy,
            cmd.status,
            cmd.assignedInstructorId && userIds.has(cmd.assignedInstructorId) ? cmd.assignedInstructorId : null,
            toMysqlDateTime(cmd.assignedAt),
            toMysqlDateTime(cmd.closedAt),
            cmd.closedByUserId && userIds.has(cmd.closedByUserId) ? cmd.closedByUserId : null,
            cmd.formaPagamento || null,
            cmd.total,
          ]
        );

        for (const li of cmd.items || []) {
          const addedBy = userIds.has(li.addedByUserId) ? li.addedByUserId : openedBy;
          const consId = li.consumptionItemId && itemIds.has(li.consumptionItemId) ? li.consumptionItemId : null;
          const prodId = li.storeProductId && storeIds.has(li.storeProductId) ? li.storeProductId : null;
          allLineIds.push(li.id);
          await conn.execute(
            `INSERT INTO comanda_itens
              (id, comanda_id, origem_item, item_consumo_id, loja_produto_id, nome_produto,
               quantidade, valor_unitario, subtotal, consumivel, lancado_por_usuario_id, lancado_em)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              quantidade = VALUES(quantidade),
              valor_unitario = VALUES(valor_unitario),
              subtotal = VALUES(subtotal)`,
            [
              li.id,
              cmd.id,
              li.sourceType === 'store' ? 'store' : 'consumption',
              consId,
              prodId,
              li.nomeProduto,
              li.quantidade,
              li.valorUnitario,
              li.subtotal,
              li.consumivel ? 1 : 0,
              addedBy,
              toMysqlDateTime(li.addedAt) || new Date().toISOString().replace('T', ' ').slice(0, 19),
            ]
          );
        }
      }

      await deleteMissingRows(conn, 'comanda_itens', allLineIds);
      await deleteMissingRows(conn, 'comandas', db.comandas.map((c) => c.id));
    });

    // Now safe to delete removed consumption items after comanda_itens references are cleaned
    await runTableSyncStep('itens_consumo_delete', async () => {
      await deleteMissingRows(conn, 'itens_consumo', db.consumptionItems.map((i) => i.id));
    });

    // 12. Competition Results, Habitualidades, Tickets, Documents
    await runTableSyncStep('resultados_provas', async () => {
      const valid = db.competitionResults.filter((r) => userIds.has(r.filiadoId));
      for (const r of valid) {
        await conn.execute(
          `INSERT INTO resultados_provas
            (id, filiado_id, campeonato, etapa, modalidade, calibre, pontuacao, colocacao, data_prova)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            campeonato = VALUES(campeonato),
            etapa = VALUES(etapa),
            modalidade = VALUES(modalidade),
            calibre = VALUES(calibre),
            pontuacao = VALUES(pontuacao),
            colocacao = VALUES(colocacao),
            data_prova = VALUES(data_prova)`,
          [
            r.id,
            r.filiadoId,
            r.campeonato,
            r.etapa,
            r.modalidade,
            r.calibre,
            r.pontuacao,
            r.colocacao,
            toMysqlDate(r.data) || '2026-12-01',
          ]
        );
      }
      await deleteMissingRows(conn, 'resultados_provas', valid.map((r) => r.id));
    });

    await runTableSyncStep('habitualidades', async () => {
      const valid = db.habitualidades.filter((h) => userIds.has(h.filiadoId));
      for (const h of valid) {
        await conn.execute(
          `INSERT INTO habitualidades
            (id, filiado_id, data_pratica, estande, calibre, arma_utilizada, quantidade_disparos, instrutor_responsavel, protocolo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            data_pratica = VALUES(data_pratica),
            estande = VALUES(estande),
            calibre = VALUES(calibre),
            arma_utilizada = VALUES(arma_utilizada),
            quantidade_disparos = VALUES(quantidade_disparos),
            instrutor_responsavel = VALUES(instrutor_responsavel)`,
          [
            h.id,
            h.filiadoId,
            toMysqlDate(h.data) || '2026-12-01',
            h.estande,
            h.calibre,
            h.armaUtilizada,
            h.quantidadeDisparos,
            h.instrutorResponsavel,
            h.protocolo,
          ]
        );
      }
      await deleteMissingRows(conn, 'habitualidades', valid.map((h) => h.id));
    });

    await runTableSyncStep('chamados', async () => {
      const valid = db.supportTickets.filter((t) => userIds.has(t.filiadoId));
      const allMsgIds: string[] = [];
      for (const t of valid) {
        await conn.execute(
          `INSERT INTO chamados (id, filiado_id, assunto, categoria, status)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            assunto = VALUES(assunto),
            categoria = VALUES(categoria),
            status = VALUES(status)`,
          [t.id, t.filiadoId, t.assunto, t.categoria, t.status]
        );
        for (const msg of t.mensagens || []) {
          const senderId = userIds.has(msg.senderId) ? msg.senderId : t.filiadoId;
          allMsgIds.push(msg.id);
          await conn.execute(
            `INSERT INTO chamado_mensagens (id, chamado_id, remetente_id, remetente_perfil, texto)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE texto = VALUES(texto)`,
            [msg.id, t.id, senderId, msg.senderRole || 'Filiado', msg.texto]
          );
        }
      }
      await deleteMissingRows(conn, 'chamado_mensagens', allMsgIds);
      await deleteMissingRows(conn, 'chamados', valid.map((t) => t.id));
    });

    await runTableSyncStep('documentos', async () => {
      const valid = db.documents.filter((d) => userIds.has(d.filiadoId));
      for (const d of valid) {
        await conn.execute(
          `INSERT INTO documentos
            (id, filiado_id, titulo, tipo, direcao, nome_arquivo, caminho_ou_conteudo, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            titulo = VALUES(titulo),
            status = VALUES(status),
            caminho_ou_conteudo = VALUES(caminho_ou_conteudo)`,
          [d.id, d.filiadoId, d.titulo, d.tipo, d.direcao, d.nomeArquivo, d.conteudoTexto, d.status]
        );
      }
      await deleteMissingRows(conn, 'documentos', valid.map((d) => d.id));
    });

    // 13. Contact Messages & Newsletter
    await runTableSyncStep('fale_conosco', async () => {
      for (const cm of db.contactMessages) {
        await conn.execute(
          `INSERT IGNORE INTO fale_conosco (id, nome, email, telefone, assunto, mensagem)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [cm.id, cm.nome, cm.email, cm.telefone || null, cm.assunto || null, cm.mensagem]
        );
      }
      await deleteMissingRows(conn, 'fale_conosco', db.contactMessages.map((m) => m.id));
    });

    await runTableSyncStep('newsletter', async () => {
      for (const ns of db.newsletterSubscribers) {
        await conn.execute(
          `INSERT IGNORE INTO newsletter (id, nome, email) VALUES (?, ?, ?)`,
          [ns.id, ns.nome, ns.email]
        );
      }
      await deleteMissingRows(conn, 'newsletter', db.newsletterSubscribers.map((s) => s.id));
    });

    // 14. Payment & Mercado Pago configuration
    if (db.paymentConfig) {
      await runTableSyncStep('configuracoes_pagamento', async () => {
        const pc = db.paymentConfig;
        await conn.execute(
          `INSERT INTO configuracoes_pagamento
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
            razao_social = VALUES(razao_social),
            nome_fantasia = VALUES(nome_fantasia),
            cnpj = VALUES(cnpj),
            inscricao_estadual = VALUES(inscricao_estadual),
            email_financeiro = VALUES(email_financeiro),
            telefone_financeiro = VALUES(telefone_financeiro),
            cep_origem = VALUES(cep_origem),
            endereco_origem = VALUES(endereco_origem),
            cidade_origem = VALUES(cidade_origem),
            uf_origem = VALUES(uf_origem),
            banco_codigo = VALUES(banco_codigo),
            banco_nome = VALUES(banco_nome),
            agencia = VALUES(agencia),
            conta = VALUES(conta),
            conta_digito = VALUES(conta_digito),
            tipo_conta = VALUES(tipo_conta),
            titular_conta = VALUES(titular_conta),
            chave_pix = VALUES(chave_pix),
            tipo_chave_pix = VALUES(tipo_chave_pix),
            mercado_pago_ativo = VALUES(mercado_pago_ativo),
            mercado_pago_ambiente = VALUES(mercado_pago_ambiente),
            mercado_pago_public_key = VALUES(mercado_pago_public_key),
            mercado_pago_collector_id = VALUES(mercado_pago_collector_id),
            mercado_pago_statement_descriptor = VALUES(mercado_pago_statement_descriptor),
            aceita_pix = VALUES(aceita_pix),
            aceita_cartao = VALUES(aceita_cartao),
            aceita_boleto = VALUES(aceita_boleto),
            desconto_pix_percentual = VALUES(desconto_pix_percentual),
            max_parcelas = VALUES(max_parcelas),
            max_parcelas_sem_juros = VALUES(max_parcelas_sem_juros),
            frete_gratis_acima_de = VALUES(frete_gratis_acima_de),
            retirada_local_ativa = VALUES(retirada_local_ativa),
            prazo_retirada_local = VALUES(prazo_retirada_local),
            frete_motoboy_ativo = VALUES(frete_motoboy_ativo),
            valor_motoboy_regiao = VALUES(valor_motoboy_regiao),
            frete_base_pac_mg = VALUES(frete_base_pac_mg),
            frete_base_sedex_mg = VALUES(frete_base_sedex_mg),
            frete_base_pac_sudeste = VALUES(frete_base_pac_sudeste),
            frete_base_sedex_sudeste = VALUES(frete_base_sedex_sudeste),
            frete_base_pac_outros = VALUES(frete_base_pac_outros),
            frete_base_sedex_outros = VALUES(frete_base_sedex_outros),
            frete_adicional_por_kg = VALUES(frete_adicional_por_kg),
            atualizado_por = VALUES(atualizado_por)`,
          [
            1,
            pc.razaoSocial,
            pc.nomeFantasia,
            pc.cnpj,
            pc.inscricaoEstadual || null,
            pc.emailFinanceiro || null,
            pc.telefoneFinanceiro || null,
            pc.cepOrigem,
            pc.enderecoOrigem || null,
            pc.cidadeOrigem,
            pc.ufOrigem,
            pc.bancoCodigo || null,
            pc.bancoNome || null,
            pc.agencia || null,
            pc.conta || null,
            pc.contaDigito || null,
            pc.tipoConta,
            pc.titularConta || null,
            pc.chavePix || null,
            pc.tipoChavePix,
            pc.mercadoPagoAtivo ? 1 : 0,
            pc.mercadoPagoAmbiente,
            pc.mercadoPagoPublicKey || null,
            pc.mercadoPagoCollectorId || null,
            pc.mercadoPagoStatementDescriptor || 'CASAMATA',
            pc.aceitaPix ? 1 : 0,
            pc.aceitaCartao ? 1 : 0,
            pc.aceitaBoleto ? 1 : 0,
            pc.descontoPixPercentual,
            pc.maxParcelas,
            pc.maxParcelasSemJuros,
            pc.freteGratisAcimaDe,
            pc.retiradaLocalAtiva ? 1 : 0,
            pc.prazoRetiradaLocal || null,
            pc.freteMotoboyAtivo ? 1 : 0,
            pc.valorMotoboyRegiao,
            pc.freteBasePacMg,
            pc.freteBaseSedexMg,
            pc.freteBasePacSudeste,
            pc.freteBaseSedexSudeste,
            pc.freteBasePacOutros,
            pc.freteBaseSedexOutros,
            pc.freteAdicionalPorKg,
            pc.updatedBy || null,
          ]
        );
      });
    }

    // 15. E-commerce Orders & Order Items (including deletes)
    await runTableSyncStep('ecommerce_pedidos', async () => {
      const allOrderItemIds: string[] = [];
      for (const ord of db.ecommerceOrders || []) {
        await conn.execute(
          `INSERT INTO ecommerce_pedidos
            (id, numero, usuario_id, cliente_nome, cliente_cpf, cliente_email, cliente_telefone, numero_cr,
             cep, logradouro, numero_endereco, complemento, bairro, cidade, uf,
             frete_metodo, frete_nome, frete_valor, frete_prazo, codigo_rastreio,
             subtotal, desconto, total, metodo_pagamento, parcelas, status,
             mercado_pago_status, mercado_pago_preference_id, mercado_pago_payment_id, mercado_pago_checkout_url,
             pix_copia_e_cola, boleto_linha_digitavel, observacoes, pago_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            status = VALUES(status),
            codigo_rastreio = VALUES(codigo_rastreio),
            mercado_pago_status = VALUES(mercado_pago_status),
            mercado_pago_payment_id = VALUES(mercado_pago_payment_id),
            observacoes = VALUES(observacoes),
            pago_em = VALUES(pago_em)`,
          [
            ord.id,
            ord.numero,
            ord.userId && userIds.has(ord.userId) ? ord.userId : null,
            ord.clienteNome,
            ord.clienteCpf,
            ord.clienteEmail,
            ord.clienteTelefone,
            ord.numeroCr || null,
            ord.cep,
            ord.logradouro,
            ord.numeroEndereco,
            ord.complemento || null,
            ord.bairro,
            ord.cidade,
            ord.uf,
            ord.freteMetodo,
            ord.freteNome,
            ord.freteValor,
            ord.fretePrazo,
            ord.codigoRastreio || null,
            ord.subtotal,
            ord.desconto,
            ord.total,
            ord.metodoPagamento,
            ord.parcelas,
            ord.status,
            ord.mercadoPagoStatus,
            ord.mercadoPagoPreferenceId || null,
            ord.mercadoPagoPaymentId || null,
            ord.mercadoPagoCheckoutUrl || null,
            ord.pixCopiaECola || null,
            ord.boletoLinhaDigitavel || null,
            ord.observacoes || null,
            toMysqlDateTime(ord.pagoEm),
          ]
        );

        for (let i = 0; i < ord.items.length; i++) {
          const it = ord.items[i];
          const itemRowId = `${ord.id}-it-${i + 1}`;
          allOrderItemIds.push(itemRowId);
          await conn.execute(
            `INSERT INTO ecommerce_pedido_itens
              (id, pedido_id, produto_id, sku, nome_produto, categoria, quantidade, preco_unitario, subtotal, peso_kg)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
              quantidade = VALUES(quantidade),
              preco_unitario = VALUES(preco_unitario),
              subtotal = VALUES(subtotal)`,
            [
              itemRowId,
              ord.id,
              storeIds.has(it.productId) ? it.productId : null,
              it.sku || null,
              it.nome,
              it.categoria,
              it.quantidade,
              it.precoUnitario,
              it.subtotal,
              it.pesoKg,
            ]
          );
        }
      }

      await deleteMissingRows(conn, 'ecommerce_pedido_itens', allOrderItemIds);
      await deleteMissingRows(conn, 'ecommerce_pedidos', (db.ecommerceOrders || []).map((o) => o.id));
    });

    // 16. Delete removed store products & users last (after child references are cleaned)
    await runTableSyncStep('loja_produtos_delete', async () => {
      await deleteMissingRows(conn, 'loja_produtos', db.storeProducts.map((p) => p.id));
    });

    await runTableSyncStep('usuarios_delete', async () => {
      await deleteMissingRows(conn, 'usuarios', db.users.map((u) => u.id));
    });
  } finally {
    conn.release();
  }
}
