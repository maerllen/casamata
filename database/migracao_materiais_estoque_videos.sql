-- =============================================================================
-- CASAMATA CLUBE DE TIRO E CAÇA — MIGRAÇÃO SQL (MySQL 8.0+ / MariaDB)
-- Módulo "Materiais e Serviços" (Estande x Armaria, Consumo x Serviço),
-- Registro de Entradas de Estoque ("Dar Entrada" com data, hora e saldo),
-- Suporte a Vídeos em Mídias e Atualização de Permissões de Comanda.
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
-- 1. PROCEDIMENTOS AUXILIARES IDEMPOTENTES (REMOVIDOS AO FINAL DO SCRIPT)
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `casamata_add_col_if_missing`;
DROP PROCEDURE IF EXISTS `casamata_add_idx_if_missing`;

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

DELIMITER ;

-- -----------------------------------------------------------------------------
-- 2. TABELA `itens_consumo` — SETOR (ESTANDE/ARMARIA), TIPO (CONSUMO/SERVIÇO),
--    MÍDIA (FOTO/VÍDEO) E DESCRIÇÃO
-- -----------------------------------------------------------------------------
CALL `casamata_add_col_if_missing`(
  'itens_consumo',
  'setor',
  "ENUM('estande', 'armaria') NOT NULL DEFAULT 'estande' COMMENT 'estande = gerido por Instrutor, armaria = gerido por Armeiro'"
);

CALL `casamata_add_col_if_missing`(
  'itens_consumo',
  'tipo_registro',
  "ENUM('consumo', 'servico') NOT NULL DEFAULT 'consumo' COMMENT 'consumo = controla e reduz estoque, servico = serviço'"
);

CALL `casamata_add_col_if_missing`(
  'itens_consumo',
  'foto_url',
  "LONGTEXT DEFAULT NULL COMMENT 'URL ou mídia (foto/vídeo) do material ou serviço'"
);

CALL `casamata_add_col_if_missing`(
  'itens_consumo',
  'descricao',
  "TEXT DEFAULT NULL"
);

CALL `casamata_add_idx_if_missing`('itens_consumo', 'idx_itens_setor_tipo', '`setor`, `tipo_registro`');

-- Sincronizar tipo_registro dos registros já existentes conforme coluna consumivel
UPDATE `itens_consumo`
SET `tipo_registro` = IF(`consumivel` = 1, 'consumo', 'servico')
WHERE `tipo_registro` IS NULL OR `tipo_registro` = '';

