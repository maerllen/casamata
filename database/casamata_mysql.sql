-- =============================================================================
-- CASAMATA CLUBE DE TIRO E CAÇA — SCRIPT COMPLETO DE BANCO DE DADOS (MySQL 8.0+)
-- Banco Hostinger: u552818109_casamata | Charset: utf8mb4 | Engine: InnoDB
-- =============================================================================

USE `u552818109_casamata`;

-- -----------------------------------------------------------------------------
-- 0. TABELA DE SINCRONIZAÇÃO DE ESTADO COMPLETO DA APLICAÇÃO
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `casamata_app_state` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  `payload` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 1. CONFIGURAÇÕES GERAIS, CMS DO SITE E TEMA (ADMIN / MARKETING / INSTRUTOR)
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
  `telefone_clube` VARCHAR(32) NOT NULL DEFAULT '(31) 9 9702-1160',
  `whatsapp_clube` VARCHAR(24) NOT NULL DEFAULT '5531997021160',
  `email_clube` VARCHAR(120) NOT NULL DEFAULT 'contato@casamataclubedetiro.com.br',
  `endereco_clube` VARCHAR(255) NOT NULL DEFAULT 'Av. Edmeia Mattos Lazzarotti, 1101, Angola, CEP 32604-225 - Betim | Minas Gerais',
  `horario_clube` VARCHAR(120) NOT NULL DEFAULT 'Terça a Domingo • 09h às 21h',
  `descricao_rodape` TEXT DEFAULT NULL,
  `hero_eyebrow` VARCHAR(160) DEFAULT NULL,
  `hero_titulo` VARCHAR(255) DEFAULT NULL,
  `hero_subtitulo` TEXT DEFAULT NULL,
  `hero_stats_json` JSON DEFAULT NULL,
  `pilares_json` JSON DEFAULT NULL,
  `instrutores_eyebrow` VARCHAR(160) DEFAULT NULL,
  `instrutores_titulo` VARCHAR(255) DEFAULT NULL,
  `instrutores_subtitulo` TEXT DEFAULT NULL,
  `infraestrutura_eyebrow` VARCHAR(160) DEFAULT NULL,
  `infraestrutura_titulo` VARCHAR(255) DEFAULT NULL,
  `infraestrutura_subtitulo` TEXT DEFAULT NULL,
  `infraestrutura_espacos_json` JSON DEFAULT NULL,
  `contato_eyebrow` VARCHAR(160) DEFAULT NULL,
  `contato_titulo` VARCHAR(255) DEFAULT NULL,
  `contato_subtitulo` TEXT DEFAULT NULL,
  `mapa_legenda` VARCHAR(255) DEFAULT NULL,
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
  `cpf` VARCHAR(18) NOT NULL COMMENT 'Formato xxx.xxx.xxx-xx',
  `telefone` VARCHAR(32) DEFAULT NULL COMMENT 'Formato (XX) X XXXX-XXXX',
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
    'instrutor',
    'consumidor'
  ) NOT NULL,
  `descricao` VARCHAR(255) NOT NULL,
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
    'instrutor',
    'consumidor'
  ) NOT NULL,
  `atribuido_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`usuario_id`, `perfil_codigo`),
  CONSTRAINT `fk_up_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_up_perfil` FOREIGN KEY (`perfil_codigo`) REFERENCES `perfis` (`codigo`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. INSTRUTORES (CORPO TÉCNICO CASAMATA), CURSOS E INSCRIÇÕES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `instrutores` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(140) NOT NULL,
  `especialidade` VARCHAR(160) NOT NULL,
  `registro` VARCHAR(120) DEFAULT NULL,
  `descricao` TEXT NOT NULL,
  `curriculo_json` JSON NOT NULL,
  `foto_url` LONGTEXT DEFAULT NULL,
  `ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `arquivado` TINYINT(1) NOT NULL DEFAULT 0,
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
  `imagem_url` LONGTEXT DEFAULT NULL,
  `status` ENUM('aberto', 'encerrado', 'em-breve') NOT NULL DEFAULT 'aberto',
  `arquivado` TINYINT(1) NOT NULL DEFAULT 0,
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
-- 4. CALENDÁRIO OFICIAL (MARKETING, RECEPÇÃO & ADMIN)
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
  `arquivado` TINYINT(1) NOT NULL DEFAULT 0,
  `criado_por_usuario_id` CHAR(36) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_calendario_data` (`data_evento`, `categoria`),
  CONSTRAINT `fk_calendario_usuario` FOREIGN KEY (`criado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. LOJA VIRTUAL & ESTOQUE DE PEÇAS/SERVIÇOS DA ARMARIA
