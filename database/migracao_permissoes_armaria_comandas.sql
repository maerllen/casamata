-- =============================================================================
-- CASAMATA CLUBE DE TIRO E CAÇA — MIGRAÇÃO SQL (MySQL 8.0+ / MariaDB)
-- Atualização de Permissões (7 Perfis), Estoque de Peças da Armaria,
-- Comandas com Lançamento de Produtos/Serviços da Loja & Armaria,
-- Vínculo de Convidados, Filtros da Recepção e Edição Completa do Site.
-- Banco Hostinger: u552818109_casamata | Charset: utf8mb4 | Engine: InnoDB
-- =============================================================================
-- INSTRUÇÕES:
-- 1. Acesse o phpMyAdmin na Hostinger e selecione o banco `u552818109_casamata`.
-- 2. Abra a aba "SQL" ou "Importar" e execute este arquivo integralmente.
-- 3. O script é idempotente: pode ser executado novamente sem gerar erros.
-- =============================================================================

USE `u552818109_casamata`;

SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- 0. TABELA DE SINCRONIZAÇÃO DE ESTADO DA APLICAÇÃO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `casamata_app_state` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  `payload` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 1. PROCEDIMENTOS AUXILIARES IDEMPOTENTES (REMOVIDOS AO FINAL DO SCRIPT)
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `casamata_add_col_if_missing`;
DROP PROCEDURE IF EXISTS `casamata_add_idx_if_missing`;
DROP PROCEDURE IF EXISTS `casamata_add_fk_if_missing`;

DELIMITER $$

CREATE PROCEDURE `casamata_add_col_if_missing`(
  IN p_table VARCHAR(64),
  IN p_col VARCHAR(64),
  IN p_def TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND COLUMN_NAME = p_col
  ) THEN
    SET @sql_stmt = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_col, '` ', p_def);
    PREPARE stmt FROM @sql_stmt;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

CREATE PROCEDURE `casamata_add_idx_if_missing`(
  IN p_table VARCHAR(64),
  IN p_idx VARCHAR(64),
  IN p_cols VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND INDEX_NAME = p_idx
  ) THEN
    SET @sql_stmt = CONCAT('ALTER TABLE `', p_table, '` ADD KEY `', p_idx, '` (', p_cols, ')');
    PREPARE stmt FROM @sql_stmt;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

CREATE PROCEDURE `casamata_add_fk_if_missing`(
  IN p_table VARCHAR(64),
  IN p_fk VARCHAR(64),
  IN p_clause TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND CONSTRAINT_NAME = p_fk
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
  ) THEN
    SET @sql_stmt = CONCAT('ALTER TABLE `', p_table, '` ADD CONSTRAINT `', p_fk, '` ', p_clause);
    PREPARE stmt FROM @sql_stmt;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

-- -----------------------------------------------------------------------------
-- 2. PERFIS DE ACESSO (AMPLIAR DESCRIÇÃO E ATUALIZAR ESCOPO DOS 7 PERFIS)
-- -----------------------------------------------------------------------------
ALTER TABLE `perfis`
  MODIFY COLUMN `descricao` VARCHAR(255) NOT NULL;

INSERT INTO `perfis` (`codigo`, `descricao`) VALUES
  ('administrador', 'Acesso irrestrito a todos os módulos, imagens e informações do site e do sistema'),
  ('filiado', 'Perfil, histórico próprio de consumos, histórico de visitas/consumos de convidados vinculados e comanda em tempo real'),
  ('venda', 'Gestão completa da Loja Virtual com lançamento de produtos e serviços em qualquer segmento'),
  ('marketing', 'Calendário de cursos/provas/etapas/feriados, mídias, filiados e temas comemorativos'),
  ('recepcao', 'Produtos da loja/armaria, cadastro e edição de filiados, visitantes/convidados e gestão/filtros de comandas'),
  ('armeiro', 'Gestão completa da Armaria, estoque de peças (loja ou interno), lançamento em qualquer comanda aberta e visão de todas as comandas'),
  ('instrutor', 'Gestão do Corpo Técnico Casamata, criação de materiais/serviços do estande, assumir comandas abertas e histórico próprio')
ON DUPLICATE KEY UPDATE
  `descricao` = VALUES(`descricao`);

