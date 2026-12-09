<?php
declare(strict_types=1);

/**
 * Casamata Clube de Tiro e Caça — REST API Router (Hostinger Apache + PHP 8+ + MySQL PDO)
 * All create, edit, update, and delete operations persist directly into MySQL.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/helpers.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$path = is_string($uriPath) ? rtrim($uriPath, '/') : '/';
if ($path === '') $path = '/';

// Fast CORS/OPTIONS handling (same-origin safe)
if ($method === 'OPTIONS') {
  http_response_code(204);
  exit;
}

const VALID_ROLES = ['administrador', 'filiado', 'consumidor', 'venda', 'marketing', 'recepcao', 'armeiro', 'instrutor'];
const VALID_THEMES = [
  'padrao', 'tons-de-preto', 'natal', 'dia-das-maes', 'aniversario', 'halloween',
  'pascoa', 'dia-dos-pais', 'independencia', 'outubro-rosa', 'novembro-azul',
];
const VALID_STORE_CATS = [
  'Armas', 'Munições', 'Equipamentos', 'Vestuário', 'Cutelaria',
  'Para armas', 'Serviços de Armaria', 'Peças de Armaria',
];
const VALID_CAL_CATS = ['funcionamento', 'prova', 'competicao', 'etapa', 'curso', 'feriado'];
const VALID_GUNSMITH_STATUSES = ['Entrada', 'Em Bancada', 'Aguardando Peça', 'Pronta para Retirada', 'Entregue'];
const VALID_SHIPPING_METHODS = ['retirada', 'motoboy', 'pac', 'sedex'];
const VALID_PAYMENT_METHODS = ['pix', 'cartao_credito', 'boleto', 'mercado_pago_checkout'];
const VALID_ORDER_STATUSES = ['aguardando_pagamento', 'pago', 'em_separacao', 'enviado', 'entregue', 'cancelado'];

function cm_can_manage_sector(array $user, string $setor): bool {
  $roles = $user['roles'] ?? [];
  if (in_array('administrador', $roles, true)) return true;
  if ($setor === 'estande') return in_array('instrutor', $roles, true);
  if ($setor === 'armaria') return in_array('armeiro', $roles, true);
  return false;
}

function cm_find_index(array $list, string $id): int {
  foreach ($list as $idx => $item) {
    if (($item['id'] ?? '') === $id) return (int)$idx;
  }
  return -1;
}

// Health check does not throw 500 when .env is missing; returns structured JSON status
if ($method === 'GET' && $path === '/api/health') {
  $configured = casamata_is_mysql_configured();
  $connected = false;
  $error = null;
  if ($configured) {
    try {
      $pdo = casamata_pdo();
      $pdo->query('SELECT 1');
      $connected = true;
    } catch (Throwable $e) {
      $error = $e->getMessage();
    }
  }
  cm_json([
    'status' => $connected ? 'ok' : 'error',
    'databaseMode' => $connected ? 'mysql' : 'unconfigured',
    'mysqlConfigured' => $configured,
    'mysqlConnected' => $connected,
    'error' => $error,
  ], $connected ? 200 : 503);
}

try {
  $pdo = casamata_pdo();
} catch (Throwable $e) {
  cm_json(['error' => $e->getMessage()], 503);
}

$ADMIN_ENV_PASSCODE = casamata_env('ADMIN_PASSCODE');
$MP_ACCESS_TOKEN = casamata_env('MERCADO_PAGO_ACCESS_TOKEN');
$MP_WEBHOOK_SECRET = casamata_env('MERCADO_PAGO_WEBHOOK_SECRET');

$isWrite = in_array($method, ['POST', 'PATCH', 'PUT', 'DELETE'], true);

try {
  if ($isWrite) {
    $pdo->beginTransaction();
  }
  $db = casamata_load_db($pdo, $isWrite);
  $body = $isWrite ? cm_body() : [];

  $commitAndSend = function (array $nextDb, mixed $payload, int $status = 200) use ($pdo, $isWrite): never {
    casamata_save_db($pdo, $nextDb);
    if ($isWrite && $pdo->inTransaction()) {
      $pdo->commit();
    }
    cm_json($payload, $status);
  };

  $sendRead = function (mixed $payload, int $status = 200) use ($pdo, $isWrite): never {
    if ($isWrite && $pdo->inTransaction()) {
      $pdo->rollBack();
    }
    cm_json($payload, $status);
  };

  // =========================================================================
  // PUBLIC ROUTES
  // =========================================================================

  if ($method === 'GET' && $path === '/api/public/bootstrap') {
    $adminUser = null;
    foreach ($db['users'] as $u) {
      if (in_array('administrador', $u['roles'] ?? [], true)) {
        $adminUser = $u;
        break;
      }
    }
    $needsAdminClaim = ($ADMIN_ENV_PASSCODE === '') && empty($db['adminClaimed']) && (!$adminUser || empty($adminUser['passwordHash']));
    $publicSettings = $db['settings'];
    $publicSettings['infrastructureSpaces'] = array_values(array_filter(
      $db['settings']['infrastructureSpaces'] ?? [],
      fn($sp) => empty($sp['archived'])
    ));
    $sendRead([
      'needsAdminClaim' => $needsAdminClaim,
      'settings' => $publicSettings,
      'instructors' => array_values(array_filter($db['instructors'], fn($i) => empty($i['archived']))),
      'courses' => array_values(array_filter($db['courses'], fn($c) => empty($c['archived']))),
      'calendarEvents' => array_values(array_filter($db['calendarEvents'], fn($e) => empty($e['archived']))),
      'storeProducts' => array_values(array_filter($db['storeProducts'], fn($p) => ($p['visivelNaLoja'] ?? true) !== false)),
      'mediaItems' => array_values(array_filter($db['mediaItems'], fn($m) => empty($m['archived']))),
      'ecommerceConfig' => cm_to_public_ecommerce_config($db['paymentConfig'], $MP_ACCESS_TOKEN !== ''),
    ]);
  }

  if ($method === 'POST' && $path === '/api/public/course-enroll') {
    $courseId = cm_str($body['courseId'] ?? '', 64);
    $nome = cm_str($body['nome'] ?? '', 120);
    $cpf = cm_str($body['cpf'] ?? '', 24);
    $email = cm_str($body['email'] ?? '', 120);
    $telefone = cm_str($body['telefone'] ?? '', 32);
    $ehSocio = !empty($body['ehSocio']);
    $numeroFiliacao = cm_str($body['numeroFiliacao'] ?? '', 40);

    if (!$courseId || !$nome || !$cpf || !$email || !$telefone) {
      $sendRead(['error' => 'Preencha todos os campos obrigatórios para inscrição.'], 400);
    }
    $cIdx = cm_find_index($db['courses'], $courseId);
    if ($cIdx < 0) $sendRead(['error' => 'Curso não encontrado.'], 404);
    $course = &$db['courses'][$cIdx];
    if (($course['vagasOcupadas'] ?? 0) >= ($course['vagasTotais'] ?? 0)) {
      $sendRead(['error' => 'Turma sem vagas disponíveis no momento.'], 400);
    }
    $enrollment = [
      'id' => cm_id('enr'),
      'courseId' => $course['id'],
      'courseTitle' => $course['titulo'],
      'nome' => $nome,
      'cpf' => $cpf,
      'email' => $email,
      'telefone' => $telefone,
      'ehSocio' => $ehSocio,
      'createdAt' => cm_now(),
    ];
    if ($ehSocio && $numeroFiliacao !== '') $enrollment['numeroFiliacao'] = $numeroFiliacao;
    $course['vagasOcupadas'] = (int)($course['vagasOcupadas'] ?? 0) + 1;
    array_unshift($db['courseEnrollments'], $enrollment);
    $commitAndSend($db, ['enrollment' => $enrollment, 'course' => $course], 201);
  }

  if ($method === 'POST' && $path === '/api/public/armaria-schedule') {
    $nomeCliente = cm_str($body['nomeCliente'] ?? '', 120);
    $cpf = cm_str($body['cpf'] ?? '', 24);
    $telefone = cm_str($body['telefone'] ?? '', 32);
    $modeloArma = cm_str($body['modeloArma'] ?? '', 120);
    $servicoDesejado = cm_str($body['servicoDesejado'] ?? '', 200);
    if (!$nomeCliente || !$cpf || !$telefone || !$modeloArma || !$servicoDesejado) {
      $sendRead(['error' => 'Informe nome, CPF, telefone, modelo da arma e serviço desejado.'], 400);
    }
    $entry = [
      'id' => cm_id('gsch'),
      'nomeCliente' => $nomeCliente,
      'cpf' => $cpf,
      'telefone' => $telefone,
      'email' => cm_str($body['email'] ?? '', 120),
      'modeloArma' => $modeloArma,
      'calibre' => cm_str($body['calibre'] ?? '', 40),
      'tipoSolicitacao' => (($body['tipoSolicitacao'] ?? '') === 'agendamento-envio') ? 'agendamento-envio' : 'orcamento',
      'servicoDesejado' => $servicoDesejado,
      'dataPreferencial' => cm_str($body['dataPreferencial'] ?? '', 24),
      'observacoes' => cm_str($body['observacoes'] ?? '', 600),
      'status' => 'pendente',
      'createdAt' => cm_now(),
    ];
    array_unshift($db['gunsmithSchedules'], $entry);
    $commitAndSend($db, ['schedule' => $entry], 201);
  }

  if ($method === 'POST' && $path === '/api/public/contact') {
    $nome = cm_str($body['nome'] ?? '', 120);
    $email = cm_str($body['email'] ?? '', 120);
    $mensagem = cm_str($body['mensagem'] ?? '', 1200);
    if (!$nome || !$email || !$mensagem) {
      $sendRead(['error' => 'Preencha nome, e-mail e mensagem.'], 400);
    }
    $msg = [
      'id' => cm_id('cnt'),
      'nome' => $nome,
      'email' => $email,
      'telefone' => cm_str($body['telefone'] ?? '', 32),
      'assunto' => cm_str($body['assunto'] ?? '', 140) ?: 'Contato pelo site',
      'mensagem' => $mensagem,
      'createdAt' => cm_now(),
    ];
    array_unshift($db['contactMessages'], $msg);
    $commitAndSend($db, ['message' => $msg], 201);
  }

  if ($method === 'POST' && $path === '/api/public/newsletter') {
    $nome = cm_str($body['nome'] ?? '', 120);
    $email = strtolower(cm_str($body['email'] ?? '', 120));
    if (!$nome || !$email || !str_contains($email, '@')) {
      $sendRead(['error' => 'Informe seu nome e um e-mail válido.'], 400);
    }
    $exists = false;
    foreach ($db['newsletterSubscribers'] as $s) {
      if (strtolower($s['email'] ?? '') === $email) { $exists = true; break; }
    }
    if (!$exists) {
      array_unshift($db['newsletterSubscribers'], [
        'id' => cm_id('nws'),
        'nome' => $nome,
        'email' => $email,
        'createdAt' => cm_now(),
      ]);
      $commitAndSend($db, ['ok' => true], 201);
    }
    $sendRead(['ok' => true], 201);
  }

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================

  if ($method === 'POST' && $path === '/api/auth/claim-admin') {
    if ($ADMIN_ENV_PASSCODE !== '') {
      $sendRead(['error' => 'A senha de administrador já está configurada no ambiente do servidor.'], 403);
    }
    $adminIdx = -1;
    foreach ($db['users'] as $idx => $u) {
      if (in_array('administrador', $u['roles'] ?? [], true)) { $adminIdx = $idx; break; }
    }
    if (!empty($db['adminClaimed']) || ($adminIdx >= 0 && !empty($db['users'][$adminIdx]['passwordHash']))) {
      $sendRead(['error' => 'O primeiro acesso do administrador já foi concluído. Utilize o login normal.'], 409);
    }
    $nome = cm_str($body['nome'] ?? '', 120) ?: 'Maerllen Cezar de Carvalho Lima';
    $formattedCpf = cm_format_cpf($body['cpf'] ?? '733.636.421-72');
    $email = strtolower(cm_str($body['email'] ?? '', 120));
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    if (!$formattedCpf) $sendRead(['error' => 'Informe um CPF válido com 11 dígitos para o administrador.'], 400);
    if (!$email || !str_contains($email, '@')) $sendRead(['error' => 'Informe um e-mail válido para o administrador.'], 400);
    if (strlen($password) < 6 || strlen($password) > 100) $sendRead(['error' => 'Defina uma senha com no mínimo 6 caracteres.'], 400);

    $hash = cm_hash_password($password);
    if ($adminIdx >= 0) {
      $db['users'][$adminIdx]['nome'] = $nome;
      $db['users'][$adminIdx]['cpf'] = $formattedCpf;
      $db['users'][$adminIdx]['email'] = $email;
      $db['users'][$adminIdx]['passwordHash'] = $hash;
      $db['users'][$adminIdx]['ativo'] = true;
      $targetAdmin = $db['users'][$adminIdx];
    } else {
      $targetAdmin = [
        'id' => cm_id('usr'),
        'nome' => $nome,
        'email' => $email,
        'cpf' => $formattedCpf,
        'telefone' => '(31) 9 9702-1160',
        'numeroFiliacao' => 'CM-0001',
        'roles' => ['administrador'],
        'ativo' => true,
        'passwordHash' => $hash,
        'createdAt' => cm_now(),
      ];
      array_unshift($db['users'], $targetAdmin);
    }
    $db['adminClaimed'] = true;
    $token = cm_sign_token($targetAdmin['id']);
    $commitAndSend($db, ['token' => $token, 'user' => cm_to_public_user($targetAdmin)], 201);
  }

  if ($method === 'POST' && $path === '/api/auth/login') {
    $rawCpf = cm_str($body['cpf'] ?? ($body['identifier'] ?? ''), 32);
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    $digits = preg_replace('/\D+/', '', $rawCpf);
    if (strlen((string)$digits) !== 11 || $password === '') {
      $sendRead(['error' => 'Informe um CPF válido (11 dígitos) e sua senha.'], 400);
    }
    $user = null;
    foreach ($db['users'] as $u) {
      if (!empty($u['ativo']) && preg_replace('/\D+/', '', (string)($u['cpf'] ?? '')) === $digits) {
        $user = $u;
        break;
      }
    }
    if (!$user) $sendRead(['error' => 'CPF ou senha inválidos.'], 401);

    if (in_array('administrador', $user['roles'] ?? [], true) && $ADMIN_ENV_PASSCODE !== '') {
      if (hash_equals($ADMIN_ENV_PASSCODE, $password)) {
        $sendRead(['token' => cm_sign_token($user['id']), 'user' => cm_to_public_user($user)]);
      }
      $sendRead(['error' => 'CPF ou senha inválidos.'], 401);
    }

    if (!cm_verify_password($password, (string)($user['passwordHash'] ?? ''))) {
      $sendRead(['error' => 'CPF ou senha inválidos (ou senha ainda não definida pela recepção/admin).'], 401);
    }
    $sendRead(['token' => cm_sign_token($user['id']), 'user' => cm_to_public_user($user)]);
  }

  if ($method === 'POST' && $path === '/api/auth/register-consumer') {
    $nome = cm_str($body['nome'] ?? '', 140);
    $email = strtolower(cm_str($body['email'] ?? '', 140));
    $cpfDigits = (string)preg_replace('/\D+/', '', (string)($body['cpf'] ?? ''));
    $telefone = cm_format_phone($body['telefone'] ?? '');
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';

    if (!$nome || !$email || !str_contains($email, '@')) {
      $sendRead(['error' => 'Informe nome completo e um e-mail válido.'], 400);
    }
    if (strlen($cpfDigits) !== 11) {
      $sendRead(['error' => 'Informe um CPF válido com 11 dígitos (xxx.xxx.xxx-xx).'], 400);
    }
    if (strlen($password) < 6) {
      $sendRead(['error' => 'Defina uma senha com pelo menos 6 caracteres.'], 400);
    }
    foreach ($db['users'] as $u) {
      if (preg_replace('/\D+/', '', (string)($u['cpf'] ?? '')) === $cpfDigits) {
        $sendRead(['error' => 'Este CPF já possui cadastro no sistema. Use a opção "Já tenho conta" para entrar.'], 409);
      }
      if (strtolower((string)($u['email'] ?? '')) === $email) {
        $sendRead(['error' => 'Este e-mail já está em uso. Use a opção "Já tenho conta" ou informe outro e-mail.'], 409);
      }
    }

    $newUser = [
      'id' => cm_id('usr-cons'),
      'nome' => $nome,
      'email' => $email,
      'cpf' => cm_format_cpf($cpfDigits),
      'telefone' => $telefone,
      'roles' => ['consumidor'],
      'ativo' => true,
      'passwordHash' => cm_hash_password($password),
      'createdAt' => cm_now(),
    ];
    $db['users'][] = $newUser;
    $token = cm_sign_token($newUser['id']);
    $commitAndSend($db, ['token' => $token, 'user' => cm_to_public_user($newUser)], 201);
  }

  if ($method === 'GET' && $path === '/api/auth/me') {
    $user = cm_require_auth($db);
    $sendRead(['user' => cm_to_public_user($user)]);
  }

  // =========================================================================
  // PORTAL SUMMARY
  // =========================================================================

  if ($method === 'GET' && $path === '/api/portal/summary') {
    $user = cm_require_auth($db);
    $roles = $user['roles'] ?? [];
    $isAdmin = in_array('administrador', $roles, true);
    $canSeeUsers = cm_has_any_role($user, ['recepcao', 'marketing', 'instrutor', 'armeiro', 'venda']);
    $canSeeAllComandas = cm_has_any_role($user, ['recepcao', 'armeiro', 'venda']);
    $isInstructor = in_array('instrutor', $roles, true);
    $isFiliado = in_array('filiado', $roles, true);

    $comandas = [];
    if ($isAdmin || $canSeeAllComandas) {
      $comandas = $db['comandas'];
    } else {
      $seen = [];
      foreach ($db['comandas'] as $c) {
        $add = false;
        if ($isInstructor) {
          if (($c['status'] ?? '') === 'aberta' && empty($c['assignedInstructorId'])) $add = true;
          if (($c['assignedInstructorId'] ?? '') === $user['id']) $add = true;
        }
        if ($isFiliado) {
          if (($c['filiadoId'] ?? '') === $user['id'] || ($c['linkedFiliadoId'] ?? '') === $user['id']) $add = true;
        }
        if ($add && !isset($seen[$c['id']])) {
          $seen[$c['id']] = true;
          $comandas[] = $c;
        }
      }
    }

    $results = cm_has_any_role($user, ['recepcao', 'marketing', 'instrutor'])
      ? $db['competitionResults']
      : array_values(array_filter($db['competitionResults'], fn($r) => ($r['filiadoId'] ?? '') === $user['id']));

    $habitualidades = cm_has_any_role($user, ['recepcao', 'instrutor'])
      ? $db['habitualidades']
      : array_values(array_filter($db['habitualidades'], fn($h) => ($h['filiadoId'] ?? '') === $user['id']));

    $tickets = cm_has_any_role($user, ['recepcao'])
      ? $db['supportTickets']
      : array_values(array_filter($db['supportTickets'], fn($t) => ($t['filiadoId'] ?? '') === $user['id']));

    $documents = cm_has_any_role($user, ['recepcao'])
      ? $db['documents']
      : array_values(array_filter($db['documents'], fn($d) => ($d['filiadoId'] ?? '') === $user['id']));

    $stockEntries = $isAdmin
      ? $db['stockEntries']
      : array_values(array_filter($db['stockEntries'], function ($e) use ($roles) {
          if (($e['setor'] ?? '') === 'estande' && in_array('instrutor', $roles, true)) return true;
          if (($e['setor'] ?? '') === 'armaria' && in_array('armeiro', $roles, true)) return true;
          return false;
        }));

    $userCpfDigits = preg_replace('/\D+/', '', (string)($user['cpf'] ?? ''));
    $ecommerceOrders = ($isAdmin || cm_has_any_role($user, ['venda', 'recepcao']))
      ? $db['ecommerceOrders']
      : array_values(array_filter($db['ecommerceOrders'], function ($o) use ($user, $userCpfDigits) {
          if (($o['userId'] ?? '') === $user['id']) return true;
          return strlen((string)$userCpfDigits) === 11 && preg_replace('/\D+/', '', (string)($o['clienteCpf'] ?? '')) === $userCpfDigits;
        }));

    $sendRead([
      'user' => cm_to_public_user($user),
      'settings' => $db['settings'],
      'users' => $canSeeUsers ? array_map('cm_to_public_user', $db['users']) : [cm_to_public_user($user)],
      'comandas' => $comandas,
      'consumptionItems' => cm_has_any_role($user, ['instrutor', 'armeiro', 'recepcao']) ? $db['consumptionItems'] : [],
      'stockEntries' => $stockEntries,
      'storeProducts' => cm_has_any_role($user, ['venda', 'armeiro', 'recepcao']) ? $db['storeProducts'] : [],
      'calendarEvents' => $db['calendarEvents'],
      'courses' => $db['courses'],
      'courseEnrollments' => cm_has_any_role($user, ['marketing', 'recepcao']) ? $db['courseEnrollments'] : [],
      'instructors' => $db['instructors'],
      'mediaItems' => $db['mediaItems'],
      'gunsmithSchedules' => cm_has_any_role($user, ['armeiro']) ? $db['gunsmithSchedules'] : [],
      'gunsmithOrders' => cm_has_any_role($user, ['armeiro']) ? $db['gunsmithOrders'] : [],
      'competitionResults' => $results,
      'habitualidades' => $habitualidades,
      'supportTickets' => $tickets,
      'documents' => $documents,
      'contactMessages' => cm_has_any_role($user, ['recepcao', 'marketing']) ? $db['contactMessages'] : [],
      'paymentConfig' => $isAdmin
        ? array_merge($db['paymentConfig'], [
            'accessTokenConfigured' => $MP_ACCESS_TOKEN !== '',
            'webhookSecretConfigured' => $MP_WEBHOOK_SECRET !== '',
          ])
        : null,
      'ecommerceOrders' => $ecommerceOrders,
    ]);
  }

  // =========================================================================
  // MEDIA UPLOAD (IMAGES & VIDEOS)
  // =========================================================================

  if ($method === 'POST' && $path === '/api/uploads/media') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing', 'recepcao', 'armeiro', 'instrutor', 'venda']);
    $dataUrl = is_string($body['dataUrl'] ?? null) ? trim($body['dataUrl']) : '';
    if (!preg_match('/^data:([a-z0-9\/.-]+);base64,([A-Za-z0-9+\/=]+)$/', $dataUrl, $m)) {
      $sendRead(['error' => 'Arquivo de mídia inválido.'], 400);
    }
    $mime = strtolower($m[1]);
    $allowed = [
      'image/jpeg' => 'jpg', 'image/jpg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp',
      'video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/ogg' => 'ogv', 'video/quicktime' => 'mov',
    ];
    if (!isset($allowed[$mime])) {
      $sendRead(['error' => 'Formato não permitido. Envie JPG, PNG, WEBP, MP4, WEBM, OGG ou MOV.'], 400);
    }
    $bin = base64_decode($m[2], true);
    if ($bin === false || strlen($bin) === 0 || strlen($bin) > 18 * 1024 * 1024) {
      $sendRead(['error' => 'O arquivo deve ter no máximo 18 MB.'], 400);
    }
    if (!cm_valid_media_signature($bin, $mime)) {
      $sendRead(['error' => 'Conteúdo do arquivo não corresponde ao formato informado.'], 400);
    }
    $uploadDir = dirname(__DIR__) . '/uploads';
    if (!is_dir($uploadDir)) {
      @mkdir($uploadDir, 0755, true);
    }
    $filename = time() . '-' . bin2hex(random_bytes(6)) . '.' . $allowed[$mime];
    file_put_contents($uploadDir . '/' . $filename, $bin);
    $sendRead([
      'url' => '/uploads/' . $filename,
      'mediaType' => str_starts_with($mime, 'video/') ? 'video' : 'image',
    ], 201);
  }

  // =========================================================================
  // USERS CRUD
  // =========================================================================

  if ($method === 'POST' && $path === '/api/users') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['recepcao', 'marketing']);
    $isAdmin = in_array('administrador', $actor['roles'] ?? [], true);

    $nome = cm_str($body['nome'] ?? '', 120);
    $email = strtolower(cm_str($body['email'] ?? '', 120));
    $formattedCpf = cm_format_cpf($body['cpf'] ?? '');
    $formattedPhone = cm_format_phone($body['telefone'] ?? '');
    $password = is_string($body['password'] ?? null) ? $body['password'] : '';
    $cpfDigits = preg_replace('/\D+/', '', $formattedCpf);

    if (!$nome || !$email || !str_contains($email, '@') || strlen((string)$cpfDigits) !== 11) {
      $sendRead(['error' => 'Nome, e-mail válido e CPF (xxx.xxx.xxx-xx) são obrigatórios.'], 400);
    }
    if (strlen($password) < 6) {
      $sendRead(['error' => 'Defina uma senha inicial com pelo menos 6 caracteres.'], 400);
    }
    foreach ($db['users'] as $u) {
      if (strtolower($u['email'] ?? '') === $email) $sendRead(['error' => 'Já existe um usuário cadastrado com este e-mail.'], 409);
      if (preg_replace('/\D+/', '', (string)($u['cpf'] ?? '')) === $cpfDigits) $sendRead(['error' => 'Já existe um usuário cadastrado com este CPF.'], 409);
    }

    $roles = ['filiado'];
    if ($isAdmin && is_array($body['roles'] ?? null)) {
      $filtered = array_values(array_unique(array_filter($body['roles'], fn($r) => is_string($r) && in_array($r, VALID_ROLES, true))));
      if (count($filtered) > 0) $roles = $filtered;
    }

    $nextNum = count($db['users']) + 1090;
    $numFil = cm_str($body['numeroFiliacao'] ?? '', 40);
    $newUser = [
      'id' => cm_id('usr'),
      'nome' => $nome,
      'email' => $email,
      'cpf' => $formattedCpf,
      'telefone' => $formattedPhone,
      'roles' => $roles,
      'ativo' => true,
      'passwordHash' => cm_hash_password($password),
      'createdAt' => cm_now(),
    ];
    if ($numFil !== '') $newUser['numeroFiliacao'] = $numFil;
    elseif (in_array('filiado', $roles, true)) $newUser['numeroFiliacao'] = 'CM-' . $nextNum;
    if (cm_str($body['crNumero'] ?? '', 40) !== '') $newUser['crNumero'] = cm_str($body['crNumero'], 40);
    if (cm_str($body['crValidade'] ?? '', 20) !== '') $newUser['crValidade'] = cm_str($body['crValidade'], 20);

    array_unshift($db['users'], $newUser);
    $commitAndSend($db, ['user' => cm_to_public_user($newUser)], 201);
  }

  if (preg_match('#^/api/users/([^/]+)$#', $path, $m)) {
    $targetId = $m[1];
    if ($method === 'PATCH') {
      $actor = cm_require_auth($db);
      cm_require_roles($actor, ['administrador', 'recepcao']);
      $isAdmin = in_array('administrador', $actor['roles'] ?? [], true);
      $idx = cm_find_index($db['users'], $targetId);
      if ($idx < 0) $sendRead(['error' => 'Usuário não encontrado.'], 404);
      $target = &$db['users'][$idx];
      if (!$isAdmin && (!in_array('filiado', $target['roles'] ?? [], true) || in_array('administrador', $target['roles'] ?? [], true))) {
        $sendRead(['error' => 'Recepção só pode alterar dados cadastrais de filiados.'], 403);
      }
      if (isset($body['nome']) && is_string($body['nome']) && trim($body['nome']) !== '') $target['nome'] = cm_str($body['nome'], 120);
      if (isset($body['email']) && is_string($body['email']) && trim($body['email']) !== '') {
        $nextEmail = strtolower(cm_str($body['email'], 120));
        if (!str_contains($nextEmail, '@')) $sendRead(['error' => 'E-mail inválido.'], 400);
        foreach ($db['users'] as $u) {
          if ($u['id'] !== $target['id'] && strtolower($u['email'] ?? '') === $nextEmail) {
            $sendRead(['error' => 'Já existe outro usuário cadastrado com este e-mail.'], 409);
          }
        }
        $target['email'] = $nextEmail;
      }
      if (isset($body['telefone']) && is_string($body['telefone'])) $target['telefone'] = cm_format_phone($body['telefone']);
      if (isset($body['cpf']) && is_string($body['cpf']) && trim($body['cpf']) !== '') {
        $nextCpf = cm_format_cpf($body['cpf']);
        if (!$nextCpf) $sendRead(['error' => 'CPF inválido. Use o formato xxx.xxx.xxx-xx.'], 400);
        $nextDigits = preg_replace('/\D+/', '', $nextCpf);
        foreach ($db['users'] as $u) {
          if ($u['id'] !== $target['id'] && preg_replace('/\D+/', '', (string)($u['cpf'] ?? '')) === $nextDigits) {
            $sendRead(['error' => 'Já existe outro usuário cadastrado com este CPF.'], 409);
          }
        }
        $target['cpf'] = $nextCpf;
      }
      if (isset($body['numeroFiliacao']) && is_string($body['numeroFiliacao'])) $target['numeroFiliacao'] = cm_str($body['numeroFiliacao'], 40) ?: null;
      if (isset($body['crNumero']) && is_string($body['crNumero'])) $target['crNumero'] = cm_str($body['crNumero'], 40) ?: null;
      if (isset($body['crValidade']) && is_string($body['crValidade'])) $target['crValidade'] = cm_str($body['crValidade'], 20) ?: null;
      if ($isAdmin && array_key_exists('ativo', $body) && is_bool($body['ativo'])) {
        if ($target['id'] === $actor['id'] && !$body['ativo']) {
          $sendRead(['error' => 'Você não pode desativar sua própria conta de administrador.'], 400);
        }
        $target['ativo'] = $body['ativo'];
      }
      if ($isAdmin && is_array($body['roles'] ?? null)) {
        $filtered = array_values(array_unique(array_filter($body['roles'], fn($r) => is_string($r) && in_array($r, VALID_ROLES, true))));
        if (count($filtered) > 0) {
          if ($target['id'] === $actor['id'] && !in_array('administrador', $filtered, true)) {
            $sendRead(['error' => 'Você não pode remover seu próprio nível de administrador.'], 400);
          }
          $target['roles'] = $filtered;
        }
      }
      if (isset($body['newPassword']) && is_string($body['newPassword']) && strlen($body['newPassword']) >= 6) {
        $target['passwordHash'] = cm_hash_password($body['newPassword']);
      }
      $commitAndSend($db, ['user' => cm_to_public_user($target)]);
    }
    if ($method === 'DELETE') {
      $actor = cm_require_auth($db);
      cm_require_roles($actor, ['administrador']);
      $idx = cm_find_index($db['users'], $targetId);
      if ($idx < 0) $sendRead(['error' => 'Usuário não encontrado.'], 404);
      if ($targetId === $actor['id']) $sendRead(['error' => 'Você não pode excluir sua própria conta de administrador conectada.'], 400);
      $db['users'] = array_values(array_filter($db['users'], fn($u) => $u['id'] !== $targetId));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  // =========================================================================
  // SETTINGS (THEME, SITE CMS, INSTRUCTORS HEADER)
  // =========================================================================

  if ($method === 'PATCH' && $path === '/api/settings/theme') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing']);
    if (isset($body['activeTheme']) && in_array($body['activeTheme'], VALID_THEMES, true)) {
      $db['settings']['activeTheme'] = $body['activeTheme'];
    }
    if (isset($body['announcementText']) && is_string($body['announcementText'])) {
      $db['settings']['announcementText'] = cm_str($body['announcementText'], 240);
    }
    if (isset($body['wolfInteractiveEnabled']) && is_bool($body['wolfInteractiveEnabled'])) {
      $db['settings']['wolfInteractiveEnabled'] = $body['wolfInteractiveEnabled'];
    }
    $db['settings']['updatedAt'] = cm_now();
    $commitAndSend($db, ['settings' => $db['settings']]);
  }

  if ($method === 'PATCH' && $path === '/api/settings/site') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $strFields = [
      'announcementText' => 240, 'clubEmail' => 140, 'clubAddress' => 240, 'clubHours' => 120,
      'footerDescription' => 400, 'heroEyebrow' => 140, 'heroTitle' => 140, 'heroSubtitle' => 500,
      'pillarsTitle' => 140, 'pillarsSubtitle' => 240, 'pillarInfraEyebrow' => 100, 'pillarInfraTitle' => 160,
      'pillarInfraDesc' => 450, 'pillarArmariaEyebrow' => 100, 'pillarArmariaTitle' => 160, 'pillarArmariaDesc' => 450,
      'pillarInstructorsTitle' => 160, 'pillarInstructorsDesc' => 450, 'instructorsEyebrow' => 120,
      'instructorsTitle' => 140, 'instructorsSubtitle' => 400, 'infrastructureEyebrow' => 120,
      'infrastructureTitle' => 140, 'infrastructureSubtitle' => 400, 'contactEyebrow' => 120,
      'contactTitle' => 140, 'contactSubtitle' => 400, 'mapAddressLabel' => 180,
    ];
    foreach ($strFields as $k => $max) {
      if (isset($body[$k]) && is_string($body[$k])) $db['settings'][$k] = cm_str($body[$k], $max);
    }
    if (isset($body['clubPhone']) && is_string($body['clubPhone'])) {
      $db['settings']['clubPhone'] = cm_format_phone($body['clubPhone']) ?: cm_str($body['clubPhone'], 32);
    }
    if (isset($body['clubWhatsapp']) && is_string($body['clubWhatsapp'])) {
      $w = preg_replace('/\D+/', '', cm_str($body['clubWhatsapp'], 32));
      if ($w !== '') $db['settings']['clubWhatsapp'] = $w;
    }
    if (isset($body['pillarInfraImageUrl']) && is_string($body['pillarInfraImageUrl'])) {
      $db['settings']['pillarInfraImageUrl'] = cm_url($body['pillarInfraImageUrl'], $db['settings']['pillarInfraImageUrl'] ?? '');
    }
    if (isset($body['pillarArmariaImageUrl']) && is_string($body['pillarArmariaImageUrl'])) {
      $db['settings']['pillarArmariaImageUrl'] = cm_url($body['pillarArmariaImageUrl'], $db['settings']['pillarArmariaImageUrl'] ?? '');
    }
    if (is_array($body['heroStats'] ?? null)) {
      $stats = [];
      foreach (array_slice($body['heroStats'], 0, 8) as $st) {
        if (!is_array($st)) continue;
        $v = cm_str($st['value'] ?? '', 60);
        $l = cm_str($st['label'] ?? '', 140);
        if ($v !== '' || $l !== '') $stats[] = ['value' => $v, 'label' => $l];
      }
      $db['settings']['heroStats'] = $stats;
    }
    if (is_array($body['infrastructureSpaces'] ?? null)) {
      $spaces = [];
      foreach (array_slice($body['infrastructureSpaces'], 0, 20) as $idx => $sp) {
        if (!is_array($sp)) continue;
        $spaces[] = [
          'id' => cm_str($sp['id'] ?? '', 60) ?: cm_id('inf'),
          'title' => cm_str($sp['title'] ?? '', 160) ?: ('Ambiente ' . ($idx + 1)),
          'subtitle' => cm_str($sp['subtitle'] ?? '', 160),
          'description' => cm_str($sp['description'] ?? '', 800),
          'imageUrl' => cm_url($sp['imageUrl'] ?? '', '/src/assets/images/infra_clube_lounges_1796825524459.jpg'),
          'archived' => !empty($sp['archived']),
        ];
      }
      $db['settings']['infrastructureSpaces'] = $spaces;
    }
    $db['settings']['updatedAt'] = cm_now();
    $commitAndSend($db, ['settings' => $db['settings']]);
  }

  if ($method === 'PATCH' && $path === '/api/settings/instructors-header') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador', 'instrutor']);
    if (isset($body['instructorsEyebrow']) && is_string($body['instructorsEyebrow'])) $db['settings']['instructorsEyebrow'] = cm_str($body['instructorsEyebrow'], 120);
    if (isset($body['instructorsTitle']) && is_string($body['instructorsTitle'])) $db['settings']['instructorsTitle'] = cm_str($body['instructorsTitle'], 140);
    if (isset($body['instructorsSubtitle']) && is_string($body['instructorsSubtitle'])) $db['settings']['instructorsSubtitle'] = cm_str($body['instructorsSubtitle'], 400);
    $db['settings']['updatedAt'] = cm_now();
    $commitAndSend($db, ['settings' => $db['settings']]);
  }

  // =========================================================================
  // INSTRUCTORS CRUD
  // =========================================================================

  if ($method === 'POST' && $path === '/api/instructors') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador', 'instrutor']);
    $nome = cm_str($body['nome'] ?? '', 120);
    if (!$nome) $sendRead(['error' => 'Informe o nome do instrutor.'], 400);
    $curriculo = is_array($body['curriculo'] ?? null)
      ? array_values(array_filter(array_map(fn($x) => cm_str($x, 220), $body['curriculo'])))
      : [];
    $inst = [
      'id' => cm_id('inst'),
      'nome' => $nome,
      'especialidade' => cm_str($body['especialidade'] ?? '', 160) ?: 'Instrutor de Tiro',
      'registro' => cm_str($body['registro'] ?? '', 120) ?: 'IAT Credenciado',
      'descricao' => cm_str($body['descricao'] ?? '', 800),
      'curriculo' => $curriculo,
      'fotoUrl' => cm_url($body['fotoUrl'] ?? '', '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg'),
      'archived' => false,
    ];
    $db['instructors'][] = $inst;
    $commitAndSend($db, ['instructor' => $inst], 201);
  }

  if (preg_match('#^/api/instructors/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    if ($method === 'PATCH') {
      $actor = cm_require_auth($db);
      cm_require_roles($actor, ['administrador', 'instrutor']);
      $idx = cm_find_index($db['instructors'], $id);
      if ($idx < 0) $sendRead(['error' => 'Instrutor não encontrado.'], 404);
      $inst = &$db['instructors'][$idx];
      if (isset($body['nome']) && is_string($body['nome']) && trim($body['nome']) !== '') $inst['nome'] = cm_str($body['nome'], 120);
      if (isset($body['especialidade']) && is_string($body['especialidade'])) $inst['especialidade'] = cm_str($body['especialidade'], 160);
      if (isset($body['registro']) && is_string($body['registro'])) $inst['registro'] = cm_str($body['registro'], 120);
      if (isset($body['descricao']) && is_string($body['descricao'])) $inst['descricao'] = cm_str($body['descricao'], 800);
      if (is_array($body['curriculo'] ?? null)) $inst['curriculo'] = array_values(array_filter(array_map(fn($x) => cm_str($x, 220), $body['curriculo'])));
      if (isset($body['fotoUrl']) && is_string($body['fotoUrl']) && trim($body['fotoUrl']) !== '') $inst['fotoUrl'] = cm_url($body['fotoUrl'], $inst['fotoUrl'] ?? '');
      if (isset($body['archived']) && is_bool($body['archived'])) $inst['archived'] = $body['archived'];
      $commitAndSend($db, ['instructor' => $inst]);
    }
    if ($method === 'DELETE') {
      $actor = cm_require_auth($db);
      cm_require_roles($actor, ['administrador']);
      $db['instructors'] = array_values(array_filter($db['instructors'], fn($i) => $i['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  // =========================================================================
  // COURSES, MEDIA & CALENDAR CRUD
  // =========================================================================

  if ($method === 'POST' && $path === '/api/courses') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing']);
    $titulo = cm_str($body['titulo'] ?? '', 140);
    $data = cm_str($body['data'] ?? '', 20);
    if (!$titulo || !$data) $sendRead(['error' => 'Título e data do curso são obrigatórios.'], 400);
    $course = [
      'id' => cm_id('crs'),
      'titulo' => $titulo,
      'categoria' => cm_str($body['categoria'] ?? '', 60) ?: 'Formação',
      'data' => $data,
      'horario' => cm_str($body['horario'] ?? '', 40) ?: '08:30 às 13:00',
      'cargaHoraria' => cm_str($body['cargaHoraria'] ?? '', 40) ?: '5 horas',
      'instrutorNome' => cm_str($body['instrutorNome'] ?? '', 100) ?: 'Equipe Casamata',
      'valorSocio' => cm_num($body['valorSocio'] ?? 0, 0),
      'valorNaoSocio' => cm_num($body['valorNaoSocio'] ?? 0, 0),
      'vagasTotais' => (int)cm_num($body['vagasTotais'] ?? 12, 1, 200),
      'vagasOcupadas' => 0,
      'descricao' => cm_str($body['descricao'] ?? '', 600),
      'imagemUrl' => cm_url($body['imagemUrl'] ?? '', '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg'),
      'status' => in_array($body['status'] ?? '', ['aberto', 'encerrado', 'em-breve'], true) ? $body['status'] : 'aberto',
      'archived' => false,
    ];
    array_unshift($db['courses'], $course);
    $commitAndSend($db, ['course' => $course], 201);
  }

  if (preg_match('#^/api/courses/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing']);
    if ($method === 'PATCH') {
      $idx = cm_find_index($db['courses'], $id);
      if ($idx < 0) $sendRead(['error' => 'Curso não encontrado.'], 404);
      $c = &$db['courses'][$idx];
      if (isset($body['titulo']) && trim((string)$body['titulo']) !== '') $c['titulo'] = cm_str($body['titulo'], 140);
      if (isset($body['categoria'])) $c['categoria'] = cm_str($body['categoria'], 60) ?: $c['categoria'];
      if (isset($body['data']) && trim((string)$body['data']) !== '') $c['data'] = cm_str($body['data'], 20);
      if (isset($body['horario'])) $c['horario'] = cm_str($body['horario'], 40);
      if (isset($body['cargaHoraria'])) $c['cargaHoraria'] = cm_str($body['cargaHoraria'], 40);
      if (isset($body['instrutorNome'])) $c['instrutorNome'] = cm_str($body['instrutorNome'], 100);
      if (array_key_exists('valorSocio', $body)) $c['valorSocio'] = cm_num($body['valorSocio'], 0);
      if (array_key_exists('valorNaoSocio', $body)) $c['valorNaoSocio'] = cm_num($body['valorNaoSocio'], 0);
      if (array_key_exists('vagasTotais', $body)) $c['vagasTotais'] = (int)cm_num($body['vagasTotais'], 1, 200);
      if (isset($body['descricao'])) $c['descricao'] = cm_str($body['descricao'], 600);
      if (isset($body['imagemUrl']) && trim((string)$body['imagemUrl']) !== '') $c['imagemUrl'] = cm_url($body['imagemUrl'], $c['imagemUrl'] ?? '');
      if (in_array($body['status'] ?? '', ['aberto', 'encerrado', 'em-breve'], true)) $c['status'] = $body['status'];
      if (isset($body['archived']) && is_bool($body['archived'])) $c['archived'] = $body['archived'];
      $commitAndSend($db, ['course' => $c]);
    }
    if ($method === 'DELETE') {
      $db['courses'] = array_values(array_filter($db['courses'], fn($c) => $c['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  if ($method === 'POST' && $path === '/api/media') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing', 'armeiro']);
    $titulo = cm_str($body['titulo'] ?? '', 140);
    if (!$titulo) $sendRead(['error' => 'Título da mídia é obrigatório.'], 400);
    $url = cm_url($body['url'] ?? '', '/src/assets/images/hero_estande_tiro_1796825525225.jpg');
    $item = [
      'id' => cm_id('med'),
      'titulo' => $titulo,
      'tipo' => (($body['tipo'] ?? '') === 'video') ? 'video' : 'foto',
      'categoria' => in_array($body['categoria'] ?? '', ['evento', 'armaria', 'estande', 'competicao'], true) ? $body['categoria'] : 'evento',
      'url' => $url,
      'thumbnailUrl' => cm_url($body['thumbnailUrl'] ?? '', $url),
      'data' => cm_str($body['data'] ?? '', 20) ?: gmdate('Y-m-d'),
      'descricao' => cm_str($body['descricao'] ?? '', 400),
      'archived' => false,
    ];
    array_unshift($db['mediaItems'], $item);
    $commitAndSend($db, ['mediaItem' => $item], 201);
  }

  if (preg_match('#^/api/media/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing', 'armeiro']);
    if ($method === 'PATCH') {
      $idx = cm_find_index($db['mediaItems'], $id);
      if ($idx < 0) $sendRead(['error' => 'Mídia não encontrada.'], 404);
      $item = &$db['mediaItems'][$idx];
      if (isset($body['titulo']) && trim((string)$body['titulo']) !== '') $item['titulo'] = cm_str($body['titulo'], 140);
      if (in_array($body['tipo'] ?? '', ['foto', 'video'], true)) $item['tipo'] = $body['tipo'];
      if (in_array($body['categoria'] ?? '', ['evento', 'armaria', 'estande', 'competicao'], true)) $item['categoria'] = $body['categoria'];
      if (isset($body['url']) && trim((string)$body['url']) !== '') {
        $nextUrl = cm_url($body['url'], $item['url']);
        $item['url'] = $nextUrl;
        if (empty($body['thumbnailUrl'])) $item['thumbnailUrl'] = $nextUrl;
      }
      if (isset($body['thumbnailUrl']) && trim((string)$body['thumbnailUrl']) !== '') {
        $item['thumbnailUrl'] = cm_url($body['thumbnailUrl'], $item['thumbnailUrl'] ?? $item['url']);
      }
      if (isset($body['data']) && trim((string)$body['data']) !== '') $item['data'] = cm_str($body['data'], 20);
      if (isset($body['descricao'])) $item['descricao'] = cm_str($body['descricao'], 400);
      if (isset($body['archived']) && is_bool($body['archived'])) $item['archived'] = $body['archived'];
      $commitAndSend($db, ['mediaItem' => $item]);
    }
    if ($method === 'DELETE') {
      $db['mediaItems'] = array_values(array_filter($db['mediaItems'], fn($x) => $x['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  if ($method === 'POST' && $path === '/api/calendar') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing', 'recepcao']);
    $titulo = cm_str($body['titulo'] ?? '', 140);
    $data = cm_str($body['data'] ?? '', 20);
    if (!$titulo || !$data) $sendRead(['error' => 'Informe título e data do evento.'], 400);
    $evt = [
      'id' => cm_id('evt'),
      'titulo' => $titulo,
      'categoria' => in_array($body['categoria'] ?? '', VALID_CAL_CATS, true) ? $body['categoria'] : 'funcionamento',
      'data' => $data,
      'horarioInicio' => cm_str($body['horarioInicio'] ?? '', 10) ?: '09:00',
      'horarioFim' => cm_str($body['horarioFim'] ?? '', 10) ?: '18:00',
      'local' => cm_str($body['local'] ?? '', 120) ?: 'Casamata Betim',
      'descricao' => cm_str($body['descricao'] ?? '', 500),
      'createdBy' => $actor['nome'],
      'archived' => false,
    ];
    $db['calendarEvents'][] = $evt;
    usort($db['calendarEvents'], fn($a, $b) => strcmp($a['data'] ?? '', $b['data'] ?? ''));
    $commitAndSend($db, ['event' => $evt], 201);
  }

  if (preg_match('#^/api/calendar/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing', 'recepcao']);
    if ($method === 'PATCH') {
      $idx = cm_find_index($db['calendarEvents'], $id);
      if ($idx < 0) $sendRead(['error' => 'Evento não encontrado no calendário.'], 404);
      $ev = &$db['calendarEvents'][$idx];
      if (isset($body['titulo']) && trim((string)$body['titulo']) !== '') $ev['titulo'] = cm_str($body['titulo'], 140);
      if (in_array($body['categoria'] ?? '', VALID_CAL_CATS, true)) $ev['categoria'] = $body['categoria'];
      if (isset($body['data']) && trim((string)$body['data']) !== '') $ev['data'] = cm_str($body['data'], 20);
      if (isset($body['horarioInicio'])) $ev['horarioInicio'] = cm_str($body['horarioInicio'], 10);
      if (isset($body['horarioFim'])) $ev['horarioFim'] = cm_str($body['horarioFim'], 10);
      if (isset($body['local'])) $ev['local'] = cm_str($body['local'], 120);
      if (isset($body['descricao'])) $ev['descricao'] = cm_str($body['descricao'], 500);
      if (isset($body['archived']) && is_bool($body['archived'])) $ev['archived'] = $body['archived'];
      usort($db['calendarEvents'], fn($a, $b) => strcmp($a['data'] ?? '', $b['data'] ?? ''));
      $commitAndSend($db, ['event' => $ev]);
    }
    if ($method === 'DELETE') {
      $db['calendarEvents'] = array_values(array_filter($db['calendarEvents'], fn($e) => $e['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  // =========================================================================
  // STORE PRODUCTS CRUD
  // =========================================================================

  $sanitizeGallery = function ($raw): array {
    if (!is_array($raw)) return [];
    $out = [];
    foreach (array_slice($raw, 0, 16) as $item) {
      if (!is_array($item)) continue;
      $url = cm_url($item['url'] ?? '', '');
      if ($url === '') continue;
      $isVid = (($item['tipo'] ?? '') === 'video')
        || preg_match('/\.(mp4|webm|ogg|mov)(\?|#|$)/i', $url)
        || str_starts_with($url, 'data:video/');
      $entry = [
        'id' => cm_str($item['id'] ?? '', 40) ?: cm_id('gmed'),
        'url' => $url,
        'tipo' => $isVid ? 'video' : 'foto',
      ];
      $leg = cm_str($item['legenda'] ?? '', 120);
      if ($leg !== '') $entry['legenda'] = $leg;
      $out[] = $entry;
    }
    return $out;
  };

  $sanitizeFeatures = function ($raw): array {
    if (!is_array($raw)) return [];
    $out = [];
    foreach (array_slice($raw, 0, 30) as $item) {
      if (!is_array($item)) continue;
      $label = cm_str($item['label'] ?? '', 80);
      $valor = cm_str($item['valor'] ?? '', 220);
      if ($label !== '' && $valor !== '') {
        $out[] = ['label' => $label, 'valor' => $valor];
      }
    }
    return $out;
  };

  $sanitizeSizes = function ($raw): array {
    if (!is_array($raw)) return [];
    $seen = [];
    $out = [];
    foreach (array_slice($raw, 0, 24) as $item) {
      $val = cm_str($item, 28);
      if ($val === '') continue;
      $k = strtolower($val);
      if (isset($seen[$k])) continue;
      $seen[$k] = true;
      $out[] = $val;
    }
    return $out;
  };

  $sanitizeColors = function ($raw): array {
    if (!is_array($raw)) return [];
    $seen = [];
    $out = [];
    foreach (array_slice($raw, 0, 20) as $item) {
      if (!is_array($item)) continue;
      $nome = cm_str($item['nome'] ?? '', 48);
      $hexRaw = cm_str($item['hex'] ?? '', 12);
      $hex = preg_match('/^#[0-9A-Fa-f]{6}$/', $hexRaw) ? strtoupper($hexRaw) : '#18181B';
      if ($nome === '') continue;
      $k = strtolower($nome) . '|' . $hex;
      if (isset($seen[$k])) continue;
      $seen[$k] = true;
      $out[] = ['nome' => $nome, 'hex' => $hex];
    }
    return $out;
  };

  if ($method === 'POST' && $path === '/api/store') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['venda', 'armeiro', 'recepcao']);
    $roles = $actor['roles'] ?? [];
    $isAdmin = in_array('administrador', $roles, true);
    $isVenda = in_array('venda', $roles, true);
    $isRecepcao = in_array('recepcao', $roles, true);
    $isArmeiro = in_array('armeiro', $roles, true);
    $canAny = $isAdmin || $isVenda || $isRecepcao;

    $categoria = in_array($body['categoria'] ?? '', VALID_STORE_CATS, true) ? $body['categoria'] : 'Equipamentos';
    if (!$canAny && $isArmeiro) {
      $categoria = (($body['categoria'] ?? '') === 'Peças de Armaria') ? 'Peças de Armaria' : 'Serviços de Armaria';
    }
    $nome = cm_str($body['nome'] ?? '', 140);
    $preco = cm_num($body['preco'] ?? 0, 0);
    $visivel = array_key_exists('visivelNaLoja', $body) ? (bool)$body['visivelNaLoja'] : true;
    if (!$nome || $preco < 0) $sendRead(['error' => 'Informe nome do produto/serviço/peça e preço válido.'], 400);
    if ($preco <= 0 && $visivel) $sendRead(['error' => 'Informe um preço maior que zero para itens visíveis na loja.'], 400);

    $promo = (isset($body['precoPromocional']) && $body['precoPromocional'] !== '' && (float)$body['precoPromocional'] > 0)
      ? cm_num($body['precoPromocional'], 0)
      : null;
    $formas = is_array($body['formasPagamento'] ?? null)
      ? array_values(array_filter(array_map(fn($f) => cm_str($f, 40), $body['formasPagamento'])))
      : ['PIX', 'Cartão de Crédito', 'Débito'];

    $subcat = cm_str($body['subcategoria'] ?? '', 80);
    $garantia = cm_str($body['garantia'] ?? '', 1200) ?: 'Garantia legal de 90 dias + suporte técnico oficial Casamata.';

    $prod = [
      'id' => cm_id('prd'),
      'nome' => $nome,
      'categoria' => $categoria,
      'subcategoria' => $subcat !== '' ? $subcat : null,
      'descricao' => cm_str($body['descricao'] ?? '', 2500),
      'preco' => $preco,
      'fotoUrl' => cm_url(
        $body['fotoUrl'] ?? '',
        ($categoria === 'Serviços de Armaria' || $categoria === 'Peças de Armaria')
          ? '/src/assets/images/armaria_bancada_servico_1796825526444.jpg'
          : '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg'
      ),
      'galeriaMidia' => $sanitizeGallery($body['galeriaMidia'] ?? []),
      'caracteristicas' => $sanitizeFeatures($body['caracteristicas'] ?? []),
      'tamanhos' => $sanitizeSizes($body['tamanhos'] ?? []),
      'cores' => $sanitizeColors($body['cores'] ?? []),
      'garantia' => $garantia,
      'avaliacoes' => [],
      'formasPagamento' => count($formas) > 0 ? $formas : ['PIX', 'Cartão'],
      'estoque' => (int)cm_num($body['estoque'] ?? 0, 0, 100000),
      'destaque' => $visivel ? !empty($body['destaque']) : false,
      'visivelNaLoja' => $visivel,
      'calibreOuEspecificacao' => cm_str($body['calibreOuEspecificacao'] ?? '', 80),
      'sku' => cm_str($body['sku'] ?? '', 40) ?: ('CM-' . str_pad((string)(count($db['storeProducts']) + 1), 4, '0', STR_PAD_LEFT)),
      'pesoKg' => cm_num($body['pesoKg'] ?? 0, 0.05, 500) ?: ($categoria === 'Armas' ? 1.8 : 0.5),
      'alturaCm' => cm_num($body['alturaCm'] ?? 12, 1, 200),
      'larguraCm' => cm_num($body['larguraCm'] ?? 18, 1, 200),
      'comprimentoCm' => cm_num($body['comprimentoCm'] ?? 24, 1, 200),
      'produtoControlado' => is_bool($body['produtoControlado'] ?? null) ? $body['produtoControlado'] : ($categoria === 'Armas' || $categoria === 'Munições'),
      'criadoPorRole' => $isAdmin ? 'administrador' : ($isVenda ? 'venda' : ($isRecepcao ? 'recepcao' : 'armeiro')),
      'createdAt' => cm_now(),
    ];
    if ($promo !== null) $prod['precoPromocional'] = $promo;
    if ($prod['subcategoria'] === null) unset($prod['subcategoria']);

    array_unshift($db['storeProducts'], $prod);
    $commitAndSend($db, ['product' => $prod], 201);
  }

  if ($method === 'POST' && preg_match('#^/api/store/([^/]+)/reviews$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    $idx = cm_find_index($db['storeProducts'], $id);
    if ($idx < 0) $sendRead(['error' => 'Produto não encontrado.'], 404);

    $nota = (int)round((float)($body['nota'] ?? 0));
    $titulo = cm_str($body['titulo'] ?? '', 120);
    $comentario = cm_str($body['comentario'] ?? '', 1000);
    if ($nota < 1 || $nota > 5) $sendRead(['error' => 'Selecione uma nota entre 1 e 5 estrelas.'], 400);
    if (strlen($comentario) < 4) $sendRead(['error' => 'Escreva um comentário com pelo menos 4 caracteres.'], 400);

    $cpfDigits = (string)preg_replace('/\D+/', '', (string)($actor['cpf'] ?? ''));
    $verified = false;
    foreach ($db['ecommerceOrders'] ?? [] as $ord) {
      if (($ord['status'] ?? '') === 'cancelado') continue;
      $sameBuyer = (($ord['userId'] ?? '') === $actor['id'])
        || (strlen($cpfDigits) === 11 && preg_replace('/\D+/', '', (string)($ord['clienteCpf'] ?? '')) === $cpfDigits);
      if (!$sameBuyer) continue;
      foreach ($ord['items'] ?? [] as $it) {
        if (($it['productId'] ?? '') === $id) {
          $verified = true;
          break 2;
        }
      }
    }

    $review = [
      'id' => cm_id('rev'),
      'userId' => $actor['id'],
      'autorNome' => $actor['nome'],
      'nota' => $nota,
      'comentario' => $comentario,
      'compraVerificada' => $verified,
      'createdAt' => cm_now(),
    ];
    if ($titulo !== '') $review['titulo'] = $titulo;

    if (!isset($db['storeProducts'][$idx]['avaliacoes']) || !is_array($db['storeProducts'][$idx]['avaliacoes'])) {
      $db['storeProducts'][$idx]['avaliacoes'] = [];
    }
    array_unshift($db['storeProducts'][$idx]['avaliacoes'], $review);
    $commitAndSend($db, ['review' => $review, 'product' => $db['storeProducts'][$idx]], 201);
  }

  if ($method === 'DELETE' && preg_match('#^/api/store/([^/]+)/reviews/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $revId = $m[2];
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador', 'venda']);
    $idx = cm_find_index($db['storeProducts'], $id);
    if ($idx < 0) $sendRead(['error' => 'Produto não encontrado.'], 404);
    $db['storeProducts'][$idx]['avaliacoes'] = array_values(
      array_filter($db['storeProducts'][$idx]['avaliacoes'] ?? [], fn($r) => ($r['id'] ?? '') !== $revId)
    );
    $commitAndSend($db, ['ok' => true, 'product' => $db['storeProducts'][$idx]]);
  }

  if (preg_match('#^/api/store/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['venda', 'armeiro', 'recepcao']);
    $idx = cm_find_index($db['storeProducts'], $id);
    if ($idx < 0) $sendRead(['error' => 'Item não encontrado.'], 404);
    $roles = $actor['roles'] ?? [];
    $canAny = in_array('administrador', $roles, true) || in_array('venda', $roles, true) || in_array('recepcao', $roles, true);
    $isArmaria = in_array($db['storeProducts'][$idx]['categoria'] ?? '', ['Serviços de Armaria', 'Peças de Armaria'], true);

    if ($method === 'PATCH') {
      if (!$canAny && !$isArmaria) $sendRead(['error' => 'Armeiro só pode editar serviços e peças de armaria.'], 403);
      $p = &$db['storeProducts'][$idx];
      if (isset($body['nome']) && trim((string)$body['nome']) !== '') $p['nome'] = cm_str($body['nome'], 140);
      if (isset($body['categoria']) && in_array($body['categoria'], VALID_STORE_CATS, true)) {
        if ($canAny || in_array($body['categoria'], ['Serviços de Armaria', 'Peças de Armaria'], true)) $p['categoria'] = $body['categoria'];
      }
      if (isset($body['subcategoria']) && is_string($body['subcategoria'])) {
        $sub = cm_str($body['subcategoria'], 80);
        if ($sub === '') unset($p['subcategoria']);
        else $p['subcategoria'] = $sub;
      }
      if (isset($body['calibreOuEspecificacao'])) $p['calibreOuEspecificacao'] = cm_str($body['calibreOuEspecificacao'], 80);
      if (isset($body['sku']) && trim((string)$body['sku']) !== '') $p['sku'] = cm_str($body['sku'], 40);
      if (array_key_exists('pesoKg', $body)) $p['pesoKg'] = cm_num($body['pesoKg'], 0.05, 500);
      if (array_key_exists('alturaCm', $body)) $p['alturaCm'] = cm_num($body['alturaCm'], 1, 200);
      if (array_key_exists('larguraCm', $body)) $p['larguraCm'] = cm_num($body['larguraCm'], 1, 200);
      if (array_key_exists('comprimentoCm', $body)) $p['comprimentoCm'] = cm_num($body['comprimentoCm'], 1, 200);
      if (isset($body['produtoControlado']) && is_bool($body['produtoControlado'])) $p['produtoControlado'] = $body['produtoControlado'];
      if (isset($body['descricao'])) $p['descricao'] = cm_str($body['descricao'], 2500);
      if (isset($body['garantia']) && is_string($body['garantia'])) $p['garantia'] = cm_str($body['garantia'], 1200);
      if (is_array($body['galeriaMidia'] ?? null)) $p['galeriaMidia'] = $sanitizeGallery($body['galeriaMidia']);
      if (is_array($body['caracteristicas'] ?? null)) $p['caracteristicas'] = $sanitizeFeatures($body['caracteristicas']);
      if (is_array($body['tamanhos'] ?? null)) $p['tamanhos'] = $sanitizeSizes($body['tamanhos']);
      if (is_array($body['cores'] ?? null)) $p['cores'] = $sanitizeColors($body['cores']);
      if (array_key_exists('preco', $body)) $p['preco'] = cm_num($body['preco'], 0);
      if (array_key_exists('precoPromocional', $body)) {
        if ($body['precoPromocional'] === '' || $body['precoPromocional'] === null || (float)$body['precoPromocional'] <= 0) {
          unset($p['precoPromocional']);
        } else {
          $p['precoPromocional'] = cm_num($body['precoPromocional'], 0);
        }
      }
      if (array_key_exists('estoque', $body)) $p['estoque'] = (int)cm_num($body['estoque'], 0, 100000);
      if (isset($body['visivelNaLoja']) && is_bool($body['visivelNaLoja'])) {
        $p['visivelNaLoja'] = $body['visivelNaLoja'];
        if (!$body['visivelNaLoja']) $p['destaque'] = false;
      }
      if (isset($body['destaque']) && is_bool($body['destaque'])) $p['destaque'] = ($p['visivelNaLoja'] ?? true) === false ? false : $body['destaque'];
      if (is_array($body['formasPagamento'] ?? null)) {
        $fp = array_values(array_filter(array_map(fn($f) => cm_str($f, 40), $body['formasPagamento'])));
        if (count($fp) > 0) $p['formasPagamento'] = $fp;
      }
      if (isset($body['fotoUrl']) && trim((string)$body['fotoUrl']) !== '') $p['fotoUrl'] = cm_url($body['fotoUrl'], $p['fotoUrl'] ?? '');
      $commitAndSend($db, ['product' => $p]);
    }
    if ($method === 'DELETE') {
      if (!$canAny && !$isArmaria) $sendRead(['error' => 'Armeiro só pode remover serviços e peças de armaria.'], 403);
      $db['storeProducts'] = array_values(array_filter($db['storeProducts'], fn($p) => $p['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  // =========================================================================
  // ARMARIA SCHEDULES & ORDERS
  // =========================================================================

  if (preg_match('#^/api/armaria/schedules/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    if ($method === 'PATCH') {
      cm_require_roles($actor, ['armeiro']);
      $idx = cm_find_index($db['gunsmithSchedules'], $id);
      if ($idx < 0) $sendRead(['error' => 'Agendamento não encontrado.'], 404);
      $s = &$db['gunsmithSchedules'][$idx];
      if (in_array($body['status'] ?? '', ['pendente', 'orcado', 'agendado', 'concluido'], true)) $s['status'] = $body['status'];
      if (isset($body['servicoDesejado']) && trim((string)$body['servicoDesejado']) !== '') $s['servicoDesejado'] = cm_str($body['servicoDesejado'], 200);
      if (isset($body['modeloArma']) && trim((string)$body['modeloArma']) !== '') $s['modeloArma'] = cm_str($body['modeloArma'], 120);
      if (isset($body['calibre'])) $s['calibre'] = cm_str($body['calibre'], 40);
      if (isset($body['dataPreferencial'])) $s['dataPreferencial'] = cm_str($body['dataPreferencial'], 20);
      if (isset($body['observacoes'])) $s['observacoes'] = cm_str($body['observacoes'], 500);
      if (array_key_exists('valorEstimado', $body)) $s['valorEstimado'] = cm_num($body['valorEstimado'], 0);
      $commitAndSend($db, ['schedule' => $s]);
    }
    if ($method === 'DELETE') {
      cm_require_roles($actor, ['administrador']);
      $db['gunsmithSchedules'] = array_values(array_filter($db['gunsmithSchedules'], fn($s) => $s['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  if ($method === 'POST' && $path === '/api/armaria/orders') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['armeiro']);
    $dataEntrada = cm_str($body['dataEntrada'] ?? '', 20) ?: gmdate('Y-m-d');
    $horaEntrada = cm_str($body['horaEntrada'] ?? '', 10) ?: gmdate('H:i');
    $cpf = cm_str($body['cpf'] ?? '', 24);
    $nomeProprietario = cm_str($body['nomeProprietario'] ?? '', 140);
    $servicos = cm_str($body['servicos'] ?? '', 200);
    if (!$cpf || !$nomeProprietario || !$servicos) {
      $sendRead(['error' => 'CPF, Nome do Proprietário da Arma e Serviços são obrigatórios.'], 400);
    }
    $order = [
      'id' => cm_id('gord'),
      'dataEntrada' => $dataEntrada,
      'horaEntrada' => $horaEntrada,
      'cpf' => $cpf,
      'nomeProprietario' => $nomeProprietario,
      'acessoriosInseridos' => cm_str($body['acessoriosInseridos'] ?? '', 300),
      'carregadores' => cm_str($body['carregadores'] ?? '', 100),
      'craf' => cm_str($body['craf'] ?? '', 80),
      'sigma' => cm_str($body['sigma'] ?? '', 80),
      'sinarm' => cm_str($body['sinarm'] ?? '', 80),
      'guia' => cm_str($body['guia'] ?? '', 80),
      'porte' => cm_str($body['porte'] ?? '', 80),
      'servicos' => $servicos,
      'valorServico' => cm_num($body['valorServico'] ?? 0, 0),
      'descricaoServico' => cm_str($body['descricaoServico'] ?? '', 800),
      'dataEntrega' => cm_str($body['dataEntrega'] ?? '', 20),
      'status' => 'Entrada',
      'movimentacoes' => [[
        'dataHora' => $dataEntrada . ' ' . $horaEntrada,
        'status' => 'Entrada',
        'observacao' => 'Registro inicial de entrada na armaria.',
        'responsavel' => $actor['nome'],
      ]],
      'createdAt' => cm_now(),
    ];
    $foto = cm_url($body['fotoUrl'] ?? '', '');
    if ($foto !== '') $order['fotoUrl'] = $foto;
    array_unshift($db['gunsmithOrders'], $order);
    $commitAndSend($db, ['order' => $order], 201);
  }

  if (preg_match('#^/api/armaria/orders/([^/]+)/move$#', $path, $m) && $method === 'PATCH') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['armeiro']);
    $idx = cm_find_index($db['gunsmithOrders'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Ordem de armaria não encontrada.'], 404);
    $ord = &$db['gunsmithOrders'][$idx];
    $status = in_array($body['status'] ?? '', VALID_GUNSMITH_STATUSES, true) ? $body['status'] : $ord['status'];
    $obs = cm_str($body['observacao'] ?? '', 300) ?: ('Status atualizado para ' . $status . '.');
    if (isset($body['dataEntrega']) && trim((string)$body['dataEntrega']) !== '') $ord['dataEntrega'] = cm_str($body['dataEntrega'], 20);
    $ord['status'] = $status;
    $ord['movimentacoes'][] = [
      'dataHora' => gmdate('Y-m-d H:i'),
      'status' => $status,
      'observacao' => $obs,
      'responsavel' => $actor['nome'],
    ];
    $commitAndSend($db, ['order' => $ord]);
  }

  if (preg_match('#^/api/armaria/orders/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    if ($method === 'PATCH') {
      cm_require_roles($actor, ['armeiro']);
      $idx = cm_find_index($db['gunsmithOrders'], $id);
      if ($idx < 0) $sendRead(['error' => 'Ordem de armaria não encontrada.'], 404);
      $ord = &$db['gunsmithOrders'][$idx];
      foreach (['dataEntrada' => 20, 'horaEntrada' => 10, 'nomeProprietario' => 140, 'acessoriosInseridos' => 300, 'carregadores' => 100, 'craf' => 80, 'sigma' => 80, 'sinarm' => 80, 'guia' => 80, 'porte' => 80, 'servicos' => 200, 'descricaoServico' => 800, 'dataEntrega' => 20] as $k => $max) {
        if (isset($body[$k]) && is_string($body[$k])) $ord[$k] = cm_str($body[$k], $max);
      }
      if (isset($body['cpf']) && trim((string)$body['cpf']) !== '') $ord['cpf'] = cm_format_cpf($body['cpf']) ?: cm_str($body['cpf'], 24);
      if (array_key_exists('valorServico', $body)) $ord['valorServico'] = cm_num($body['valorServico'], 0);
      if (isset($body['fotoUrl']) && is_string($body['fotoUrl'])) {
        $f = trim($body['fotoUrl']);
        if ($f === '') unset($ord['fotoUrl']);
        else $ord['fotoUrl'] = cm_url($f, $ord['fotoUrl'] ?? '');
      }
      $ord['movimentacoes'][] = [
        'dataHora' => gmdate('Y-m-d H:i'),
        'status' => $ord['status'],
        'observacao' => 'Dados da ordem de serviço / arma atualizados.',
        'responsavel' => $actor['nome'],
      ];
      $commitAndSend($db, ['order' => $ord]);
    }
    if ($method === 'DELETE') {
      cm_require_roles($actor, ['administrador']);
      $db['gunsmithOrders'] = array_values(array_filter($db['gunsmithOrders'], fn($o) => $o['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  // =========================================================================
  // MATERIAIS E SERVIÇOS + ENTRADAS DE ESTOQUE
  // =========================================================================

  if ($method === 'POST' && $path === '/api/consumption-items') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['instrutor', 'armeiro']);
    $nome = cm_str($body['nome'] ?? '', 140);
    if (!$nome) $sendRead(['error' => 'Informe o nome do material ou serviço.'], 400);
    $roles = $actor['roles'] ?? [];
    $defaultSector = (in_array('armeiro', $roles, true) && !in_array('instrutor', $roles, true) && !in_array('administrador', $roles, true)) ? 'armaria' : 'estande';
    $setor = in_array($body['setor'] ?? '', ['armaria', 'estande'], true) ? $body['setor'] : $defaultSector;
    if (!cm_can_manage_sector($actor, $setor)) {
      $sendRead(['error' => $setor === 'armaria' ? 'Apenas o Armeiro ou Administrador podem cadastrar produtos e serviços da Armaria.' : 'Apenas Instrutores ou Administrador podem cadastrar produtos e serviços do Estande.'], 403);
    }
    $tipo = in_array($body['tipoRegistro'] ?? '', ['consumo', 'servico'], true)
      ? $body['tipoRegistro']
      : (isset($body['consumivel']) && $body['consumivel'] === false ? 'servico' : 'consumo');
    $item = [
      'id' => cm_id('cit'),
      'nome' => $nome,
      'setor' => $setor,
      'tipoRegistro' => $tipo,
      'valorSocio' => cm_num($body['valorSocio'] ?? 0, 0),
      'valorVisitante' => cm_num($body['valorVisitante'] ?? 0, 0),
      'valorConvidado' => cm_num($body['valorConvidado'] ?? 0, 0),
      'estoque' => (int)floor(cm_num($body['estoque'] ?? 0, 0, 1000000)),
      'consumivel' => $tipo === 'consumo',
      'categoria' => cm_str($body['categoria'] ?? '', 60) ?: ($setor === 'armaria' ? ($tipo === 'servico' ? 'Serviço de Armaria' : 'Insumos de Armaria') : ($tipo === 'servico' ? 'Serviço de Estande' : 'Munição')),
      'createdBy' => $actor['nome'],
    ];
    $foto = cm_url($body['fotoUrl'] ?? '', '');
    if ($foto !== '') $item['fotoUrl'] = $foto;
    $desc = cm_str($body['descricao'] ?? '', 500);
    if ($desc !== '') $item['descricao'] = $desc;
    array_unshift($db['consumptionItems'], $item);
    $commitAndSend($db, ['item' => $item], 201);
  }

  if (preg_match('#^/api/consumption-items/([^/]+)/stock-entries$#', $path, $m) && $method === 'POST') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['instrutor', 'armeiro']);
    $idx = cm_find_index($db['consumptionItems'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Produto não encontrado para entrada de estoque.'], 404);
    $item = &$db['consumptionItems'][$idx];
    $sector = (($item['setor'] ?? '') === 'armaria') ? 'armaria' : 'estande';
    if (!cm_can_manage_sector($actor, $sector)) {
      $sendRead(['error' => 'Sem permissão para dar entrada neste setor.'], 403);
    }
    $qtd = (int)floor((float)($body['quantidade'] ?? 0));
    if ($qtd < 1 || $qtd > 100000) $sendRead(['error' => 'Informe uma quantidade válida (mínimo 1) para dar entrada no estoque.'], 400);
    $ant = (int)($item['estoque'] ?? 0);
    $novo = $ant + $qtd;
    $item['estoque'] = $novo;
    $brTs = time() - 3 * 3600;
    $entry = [
      'id' => cm_id('ste'),
      'itemId' => $item['id'],
      'itemNome' => $item['nome'],
      'setor' => $sector,
      'quantidade' => $qtd,
      'estoqueAnterior' => $ant,
      'estoqueNovo' => $novo,
      'data' => gmdate('Y-m-d', $brTs),
      'hora' => gmdate('H:i:s', $brTs),
      'usuarioId' => $actor['id'],
      'usuarioNome' => $actor['nome'],
      'createdAt' => cm_now(),
    ];
    $obs = cm_str($body['observacao'] ?? '', 240);
    if ($obs !== '') $entry['observacao'] = $obs;
    array_unshift($db['stockEntries'], $entry);
    $commitAndSend($db, ['entry' => $entry, 'item' => $item], 201);
  }

  if (preg_match('#^/api/consumption-items/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['instrutor', 'armeiro']);
    $idx = cm_find_index($db['consumptionItems'], $id);
    if ($idx < 0) $sendRead(['error' => 'Material ou serviço não encontrado.'], 404);
    $sector = (($db['consumptionItems'][$idx]['setor'] ?? '') === 'armaria') ? 'armaria' : 'estande';
    if (!cm_can_manage_sector($actor, $sector)) $sendRead(['error' => 'Sem permissão para alterar itens deste setor.'], 403);

    if ($method === 'PATCH') {
      $item = &$db['consumptionItems'][$idx];
      if (in_array($body['setor'] ?? '', ['armaria', 'estande'], true)) {
        if (!cm_can_manage_sector($actor, $body['setor'])) $sendRead(['error' => 'Sem permissão para mover para o setor selecionado.'], 403);
        $item['setor'] = $body['setor'];
      }
      if (isset($body['nome']) && trim((string)$body['nome']) !== '') $item['nome'] = cm_str($body['nome'], 140);
      if (isset($body['categoria']) && trim((string)$body['categoria']) !== '') $item['categoria'] = cm_str($body['categoria'], 60);
      if (array_key_exists('valorSocio', $body)) $item['valorSocio'] = cm_num($body['valorSocio'], 0);
      if (array_key_exists('valorVisitante', $body)) $item['valorVisitante'] = cm_num($body['valorVisitante'], 0);
      if (array_key_exists('valorConvidado', $body)) $item['valorConvidado'] = cm_num($body['valorConvidado'], 0);
      if (array_key_exists('estoque', $body)) $item['estoque'] = (int)floor(cm_num($body['estoque'], 0, 1000000));
      if (in_array($body['tipoRegistro'] ?? '', ['consumo', 'servico'], true)) {
        $item['tipoRegistro'] = $body['tipoRegistro'];
        $item['consumivel'] = $body['tipoRegistro'] === 'consumo';
      } elseif (isset($body['consumivel']) && is_bool($body['consumivel'])) {
        $item['consumivel'] = $body['consumivel'];
        $item['tipoRegistro'] = $body['consumivel'] ? 'consumo' : 'servico';
      }
      if (isset($body['fotoUrl']) && is_string($body['fotoUrl'])) {
        $f = cm_url($body['fotoUrl'], '');
        if ($f === '') unset($item['fotoUrl']);
        else $item['fotoUrl'] = $f;
      }
      if (isset($body['descricao']) && is_string($body['descricao'])) {
        $d = cm_str($body['descricao'], 500);
        if ($d === '') unset($item['descricao']);
        else $item['descricao'] = $d;
      }
      $commitAndSend($db, ['item' => $item]);
    }
    if ($method === 'DELETE') {
      $db['consumptionItems'] = array_values(array_filter($db['consumptionItems'], fn($i) => $i['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  // =========================================================================
  // COMANDAS
  // =========================================================================

  if ($method === 'POST' && $path === '/api/comandas') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['recepcao', 'instrutor']);
    $clientType = in_array($body['clientType'] ?? '', ['filiado', 'visitante', 'convidado'], true) ? $body['clientType'] : 'filiado';
    $cmd = [
      'id' => cm_id('cmd'),
      'numero' => 'CMD-' . gmdate('Y') . '-' . str_pad((string)(count($db['comandas']) + 101), 4, '0', STR_PAD_LEFT),
      'clientType' => $clientType,
      'openedAt' => cm_now(),
      'openedByUserId' => $actor['id'],
      'openedByName' => $actor['nome'],
      'status' => 'aberta',
      'items' => [],
      'total' => 0,
    ];
    if ($clientType === 'filiado') {
      $fIdx = cm_find_index($db['users'], (string)($body['filiadoId'] ?? ''));
      if ($fIdx < 0 || !in_array('filiado', $db['users'][$fIdx]['roles'] ?? [], true)) {
        $sendRead(['error' => 'Selecione um filiado válido.'], 400);
      }
      $f = $db['users'][$fIdx];
      $cmd['filiadoId'] = $f['id'];
      $cmd['clienteNome'] = $f['nome'];
      $cmd['clienteCpf'] = $f['cpf'];
      $cmd['clienteTelefone'] = $f['telefone'] ?? '';
      if (!empty($f['numeroFiliacao'])) $cmd['numeroFiliacao'] = $f['numeroFiliacao'];
    } else {
      $cNome = cm_str($body['clienteNome'] ?? '', 120);
      $cCpf = cm_str($body['clienteCpf'] ?? '', 24);
      if (!$cNome || !$cCpf) $sendRead(['error' => 'Informe nome completo e CPF do visitante/convidado.'], 400);
      $cmd['clienteNome'] = $cNome;
      $cmd['clienteCpf'] = $cCpf;
      $cmd['clienteTelefone'] = cm_str($body['clienteTelefone'] ?? '', 32);
      $doc = cm_str($body['clienteDocumento'] ?? '', 40);
      if ($doc !== '') $cmd['clienteDocumento'] = $doc;
      if ($clientType === 'convidado') {
        $sIdx = cm_find_index($db['users'], (string)($body['linkedFiliadoId'] ?? ''));
        if ($sIdx < 0 || !in_array('filiado', $db['users'][$sIdx]['roles'] ?? [], true)) {
          $sendRead(['error' => 'Convidados devem obrigatoriamente estar vinculados a um filiado.'], 400);
        }
        $cmd['linkedFiliadoId'] = $db['users'][$sIdx]['id'];
        $cmd['linkedFiliadoNome'] = $db['users'][$sIdx]['nome'];
      }
    }
    array_unshift($db['comandas'], $cmd);
    $commitAndSend($db, ['comanda' => $cmd], 201);
  }

  if (preg_match('#^/api/comandas/([^/]+)/claim$#', $path, $m) && $method === 'POST') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['instrutor']);
    $idx = cm_find_index($db['comandas'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Comanda não encontrada.'], 404);
    $cmd = &$db['comandas'][$idx];
    if (($cmd['status'] ?? '') === 'fechada') $sendRead(['error' => 'Esta comanda já foi fechada.'], 400);
    if (!empty($cmd['assignedInstructorId']) && $cmd['assignedInstructorId'] !== $actor['id'] && !in_array('administrador', $actor['roles'] ?? [], true)) {
      $sendRead(['error' => 'Esta comanda já está sob gestão de outro instrutor.'], 409);
    }
    $cmd['status'] = 'em-atendimento';
    $cmd['assignedInstructorId'] = $actor['id'];
    $cmd['assignedInstructorName'] = $actor['nome'];
    $cmd['assignedAt'] = cm_now();
    $commitAndSend($db, ['comanda' => $cmd]);
  }

  if (preg_match('#^/api/comandas/([^/]+)/release$#', $path, $m) && $method === 'POST') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['instrutor', 'recepcao']);
    $idx = cm_find_index($db['comandas'], $m[1]);
    if ($idx < 0 || ($db['comandas'][$idx]['status'] ?? '') === 'fechada') $sendRead(['error' => 'Comanda aberta não encontrada.'], 404);
    $cmd = &$db['comandas'][$idx];
    if (!empty($cmd['assignedInstructorId']) && $cmd['assignedInstructorId'] !== $actor['id'] && !cm_has_any_role($actor, ['recepcao'])) {
      $sendRead(['error' => 'Apenas o instrutor responsável ou a recepção podem liberar esta comanda.'], 403);
    }
    $cmd['status'] = 'aberta';
    unset($cmd['assignedInstructorId'], $cmd['assignedInstructorName'], $cmd['assignedAt']);
    $commitAndSend($db, ['comanda' => $cmd]);
  }

  if (preg_match('#^/api/comandas/([^/]+)/items$#', $path, $m) && $method === 'POST') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['instrutor', 'recepcao', 'armeiro', 'venda']);
    $idx = cm_find_index($db['comandas'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Comanda não encontrada.'], 404);
    $cmd = &$db['comandas'][$idx];
    if (($cmd['status'] ?? '') === 'fechada') $sendRead(['error' => 'Não é possível lançar itens em uma comanda fechada.'], 400);

    $roles = $actor['roles'] ?? [];
    $isAdmin = in_array('administrador', $roles, true);
    $canBypass = cm_has_any_role($actor, ['recepcao', 'armeiro', 'venda']);
    if (!empty($cmd['assignedInstructorId']) && $cmd['assignedInstructorId'] !== $actor['id'] && !$canBypass) {
      $sendRead(['error' => 'Comanda atribuída a outro instrutor.'], 403);
    }

    $qtd = (int)floor(cm_num($body['quantidade'] ?? 1, 1, 5000));
    $storeProductId = trim((string)($body['storeProductId'] ?? ''));

    if ($storeProductId !== '') {
      $pIdx = cm_find_index($db['storeProducts'], $storeProductId);
      if ($pIdx < 0) $sendRead(['error' => 'Produto, peça ou serviço da loja/armaria não encontrado.'], 404);
      $prod = &$db['storeProducts'][$pIdx];
      $isArmaria = in_array($prod['categoria'] ?? '', ['Serviços de Armaria', 'Peças de Armaria'], true);
      $canBill = $isAdmin || in_array('venda', $roles, true) || in_array('recepcao', $roles, true) || (in_array('armeiro', $roles, true) && $isArmaria);
      if (!$canBill) $sendRead(['error' => 'Apenas Venda, Recepção ou Administrador podem lançar produtos da Loja Online na comanda.'], 403);
      $isService = ($prod['categoria'] ?? '') === 'Serviços de Armaria';
      if (!$isService && ($prod['estoque'] ?? 0) < $qtd) {
        $sendRead(['error' => "Estoque insuficiente para {$prod['nome']} (disponível: {$prod['estoque']})."], 400);
      }
      $unit = cm_effective_price($prod);
      $sub = round($unit * $qtd, 2);
      if (!$isService) $prod['estoque'] = max(0, (int)$prod['estoque'] - $qtd);
      $cmd['items'][] = [
        'id' => cm_id('cli'),
        'consumptionItemId' => '',
        'storeProductId' => $prod['id'],
        'sourceType' => 'store',
        'nomeProduto' => $prod['nome'] . ' (' . $prod['categoria'] . ')',
        'quantidade' => $qtd,
        'valorUnitario' => $unit,
        'subtotal' => $sub,
        'consumivel' => !$isService,
        'addedByUserId' => $actor['id'],
        'addedByName' => $actor['nome'],
        'addedAt' => cm_now(),
      ];
      $cmd['total'] = round(array_sum(array_column($cmd['items'], 'subtotal')), 2);
      $commitAndSend($db, ['comanda' => $cmd, 'storeProduct' => $prod], 201);
    }

    if (!cm_has_any_role($actor, ['instrutor', 'armeiro', 'recepcao'])) {
      $sendRead(['error' => 'Seu perfil pode lançar apenas produtos do estoque da Loja Online na comanda.'], 403);
    }
    $iIdx = cm_find_index($db['consumptionItems'], (string)($body['consumptionItemId'] ?? ''));
    if ($iIdx < 0) $sendRead(['error' => 'Produto ou serviço não encontrado.'], 404);
    $item = &$db['consumptionItems'][$iIdx];
    $sector = (($item['setor'] ?? '') === 'armaria') ? 'armaria' : 'estande';
    $isPureInst = !$isAdmin && in_array('instrutor', $roles, true) && !in_array('armeiro', $roles, true) && !in_array('recepcao', $roles, true);
    if ($isPureInst && $sector !== 'estande') {
      $sendRead(['error' => 'Instrutores podem lançar apenas produtos e serviços do Estande na comanda.'], 403);
    }
    $tracked = ($item['tipoRegistro'] ?? '') === 'consumo' || !empty($item['consumivel']);
    if ($tracked && ($item['estoque'] ?? 0) < $qtd) {
      $sendRead(['error' => "Estoque insuficiente para {$item['nome']} (disponível: {$item['estoque']})."], 400);
    }
    $unit = ($cmd['clientType'] === 'filiado') ? (float)$item['valorSocio'] : (($cmd['clientType'] === 'convidado') ? (float)$item['valorConvidado'] : (float)$item['valorVisitante']);
    $sub = round($unit * $qtd, 2);
    if ($tracked) $item['estoque'] = max(0, (int)$item['estoque'] - $qtd);
    if (empty($cmd['assignedInstructorId']) && in_array('instrutor', $roles, true) && !in_array('armeiro', $roles, true) && !in_array('recepcao', $roles, true) && !in_array('venda', $roles, true)) {
      $cmd['assignedInstructorId'] = $actor['id'];
      $cmd['assignedInstructorName'] = $actor['nome'];
      $cmd['assignedAt'] = cm_now();
      $cmd['status'] = 'em-atendimento';
    }
    $cmd['items'][] = [
      'id' => cm_id('cli'),
      'consumptionItemId' => $item['id'],
      'sourceType' => 'consumption',
      'nomeProduto' => $item['nome'],
      'quantidade' => $qtd,
      'valorUnitario' => $unit,
      'subtotal' => $sub,
      'consumivel' => $tracked,
      'addedByUserId' => $actor['id'],
      'addedByName' => $actor['nome'],
      'addedAt' => cm_now(),
    ];
    $cmd['total'] = round(array_sum(array_column($cmd['items'], 'subtotal')), 2);
    $commitAndSend($db, ['comanda' => $cmd, 'consumptionItem' => $item], 201);
  }

  if (preg_match('#^/api/comandas/([^/]+)/close$#', $path, $m) && $method === 'POST') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['recepcao']);
    $idx = cm_find_index($db['comandas'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Comanda não encontrada.'], 404);
    $cmd = &$db['comandas'][$idx];
    if (($cmd['status'] ?? '') === 'fechada') $sendRead(['error' => 'Comanda já está fechada.'], 400);
    $cmd['status'] = 'fechada';
    $cmd['closedAt'] = cm_now();
    $cmd['closedByUserId'] = $actor['id'];
    $cmd['closedByName'] = $actor['nome'];
    $cmd['formaPagamento'] = cm_str($body['formaPagamento'] ?? '', 60) ?: 'PIX';
    $commitAndSend($db, ['comanda' => $cmd]);
  }

  if (preg_match('#^/api/comandas/([^/]+)/items/([^/]+)$#', $path, $m) && $method === 'DELETE') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $idx = cm_find_index($db['comandas'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Comanda não encontrada.'], 404);
    $cmd = &$db['comandas'][$idx];
    $cmd['items'] = array_values(array_filter($cmd['items'], fn($l) => $l['id'] !== $m[2]));
    $cmd['total'] = round(array_sum(array_column($cmd['items'], 'subtotal')), 2);
    $commitAndSend($db, ['comanda' => $cmd]);
  }

  if (preg_match('#^/api/comandas/([^/]+)$#', $path, $m) && $method === 'DELETE') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $db['comandas'] = array_values(array_filter($db['comandas'], fn($c) => $c['id'] !== $m[1]));
    $commitAndSend($db, ['ok' => true]);
  }

  // =========================================================================
  // RESULTS, HABITUALIDADES, TICKETS, DOCUMENTS & ADMIN DELETES
  // =========================================================================

  if ($method === 'POST' && $path === '/api/results') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['marketing', 'recepcao', 'instrutor']);
    $fIdx = cm_find_index($db['users'], (string)($body['filiadoId'] ?? ''));
    if ($fIdx < 0) $sendRead(['error' => 'Filiado não encontrado.'], 404);
    $f = $db['users'][$fIdx];
    $resItem = [
      'id' => cm_id('res'),
      'filiadoId' => $f['id'],
      'filiadoNome' => $f['nome'],
      'campeonato' => cm_str($body['campeonato'] ?? '', 120) ?: 'Campeonato Casamata',
      'etapa' => cm_str($body['etapa'] ?? '', 80) ?: 'Etapa Oficial',
      'modalidade' => cm_str($body['modalidade'] ?? '', 80) ?: 'Pistola Precisão',
      'calibre' => cm_str($body['calibre'] ?? '', 40) ?: '9x19mm',
      'pontuacao' => cm_num($body['pontuacao'] ?? 0, 0, 10000),
      'colocacao' => cm_str($body['colocacao'] ?? '', 60) ?: 'Classificado',
      'data' => cm_str($body['data'] ?? '', 20) ?: gmdate('Y-m-d'),
    ];
    array_unshift($db['competitionResults'], $resItem);
    $commitAndSend($db, ['result' => $resItem], 201);
  }

  if ($method === 'POST' && $path === '/api/habitualidades') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['recepcao', 'instrutor']);
    $fIdx = cm_find_index($db['users'], (string)($body['filiadoId'] ?? ''));
    if ($fIdx < 0) $sendRead(['error' => 'Filiado não encontrado.'], 404);
    $f = $db['users'][$fIdx];
    $hab = [
      'id' => cm_id('hab'),
      'filiadoId' => $f['id'],
      'filiadoNome' => $f['nome'],
      'data' => cm_str($body['data'] ?? '', 20) ?: gmdate('Y-m-d'),
      'estande' => cm_str($body['estande'] ?? '', 120) ?: 'Estande Indoor Casamata',
      'calibre' => cm_str($body['calibre'] ?? '', 40) ?: '9x19mm',
      'armaUtilizada' => cm_str($body['armaUtilizada'] ?? '', 120) ?: 'Acervo Pessoal',
      'quantidadeDisparos' => (int)floor(cm_num($body['quantidadeDisparos'] ?? 1, 1, 5000)),
      'instrutorResponsavel' => cm_str($body['instrutorResponsavel'] ?? '', 100) ?: $actor['nome'],
      'protocolo' => 'HAB-' . gmdate('Y') . '-' . (count($db['habitualidades']) + 4500),
    ];
    array_unshift($db['habitualidades'], $hab);
    $commitAndSend($db, ['habitualidade' => $hab], 201);
  }

  if ($method === 'POST' && $path === '/api/tickets') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['filiado', 'recepcao']);
    $isStaff = cm_has_any_role($actor, ['recepcao']);
    $target = $actor;
    if ($isStaff && !empty($body['filiadoId'])) {
      $fIdx = cm_find_index($db['users'], (string)$body['filiadoId']);
      if ($fIdx >= 0) $target = $db['users'][$fIdx];
    }
    $assunto = cm_str($body['assunto'] ?? '', 140);
    $texto = cm_str($body['texto'] ?? '', 1000);
    if (!$assunto || !$texto) $sendRead(['error' => 'Informe assunto e mensagem para abrir o chamado.'], 400);
    $now = cm_now();
    $ticket = [
      'id' => cm_id('tkt'),
      'filiadoId' => $target['id'],
      'filiadoNome' => $target['nome'],
      'assunto' => $assunto,
      'categoria' => in_array($body['categoria'] ?? '', ['Documentação', 'Financeiro', 'Habitualidade', 'Provas', 'Outros'], true) ? $body['categoria'] : 'Outros',
      'status' => 'aberto',
      'mensagens' => [[
        'id' => cm_id('msg'),
        'senderId' => $actor['id'],
        'senderName' => $actor['nome'],
        'senderRole' => $isStaff ? 'Recepção' : 'Filiado',
        'texto' => $texto,
        'createdAt' => $now,
      ]],
      'createdAt' => $now,
      'updatedAt' => $now,
    ];
    array_unshift($db['supportTickets'], $ticket);
    $commitAndSend($db, ['ticket' => $ticket], 201);
  }

  if (preg_match('#^/api/tickets/([^/]+)/reply$#', $path, $m) && $method === 'POST') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['filiado', 'recepcao']);
    $idx = cm_find_index($db['supportTickets'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Chamado não encontrado.'], 404);
    $t = &$db['supportTickets'][$idx];
    $isStaff = cm_has_any_role($actor, ['recepcao']);
    if (!$isStaff && $t['filiadoId'] !== $actor['id']) $sendRead(['error' => 'Acesso negado a este chamado.'], 403);
    $texto = cm_str($body['texto'] ?? '', 1000);
    if (!$texto) $sendRead(['error' => 'Escreva uma mensagem.'], 400);
    $now = cm_now();
    $t['mensagens'][] = [
      'id' => cm_id('msg'),
      'senderId' => $actor['id'],
      'senderName' => $actor['nome'],
      'senderRole' => $isStaff ? 'Recepção' : 'Filiado',
      'texto' => $texto,
      'createdAt' => $now,
    ];
    if ($isStaff && in_array($body['status'] ?? '', ['aberto', 'em-atendimento', 'resolvido'], true)) {
      $t['status'] = $body['status'];
    } elseif ($isStaff && $t['status'] === 'aberto') {
      $t['status'] = 'em-atendimento';
    }
    $t['updatedAt'] = $now;
    $commitAndSend($db, ['ticket' => $t]);
  }

  if ($method === 'POST' && $path === '/api/documents') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['filiado', 'recepcao']);
    $isStaff = cm_has_any_role($actor, ['recepcao']);
    $target = $actor;
    if ($isStaff && !empty($body['filiadoId'])) {
      $fIdx = cm_find_index($db['users'], (string)$body['filiadoId']);
      if ($fIdx >= 0) $target = $db['users'][$fIdx];
    }
    $titulo = cm_str($body['titulo'] ?? '', 140);
    if (!$titulo) $sendRead(['error' => 'Informe o título do documento.'], 400);
    $doc = [
      'id' => cm_id('doc'),
      'filiadoId' => $target['id'],
      'filiadoNome' => $target['nome'],
      'titulo' => $titulo,
      'tipo' => in_array($body['tipo'] ?? '', ['CR', 'CRAF', 'Habitualidade', 'Declaração de Filiação', 'Guia de Tráfego', 'Outro'], true) ? $body['tipo'] : 'Outro',
      'direcao' => $isStaff ? 'enviado-pelo-clube' : 'enviado-pelo-filiado',
      'nomeArquivo' => cm_str($body['nomeArquivo'] ?? '', 120) ?: 'documento_casamata.txt',
      'conteudoTexto' => cm_str($body['conteudoTexto'] ?? '', 12000) ?: "CASAMATA CLUBE DE TIRO E CAÇA\nDocumento: {$titulo}\nFiliado: {$target['nome']}",
      'status' => $isStaff ? 'disponivel' : 'pendente',
      'enviadoPorNome' => $actor['nome'],
      'createdAt' => cm_now(),
    ];
    array_unshift($db['documents'], $doc);
    $commitAndSend($db, ['document' => $doc], 201);
  }

  if (preg_match('#^/api/documents/([^/]+)/status$#', $path, $m) && $method === 'PATCH') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['recepcao']);
    $idx = cm_find_index($db['documents'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Documento não encontrado.'], 404);
    if (in_array($body['status'] ?? '', ['pendente', 'aprovado', 'disponivel'], true)) {
      $db['documents'][$idx]['status'] = $body['status'];
    }
    $commitAndSend($db, ['document' => $db['documents'][$idx]]);
  }

  if ($method === 'DELETE' && preg_match('#^/api/(results|habitualidades|tickets|documents|course-enrollments|contact-messages)/([^/]+)$#', $path, $m)) {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $entity = $m[1];
    $id = $m[2];
    if ($entity === 'course-enrollments') {
      foreach ($db['courseEnrollments'] as $e) {
        if ($e['id'] === $id) {
          $cIdx = cm_find_index($db['courses'], (string)$e['courseId']);
          if ($cIdx >= 0 && ($db['courses'][$cIdx]['vagasOcupadas'] ?? 0) > 0) {
            $db['courses'][$cIdx]['vagasOcupadas']--;
          }
        }
      }
      $db['courseEnrollments'] = array_values(array_filter($db['courseEnrollments'], fn($x) => $x['id'] !== $id));
    } else {
      $map = [
        'results' => 'competitionResults',
        'habitualidades' => 'habitualidades',
        'tickets' => 'supportTickets',
        'documents' => 'documents',
        'contact-messages' => 'contactMessages',
      ];
      $key = $map[$entity];
      $db[$key] = array_values(array_filter($db[$key], fn($x) => $x['id'] !== $id));
    }
    $commitAndSend($db, ['ok' => true]);
  }

  // =========================================================================
  // E-COMMERCE: SHIPPING, ORDERS, TRACKING, SANDBOX, MERCADO PAGO & PAYMENT CONFIG
  // =========================================================================

  if ($method === 'POST' && $path === '/api/ecommerce/shipping/quote') {
    $cepDigits = preg_replace('/\D+/', '', cm_str($body['cep'] ?? '', 16));
    if (strlen((string)$cepDigits) !== 8) $sendRead(['error' => 'Informe um CEP válido com 8 dígitos.'], 400);
    $rawItems = is_array($body['items'] ?? null) ? $body['items'] : [];
    if (count($rawItems) === 0 || count($rawItems) > 50) $sendRead(['error' => 'Adicione ao menos um item ao carrinho para calcular o frete.'], 400);
    $resolved = [];
    foreach ($rawItems as $row) {
      $pid = cm_str($row['productId'] ?? '', 64);
      $qty = (int)floor((float)($row['quantidade'] ?? 0));
      if (!$pid || $qty < 1 || $qty > 999) $sendRead(['error' => 'Item ou quantidade inválida para cálculo de frete.'], 400);
      $pIdx = cm_find_index($db['storeProducts'], $pid);
      if ($pIdx < 0 || ($db['storeProducts'][$pIdx]['visivelNaLoja'] ?? true) === false) {
        $sendRead(['error' => 'Um dos produtos do carrinho não está disponível na loja.'], 404);
      }
      $resolved[] = ['product' => $db['storeProducts'][$pIdx], 'quantidade' => $qty];
    }
    $sendRead(cm_shipping_quote((string)$cepDigits, $resolved, $db['paymentConfig']));
  }

  if ($method === 'POST' && $path === '/api/ecommerce/orders') {
    $authUser = cm_optional_user($db);
    $rawItems = is_array($body['items'] ?? null) ? $body['items'] : [];
    if (count($rawItems) === 0 || count($rawItems) > 50) $sendRead(['error' => 'Seu carrinho está vazio.'], 400);

    $clienteNome = cm_str($body['clienteNome'] ?? '', 120);
    $cpfDigits = (string)preg_replace('/\D+/', '', cm_str($body['clienteCpf'] ?? '', 24));
    $clienteEmail = strtolower(cm_str($body['clienteEmail'] ?? '', 120));
    $telDigits = (string)preg_replace('/\D+/', '', cm_str($body['clienteTelefone'] ?? '', 32));
    if (!$clienteNome || strlen($cpfDigits) !== 11 || !str_contains($clienteEmail, '@') || strlen($telDigits) < 10) {
      $sendRead(['error' => 'Preencha nome completo, CPF válido (11 dígitos), e-mail e telefone.'], 400);
    }
    $clienteCpf = cm_format_cpf($cpfDigits);
    $clienteTelefone = cm_format_phone($telDigits);

    $freteMetodo = cm_str($body['freteMetodo'] ?? '', 24);
    if (!in_array($freteMetodo, VALID_SHIPPING_METHODS, true)) $sendRead(['error' => 'Selecione uma opção de frete válida.'], 400);
    $metodoPagamento = cm_str($body['metodoPagamento'] ?? '', 32);
    if (!in_array($metodoPagamento, VALID_PAYMENT_METHODS, true)) $sendRead(['error' => 'Selecione uma forma de pagamento válida.'], 400);

    $cfg = $db['paymentConfig'];
    if ($metodoPagamento === 'pix' && empty($cfg['aceitaPix'])) $sendRead(['error' => 'Pagamento via PIX não está habilitado no momento.'], 400);
    if ($metodoPagamento === 'cartao_credito' && empty($cfg['aceitaCartao'])) $sendRead(['error' => 'Pagamento via Cartão de Crédito não está habilitado no momento.'], 400);
    if ($metodoPagamento === 'boleto' && empty($cfg['aceitaBoleto'])) $sendRead(['error' => 'Pagamento via Boleto não está habilitado no momento.'], 400);

    $cepDigits = (string)preg_replace('/\D+/', '', cm_str($body['cep'] ?? '', 16));
    if ($cepDigits === '') $cepDigits = (string)preg_replace('/\D+/', '', (string)($cfg['cepOrigem'] ?? '32604225'));
    if ($freteMetodo !== 'retirada' && strlen($cepDigits) !== 8) $sendRead(['error' => 'Informe um CEP válido com 8 dígitos para entrega.'], 400);

    $logradouro = cm_str($body['logradouro'] ?? '', 160);
    $numeroEndereco = cm_str($body['numeroEndereco'] ?? '', 30);
    $complemento = cm_str($body['complemento'] ?? '', 80);
    $bairro = cm_str($body['bairro'] ?? '', 100);
    $cidade = cm_str($body['cidade'] ?? '', 100);
    $uf = strtoupper(cm_str($body['uf'] ?? '', 2));
    if ($freteMetodo !== 'retirada' && (!$logradouro || !$numeroEndereco || !$bairro || !$cidade || strlen($uf) !== 2)) {
      $sendRead(['error' => 'Preencha o endereço completo de entrega (rua, número, bairro, cidade e UF).'], 400);
    }

    $mergedLines = [];
    $qtyByProd = [];
    foreach ($rawItems as $row) {
      $pid = cm_str($row['productId'] ?? '', 64);
      $q = (int)floor((float)($row['quantidade'] ?? 0));
      $tam = cm_str($row['tamanhoSelecionado'] ?? '', 28);
      $cor = cm_str($row['corSelecionada'] ?? '', 48);
      if (!$pid || $q < 1 || $q > 999) $sendRead(['error' => 'Quantidade inválida no carrinho.'], 400);
      $lineKey = $pid . '||' . $tam . '||' . $cor;
      if (isset($mergedLines[$lineKey])) {
        $mergedLines[$lineKey]['quantidade'] += $q;
      } else {
        $mergedLines[$lineKey] = [
          'productId' => $pid,
          'tamanhoSelecionado' => $tam,
          'corSelecionada' => $cor,
          'quantidade' => $q,
        ];
      }
      $qtyByProd[$pid] = ($qtyByProd[$pid] ?? 0) + $q;
    }

    foreach ($qtyByProd as $pid => $totalQty) {
      $pIdx = cm_find_index($db['storeProducts'], $pid);
      if ($pIdx < 0 || ($db['storeProducts'][$pIdx]['visivelNaLoja'] ?? true) === false) {
        $sendRead(['error' => 'Um produto do carrinho não está mais disponível na loja.'], 404);
      }
      $prod = $db['storeProducts'][$pIdx];
      $isSvc = ($prod['categoria'] ?? '') === 'Serviços de Armaria';
      if (!$isSvc && ($prod['estoque'] ?? 0) < $totalQty) {
        $sendRead(['error' => "Estoque insuficiente para \"{$prod['nome']}\". Disponível: {$prod['estoque']}."], 400);
      }
    }

    $resolved = [];
    foreach ($mergedLines as $line) {
      $pIdx = cm_find_index($db['storeProducts'], $line['productId']);
      $resolved[] = [
        'idx' => $pIdx,
        'product' => $db['storeProducts'][$pIdx],
        'quantidade' => $line['quantidade'],
        'tamanhoSelecionado' => $line['tamanhoSelecionado'],
        'corSelecionada' => $line['corSelecionada'],
      ];
    }

    $quote = cm_shipping_quote($cepDigits, $resolved, $cfg);
    $selectedShipping = null;
    foreach ($quote['opcoes'] as $op) {
      if ($op['id'] === $freteMetodo) { $selectedShipping = $op; break; }
    }
    if (!$selectedShipping) {
      $sendRead(['error' => !empty($quote['possuiItemControlado']) ? 'Produtos controlados exigem Retirada Presencial no Clube Casamata.' : 'Modalidade de frete indisponível para este CEP.'], 400);
    }

    $orderItems = [];
    $subtotal = 0.0;
    foreach ($resolved as $row) {
      $prod = $row['product'];
      $qty = $row['quantidade'];
      $unit = cm_effective_price($prod);
      $sub = round($unit * $qty, 2);
      $subtotal += $sub;
      if (($prod['categoria'] ?? '') !== 'Serviços de Armaria') {
        $db['storeProducts'][$row['idx']]['estoque'] = max(0, (int)$db['storeProducts'][$row['idx']]['estoque'] - $qty);
      }
      $itemRow = [
        'productId' => $prod['id'],
        'sku' => $prod['sku'] ?? null,
        'nome' => $prod['nome'],
        'categoria' => $prod['categoria'],
        'fotoUrl' => $prod['fotoUrl'] ?? null,
        'quantidade' => $qty,
        'precoUnitario' => $unit,
        'subtotal' => $sub,
        'pesoKg' => cm_product_weight($prod),
      ];
      if ($row['tamanhoSelecionado'] !== '') $itemRow['tamanhoSelecionado'] = $row['tamanhoSelecionado'];
      if ($row['corSelecionada'] !== '') $itemRow['corSelecionada'] = $row['corSelecionada'];
      $orderItems[] = $itemRow;
    }
    $subtotal = round($subtotal, 2);
    $pixRate = ($metodoPagamento === 'pix') ? max(0.0, min(30.0, (float)($cfg['descontoPixPercentual'] ?? 0))) : 0.0;
    $desconto = round(($subtotal * $pixRate) / 100.0, 2);
    $freteValor = round((float)$selectedShipping['valor'], 2);
    $total = round(max(0.01, $subtotal - $desconto + $freteValor), 2);
    $maxParc = max(1, min(24, (int)($cfg['maxParcelas'] ?? 12)));
    $parcelas = ($metodoPagamento === 'cartao_credito') ? max(1, min($maxParc, (int)floor((float)($body['parcelas'] ?? 1)))) : 1;

    $now = cm_now();
    $orderId = cm_id('ord');
    $numero = 'PED-' . gmdate('Y') . '-' . str_pad((string)(count($db['ecommerceOrders']) + 1), 4, '0', STR_PAD_LEFT);
    $mpPrefId = null;
    $mpCheckoutUrl = null;

    if (!empty($cfg['mercadoPagoAtivo']) && $MP_ACCESS_TOKEN !== '' && function_exists('curl_init')) {
      $mpItems = [];
      foreach ($orderItems as $it) {
        $mpItems[] = [
          'id' => $it['productId'],
          'title' => substr($it['nome'], 0, 120),
          'quantity' => $it['quantidade'],
          'currency_id' => 'BRL',
          'unit_price' => round($pixRate > 0 ? $it['precoUnitario'] * (1 - $pixRate / 100) : $it['precoUnitario'], 2),
        ];
      }
      if ($freteValor > 0) {
        $mpItems[] = [
          'id' => 'frete',
          'title' => substr('Frete — ' . $selectedShipping['nome'], 0, 120),
          'quantity' => 1,
          'currency_id' => 'BRL',
          'unit_price' => $freteValor,
        ];
      }
      $prefPayload = [
        'items' => $mpItems,
        'payer' => ['name' => $clienteNome, 'email' => $clienteEmail, 'identification' => ['type' => 'CPF', 'number' => $cpfDigits]],
        'external_reference' => $orderId,
        'statement_descriptor' => substr($cfg['mercadoPagoStatementDescriptor'] ?? 'CASAMATA', 0, 13),
        'payment_methods' => ['installments' => $maxParc],
      ];
      $appUrl = rtrim(casamata_env('APP_URL'), '/');
      if (str_starts_with($appUrl, 'https://')) {
        $prefPayload['notification_url'] = $appUrl . '/api/webhooks/mercado-pago';
        $prefPayload['back_urls'] = [
          'success' => $appUrl . '/?pedido=' . $numero . '&status=aprovado',
          'pending' => $appUrl . '/?pedido=' . $numero . '&status=pendente',
          'failure' => $appUrl . '/?pedido=' . $numero . '&status=falha',
        ];
        $prefPayload['auto_return'] = 'approved';
      }
      $ch = curl_init('https://api.mercadopago.com/checkout/preferences');
      curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $MP_ACCESS_TOKEN, 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($prefPayload),
      ]);
      $resp = curl_exec($ch);
      $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
      curl_close($ch);
      if ($code >= 200 && $code < 300 && is_string($resp)) {
        $mpData = json_decode($resp, true);
        if (is_array($mpData)) {
          $mpPrefId = $mpData['id'] ?? null;
          $cand = (($cfg['mercadoPagoAmbiente'] ?? 'sandbox') === 'producao')
            ? ($mpData['init_point'] ?? '')
            : ($mpData['sandbox_init_point'] ?? ($mpData['init_point'] ?? ''));
          if (is_string($cand) && preg_match('#^https://([a-z0-9-]+\.)?mercadopago\.com(\.br)?/#i', $cand)) {
            $mpCheckoutUrl = $cand;
          }
        }
      }
    }

    if (!$mpPrefId) {
      $mpPrefId = 'MP-' . ((($cfg['mercadoPagoAmbiente'] ?? 'sandbox') === 'producao') ? 'PRD' : 'SBX') . '-' . strtoupper(bin2hex(random_bytes(5)));
    }

    $order = [
      'id' => $orderId,
      'numero' => $numero,
      'clienteNome' => $clienteNome,
      'clienteCpf' => $clienteCpf,
      'clienteEmail' => $clienteEmail,
      'clienteTelefone' => $clienteTelefone,
      'cep' => cm_format_cep($cepDigits),
      'logradouro' => $freteMetodo === 'retirada' ? ($cfg['enderecoOrigem'] ?? '') : $logradouro,
      'numeroEndereco' => $freteMetodo === 'retirada' ? 'S/N' : $numeroEndereco,
      'bairro' => $freteMetodo === 'retirada' ? 'Angola' : $bairro,
      'cidade' => $freteMetodo === 'retirada' ? ($cfg['cidadeOrigem'] ?? 'Betim') : $cidade,
      'uf' => $freteMetodo === 'retirada' ? ($cfg['ufOrigem'] ?? 'MG') : $uf,
      'freteMetodo' => $freteMetodo,
      'freteNome' => $selectedShipping['nome'],
      'freteValor' => $freteValor,
      'fretePrazo' => $selectedShipping['prazoDiasUteis'],
      'items' => $orderItems,
      'subtotal' => $subtotal,
      'desconto' => $desconto,
      'total' => $total,
      'metodoPagamento' => $metodoPagamento,
      'parcelas' => $parcelas,
      'status' => 'aguardando_pagamento',
      'mercadoPagoStatus' => 'pending',
      'mercadoPagoPreferenceId' => $mpPrefId,
      'createdAt' => $now,
      'updatedAt' => $now,
    ];
    if ($authUser) $order['userId'] = $authUser['id'];
    if (cm_str($body['numeroCr'] ?? '', 48) !== '') $order['numeroCr'] = cm_str($body['numeroCr'], 48);
    if ($complemento !== '') $order['complemento'] = $complemento;
    if (cm_str($body['observacoes'] ?? '', 400) !== '') $order['observacoes'] = cm_str($body['observacoes'], 400);
    if ($mpCheckoutUrl) $order['mercadoPagoCheckoutUrl'] = $mpCheckoutUrl;
    if ($metodoPagamento === 'pix') {
      $order['pixCopiaECola'] = cm_generate_pix(
        (string)($cfg['chavePix'] ?: preg_replace('/\D+/', '', (string)$cfg['cnpj'])),
        (string)($cfg['nomeFantasia'] ?: $cfg['razaoSocial']),
        (string)($cfg['cidadeOrigem'] ?: 'Betim'),
        $total,
        $numero
      );
    } elseif ($metodoPagamento === 'boleto') {
      $order['boletoLinhaDigitavel'] = cm_generate_boleto($numero, $total);
    }

    array_unshift($db['ecommerceOrders'], $order);
    $commitAndSend($db, ['order' => $order], 201);
  }

  if ($method === 'GET' && preg_match('#^/api/ecommerce/orders/track/([^/]+)$#', $path, $m)) {
    $numero = strtoupper(cm_str($m[1], 32));
    $cpfDigits = (string)preg_replace('/\D+/', '', cm_str($_GET['cpf'] ?? '', 24));
    if (!$numero || strlen($cpfDigits) !== 11) $sendRead(['error' => 'Informe o número do pedido e o CPF (11 dígitos) utilizados na compra.'], 400);
    foreach ($db['ecommerceOrders'] as $o) {
      if (strtoupper($o['numero'] ?? '') === $numero && preg_replace('/\D+/', '', (string)($o['clienteCpf'] ?? '')) === $cpfDigits) {
        $sendRead(['order' => $o]);
      }
    }
    $sendRead(['error' => 'Pedido não encontrado para este número e CPF.'], 404);
  }

  if ($method === 'POST' && preg_match('#^/api/ecommerce/orders/([^/]+)/confirm-sandbox$#', $path, $m)) {
    $authUser = cm_optional_user($db);
    $isStaff = $authUser && cm_has_any_role($authUser, ['administrador', 'venda', 'recepcao']);
    if ($MP_ACCESS_TOKEN !== '' && ($db['paymentConfig']['mercadoPagoAmbiente'] ?? 'sandbox') === 'producao' && !$isStaff) {
      $sendRead(['error' => 'Confirmação direta desabilitada em produção; aguarde o retorno do Mercado Pago.'], 403);
    }
    $idx = cm_find_index($db['ecommerceOrders'], $m[1]);
    if ($idx < 0) $sendRead(['error' => 'Pedido não encontrado.'], 404);
    $ord = &$db['ecommerceOrders'][$idx];
    $cpfDigits = (string)preg_replace('/\D+/', '', cm_str($body['cpf'] ?? '', 24));
    if (!$isStaff && preg_replace('/\D+/', '', (string)($ord['clienteCpf'] ?? '')) !== $cpfDigits) {
      $sendRead(['error' => 'CPF não confere com o titular do pedido.'], 403);
    }
    if (($ord['status'] ?? '') === 'cancelado') $sendRead(['error' => 'Este pedido foi cancelado.'], 400);
    $now = cm_now();
    $ord['status'] = 'pago';
    $ord['mercadoPagoStatus'] = 'approved';
    $ord['mercadoPagoPaymentId'] = $ord['mercadoPagoPaymentId'] ?? ('MP-PAY-' . substr((string)time(), -8));
    $ord['pagoEm'] = $now;
    $ord['updatedAt'] = $now;
    $commitAndSend($db, ['order' => $ord]);
  }

  if ($method === 'POST' && $path === '/api/webhooks/mercado-pago') {
    $paymentId = cm_str((string)($body['data']['id'] ?? ($_GET['data_id'] ?? ($_GET['data.id'] ?? ''))), 40);
    if (!$paymentId || !preg_match('/^\d+$/', $paymentId)) $sendRead(['received' => true]);
    if ($MP_WEBHOOK_SECRET !== '') {
      $sigHeader = (string)($_SERVER['HTTP_X_SIGNATURE'] ?? '');
      $reqId = (string)($_SERVER['HTTP_X_REQUEST_ID'] ?? '');
      $parts = [];
      foreach (explode(',', $sigHeader) as $kv) {
        $pair = explode('=', trim($kv), 2);
        if (count($pair) === 2) $parts[$pair[0]] = $pair[1];
      }
      if (empty($parts['ts']) || empty($parts['v1'])) $sendRead(['error' => 'Assinatura Mercado Pago ausente.'], 401);
      $manifest = "id:{$paymentId};request-id:{$reqId};ts:{$parts['ts']};";
      $expected = hash_hmac('sha256', $manifest, $MP_WEBHOOK_SECRET);
      if (!hash_equals($expected, $parts['v1'])) $sendRead(['error' => 'Assinatura Mercado Pago inválida.'], 401);
    }
    if ($MP_ACCESS_TOKEN === '' || !function_exists('curl_init')) $sendRead(['received' => true, 'verified' => false]);
    $ch = curl_init("https://api.mercadopago.com/v1/payments/{$paymentId}");
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 10,
      CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $MP_ACCESS_TOKEN],
    ]);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code >= 200 && $code < 300 && is_string($resp)) {
      $payment = json_decode($resp, true);
      $extRef = is_array($payment) ? (string)($payment['external_reference'] ?? '') : '';
      if ($extRef !== '') {
        $idx = cm_find_index($db['ecommerceOrders'], $extRef);
        if ($idx >= 0) {
          $ord = &$db['ecommerceOrders'][$idx];
          $st = (string)($payment['status'] ?? 'pending');
          $ord['mercadoPagoPaymentId'] = (string)($payment['id'] ?? $paymentId);
          $ord['mercadoPagoStatus'] = $st;
          if ($st === 'approved' && $ord['status'] === 'aguardando_pagamento') {
            $ord['status'] = 'pago';
            $ord['pagoEm'] = cm_now();
          } elseif (in_array($st, ['rejected', 'cancelled', 'refunded'], true) && $ord['status'] !== 'cancelado') {
            $ord['status'] = 'cancelado';
            foreach ($ord['items'] ?? [] as $it) {
              $pIdx = cm_find_index($db['storeProducts'], (string)($it['productId'] ?? ''));
              if ($pIdx >= 0 && ($db['storeProducts'][$pIdx]['categoria'] ?? '') !== 'Serviços de Armaria') {
                $db['storeProducts'][$pIdx]['estoque'] += (int)$it['quantidade'];
              }
            }
          }
          $ord['updatedAt'] = cm_now();
          $commitAndSend($db, ['received' => true]);
        }
      }
    }
    $sendRead(['received' => true]);
  }

  if ($method === 'GET' && $path === '/api/ecommerce/orders') {
    $user = cm_require_auth($db);
    if (cm_has_any_role($user, ['administrador', 'venda', 'recepcao'])) {
      $sendRead(['orders' => $db['ecommerceOrders']]);
    }
    $cpfDigits = (string)preg_replace('/\D+/', '', (string)($user['cpf'] ?? ''));
    $own = array_values(array_filter($db['ecommerceOrders'], fn($o) => ($o['userId'] ?? '') === $user['id'] || (strlen($cpfDigits) === 11 && preg_replace('/\D+/', '', (string)($o['clienteCpf'] ?? '')) === $cpfDigits)));
    $sendRead(['orders' => $own]);
  }

  if (preg_match('#^/api/ecommerce/orders/([^/]+)$#', $path, $m)) {
    $id = $m[1];
    $actor = cm_require_auth($db);
    if ($method === 'PATCH') {
      cm_require_roles($actor, ['venda', 'recepcao']);
      $idx = cm_find_index($db['ecommerceOrders'], $id);
      if ($idx < 0) $sendRead(['error' => 'Pedido não encontrado.'], 404);
      $ord = &$db['ecommerceOrders'][$idx];
      $prevStatus = $ord['status'] ?? 'aguardando_pagamento';
      if (isset($body['status']) && in_array($body['status'], VALID_ORDER_STATUSES, true)) {
        $nextStatus = $body['status'];
        $ord['status'] = $nextStatus;
        if ($nextStatus === 'pago' && empty($ord['pagoEm'])) {
          $ord['pagoEm'] = cm_now();
          $ord['mercadoPagoStatus'] = 'approved';
        }
        if ($nextStatus === 'cancelado' && $prevStatus !== 'cancelado') {
          $ord['mercadoPagoStatus'] = 'cancelled';
          foreach ($ord['items'] ?? [] as $it) {
            $pIdx = cm_find_index($db['storeProducts'], (string)($it['productId'] ?? ''));
            if ($pIdx >= 0 && ($db['storeProducts'][$pIdx]['categoria'] ?? '') !== 'Serviços de Armaria') {
              $db['storeProducts'][$pIdx]['estoque'] += (int)$it['quantidade'];
            }
          }
        }
      }
      if (isset($body['codigoRastreio']) && is_string($body['codigoRastreio'])) {
        $r = cm_str($body['codigoRastreio'], 64);
        if ($r === '') unset($ord['codigoRastreio']);
        else $ord['codigoRastreio'] = $r;
      }
      if (isset($body['observacoes']) && is_string($body['observacoes'])) {
        $o = cm_str($body['observacoes'], 400);
        if ($o === '') unset($ord['observacoes']);
        else $ord['observacoes'] = $o;
      }
      $ord['updatedAt'] = cm_now();
      $commitAndSend($db, ['order' => $ord]);
    }
    if ($method === 'DELETE') {
      cm_require_roles($actor, ['administrador']);
      $idx = cm_find_index($db['ecommerceOrders'], $id);
      if ($idx < 0) $sendRead(['error' => 'Pedido não encontrado.'], 404);
      $db['ecommerceOrders'] = array_values(array_filter($db['ecommerceOrders'], fn($o) => $o['id'] !== $id));
      $commitAndSend($db, ['ok' => true]);
    }
  }

  if ($path === '/api/admin/payment-config') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    if ($method === 'GET') {
      $sendRead([
        'paymentConfig' => array_merge($db['paymentConfig'], [
          'accessTokenConfigured' => $MP_ACCESS_TOKEN !== '',
          'webhookSecretConfigured' => $MP_WEBHOOK_SECRET !== '',
        ]),
      ]);
    }
    if ($method === 'PATCH') {
      $pc = &$db['paymentConfig'];
      if (isset($body['razaoSocial']) && trim((string)$body['razaoSocial']) !== '') $pc['razaoSocial'] = cm_str($body['razaoSocial'], 160);
      if (isset($body['nomeFantasia']) && trim((string)$body['nomeFantasia']) !== '') $pc['nomeFantasia'] = cm_str($body['nomeFantasia'], 160);
      if (isset($body['cnpj']) && trim((string)$body['cnpj']) !== '') {
        $d = (string)preg_replace('/\D+/', '', (string)$body['cnpj']);
        if (strlen($d) !== 14) $sendRead(['error' => 'Informe um CNPJ válido com 14 dígitos.'], 400);
        $pc['cnpj'] = cm_format_cnpj($d);
      }
      foreach (['inscricaoEstadual' => 40, 'telefoneFinanceiro' => 32, 'enderecoOrigem' => 180, 'cidadeOrigem' => 80, 'bancoCodigo' => 10, 'bancoNome' => 120, 'agencia' => 20, 'conta' => 30, 'contaDigito' => 5, 'titularConta' => 160, 'chavePix' => 140, 'mercadoPagoPublicKey' => 120, 'mercadoPagoCollectorId' => 60, 'prazoRetiradaLocal' => 140] as $k => $max) {
        if (isset($body[$k]) && is_string($body[$k])) $pc[$k] = cm_str($body[$k], $max);
      }
      if (isset($body['emailFinanceiro']) && is_string($body['emailFinanceiro'])) $pc['emailFinanceiro'] = strtolower(cm_str($body['emailFinanceiro'], 120));
      if (isset($body['cepOrigem']) && trim((string)$body['cepOrigem']) !== '') {
        $d = (string)preg_replace('/\D+/', '', (string)$body['cepOrigem']);
        if (strlen($d) !== 8) $sendRead(['error' => 'Informe um CEP de origem válido com 8 dígitos.'], 400);
        $pc['cepOrigem'] = cm_format_cep($d);
      }
      if (isset($body['ufOrigem']) && trim((string)$body['ufOrigem']) !== '') $pc['ufOrigem'] = strtoupper(cm_str($body['ufOrigem'], 2));
      if (in_array($body['tipoConta'] ?? '', ['corrente', 'poupanca'], true)) $pc['tipoConta'] = $body['tipoConta'];
      if (in_array($body['tipoChavePix'] ?? '', ['cnpj', 'email', 'telefone', 'aleatoria'], true)) $pc['tipoChavePix'] = $body['tipoChavePix'];
      if (in_array($body['mercadoPagoAmbiente'] ?? '', ['sandbox', 'producao'], true)) $pc['mercadoPagoAmbiente'] = $body['mercadoPagoAmbiente'];
      if (isset($body['mercadoPagoStatementDescriptor']) && is_string($body['mercadoPagoStatementDescriptor'])) $pc['mercadoPagoStatementDescriptor'] = strtoupper(cm_str($body['mercadoPagoStatementDescriptor'], 13));
      foreach (['mercadoPagoAtivo', 'aceitaPix', 'aceitaCartao', 'aceitaBoleto', 'retiradaLocalAtiva', 'freteMotoboyAtivo'] as $bk) {
        if (isset($body[$bk]) && is_bool($body[$bk])) $pc[$bk] = $body[$bk];
      }
      if (array_key_exists('descontoPixPercentual', $body)) $pc['descontoPixPercentual'] = cm_num($body['descontoPixPercentual'], 0, 30);
      if (array_key_exists('maxParcelas', $body)) $pc['maxParcelas'] = (int)round(cm_num($body['maxParcelas'], 1, 24));
      if (array_key_exists('maxParcelasSemJuros', $body)) $pc['maxParcelasSemJuros'] = min($pc['maxParcelas'], (int)round(cm_num($body['maxParcelasSemJuros'], 1, 24)));
      foreach (['freteGratisAcimaDe' => 100000, 'valorMotoboyRegiao' => 5000, 'freteBasePacMg' => 5000, 'freteBaseSedexMg' => 5000, 'freteBasePacSudeste' => 5000, 'freteBaseSedexSudeste' => 5000, 'freteBasePacOutros' => 5000, 'freteBaseSedexOutros' => 5000, 'freteAdicionalPorKg' => 500] as $nk => $max) {
        if (array_key_exists($nk, $body)) $pc[$nk] = cm_num($body[$nk], 0, $max);
      }
      $pc['updatedAt'] = cm_now();
      $pc['updatedBy'] = $actor['nome'];
      $commitAndSend($db, [
        'paymentConfig' => array_merge($pc, [
          'accessTokenConfigured' => $MP_ACCESS_TOKEN !== '',
          'webhookSecretConfigured' => $MP_WEBHOOK_SECRET !== '',
        ]),
      ]);
    }
  }

  // =========================================================================
  // ADMIN DIAGNOSTICS & SQL/ENV DOWNLOADS
  // =========================================================================

  if ($method === 'GET' && $path === '/api/admin/db-status') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $sendRead([
      'mysql' => [
        'configured' => casamata_is_mysql_configured(),
        'connected' => true,
        'host' => casamata_env('MYSQL_HOST', 'localhost'),
        'database' => casamata_env('MYSQL_DATABASE'),
        'lastSyncAt' => cm_now(),
        'lastSyncError' => null,
      ],
    ]);
  }

  if ($method === 'GET' && $path === '/api/admin/mysql-script') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $file = dirname(__DIR__) . '/database/casamata_mysql.sql';
    if (!is_file($file)) $sendRead(['error' => 'Arquivo SQL não encontrado.'], 404);
    $sendRead(['filename' => 'casamata_mysql.sql', 'sql' => file_get_contents($file)]);
  }

  if ($method === 'GET' && $path === '/api/admin/mysql-migration-script') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $file = dirname(__DIR__) . '/database/migracao_loja_subcategorias_avaliacoes_consumidor.sql';
    if (!is_file($file)) $sendRead(['error' => 'Arquivo de migração SQL não encontrado.'], 404);
    $sendRead(['filename' => 'migracao_loja_subcategorias_avaliacoes_consumidor.sql', 'sql' => file_get_contents($file)]);
  }

  if ($method === 'GET' && $path === '/api/admin/env-template') {
    $actor = cm_require_auth($db);
    cm_require_roles($actor, ['administrador']);
    $file = dirname(__DIR__) . '/.env.example';
    if (!is_file($file)) $sendRead(['error' => 'Arquivo modelo .env não encontrado.'], 404);
    $sendRead(['filename' => '.env.example', 'content' => file_get_contents($file)]);
  }

  $sendRead(['error' => 'Rota de API não encontrada.'], 404);
} catch (Throwable $e) {
  if ($pdo->inTransaction()) {
    $pdo->rollBack();
  }
  cm_json(['error' => 'Erro ao persistir operação no banco de dados MySQL. Tente novamente ou verifique a conexão no servidor.'], 500);
}