--    (VENDA, RECEPÇÃO, ARMEIRO & ADMINISTRADOR)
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
    'Serviços de Armaria',
    'Peças de Armaria'
  ) NOT NULL,
  `subcategoria` VARCHAR(100) DEFAULT NULL,
  `descricao` TEXT DEFAULT NULL,
  `preco` DECIMAL(10,2) NOT NULL,
  `preco_promocional` DECIMAL(10,2) DEFAULT NULL,
  `foto_url` LONGTEXT DEFAULT NULL,
  `galeria_midia_json` JSON DEFAULT NULL,
  `caracteristicas_json` JSON DEFAULT NULL,
  `tamanhos_json` JSON DEFAULT NULL,
  `cores_json` JSON DEFAULT NULL,
  `garantia` TEXT DEFAULT NULL,
  `formas_pagamento_json` JSON NOT NULL,
  `estoque` INT UNSIGNED NOT NULL DEFAULT 0,
  `destaque` TINYINT(1) NOT NULL DEFAULT 0,
  `calibre_ou_especificacao` VARCHAR(120) DEFAULT NULL,
  `sku` VARCHAR(40) DEFAULT NULL,
  `peso_kg` DECIMAL(8,3) NOT NULL DEFAULT 0.500,
  `altura_cm` DECIMAL(6,2) NOT NULL DEFAULT 12.00,
  `largura_cm` DECIMAL(6,2) NOT NULL DEFAULT 18.00,
  `comprimento_cm` DECIMAL(6,2) NOT NULL DEFAULT 24.00,
  `produto_controlado` TINYINT(1) NOT NULL DEFAULT 0,
  `visivel_na_loja` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = Visível na Loja Virtual, 0 = Uso interno na Armaria',
  `criado_por_perfil` ENUM('venda', 'armeiro', 'recepcao', 'administrador') NOT NULL DEFAULT 'venda',
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_loja_categoria` (`categoria`, `subcategoria`),
  KEY `idx_loja_visibilidade` (`visivel_na_loja`, `categoria`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- -----------------------------------------------------------------------------
-- 6. MÍDIAS (FOTOS E VÍDEOS CURTOS DE EVENTOS E ARMARIA)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `midias` (
  `id` CHAR(36) NOT NULL,
  `titulo` VARCHAR(160) NOT NULL,
  `tipo` ENUM('foto', 'video') NOT NULL DEFAULT 'foto',
  `categoria` ENUM('evento', 'armaria', 'estande', 'competicao') NOT NULL DEFAULT 'evento',
  `url` LONGTEXT NOT NULL,
  `thumbnail_url` LONGTEXT DEFAULT NULL,
  `data_publicacao` DATE NOT NULL,
  `descricao` TEXT DEFAULT NULL,
  `arquivado` TINYINT(1) NOT NULL DEFAULT 0,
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
  `foto_url` MEDIUMTEXT DEFAULT NULL,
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
-- 8. MATERIAIS E SERVIÇOS (ESTANDE & ARMARIA), ENTRADAS DE ESTOQUE & COMANDAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `itens_consumo` (
  `id` CHAR(36) NOT NULL,
  `nome` VARCHAR(160) NOT NULL,
  `setor` ENUM('estande', 'armaria') NOT NULL DEFAULT 'estande' COMMENT 'estande = Instrutor, armaria = Armeiro',
  `tipo_registro` ENUM('consumo', 'servico') NOT NULL DEFAULT 'consumo' COMMENT 'consumo = controla estoque, servico = serviço',
  `categoria` VARCHAR(80) NOT NULL DEFAULT 'Geral',
  `valor_socio` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `valor_visitante` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `valor_convidado` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `estoque` INT UNSIGNED NOT NULL DEFAULT 0,
  `consumivel` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = Material de consumo (reduz estoque), 0 = Serviço ou locação',
  `foto_url` LONGTEXT DEFAULT NULL,
  `descricao` TEXT DEFAULT NULL,
  `criado_por_usuario_id` CHAR(36) DEFAULT NULL,
  `criado_em` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_itens_setor_tipo` (`setor`, `tipo_registro`),
  CONSTRAINT `fk_itens_consumo_user` FOREIGN KEY (`criado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  `instrutor_responsavel_id` CHAR(36) DEFAULT NULL COMMENT 'Quando preenchido, outros instrutores não veem; Armeiro/Recepção/Admin podem lançar em qualquer comanda aberta',
  `assumida_em` DATETIME DEFAULT NULL,
  `fechada_em` DATETIME DEFAULT NULL,
  `fechada_por_usuario_id` CHAR(36) DEFAULT NULL,
  `forma_pagamento` VARCHAR(60) DEFAULT NULL,
  `total` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_comandas_numero` (`numero`),
  KEY `idx_comandas_status` (`status`, `instrutor_responsavel_id`),
  KEY `idx_comandas_filiado` (`filiado_id`),
  KEY `idx_comandas_vinculado` (`filiado_vinculado_id`),
  KEY `idx_comandas_cpf` (`cliente_cpf`),
  KEY `idx_comandas_data` (`aberta_em`, `fechada_em`),
  CONSTRAINT `fk_cmd_filiado` FOREIGN KEY (`filiado_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cmd_vinculado` FOREIGN KEY (`filiado_vinculado_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cmd_aberta_por` FOREIGN KEY (`aberta_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_cmd_instrutor` FOREIGN KEY (`instrutor_responsavel_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_cmd_fechada_por` FOREIGN KEY (`fechada_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `comanda_itens` (
  `id` CHAR(36) NOT NULL,
  `comanda_id` CHAR(36) NOT NULL,
  `origem_item` ENUM('consumption', 'store') NOT NULL DEFAULT 'consumption' COMMENT 'consumption = item de estande, store = armaria/loja',
  `item_consumo_id` CHAR(36) DEFAULT NULL,
  `loja_produto_id` CHAR(36) DEFAULT NULL,
  `nome_produto` VARCHAR(160) NOT NULL,
  `quantidade` INT UNSIGNED NOT NULL DEFAULT 1,
  `valor_unitario` DECIMAL(10,2) NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL,
  `consumivel` TINYINT(1) NOT NULL DEFAULT 1,
  `lancado_por_usuario_id` CHAR(36) NOT NULL,
  `lancado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cmd_itens_comanda` (`comanda_id`),
  KEY `idx_cmd_itens_produto` (`nome_produto`),
  KEY `idx_cmd_itens_loja_prod` (`loja_produto_id`),
  CONSTRAINT `fk_ci_comanda` FOREIGN KEY (`comanda_id`) REFERENCES `comandas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ci_item` FOREIGN KEY (`item_consumo_id`) REFERENCES `itens_consumo` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ci_loja_produto` FOREIGN KEY (`loja_produto_id`) REFERENCES `loja_produtos` (`id`) ON DELETE SET NULL,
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

-- -----------------------------------------------------------------------------
-- 11. E-COMMERCE: PAGAMENTO (MERCADO PAGO), CARRINHO, FRETE E PEDIDOS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `configuracoes_pagamento` (
  `id` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `razao_social` VARCHAR(160) NOT NULL,
  `nome_fantasia` VARCHAR(160) NOT NULL,
  `cnpj` VARCHAR(20) NOT NULL,
  `inscricao_estadual` VARCHAR(40) DEFAULT NULL,
  `email_financeiro` VARCHAR(120) DEFAULT NULL,
  `telefone_financeiro` VARCHAR(32) DEFAULT NULL,
  `cep_origem` VARCHAR(12) NOT NULL DEFAULT '32604-225',
  `endereco_origem` VARCHAR(180) DEFAULT NULL,
  `cidade_origem` VARCHAR(80) NOT NULL DEFAULT 'Betim',
  `uf_origem` CHAR(2) NOT NULL DEFAULT 'MG',
  `banco_codigo` VARCHAR(10) DEFAULT NULL,
  `banco_nome` VARCHAR(120) DEFAULT NULL,
  `agencia` VARCHAR(20) DEFAULT NULL,
  `conta` VARCHAR(30) DEFAULT NULL,
  `conta_digito` VARCHAR(5) DEFAULT NULL,
  `tipo_conta` ENUM('corrente', 'poupanca') NOT NULL DEFAULT 'corrente',
  `titular_conta` VARCHAR(160) DEFAULT NULL,
  `chave_pix` VARCHAR(140) DEFAULT NULL,
  `tipo_chave_pix` ENUM('cnpj', 'email', 'telefone', 'aleatoria') NOT NULL DEFAULT 'cnpj',
  `mercado_pago_ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `mercado_pago_ambiente` ENUM('sandbox', 'producao') NOT NULL DEFAULT 'sandbox',
  `mercado_pago_public_key` VARCHAR(120) DEFAULT NULL,
  `mercado_pago_collector_id` VARCHAR(60) DEFAULT NULL,
  `mercado_pago_statement_descriptor` VARCHAR(20) NOT NULL DEFAULT 'CASAMATA',
  `aceita_pix` TINYINT(1) NOT NULL DEFAULT 1,
  `aceita_cartao` TINYINT(1) NOT NULL DEFAULT 1,
  `aceita_boleto` TINYINT(1) NOT NULL DEFAULT 1,
  `desconto_pix_percentual` DECIMAL(5,2) NOT NULL DEFAULT 5.00,
  `max_parcelas` TINYINT UNSIGNED NOT NULL DEFAULT 12,
  `max_parcelas_sem_juros` TINYINT UNSIGNED NOT NULL DEFAULT 6,
  `frete_gratis_acima_de` DECIMAL(10,2) NOT NULL DEFAULT 499.00,
  `retirada_local_ativa` TINYINT(1) NOT NULL DEFAULT 1,
  `prazo_retirada_local` VARCHAR(140) DEFAULT NULL,
  `frete_motoboy_ativo` TINYINT(1) NOT NULL DEFAULT 1,
  `valor_motoboy_regiao` DECIMAL(10,2) NOT NULL DEFAULT 24.90,
  `frete_base_pac_mg` DECIMAL(10,2) NOT NULL DEFAULT 21.90,
  `frete_base_sedex_mg` DECIMAL(10,2) NOT NULL DEFAULT 34.90,
  `frete_base_pac_sudeste` DECIMAL(10,2) NOT NULL DEFAULT 29.90,
  `frete_base_sedex_sudeste` DECIMAL(10,2) NOT NULL DEFAULT 49.90,
  `frete_base_pac_outros` DECIMAL(10,2) NOT NULL DEFAULT 42.90,
  `frete_base_sedex_outros` DECIMAL(10,2) NOT NULL DEFAULT 74.90,
  `frete_adicional_por_kg` DECIMAL(10,2) NOT NULL DEFAULT 6.50,
  `atualizado_por` VARCHAR(120) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ecommerce_carrinhos` (
  `id` VARCHAR(40) NOT NULL,
  `usuario_id` CHAR(36) DEFAULT NULL,
  `sessao_token` VARCHAR(80) DEFAULT NULL,
  `cep_calculado` VARCHAR(12) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_carrinho_usuario` (`usuario_id`),
  CONSTRAINT `fk_carrinho_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ecommerce_carrinho_itens` (
  `id` VARCHAR(40) NOT NULL,
  `carrinho_id` VARCHAR(40) NOT NULL,
  `produto_id` CHAR(36) NOT NULL,
  `quantidade` INT UNSIGNED NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_carrinho_produto` (`carrinho_id`, `produto_id`),
  CONSTRAINT `fk_ci_carrinho` FOREIGN KEY (`carrinho_id`) REFERENCES `ecommerce_carrinhos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ci_produto` FOREIGN KEY (`produto_id`) REFERENCES `loja_produtos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ecommerce_pedidos` (
  `id` VARCHAR(40) NOT NULL,
  `numero` VARCHAR(32) NOT NULL,
  `usuario_id` CHAR(36) DEFAULT NULL,
  `cliente_nome` VARCHAR(120) NOT NULL,
  `cliente_cpf` VARCHAR(20) NOT NULL,
  `cliente_email` VARCHAR(120) NOT NULL,
  `cliente_telefone` VARCHAR(32) NOT NULL,
  `numero_cr` VARCHAR(48) DEFAULT NULL,
  `cep` VARCHAR(12) NOT NULL,
  `logradouro` VARCHAR(160) NOT NULL,
  `numero_endereco` VARCHAR(30) NOT NULL,
  `complemento` VARCHAR(80) DEFAULT NULL,
  `bairro` VARCHAR(100) NOT NULL,
  `cidade` VARCHAR(100) NOT NULL,
  `uf` CHAR(2) NOT NULL,
  `frete_metodo` ENUM('retirada', 'motoboy', 'pac', 'sedex') NOT NULL,
  `frete_nome` VARCHAR(140) NOT NULL,
  `frete_valor` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `frete_prazo` VARCHAR(140) NOT NULL,
  `codigo_rastreio` VARCHAR(64) DEFAULT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL,
  `desconto` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(10,2) NOT NULL,
  `metodo_pagamento` ENUM('pix', 'cartao_credito', 'boleto', 'mercado_pago_checkout') NOT NULL,
  `parcelas` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `status` ENUM('aguardando_pagamento', 'pago', 'em_separacao', 'enviado', 'entregue', 'cancelado') NOT NULL DEFAULT 'aguardando_pagamento',
  `mercado_pago_status` VARCHAR(40) NOT NULL DEFAULT 'pending',
  `mercado_pago_preference_id` VARCHAR(120) DEFAULT NULL,
  `mercado_pago_payment_id` VARCHAR(80) DEFAULT NULL,
  `mercado_pago_checkout_url` TEXT DEFAULT NULL,
  `pix_copia_e_cola` TEXT DEFAULT NULL,
  `boleto_linha_digitavel` VARCHAR(120) DEFAULT NULL,
  `observacoes` TEXT DEFAULT NULL,
  `pago_em` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pedidos_numero` (`numero`),
  KEY `idx_pedidos_status` (`status`),
  KEY `idx_pedidos_cpf` (`cliente_cpf`),
  KEY `idx_pedidos_usuario` (`usuario_id`),
  CONSTRAINT `fk_pedidos_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ecommerce_pedido_itens` (
  `id` VARCHAR(48) NOT NULL,
  `pedido_id` VARCHAR(40) NOT NULL,
  `produto_id` CHAR(36) DEFAULT NULL,
  `sku` VARCHAR(40) DEFAULT NULL,
  `nome_produto` VARCHAR(160) NOT NULL,
  `categoria` VARCHAR(60) NOT NULL,
  `quantidade` INT UNSIGNED NOT NULL DEFAULT 1,
  `preco_unitario` DECIMAL(10,2) NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL,
  `peso_kg` DECIMAL(8,3) NOT NULL DEFAULT 0.500,
  PRIMARY KEY (`id`),
  KEY `idx_pi_pedido` (`pedido_id`),
  CONSTRAINT `fk_pi_pedido` FOREIGN KEY (`pedido_id`) REFERENCES `ecommerce_pedidos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pi_produto` FOREIGN KEY (`produto_id`) REFERENCES `loja_produtos` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ecommerce_transacoes_mercadopago` (
  `id` VARCHAR(40) NOT NULL,
  `pedido_id` VARCHAR(40) DEFAULT NULL,
  `mercado_pago_payment_id` VARCHAR(80) NOT NULL,
  `status` VARCHAR(40) NOT NULL,
  `status_detail` VARCHAR(80) DEFAULT NULL,
  `valor_transacao` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `metodo_pagamento` VARCHAR(60) DEFAULT NULL,
  `payload_resumo` JSON DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_mp_tx_pedido` (`pedido_id`),
  KEY `idx_mp_tx_payment` (`mercado_pago_payment_id`),
  CONSTRAINT `fk_mp_tx_pedido` FOREIGN KEY (`pedido_id`) REFERENCES `ecommerce_pedidos` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- DADOS INICIAIS (SEEDS ESSENCIAIS)
-- =============================================================================

INSERT IGNORE INTO `configuracoes_site` (`id`, `tema_ativo`, `texto_aviso_topo`)
VALUES (1, 'padrao', 'Horário de funcionamento: Terça a Domingo das 09h às 21h — Agende sua pista ou curso!');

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

INSERT IGNORE INTO `usuarios`
  (`id`, `nome`, `email`, `cpf`, `telefone`, `numero_filiacao`, `cr_numero`, `cr_validade`, `senha_hash`, `ativo`)
VALUES
  ('usr-admin-1', 'Maerllen Cezar de Carvalho Lima', 'maerllen@gmail.com', '733.636.421-72', '(31) 9 9702-1160', 'CM-0001', 'CR-310001-MG', '2029-12-31', '', 1);

INSERT IGNORE INTO `usuario_perfis` (`usuario_id`, `perfil_codigo`) VALUES
  ('usr-admin-1', 'administrador');

INSERT IGNORE INTO `itens_consumo`
  (`id`, `nome`, `setor`, `tipo_registro`, `categoria`, `valor_socio`, `valor_visitante`, `valor_convidado`, `estoque`, `consumivel`)
VALUES
  ('cit-0001-9mm', 'Munição 9x19mm Recarregada', 'estande', 'consumo', 'Munição', 5.50, 6.50, 5.50, 2500, 1),
  ('cit-0002-380', 'Munição .380 ACP Recarregada', 'estande', 'consumo', 'Munição', 5.20, 6.20, 5.20, 1800, 1),
  ('cit-0003-38',  'Munição .38 SPL Recarregada', 'estande', 'consumo', 'Munição', 5.00, 6.00, 5.00, 1200, 1),
  ('cit-0004-alv', 'Alvo Oficial 4 Cores / IPSC Papelão', 'estande', 'consumo', 'Alvos', 8.00, 12.00, 10.00, 400, 1),
  ('cit-0005-loc', 'Locação de Pistola do Clube (por sessão)', 'estande', 'servico', 'Equipamento / Locação', 40.00, 90.00, 60.00, 14, 0),
  ('cit-0006-epi', 'Kit Proteção (Abafador + Óculos Balístico)', 'estande', 'servico', 'Equipamento / Locação', 0.00, 25.00, 15.00, 30, 0),
  ('cit-0007-pis', 'Diária de Pista / Estande', 'estande', 'servico', 'Pista', 0.00, 120.00, 60.00, 999, 0),
  ('cit-0008-vip', 'Acompanhamento VIP de Instrutor (1h)', 'estande', 'servico', 'Acompanhamento VIP', 150.00, 220.00, 180.00, 999, 0),
  ('cit-0009-aul', 'Aula Particular de Tiro Técnico (1h30)', 'estande', 'servico', 'Aula Particular', 220.00, 320.00, 260.00, 999, 0),
  ('cit-0010-tst', 'Teste de Tiro / Avaliação Prática', 'estande', 'servico', 'Teste de Tiro', 120.00, 190.00, 150.00, 999, 0),
  ('cit-0011-arm-kit', 'Kit Limpeza e Lubrificação Técnica (Insumos Armaria)', 'armaria', 'consumo', 'Insumos de Armaria', 65.00, 85.00, 75.00, 40, 1),
  ('cit-0012-arm-srv', 'Limpeza Completa & Inspeção de Bancada', 'armaria', 'servico', 'Serviço de Armaria', 120.00, 160.00, 140.00, 999, 0);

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

INSERT IGNORE INTO `configuracoes_pagamento` (
  `id`, `razao_social`, `nome_fantasia`, `cnpj`, `inscricao_estadual`, `email_financeiro`, `telefone_financeiro`,
  `cep_origem`, `endereco_origem`, `cidade_origem`, `uf_origem`,
  `banco_codigo`, `banco_nome`, `agencia`, `conta`, `conta_digito`, `tipo_conta`, `titular_conta`, `chave_pix`, `tipo_chave_pix`,
  `mercado_pago_ativo`, `mercado_pago_ambiente`, `mercado_pago_statement_descriptor`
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
  'CASAMATA'
);
