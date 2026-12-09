-- =============================================================================
-- CASAMATA CLUBE DE TIRO E CAÇA — SCRIPT DE BANCO DE DADOS (MySQL 8.0+)
-- Banco Hostinger: u552818109_casamata | Charset: utf8mb4 | Engine: InnoDB
-- =============================================================================

USE `u552818109_casamata`;

-- -----------------------------------------------------------------------------
-- 1. CONFIGURAÇÕES GERAIS E TEMA DO SITE (MARKETING / ADMIN)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `configuracoes_site` (
  `id` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `tema_ativo` ENUM(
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
    'novembro-azul'
  ) NOT NULL DEFAULT 'padrao',
  `texto_aviso_topo` VARCHAR(255) NOT NULL DEFAULT '',
  `telefone_clube` VARCHAR(32) NOT NULL DEFAULT '(31) 99702-1160',
  `whatsapp_clube` VARCHAR(24) NOT NULL DEFAULT '5531997021160',
  `email_clube` VARCHAR(120) NOT NULL DEFAULT 'contato@casamataclubedetiro.com.br',
  `endereco_clube` VARCHAR(255) NOT NULL DEFAULT 'Av. Edmeia Mattos Lazzarotti, 1101, Angola, CEP 32604-225 - Betim | Minas Gerais',
  `lobo_interativo_ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. USUÁRIOS E MÚLTIPLOS NÍVEIS DE ACESSO (RBAC N:N)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(140) NOT NULL,
  `email` VARCHAR(140) NOT NULL,
  `cpf` VARCHAR(18) NOT NULL,
  `telefone` VARCHAR(32) DEFAULT NULL,
  `numero_filiacao` VARCHAR(40) DEFAULT NULL,
  `cr_numero` VARCHAR(60) DEFAULT NULL,
  `cr_validade` DATE DEFAULT NULL,
  `senha_hash` VARCHAR(255) NOT NULL,
  `ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_usuarios_email` (`email`),
  UNIQUE KEY `uk_usuarios_cpf` (`cpf`),
  UNIQUE KEY `uk_usuarios_filiacao` (`numero_filiacao`),
  KEY `idx_usuarios_nome` (`nome`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `perfis` (
  `codigo` ENUM(
    'administrador',
    'filiado',
    'venda',
    'marketing',
    'recepcao',
    'armeiro',
    'instrutor'
  ) NOT NULL,
  `descricao` VARCHAR(160) NOT NULL,
  PRIMARY KEY (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `usuario_perfis` (
  `usuario_id` CHAR(36) NOT NULL,
  `perfil_codigo` ENUM(
    'administrador',
    'filiado',
    'venda',
    'marketing',
    'recepcao',
    'armeiro',
    'instrutor'
  ) NOT NULL,
  `atribuido_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`usuario_id`, `perfil_codigo`),
  CONSTRAINT `fk_up_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_up_perfil` FOREIGN KEY (`perfil_codigo`) REFERENCES `perfis` (`codigo`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. INSTRUTORES, CURSOS E INSCRIÇÕES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `instrutores` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(140) NOT NULL,
  `especialidade` VARCHAR(160) NOT NULL,
  `registro` VARCHAR(120) DEFAULT NULL,
  `descricao` TEXT NOT NULL,
  `curriculo_json` JSON NOT NULL,
  `foto_url` VARCHAR(500) DEFAULT NULL,
  `ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cursos` (
  `id` CHAR(36) NOT NULL,
  `titulo` VARCHAR(160) NOT NULL,
  `categoria` VARCHAR(80) NOT NULL,
  `data_curso` DATE NOT NULL,
  `horario` VARCHAR(60) NOT NULL,
  `carga_horaria` VARCHAR(60) NOT NULL,
  `instrutor_nome` VARCHAR(140) NOT NULL,
  `valor_socio` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `valor_nao_socio` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `vagas_totais` INT UNSIGNED NOT NULL DEFAULT 12,
  `vagas_ocupadas` INT UNSIGNED NOT NULL DEFAULT 0,
  `descricao` TEXT NOT NULL,
  `imagem_url` VARCHAR(500) DEFAULT NULL,
  `status` ENUM('aberto', 'encerrado', 'em-breve') NOT NULL DEFAULT 'aberto',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cursos_data` (`data_curso`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `curso_inscricoes` (
  `id` CHAR(36) NOT NULL,
  `curso_id` CHAR(36) NOT NULL,
  `nome` VARCHAR(140) NOT NULL,
  `cpf` VARCHAR(18) NOT NULL,
  `email` VARCHAR(140) NOT NULL,
  `telefone` VARCHAR(32) NOT NULL,
  `eh_socio` TINYINT(1) NOT NULL DEFAULT 0,
  `numero_filiacao` VARCHAR(40) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_inscricoes_curso` (`curso_id`),
  CONSTRAINT `fk_inscricoes_curso` FOREIGN KEY (`curso_id`) REFERENCES `cursos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. CALENDÁRIO OFICIAL (MARKETING & RECEPÇÃO)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `calendario_eventos` (
  `id` CHAR(36) NOT NULL,
  `titulo` VARCHAR(160) NOT NULL,
  `categoria` ENUM('funcionamento', 'prova', 'competicao', 'etapa', 'curso', 'feriado') NOT NULL,
  `data_evento` DATE NOT NULL,
  `horario_inicio` TIME NOT NULL DEFAULT '09:00:00',
  `horario_fim` TIME NOT NULL DEFAULT '18:00:00',
  `local_evento` VARCHAR(140) NOT NULL DEFAULT 'Casamata Betim',
  `descricao` TEXT DEFAULT NULL,
  `criado_por_usuario_id` CHAR(36) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_calendario_data` (`data_evento`, `categoria`),
  CONSTRAINT `fk_calendario_usuario` FOREIGN KEY (`criado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. LOJA VIRTUAL (VENDA & SERVIÇOS DE ARMARIA)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `loja_produtos` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(160) NOT NULL,
  `categoria` ENUM(
    'Armas',
    'Munições',
    'Equipamentos',
    'Vestuário',
    'Cutelaria',
    'Para armas',
    'Serviços de Armaria'
  ) NOT NULL,
  `descricao` TEXT DEFAULT NULL,
  `preco` DECIMAL(10,2) NOT NULL,
  `preco_promocional` DECIMAL(10,2) DEFAULT NULL,
  `foto_url` VARCHAR(500) DEFAULT NULL,
  `formas_pagamento_json` JSON NOT NULL,
  `estoque` INT UNSIGNED NOT NULL DEFAULT 0,
  `destaque` TINYINT(1) NOT NULL DEFAULT 0,
  `calibre_ou_especificacao` VARCHAR(120) DEFAULT NULL,
  `criado_por_perfil` ENUM('venda', 'armeiro', 'administrador') NOT NULL DEFAULT 'venda',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_loja_categoria` (`categoria`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. MÍDIAS (FOTOS E VÍDEOS CURTOS DE EVENTOS E ARMARIA)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `midias` (
  `id` CHAR(36) NOT NULL,
  `titulo` VARCHAR(160) NOT NULL,
  `tipo` ENUM('foto', 'video') NOT NULL DEFAULT 'foto',
  `categoria` ENUM('evento', 'armaria', 'estande', 'competicao') NOT NULL DEFAULT 'evento',
  `url` VARCHAR(500) NOT NULL,
  `thumbnail_url` VARCHAR(500) DEFAULT NULL,
  `data_publicacao` DATE NOT NULL,
  `descricao` TEXT DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. ARMARIA — AGENDAMENTOS, ENTRADA, MOVIMENTAÇÃO E SAÍDA DE ARMAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `armaria_agendamentos` (
  `id` CHAR(36) NOT NULL,
  `nome_cliente` VARCHAR(140) NOT NULL,
  `cpf` VARCHAR(18) NOT NULL,
  `telefone` VARCHAR(32) NOT NULL,
  `email` VARCHAR(140) DEFAULT NULL,
  `modelo_arma` VARCHAR(140) NOT NULL,
  `calibre` VARCHAR(40) DEFAULT NULL,
  `tipo_solicitacao` ENUM('orcamento', 'agendamento-envio') NOT NULL DEFAULT 'orcamento',
  `servico_desejado` VARCHAR(220) NOT NULL,
  `data_preferencial` DATE DEFAULT NULL,
  `observacoes` TEXT DEFAULT NULL,
  `status` ENUM('pendente', 'orcado', 'agendado', 'concluido') NOT NULL DEFAULT 'pendente',
  `valor_estimado` DECIMAL(10,2) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_armaria_agend_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `armaria_ordens` (
  `id` CHAR(36) NOT NULL,
  `data_entrada` DATE NOT NULL,
  `hora_entrada` TIME NOT NULL,
  `cpf` VARCHAR(18) NOT NULL,
  `nome_proprietario` VARCHAR(140) NOT NULL,
  `acessorios_inseridos` TEXT DEFAULT NULL,
  `carregadores` VARCHAR(120) DEFAULT NULL,
  `craf` VARCHAR(80) DEFAULT NULL,
  `sigma` VARCHAR(80) DEFAULT NULL,
  `sinarm` VARCHAR(80) DEFAULT NULL,
  `guia` VARCHAR(80) DEFAULT NULL,
  `porte` VARCHAR(80) DEFAULT NULL,
  `servicos` VARCHAR(255) NOT NULL,
  `valor_servico` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `descricao_servico` TEXT DEFAULT NULL,
  `data_entrega` DATE DEFAULT NULL,
  `status` ENUM('Entrada', 'Em Bancada', 'Aguardando Peça', 'Pronta para Retirada', 'Entregue') NOT NULL DEFAULT 'Entrada',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_armaria_ordens_cpf` (`cpf`),
  KEY `idx_armaria_ordens_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `armaria_movimentacoes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ordem_id` CHAR(36) NOT NULL,
  `data_hora` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('Entrada', 'Em Bancada', 'Aguardando Peça', 'Pronta para Retirada', 'Entregue') NOT NULL,
  `observacao` VARCHAR(300) DEFAULT NULL,
  `responsavel_usuario_id` CHAR(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_armaria_mov_ordem` (`ordem_id`),
  CONSTRAINT `fk_armaria_mov_ordem` FOREIGN KEY (`ordem_id`) REFERENCES `armaria_ordens` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_armaria_mov_user` FOREIGN KEY (`responsavel_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. ITENS DE CONSUMO & COMANDAS (RECEPÇÃO, INSTRUTOR, ARMEIRO, ADMIN, FILIADO)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `itens_consumo` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(160) NOT NULL,
  `categoria` VARCHAR(80) NOT NULL DEFAULT 'Geral',
  `valor_socio` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `valor_visitante` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `valor_convidado` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `estoque` INT UNSIGNED NOT NULL DEFAULT 0,
  `consumivel` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = Material de consumo, 0 = Material não consumível',
  `criado_por_usuario_id` CHAR(36) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_itens_consumo_user` FOREIGN KEY (`criado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `comandas` (
  `id` CHAR(36) NOT NULL,
  `numero` VARCHAR(32) NOT NULL,
  `tipo_cliente` ENUM('filiado', 'visitante', 'convidado') NOT NULL,
  `filiado_id` CHAR(36) DEFAULT NULL,
  `cliente_nome` VARCHAR(140) NOT NULL,
  `cliente_cpf` VARCHAR(18) NOT NULL,
  `cliente_telefone` VARCHAR(32) DEFAULT NULL,
  `cliente_documento` VARCHAR(40) DEFAULT NULL,
  `numero_filiacao` VARCHAR(40) DEFAULT NULL,
  `filiado_vinculado_id` CHAR(36) DEFAULT NULL COMMENT 'Obrigatório quando tipo_cliente = convidado',
  `aberta_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `aberta_por_usuario_id` CHAR(36) NOT NULL,
  `status` ENUM('aberta', 'em-atendimento', 'fechada') NOT NULL DEFAULT 'aberta',
  `instrutor_responsavel_id` CHAR(36) DEFAULT NULL COMMENT 'Quando preenchido, comanda fica oculta para outros instrutores',
  `assumida_em` DATETIME DEFAULT NULL,
  `fechada_em` DATETIME DEFAULT NULL,
  `fechada_por_usuario_id` CHAR(36) DEFAULT NULL,
  `forma_pagamento` VARCHAR(60) DEFAULT NULL,
  `total` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_comandas_numero` (`numero`),
  KEY `idx_comandas_status` (`status`, `instrutor_responsavel_id`),
  KEY `idx_comandas_filiado` (`filiado_id`),
  CONSTRAINT `fk_cmd_filiado` FOREIGN KEY (`filiado_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cmd_vinculado` FOREIGN KEY (`filiado_vinculado_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cmd_aberta_por` FOREIGN KEY (`aberta_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_cmd_instrutor` FOREIGN KEY (`instrutor_responsavel_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cmd_fechada_por` FOREIGN KEY (`fechada_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `comanda_itens` (
  `id` CHAR(36) NOT NULL,
  `comanda_id` CHAR(36) NOT NULL,
  `item_consumo_id` CHAR(36) NOT NULL,
  `nome_produto` VARCHAR(160) NOT NULL,
  `quantidade` INT UNSIGNED NOT NULL DEFAULT 1,
  `valor_unitario` DECIMAL(10,2) NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL,
  `consumivel` TINYINT(1) NOT NULL DEFAULT 1,
  `lancado_por_usuario_id` CHAR(36) NOT NULL,
  `lancado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cmd_itens_comanda` (`comanda_id`),
  CONSTRAINT `fk_ci_comanda` FOREIGN KEY (`comanda_id`) REFERENCES `comandas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ci_item` FOREIGN KEY (`item_consumo_id`) REFERENCES `itens_consumo` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ci_user` FOREIGN KEY (`lancado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. ÁREA DO FILIADO — RESULTADOS, HABITUALIDADES, CHAMADOS E DOCUMENTOS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `resultados_provas` (
  `id` CHAR(36) NOT NULL,
  `filiado_id` CHAR(36) NOT NULL,
  `campeonato` VARCHAR(140) NOT NULL,
  `etapa` VARCHAR(100) NOT NULL,
  `modalidade` VARCHAR(100) NOT NULL,
  `calibre` VARCHAR(40) NOT NULL,
  `pontuacao` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `colocacao` VARCHAR(60) NOT NULL,
  `data_prova` DATE NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_resultados_filiado` (`filiado_id`),
  CONSTRAINT `fk_resultados_filiado` FOREIGN KEY (`filiado_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `habitualidades` (
  `id` CHAR(36) NOT NULL,
  `filiado_id` CHAR(36) NOT NULL,
  `data_pratica` DATE NOT NULL,
  `estande` VARCHAR(140) NOT NULL,
  `calibre` VARCHAR(40) NOT NULL,
  `arma_utilizada` VARCHAR(140) NOT NULL,
  `quantidade_disparos` INT UNSIGNED NOT NULL,
  `instrutor_responsavel` VARCHAR(140) NOT NULL,
  `protocolo` VARCHAR(60) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_habitualidade_protocolo` (`protocolo`),
  KEY `idx_hab_filiado` (`filiado_id`),
  CONSTRAINT `fk_hab_filiado` FOREIGN KEY (`filiado_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chamados` (
  `id` CHAR(36) NOT NULL,
  `filiado_id` CHAR(36) NOT NULL,
  `assunto` VARCHAR(160) NOT NULL,
  `categoria` ENUM('Documentação', 'Financeiro', 'Habitualidade', 'Provas', 'Outros') NOT NULL DEFAULT 'Outros',
  `status` ENUM('aberto', 'em-atendimento', 'resolvido') NOT NULL DEFAULT 'aberto',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_chamados_filiado` (`filiado_id`, `status`),
  CONSTRAINT `fk_chamados_filiado` FOREIGN KEY (`filiado_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chamado_mensagens` (
  `id` CHAR(36) NOT NULL,
  `chamado_id` CHAR(36) NOT NULL,
  `remetente_id` CHAR(36) NOT NULL,
  `remetente_perfil` VARCHAR(40) NOT NULL,
  `texto` TEXT NOT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cm_chamado` (`chamado_id`),
  CONSTRAINT `fk_cm_chamado` FOREIGN KEY (`chamado_id`) REFERENCES `chamados` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cm_user` FOREIGN KEY (`remetente_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `documentos` (
  `id` CHAR(36) NOT NULL,
  `filiado_id` CHAR(36) NOT NULL,
  `titulo` VARCHAR(160) NOT NULL,
  `tipo` ENUM('CR', 'CRAF', 'Habitualidade', 'Declaração de Filiação', 'Guia de Tráfego', 'Outro') NOT NULL DEFAULT 'Outro',
  `direcao` ENUM('enviado-pelo-filiado', 'enviado-pelo-clube') NOT NULL,
  `nome_arquivo` VARCHAR(160) NOT NULL,
  `caminho_ou_conteudo` MEDIUMTEXT NOT NULL,
  `status` ENUM('pendente', 'aprovado', 'disponivel') NOT NULL DEFAULT 'pendente',
  `enviado_por_usuario_id` CHAR(36) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_doc_filiado` (`filiado_id`),
  CONSTRAINT `fk_doc_filiado` FOREIGN KEY (`filiado_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_doc_enviado_por` FOREIGN KEY (`enviado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 10. FALE CONOSCO & NEWSLETTER
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fale_conosco` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(140) NOT NULL,
  `email` VARCHAR(140) NOT NULL,
  `telefone` VARCHAR(32) DEFAULT NULL,
  `assunto` VARCHAR(160) DEFAULT NULL,
  `mensagem` TEXT NOT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `newsletter` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(140) NOT NULL,
  `email` VARCHAR(140) NOT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_newsletter_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- DADOS INICIAIS (SEEDS ESSENCIAIS)
-- =============================================================================

INSERT IGNORE INTO `configuracoes_site` (`id`, `tema_ativo`, `texto_aviso_topo`)
VALUES (1, 'padrao', 'Horário de funcionamento: Terça a Domingo das 09h às 21h — Agende sua pista ou curso!');

INSERT IGNORE INTO `perfis` (`codigo`, `descricao`) VALUES
  ('administrador', 'Acesso total a todos os módulos do sistema'),
  ('filiado', 'Resultados de provas, habitualidades, chamados, documentos e histórico de comandas'),
  ('venda', 'Cadastro de produtos, preços, promoções e formas de pagamento na Loja Virtual'),
  ('marketing', 'Calendário de cursos/provas/etapas/feriados, mídias, filiados e temas comemorativos'),
  ('recepcao', 'Calendário, chamados, documentos, cadastro de filiados, abrir/fechar e visualizar todas as comandas'),
  ('armeiro', 'Serviços de armaria na loja, agendamentos de envio e entrada/movimentação/saída de armas'),
  ('instrutor', 'Gestão exclusiva de comandas abertas, lançamento de consumo e cadastro de itens de consumo');

INSERT IGNORE INTO `usuarios`
  (`id`, `nome`, `email`, `cpf`, `telefone`, `numero_filiacao`, `cr_numero`, `cr_validade`, `senha_hash`, `ativo`)
VALUES
  ('usr-admin-1', 'Maerllen Cezar de Carvalho Lima', 'maerllen@gmail.com', '733.636.421-72', '(31) 99702-1160', 'CM-0001', 'CR-310001-MG', '2029-12-31', '', 1);

INSERT IGNORE INTO `usuario_perfis` (`usuario_id`, `perfil_codigo`) VALUES
  ('usr-admin-1', 'administrador');

INSERT IGNORE INTO `itens_consumo`
  (`id`, `nome`, `categoria`, `valor_socio`, `valor_visitante`, `valor_convidado`, `estoque`, `consumivel`)
VALUES
  ('cit-0001-9mm', 'Munição 9x19mm Recarregada', 'Munição', 5.50, 6.50, 5.50, 2500, 1),
  ('cit-0002-380', 'Munição .380 ACP Recarregada', 'Munição', 5.20, 6.20, 5.20, 1800, 1),
  ('cit-0003-38',  'Munição .38 SPL Recarregada', 'Munição', 5.00, 6.00, 5.00, 1200, 1),
  ('cit-0004-alv', 'Alvo Oficial 4 Cores / IPSC Papelão', 'Alvos', 8.00, 12.00, 10.00, 400, 1),
  ('cit-0005-loc', 'Locação de Pistola do Clube (por sessão)', 'Equipamento / Locação', 40.00, 90.00, 60.00, 14, 0),
  ('cit-0006-epi', 'Kit Proteção (Abafador + Óculos Balístico)', 'Equipamento / Locação', 0.00, 25.00, 15.00, 30, 0),
  ('cit-0007-pis', 'Diária de Pista / Estande', 'Pista', 0.00, 120.00, 60.00, 999, 0);
