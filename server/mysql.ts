import mysql, { type Pool } from 'mysql2/promise';
import type { CasamataDatabase } from './db';

let pool: Pool | null = null;
let mysqlConnected = false;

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

export async function initMySQLConnection(): Promise<boolean> {
  if (!isMySQLConfigured()) {
    return false;
  }

  try {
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
      connectTimeout: 8000,
    });

    await pool.query('SELECT 1');

    // Ensure state table exists for zero-downtime full-state sync alongside normalized SQL tables
    await pool.query(`
      CREATE TABLE IF NOT EXISTS casamata_app_state (
        id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
        payload LONGTEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    mysqlConnected = true;
    console.log('MySQL conectado com sucesso.');
    return true;
  } catch (err) {
    console.warn(
      'MySQL não acessível neste ambiente; operando em modo local persistente.',
      err instanceof Error ? err.message : ''
    );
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
    console.error('Erro ao ler estado do MySQL:', err instanceof Error ? err.message : err);
    return null;
  }
}

let writeQueue: Promise<void> = Promise.resolve();

export function enqueueSaveToMySQL(db: CasamataDatabase): void {
  if (!pool || !mysqlConnected) return;
  const serialized = JSON.stringify(db);
  const snapshot = db;

  writeQueue = writeQueue
    .then(async () => {
      if (!pool || !mysqlConnected) return;
      await pool.execute(
        'INSERT INTO casamata_app_state (id, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)',
        [1, serialized]
      );
      await syncNormalizedTablesBestEffort(pool, snapshot);
    })
    .catch((err) => {
      console.error('Falha ao sincronizar com MySQL:', err instanceof Error ? err.message : err);
    });
}

/**
 * Mirrors key records into the normalized relational tables created by database/casamata_mysql.sql
 * using strictly parameterized prepared statements. Safely skips if tables haven't been imported yet.
 */
async function syncNormalizedTablesBestEffort(activePool: Pool, db: CasamataDatabase): Promise<void> {
  try {
    // 1. Site settings
    await activePool.execute(
      `INSERT INTO configuracoes_site
        (id, tema_ativo, texto_aviso_topo, telefone_clube, whatsapp_clube, email_clube, endereco_clube, lobo_interativo_ativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        tema_ativo = VALUES(tema_ativo),
        texto_aviso_topo = VALUES(texto_aviso_topo),
        telefone_clube = VALUES(telefone_clube),
        whatsapp_clube = VALUES(whatsapp_clube),
        email_clube = VALUES(email_clube),
        endereco_clube = VALUES(endereco_clube),
        lobo_interativo_ativo = VALUES(lobo_interativo_ativo)`,
      [
        1,
        db.settings.activeTheme,
        db.settings.announcementText,
        db.settings.clubPhone,
        db.settings.clubWhatsapp,
        db.settings.clubEmail,
        db.settings.clubAddress,
        db.settings.wolfInteractiveEnabled ? 1 : 0,
      ]
    );

    // 2. Users & Roles
    for (const u of db.users) {
      await activePool.execute(
        `INSERT INTO usuarios
          (id, nome, email, cpf, telefone, numero_filiacao, cr_numero, cr_validade, senha_hash, ativo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          nome = VALUES(nome),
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
          u.crValidade || null,
          u.passwordHash || '',
          u.ativo ? 1 : 0,
        ]
      );

      await activePool.execute('DELETE FROM usuario_perfis WHERE usuario_id = ?', [u.id]);
      for (const role of u.roles) {
        await activePool.execute(
          'INSERT IGNORE INTO usuario_perfis (usuario_id, perfil_codigo) VALUES (?, ?)',
          [u.id, role]
        );
      }
    }

    // 3. Consumption items (Estande & Armaria)
    for (const it of db.consumptionItems) {
      await activePool.execute(
        `INSERT INTO itens_consumo
          (id, nome, setor, tipo_registro, categoria, valor_socio, valor_visitante, valor_convidado, estoque, consumivel, foto_url, descricao)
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

    // 3b. Stock entries log
    for (const se of db.stockEntries || []) {
      await activePool.execute(
        `INSERT IGNORE INTO estoque_entradas
          (id, item_consumo_id, item_nome, setor, quantidade, estoque_anterior, estoque_novo, data_entrada, hora_entrada, observacao, usuario_id, usuario_nome)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          se.id,
          se.itemId,
          se.itemNome,
          se.setor === 'armaria' ? 'armaria' : 'estande',
          se.quantidade,
          se.estoqueAnterior,
          se.estoqueNovo,
          se.data,
          se.hora,
          se.observacao || null,
          se.usuarioId || null,
          se.usuarioNome,
        ]
      );
    }

    // 4. Store products (including Peças de Armaria & visivel_na_loja)
    for (const p of db.storeProducts) {
      await activePool.execute(
        `INSERT INTO loja_produtos
          (id, nome, categoria, descricao, preco, preco_promocional, foto_url, formas_pagamento_json, estoque, destaque, calibre_ou_especificacao, visivel_na_loja, criado_por_perfil)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          nome = VALUES(nome),
          categoria = VALUES(categoria),
          descricao = VALUES(descricao),
          preco = VALUES(preco),
          preco_promocional = VALUES(preco_promocional),
          foto_url = VALUES(foto_url),
          formas_pagamento_json = VALUES(formas_pagamento_json),
          estoque = VALUES(estoque),
          destaque = VALUES(destaque),
          calibre_ou_especificacao = VALUES(calibre_ou_especificacao),
          visivel_na_loja = VALUES(visivel_na_loja)`,
        [
          p.id,
          p.nome,
          p.categoria,
          p.descricao || '',
          p.preco,
          p.precoPromocional ?? null,
          p.fotoUrl || null,
          JSON.stringify(p.formasPagamento),
          p.estoque,
          p.destaque ? 1 : 0,
          p.calibreOuEspecificacao || null,
          p.visivelNaLoja === false ? 0 : 1,
          p.criadoPorRole,
        ]
      );
    }
  } catch {
    // Normalized SQL tables may not be imported yet; casamata_app_state keeps full persistence intact.
  }
}