-- -----------------------------------------------------------------------------
-- 3. NOVA TABELA `estoque_entradas` — HISTÓRICO DE "DAR ENTRADA" NO ESTOQUE
--    Armazena produto, setor, quantidade adicionada, saldo anterior/novo,
--    data, hora e responsável.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `estoque_entradas` (
  `id` CHAR(36) NOT NULL,
  `item_consumo_id` CHAR(36) NOT NULL,
  `item_nome` VARCHAR(160) NOT NULL,
  `setor` ENUM('estande', 'armaria') NOT NULL DEFAULT 'estande',
  `quantidade` INT UNSIGNED NOT NULL,
  `estoque_anterior` INT UNSIGNED NOT NULL DEFAULT 0,
  `estoque_novo` INT UNSIGNED NOT NULL DEFAULT 0,
  `data_entrada` DATE NOT NULL,
  `hora_entrada` TIME NOT NULL,
  `observacao` VARCHAR(255) DEFAULT NULL,
  `usuario_id` CHAR(36) DEFAULT NULL,
  `usuario_nome` VARCHAR(140) NOT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_est_ent_item` (`item_consumo_id`),
  KEY `idx_est_ent_setor_data` (`setor`, `data_entrada`),
  CONSTRAINT `fk_est_ent_item` FOREIGN KEY (`item_consumo_id`) REFERENCES `itens_consumo` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_est_ent_user` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. AMPLIAR COLUNAS DE MÍDIA PARA LONGTEXT (SUPORTE A FOTOS E VÍDEOS)
-- -----------------------------------------------------------------------------
ALTER TABLE `midias`
  MODIFY COLUMN `url` LONGTEXT NOT NULL,
  MODIFY COLUMN `thumbnail_url` LONGTEXT DEFAULT NULL;

ALTER TABLE `loja_produtos`
  MODIFY COLUMN `foto_url` LONGTEXT DEFAULT NULL;

ALTER TABLE `cursos`
  MODIFY COLUMN `imagem_url` LONGTEXT DEFAULT NULL;

ALTER TABLE `instrutores`
  MODIFY COLUMN `foto_url` LONGTEXT DEFAULT NULL;

ALTER TABLE `armaria_ordens`
  MODIFY COLUMN `foto_url` LONGTEXT DEFAULT NULL;

-- -----------------------------------------------------------------------------
-- 5. ATUALIZAR DESCRIÇÕES DOS PERFIS (INCLUINDO MATERIAIS/SERVIÇOS E VENDA EM COMANDA)
-- -----------------------------------------------------------------------------
ALTER TABLE `perfis`
  MODIFY COLUMN `descricao` VARCHAR(255) NOT NULL;

INSERT INTO `perfis` (`codigo`, `descricao`) VALUES
  ('administrador', 'Acesso irrestrito a todos os módulos, imagens, vídeos, estoques, comandas e informações do site e sistema'),
  ('filiado', 'Perfil, histórico próprio de consumos, histórico de visitas/consumos de convidados vinculados e comanda em tempo real'),
  ('venda', 'Gestão completa da Loja Virtual (todos os segmentos) e lançamento de produtos do estoque da loja online em comandas'),
  ('marketing', 'Calendário de cursos/provas/etapas/feriados, mídias (fotos e vídeos), filiados e temas comemorativos'),
  ('recepcao', 'Produtos da loja/armaria, cadastro e edição de filiados, visitantes/convidados, lançamento da loja online e gestão/filtros de comandas'),
  ('armeiro', 'Gestão da Armaria, Materiais e Serviços da Armaria (estoque/entradas/valores/mídia) e lançamento de itens do estande e armaria em qualquer comanda aberta'),
  ('instrutor', 'Gestão do Corpo Técnico Casamata, Materiais e Serviços do Estande (estoque/entradas/valores/mídia), assumir comandas e lançar exclusivamente itens do estande')
ON DUPLICATE KEY UPDATE
  `descricao` = VALUES(`descricao`);

-- -----------------------------------------------------------------------------
-- 6. SEEDS INICIAIS DE CONSUMO E SERVIÇOS DA ARMARIA EM `itens_consumo`
-- -----------------------------------------------------------------------------
INSERT IGNORE INTO `itens_consumo`
  (`id`, `nome`, `setor`, `tipo_registro`, `categoria`, `valor_socio`, `valor_visitante`, `valor_convidado`, `estoque`, `consumivel`, `descricao`)
VALUES
  ('cit-0011-arm-kit', 'Kit Limpeza e Lubrificação Técnica (Insumos Armaria)', 'armaria', 'consumo', 'Insumos de Armaria', 65.00, 85.00, 75.00, 40, 1, 'Solvente, óleo lubrificante sintético e escovas consumíveis aplicadas na bancada.'),
  ('cit-0012-arm-srv', 'Limpeza Completa & Inspeção de Bancada', 'armaria', 'servico', 'Serviço de Armaria', 120.00, 160.00, 140.00, 999, 0, 'Desmontagem de 2º escalão, limpeza em cuba ultrassônica e inspeção funcional.');

-- -----------------------------------------------------------------------------
-- 7. LIMPEZA DOS PROCEDIMENTOS AUXILIARES
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `casamata_add_col_if_missing`;
DROP PROCEDURE IF EXISTS `casamata_add_idx_if_missing`;

SET FOREIGN_KEY_CHECKS = 1;

-- Fim da migração Materiais, Estoque e Vídeos.
