-- =============================================================================
-- CASAMATA CLUBE DE TIRO E CAÇA — MIGRAÇÃO SQL (E-COMMERCE, FRETE & MERCADO PAGO)
-- Compatível com MySQL 8.0+ / MariaDB 10.4+ (Hostinger phpMyAdmin)
-- =============================================================================
-- Este script pode ser executado com segurança sobre o banco existente
-- (u552818109_casamata) sem apagar registros já cadastrados.
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '-03:00';
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- 1. ATUALIZAÇÃO DA TABELA loja_produtos (SKU, PESO, DIMENSÕES E ITEM CONTROLADO)
-- -----------------------------------------------------------------------------

SET @col_sku := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'sku'
);
SET @sql_sku := IF(
  @col_sku = 0,
  'ALTER TABLE loja_produtos ADD COLUMN sku VARCHAR(40) NULL AFTER calibre_ou_especificacao',
  'SELECT 1'
);
PREPARE stmt FROM @sql_sku; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_peso := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'peso_kg'
);
SET @sql_peso := IF(
  @col_peso = 0,
  'ALTER TABLE loja_produtos ADD COLUMN peso_kg DECIMAL(8,3) NOT NULL DEFAULT 0.500 AFTER sku',
  'SELECT 1'
);
PREPARE stmt FROM @sql_peso; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_alt := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'altura_cm'
);
SET @sql_alt := IF(
  @col_alt = 0,
  'ALTER TABLE loja_produtos ADD COLUMN altura_cm DECIMAL(6,2) NOT NULL DEFAULT 12.00 AFTER peso_kg',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alt; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_lar := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'largura_cm'
);
SET @sql_lar := IF(
  @col_lar = 0,
  'ALTER TABLE loja_produtos ADD COLUMN largura_cm DECIMAL(6,2) NOT NULL DEFAULT 18.00 AFTER altura_cm',
  'SELECT 1'
);
PREPARE stmt FROM @sql_lar; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_comp := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'comprimento_cm'
);
SET @sql_comp := IF(
  @col_comp = 0,
  'ALTER TABLE loja_produtos ADD COLUMN comprimento_cm DECIMAL(6,2) NOT NULL DEFAULT 24.00 AFTER largura_cm',
  'SELECT 1'
);
PREPARE stmt FROM @sql_comp; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_ctrl := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loja_produtos' AND COLUMN_NAME = 'produto_controlado'
);
SET @sql_ctrl := IF(
  @col_ctrl = 0,
  'ALTER TABLE loja_produtos ADD COLUMN produto_controlado TINYINT(1) NOT NULL DEFAULT 0 AFTER comprimento_cm',
  'SELECT 1'
);
PREPARE stmt FROM @sql_ctrl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE loja_produtos
SET produto_controlado = 1
WHERE categoria IN ('Armas', 'Munições');