-- -----------------------------------------------------------------------------
-- 3. CONFIGURAÇÕES DO SITE (EDIÇÃO IRRESTRITA PELO ADMIN E CORPO TÉCNICO PELO INSTRUTOR)
-- -----------------------------------------------------------------------------
CALL `casamata_add_col_if_missing`('configuracoes_site', 'horario_clube', "VARCHAR(120) NOT NULL DEFAULT 'Terça a Domingo • 09h às 21h'");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'descricao_rodape', "TEXT DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'hero_eyebrow', "VARCHAR(160) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'hero_titulo', "VARCHAR(255) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'hero_subtitulo', "TEXT DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'hero_stats_json', "JSON DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'pilares_json', "JSON DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'instrutores_eyebrow', "VARCHAR(160) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'instrutores_titulo', "VARCHAR(255) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'instrutores_subtitulo', "TEXT DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'infraestrutura_eyebrow', "VARCHAR(160) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'infraestrutura_titulo', "VARCHAR(255) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'infraestrutura_subtitulo', "TEXT DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'infraestrutura_espacos_json', "JSON DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'contato_eyebrow', "VARCHAR(160) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'contato_titulo', "VARCHAR(255) DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'contato_subtitulo', "TEXT DEFAULT NULL");
CALL `casamata_add_col_if_missing`('configuracoes_site', 'mapa_legenda', "VARCHAR(255) DEFAULT NULL");

-- -----------------------------------------------------------------------------
-- 4. ARQUIVAMENTO E SUPORTE A UPLOAD DE IMAGENS (MEDIUMTEXT)
-- -----------------------------------------------------------------------------
CALL `casamata_add_col_if_missing`('instrutores', 'arquivado', "TINYINT(1) NOT NULL DEFAULT 0");
ALTER TABLE `instrutores` MODIFY COLUMN `foto_url` MEDIUMTEXT DEFAULT NULL;

CALL `casamata_add_col_if_missing`('cursos', 'arquivado', "TINYINT(1) NOT NULL DEFAULT 0");
ALTER TABLE `cursos` MODIFY COLUMN `imagem_url` MEDIUMTEXT DEFAULT NULL;

CALL `casamata_add_col_if_missing`('calendario_eventos', 'arquivado', "TINYINT(1) NOT NULL DEFAULT 0");

CALL `casamata_add_col_if_missing`('midias', 'arquivado', "TINYINT(1) NOT NULL DEFAULT 0");
ALTER TABLE `midias`
  MODIFY COLUMN `url` MEDIUMTEXT NOT NULL,
  MODIFY COLUMN `thumbnail_url` MEDIUMTEXT DEFAULT NULL;

CALL `casamata_add_col_if_missing`('armaria_ordens', 'foto_url', "MEDIUMTEXT DEFAULT NULL");

-- -----------------------------------------------------------------------------
-- 5. LOJA VIRTUAL & ESTOQUE DE PEÇAS DA ARMARIA
--    - Nova categoria 'Peças de Armaria'
--    - Flag 'visivel_na_loja' (1 = Loja Virtual pública, 0 = Apenas uso interno na Armaria)
--    - Novo perfil criador 'recepcao'
--    - Suporte a upload de imagem (MEDIUMTEXT)
-- -----------------------------------------------------------------------------
ALTER TABLE `loja_produtos`
  MODIFY COLUMN `categoria` ENUM(
    'Armas',
    'Munições',
    'Equipamentos',
    'Vestuário',
    'Cutelaria',
    'Para armas',
    'Serviços de Armaria',
    'Peças de Armaria'
  ) NOT NULL,
  MODIFY COLUMN `foto_url` MEDIUMTEXT DEFAULT NULL,
  MODIFY COLUMN `criado_por_perfil` ENUM(
    'venda',
    'armeiro',
    'recepcao',
    'administrador'
  ) NOT NULL DEFAULT 'venda';

CALL `casamata_add_col_if_missing`(
  'loja_produtos',
  'visivel_na_loja',
  "TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = Visível na Loja Virtual, 0 = Uso interno na Armaria'"
);

CALL `casamata_add_idx_if_missing`('loja_produtos', 'idx_loja_visibilidade', '`visivel_na_loja`, `categoria`');

-- -----------------------------------------------------------------------------
-- 6. COMANDAS & ITENS DE COMANDA
--    - Permite lançar itens tanto do catálogo de estande (itens_consumo) quanto
--      serviços/peças da Armaria e produtos da Loja Virtual (loja_produtos)
--    - Índices otimizados para filtros da Recepção (nome, CPF, produto, data)
--      e histórico de convidados vinculados ao Filiado
-- -----------------------------------------------------------------------------
ALTER TABLE `comanda_itens`
  MODIFY COLUMN `item_consumo_id` CHAR(36) DEFAULT NULL;

