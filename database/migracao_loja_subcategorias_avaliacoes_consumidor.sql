-- =============================================================================
-- CASAMATA CLUBE DE TIRO E CAÇA — MIGRAÇÃO SQL (MySQL 8.0+)
-- Atualização: Subcategorias de Produtos, Galeria de Fotos e Vídeos,
-- Características Técnicas, Garantias, Avaliações de Clientes e Perfil Consumidor
-- =============================================================================

USE `u552818109_casamata`;

-- 1. Remover temporariamente a chave estrangeira fk_up_perfil (evita erro MySQL #1833)
SET @fk_exists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuario_perfis'
    AND CONSTRAINT_NAME = 'fk_up_perfil'
    AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @sql_drop_fk := IF(@fk_exists > 0,
  'ALTER TABLE `usuario_perfis` DROP FOREIGN KEY `fk_up_perfil`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_drop_fk; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Incluir perfil 'consumidor' nas tabelas de perfis RBAC
ALTER TABLE `perfis`
  MODIFY COLUMN `codigo` ENUM(
    'administrador',
    'filiado',
    'venda',
    'marketing',
    'recepcao',
    'armeiro',
    'instrutor',
    'consumidor'
  ) NOT NULL;

ALTER TABLE `usuario_perfis`
  MODIFY COLUMN `perfil_codigo` ENUM(
    'administrador',
    'filiado',
    'venda',
    'marketing',
    'recepcao',
    'armeiro',
    'instrutor',
    'consumidor'
  ) NOT NULL;

-- 3. Recriar a chave estrangeira fk_up_perfil
SET @fk_exists_after := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuario_perfis'
    AND CONSTRAINT_NAME = 'fk_up_perfil'
    AND CONSTRAINT_TYPE = 'FOREIGN KEY'
);
SET @sql_add_fk := IF(@fk_exists_after = 0,
  'ALTER TABLE `usuario_perfis` ADD CONSTRAINT `fk_up_perfil` FOREIGN KEY (`perfil_codigo`) REFERENCES `perfis` (`codigo`) ON DELETE RESTRICT',
  'SELECT 1'
);
PREPARE stmt FROM @sql_add_fk; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT IGNORE INTO `perfis` (`codigo`, `descricao`) VALUES
  ('consumidor', 'Conta exclusiva da Loja Virtual para compras, acompanhamento de pedidos e avaliações');

-- 4. Adicionar subcategoria, galeria multimídia (fotos/vídeos), características e garantia em loja_produtos
SET @col_sub := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'subcategoria'
);
SET @sql_sub := IF(@col_sub = 0,
  'ALTER TABLE `loja_produtos` ADD COLUMN `subcategoria` VARCHAR(100) DEFAULT NULL AFTER `categoria`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_sub; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_gal := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'galeria_midia_json'
);
SET @sql_gal := IF(@col_gal = 0,
  'ALTER TABLE `loja_produtos` ADD COLUMN `galeria_midia_json` JSON DEFAULT NULL AFTER `foto_url`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_gal; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_car := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'caracteristicas_json'
);
SET @sql_car := IF(@col_car = 0,
  'ALTER TABLE `loja_produtos` ADD COLUMN `caracteristicas_json` JSON DEFAULT NULL AFTER `galeria_midia_json`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_car; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_gar := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'garantia'
);
SET @sql_gar := IF(@col_gar = 0,
  'ALTER TABLE `loja_produtos` ADD COLUMN `garantia` TEXT DEFAULT NULL AFTER `caracteristicas_json`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_gar; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_tam := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'tamanhos_json'
);
SET @sql_tam := IF(@col_tam = 0,
  'ALTER TABLE `loja_produtos` ADD COLUMN `tamanhos_json` JSON DEFAULT NULL AFTER `caracteristicas_json`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_tam; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_cor := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'cores_json'
);
SET @sql_cor := IF(@col_cor = 0,
  'ALTER TABLE `loja_produtos` ADD COLUMN `cores_json` JSON DEFAULT NULL AFTER `tamanhos_json`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_cor; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Criar tabela de avaliações dos produtos da loja virtual
CREATE TABLE IF NOT EXISTS `loja_produto_avaliacoes` (
  `id` CHAR(36) NOT NULL,
  `produto_id` CHAR(36) NOT NULL,
  `usuario_id` CHAR(36) DEFAULT NULL,
  `autor_nome` VARCHAR(140) NOT NULL,
  `nota` TINYINT UNSIGNED NOT NULL DEFAULT 5,
  `titulo` VARCHAR(140) DEFAULT NULL,
  `comentario` TEXT NOT NULL,
  `compra_verificada` TINYINT(1) NOT NULL DEFAULT 0,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_avaliacoes_produto` (`produto_id`, `criado_em`),
  CONSTRAINT `fk_avaliacao_produto` FOREIGN KEY (`produto_id`) REFERENCES `loja_produtos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_avaliacao_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