-- -----------------------------------------------------------------------------
-- 2. CONFIGURAÇÕES DE PAGAMENTO, CNPJ, DADOS BANCÁRIOS, MERCADO PAGO E FRETE
--    (Acesso exclusivo ao perfil Administrador)
--    OBS: MERCADO_PAGO_ACCESS_TOKEN e MERCADO_PAGO_WEBHOOK_SECRET devem ficar
--    exclusivamente no arquivo .env do servidor (nunca gravados em texto puro aqui).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS configuracoes_pagamento (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  -- Dados Fiscais / Empresa
  razao_social VARCHAR(160) NOT NULL,
  nome_fantasia VARCHAR(160) NOT NULL,
  cnpj VARCHAR(20) NOT NULL,
  inscricao_estadual VARCHAR(40) NULL,
  email_financeiro VARCHAR(120) NULL,
  telefone_financeiro VARCHAR(32) NULL,
  -- Origem para cálculo de frete
  cep_origem VARCHAR(12) NOT NULL DEFAULT '32604-225',
  endereco_origem VARCHAR(180) NULL,
  cidade_origem VARCHAR(80) NOT NULL DEFAULT 'Betim',
  uf_origem CHAR(2) NOT NULL DEFAULT 'MG',
  -- Dados Bancários (liquidação / transferências / PIX)
  banco_codigo VARCHAR(10) NULL,
  banco_nome VARCHAR(120) NULL,
  agencia VARCHAR(20) NULL,
  conta VARCHAR(30) NULL,
  conta_digito VARCHAR(5) NULL,
  tipo_conta ENUM('corrente', 'poupanca') NOT NULL DEFAULT 'corrente',
  titular_conta VARCHAR(160) NULL,
  chave_pix VARCHAR(140) NULL,
  tipo_chave_pix ENUM('cnpj', 'email', 'telefone', 'aleatoria') NOT NULL DEFAULT 'cnpj',
  -- Integração Mercado Pago (parâmetros públicos e regras comerciais)
  mercado_pago_ativo TINYINT(1) NOT NULL DEFAULT 1,
  mercado_pago_ambiente ENUM('sandbox', 'producao') NOT NULL DEFAULT 'sandbox',
  mercado_pago_public_key VARCHAR(120) NULL,
  mercado_pago_collector_id VARCHAR(60) NULL,
  mercado_pago_statement_descriptor VARCHAR(20) NOT NULL DEFAULT 'CASAMATA',
  aceita_pix TINYINT(1) NOT NULL DEFAULT 1,
  aceita_cartao TINYINT(1) NOT NULL DEFAULT 1,
  aceita_boleto TINYINT(1) NOT NULL DEFAULT 1,
  desconto_pix_percentual DECIMAL(5,2) NOT NULL DEFAULT 5.00,
  max_parcelas TINYINT UNSIGNED NOT NULL DEFAULT 12,
  max_parcelas_sem_juros TINYINT UNSIGNED NOT NULL DEFAULT 6,
  -- Regras e Tabela de Frete
  frete_gratis_acima_de DECIMAL(10,2) NOT NULL DEFAULT 499.00,
  retirada_local_ativa TINYINT(1) NOT NULL DEFAULT 1,
  prazo_retirada_local VARCHAR(140) NULL,
  frete_motoboy_ativo TINYINT(1) NOT NULL DEFAULT 1,
  valor_motoboy_regiao DECIMAL(10,2) NOT NULL DEFAULT 24.90,
  frete_base_pac_mg DECIMAL(10,2) NOT NULL DEFAULT 21.90,
  frete_base_sedex_mg DECIMAL(10,2) NOT NULL DEFAULT 34.90,
  frete_base_pac_sudeste DECIMAL(10,2) NOT NULL DEFAULT 29.90,
  frete_base_sedex_sudeste DECIMAL(10,2) NOT NULL DEFAULT 49.90,
  frete_base_pac_outros DECIMAL(10,2) NOT NULL DEFAULT 42.90,
  frete_base_sedex_outros DECIMAL(10,2) NOT NULL DEFAULT 74.90,
  frete_adicional_por_kg DECIMAL(10,2) NOT NULL DEFAULT 6.50,
  atualizado_por VARCHAR(120) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO configuracoes_pagamento (
  id, razao_social, nome_fantasia, cnpj, inscricao_estadual, email_financeiro, telefone_financeiro,
  cep_origem, endereco_origem, cidade_origem, uf_origem,
  banco_codigo, banco_nome, agencia, conta, conta_digito, tipo_conta, titular_conta, chave_pix, tipo_chave_pix,
  mercado_pago_ativo, mercado_pago_ambiente, mercado_pago_statement_descriptor,
  aceita_pix, aceita_cartao, aceita_boleto, desconto_pix_percentual, max_parcelas, max_parcelas_sem_juros,
  frete_gratis_acima_de, retirada_local_ativa, prazo_retirada_local, frete_motoboy_ativo, valor_motoboy_regiao
) VALUES (
  1,
  'CASAMATA CLUBE DE TIRO E CACA LTDA',
  'Casamata Clube de Tiro e Caça',
  '42.815.903/0001-68',
  '004281590.00-12',
  'financeiro@casamataclubedetiro.com.br',
  '(31) 9 9702-1160',
  '32604-225',
  'Av. Edmeia Mattos Lazzarotti, 1101 - Angola',
  'Betim',
  'MG',
  '323',
  'Mercado Pago - IP Representações Ltda.',
  '0001',
  '7845129',
  '0',
  'corrente',
  'CASAMATA CLUBE DE TIRO E CACA LTDA',
  '42.815.903/0001-68',
  'cnpj',
  1,
  'sandbox',
  'CASAMATA',
  1, 1, 1, 5.00, 12, 6,
  499.00, 1, 'Disponível em até 2 horas úteis na Recepção (Betim - MG)', 1, 24.90
);

-- -----------------------------------------------------------------------------
-- 3. CARRINHOS DE COMPRA PERSISTENTES (OPCIONAL PARA SESSÕES AUTENTICADAS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ecommerce_carrinhos (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  usuario_id VARCHAR(40) NULL,
  sessao_token VARCHAR(80) NULL,
  cep_calculado VARCHAR(12) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_carrinho_usuario (usuario_id),
  CONSTRAINT fk_carrinho_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ecommerce_carrinho_itens (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  carrinho_id VARCHAR(40) NOT NULL,
  produto_id VARCHAR(40) NOT NULL,
  quantidade INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_carrinho_produto (carrinho_id, produto_id),
  CONSTRAINT fk_ci_carrinho FOREIGN KEY (carrinho_id) REFERENCES ecommerce_carrinhos(id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_produto FOREIGN KEY (produto_id) REFERENCES loja_produtos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. PEDIDOS DO E-COMMERCE & ITENS DO PEDIDO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ecommerce_pedidos (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  numero VARCHAR(32) NOT NULL UNIQUE,
  usuario_id VARCHAR(40) NULL,
  -- Cliente
  cliente_nome VARCHAR(120) NOT NULL,
  cliente_cpf VARCHAR(20) NOT NULL,
  cliente_email VARCHAR(120) NOT NULL,
  cliente_telefone VARCHAR(32) NOT NULL,
  numero_cr VARCHAR(48) NULL,
  -- Endereço de entrega
  cep VARCHAR(12) NOT NULL,
  logradouro VARCHAR(160) NOT NULL,
  numero_endereco VARCHAR(30) NOT NULL,
  complemento VARCHAR(80) NULL,
  bairro VARCHAR(100) NOT NULL,
  cidade VARCHAR(100) NOT NULL,
  uf CHAR(2) NOT NULL,
  -- Frete e Logística
  frete_metodo ENUM('retirada', 'motoboy', 'pac', 'sedex') NOT NULL,
  frete_nome VARCHAR(140) NOT NULL,
  frete_valor DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  frete_prazo VARCHAR(140) NOT NULL,
  codigo_rastreio VARCHAR(64) NULL,
  -- Valores e Pagamento
  subtotal DECIMAL(10,2) NOT NULL,
  desconto DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(10,2) NOT NULL,
  metodo_pagamento ENUM('pix', 'cartao_credito', 'boleto', 'mercado_pago_checkout') NOT NULL,
  parcelas TINYINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('aguardando_pagamento', 'pago', 'em_separacao', 'enviado', 'entregue', 'cancelado') NOT NULL DEFAULT 'aguardando_pagamento',
  -- Integração Mercado Pago
  mercado_pago_status VARCHAR(40) NOT NULL DEFAULT 'pending',
  mercado_pago_preference_id VARCHAR(120) NULL,
  mercado_pago_payment_id VARCHAR(80) NULL,
  mercado_pago_checkout_url TEXT NULL,
  pix_copia_e_cola TEXT NULL,
  boleto_linha_digitavel VARCHAR(120) NULL,
  observacoes TEXT NULL,
  pago_em DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_pedidos_status (status),
  KEY idx_pedidos_cpf (cliente_cpf),
  KEY idx_pedidos_usuario (usuario_id),
  KEY idx_pedidos_mp_payment (mercado_pago_payment_id),
  CONSTRAINT fk_pedidos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ecommerce_pedido_itens (
  id VARCHAR(48) NOT NULL PRIMARY KEY,
  pedido_id VARCHAR(40) NOT NULL,
  produto_id VARCHAR(40) NULL,
  sku VARCHAR(40) NULL,
  nome_produto VARCHAR(160) NOT NULL,
  categoria VARCHAR(60) NOT NULL,
  quantidade INT UNSIGNED NOT NULL DEFAULT 1,
  preco_unitario DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  peso_kg DECIMAL(8,3) NOT NULL DEFAULT 0.500,
  KEY idx_pi_pedido (pedido_id),
  CONSTRAINT fk_pi_pedido FOREIGN KEY (pedido_id) REFERENCES ecommerce_pedidos(id) ON DELETE CASCADE,
  CONSTRAINT fk_pi_produto FOREIGN KEY (produto_id) REFERENCES loja_produtos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. AUDITORIA DE TRANSAÇÕES / WEBHOOKS DO MERCADO PAGO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ecommerce_transacoes_mercadopago (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  pedido_id VARCHAR(40) NULL,
  mercado_pago_payment_id VARCHAR(80) NOT NULL,
  status VARCHAR(40) NOT NULL,
  status_detail VARCHAR(80) NULL,
  valor_transacao DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  metodo_pagamento VARCHAR(60) NULL,
  payload_resumo JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mp_tx_pedido (pedido_id),
  KEY idx_mp_tx_payment (mercado_pago_payment_id),
  CONSTRAINT fk_mp_tx_pedido FOREIGN KEY (pedido_id) REFERENCES ecommerce_pedidos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
-- FIM DA MIGRAÇÃO E-COMMERCE & MERCADO PAGO