CALL `casamata_add_col_if_missing`(
  'comanda_itens',
  'origem_item',
  "ENUM('consumption', 'store') NOT NULL DEFAULT 'consumption' COMMENT 'consumption = item de estande, store = armaria/loja'"
);

CALL `casamata_add_col_if_missing`(
  'comanda_itens',
  'loja_produto_id',
  "CHAR(36) DEFAULT NULL COMMENT 'Referência quando origem_item = store'"
);

CALL `casamata_add_idx_if_missing`('comanda_itens', 'idx_cmd_itens_produto', '`nome_produto`');
CALL `casamata_add_idx_if_missing`('comanda_itens', 'idx_cmd_itens_loja_prod', '`loja_produto_id`');
CALL `casamata_add_fk_if_missing`(
  'comanda_itens',
  'fk_ci_loja_produto',
  'FOREIGN KEY (`loja_produto_id`) REFERENCES `loja_produtos` (`id`) ON DELETE SET NULL'
);

CALL `casamata_add_idx_if_missing`('comandas', 'idx_comandas_vinculado', '`filiado_vinculado_id`');
CALL `casamata_add_idx_if_missing`('comandas', 'idx_comandas_cpf', '`cliente_cpf`');
CALL `casamata_add_idx_if_missing`('comandas', 'idx_comandas_data', '`aberta_em`, `fechada_em`');

-- -----------------------------------------------------------------------------
-- 7. SEEDS COMPLEMENTARES (SERVIÇOS DE ESTANDE DO INSTRUTOR & PEÇAS DA ARMARIA)
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `itens_consumo`
  (`id`, `nome`, `categoria`, `valor_socio`, `valor_visitante`, `valor_convidado`, `estoque`, `consumivel`)
VALUES
  ('cit-0008-vip', 'Acompanhamento VIP de Instrutor (1h)', 'Acompanhamento VIP', 150.00, 220.00, 180.00, 999, 0),
  ('cit-0009-aul', 'Aula Particular de Tiro Técnico (1h30)', 'Aula Particular', 220.00, 320.00, 260.00, 999, 0),
  ('cit-0010-tst', 'Teste de Tiro / Avaliação Prática', 'Teste de Tiro', 120.00, 190.00, 150.00, 999, 0);

INSERT IGNORE INTO `loja_produtos`
  (`id`, `nome`, `categoria`, `descricao`, `preco`, `preco_promocional`, `foto_url`, `formas_pagamento_json`, `estoque`, `destaque`, `calibre_ou_especificacao`, `visivel_na_loja`, `criado_por_perfil`)
VALUES
  (
    'prd-arm-peca-01',
    'Mola Recuperadora + Pino Percussor (Reposição Bancada)',
    'Peças de Armaria',
    'Peça técnica de reposição mantida no estoque interno da armaria para manutenção em bancada e lançamento em comanda.',
    180.00,
    NULL,
    NULL,
    JSON_ARRAY('PIX', 'Cartão de Débito', 'Cartão de Crédito', 'Dinheiro'),
    12,
    0,
    'Pistolas 9mm / .380 ACP',
    0,
    'armeiro'
  );

-- -----------------------------------------------------------------------------
-- 8. GARANTIR USUÁRIO ADMINISTRADOR PADRÃO (MAERLLEN CEZAR DE CARVALHO LIMA)
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `usuarios`
  (`id`, `nome`, `email`, `cpf`, `telefone`, `numero_filiacao`, `cr_numero`, `cr_validade`, `senha_hash`, `ativo`)
VALUES
  ('usr-admin-1', 'Maerllen Cezar de Carvalho Lima', 'maerllen@gmail.com', '733.636.421-72', '(31) 9 9702-1160', 'CM-0001', 'CR-310001-MG', '2029-12-31', '', 1);

INSERT IGNORE INTO `usuario_perfis` (`usuario_id`, `perfil_codigo`) VALUES
  ('usr-admin-1', 'administrador');

-- -----------------------------------------------------------------------------
-- 9. LIMPEZA DOS PROCEDIMENTOS AUXILIARES
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `casamata_add_col_if_missing`;
DROP PROCEDURE IF EXISTS `casamata_add_idx_if_missing`;
DROP PROCEDURE IF EXISTS `casamata_add_fk_if_missing`;

SET FOREIGN_KEY_CHECKS = 1;

-- Fim da migração Casamata.
