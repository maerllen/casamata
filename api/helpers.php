<?php
declare(strict_types=1);

/**
 * Casamata Clube de Tiro e Caça — Security, Auth, Validation & E-Commerce Helpers (PHP 8+)
 */

function cm_json(mixed $data, int $status = 200): never {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  header('X-Content-Type-Options: nosniff');
  header('Referrer-Policy: strict-origin-when-cross-origin');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function cm_body(): array {
  $raw = file_get_contents('php://input');
  if (!is_string($raw) || trim($raw) === '') return [];
  $decoded = json_decode($raw, true);
  return is_array($decoded) ? $decoded : [];
}

function cm_id(string $prefix): string {
  return $prefix . '-' . bin2hex(random_bytes(4));
}

function cm_now(): string {
  return gmdate('Y-m-d\TH:i:s.000\Z');
}

function cm_session_secret(): string {
  $envSecret = casamata_env('SESSION_SECRET');
  if (strlen($envSecret) >= 16) return $envSecret;
  // Deterministic server-only key derived from server MySQL credentials in .env (never exposed to browser)
  return hash('sha256', 'casamata-session-v1:' . casamata_env('MYSQL_DATABASE') . ':' . casamata_env('MYSQL_USER') . ':' . casamata_env('MYSQL_PASSWORD'));
}

function cm_base64url_encode(string $data): string {
  return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function cm_base64url_decode(string $data): string {
  $pad = strlen($data) % 4;
  if ($pad > 0) $data .= str_repeat('=', 4 - $pad);
  $decoded = base64_decode(strtr($data, '-_', '+/'), true);
  return $decoded === false ? '' : $decoded;
}

function cm_sign_token(string $uid): string {
  $payload = ['uid' => $uid, 'exp' => (int)((microtime(true) * 1000) + 12 * 3600 * 1000)];
  $encoded = cm_base64url_encode((string)json_encode($payload));
  $sig = cm_base64url_encode(hash_hmac('sha256', $encoded, cm_session_secret(), true));
  return $encoded . '.' . $sig;
}

function cm_verify_token(string $token): ?array {
  $parts = explode('.', $token);
  if (count($parts) !== 2) return null;
  [$encoded, $sig] = $parts;
  $expected = cm_base64url_encode(hash_hmac('sha256', $encoded, cm_session_secret(), true));
  if (!hash_equals($expected, $sig)) return null;
  $decoded = json_decode(cm_base64url_decode($encoded), true);
  if (!is_array($decoded) || empty($decoded['uid']) || !isset($decoded['exp'])) return null;
  if ((float)$decoded['exp'] < (microtime(true) * 1000)) return null;
  return $decoded;
}

function cm_hash_password(string $password): string {
  $salt = bin2hex(random_bytes(16));
  $iterations = 100000;
  $derived = hash_pbkdf2('sha256', $password, $salt, $iterations, 64);
  return "pbkdf2:{$iterations}:{$salt}:{$derived}";
}

function cm_verify_password(string $password, string $storedHash): bool {
  if ($storedHash === '') return false;
  if (str_starts_with($storedHash, 'pbkdf2:')) {
    $parts = explode(':', $storedHash);
    if (count($parts) !== 4) return false;
    $iterations = (int)$parts[1];
    $salt = $parts[2];
    $keyHex = $parts[3];
    if ($iterations < 10000 || $salt === '' || $keyHex === '') return false;
    $derived = hash_pbkdf2('sha256', $password, $salt, $iterations, strlen($keyHex));
    return hash_equals($keyHex, $derived);
  }
  if (str_starts_with($storedHash, '$2y$') || str_starts_with($storedHash, '$argon2')) {
    return password_verify($password, $storedHash);
  }
  return false;
}

function cm_to_public_user(array $user): array {
  unset($user['passwordHash']);
  return $user;
}

function cm_auth_header(): string {
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if ($h === '' && function_exists('apache_request_headers')) {
    $headers = apache_request_headers();
    foreach ($headers as $k => $v) {
      if (strtolower((string)$k) === 'authorization') {
        $h = (string)$v;
        break;
      }
    }
  }
  return trim((string)$h);
}

function cm_optional_user(array $db): ?array {
  $header = cm_auth_header();
  if (!str_starts_with($header, 'Bearer ')) return null;
  $token = trim(substr($header, 7));
  $payload = cm_verify_token($token);
  if (!$payload) return null;
  foreach ($db['users'] as $u) {
    if (($u['id'] ?? '') === $payload['uid'] && !empty($u['ativo'])) {
      return $u;
    }
  }
  return null;
}

function cm_require_auth(array $db): array {
  $header = cm_auth_header();
  if (!str_starts_with($header, 'Bearer ')) {
    cm_json(['error' => 'Autenticação necessária.'], 401);
  }
  $user = cm_optional_user($db);
  if (!$user) {
    cm_json(['error' => 'Sessão inválida ou expirada.'], 401);
  }
  return $user;
}

function cm_has_any_role(array $user, array $allowed): bool {
  $roles = is_array($user['roles'] ?? null) ? $user['roles'] : [];
  if (in_array('administrador', $roles, true)) return true;
  foreach ($roles as $r) {
    if (in_array($r, $allowed, true)) return true;
  }
  return false;
}

function cm_require_roles(array $user, array $allowed): void {
  if (!cm_has_any_role($user, $allowed)) {
    cm_json(['error' => 'Seu perfil não possui permissão para este módulo.'], 403);
  }
}

function cm_str(mixed $val, int $max = 300): string {
  if (!is_string($val)) return '';
  $s = trim($val);
  return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max);
}

function cm_num(mixed $val, float $min = 0, float $max = 10000000): float {
  if (!is_numeric($val)) return $min;
  $n = (float)$val;
  if (!is_finite($n)) return $min;
  return max($min, min($max, $n));
}

function cm_url(mixed $val, string $fallback = ''): string {
  if (!is_string($val)) return $fallback;
  $s = trim($val);
  if ($s === '') return $fallback;
  if (preg_match('/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+\/=]+$/', $s) && strlen($s) <= 2500000) {
    return $s;
  }
  if (preg_match('/^data:video\/(mp4|webm|ogg|quicktime);base64,[A-Za-z0-9+\/=]+$/', $s) && strlen($s) <= 18000000) {
    return $s;
  }
  $clipped = substr($s, 0, 600);
  if (str_starts_with($clipped, '/') && !str_starts_with($clipped, '//')) return $clipped;
  if (preg_match('/^https?:\/\//i', $clipped)) return $clipped;
  return $fallback;
}

function cm_format_cpf(mixed $val): string {
  $digits = preg_replace('/\D+/', '', cm_str($val, 32));
  $digits = substr((string)$digits, 0, 11);
  if (strlen($digits) !== 11) return '';
  return substr($digits, 0, 3) . '.' . substr($digits, 3, 3) . '.' . substr($digits, 6, 3) . '-' . substr($digits, 9, 2);
}

function cm_format_phone(mixed $val): string {
  $d = substr((string)preg_replace('/\D+/', '', cm_str($val, 32)), 0, 11);
  $len = strlen($d);
  if ($len === 0) return '';
  if ($len <= 2) return '(' . $d;
  if ($len <= 3) return '(' . substr($d, 0, 2) . ') ' . substr($d, 2);
  if ($len <= 7) return '(' . substr($d, 0, 2) . ') ' . substr($d, 2, 1) . ' ' . substr($d, 3);
  return '(' . substr($d, 0, 2) . ') ' . substr($d, 2, 1) . ' ' . substr($d, 3, 4) . '-' . substr($d, 7, 4);
}

function cm_format_cep(string $val): string {
  $d = substr((string)preg_replace('/\D+/', '', $val), 0, 8);
  return strlen($d) <= 5 ? $d : substr($d, 0, 5) . '-' . substr($d, 5);
}

function cm_format_cnpj(string $val): string {
  $d = substr((string)preg_replace('/\D+/', '', $val), 0, 14);
  if (strlen($d) !== 14) return $val;
  return substr($d, 0, 2) . '.' . substr($d, 2, 3) . '.' . substr($d, 5, 3) . '/' . substr($d, 8, 4) . '-' . substr($d, 12, 2);
}

function cm_valid_media_signature(string $bin, string $mime): bool {
  if (strlen($bin) < 12) return false;
  if ($mime === 'image/jpeg' || $mime === 'image/jpg') {
    return ord($bin[0]) === 0xff && ord($bin[1]) === 0xd8 && ord($bin[2]) === 0xff;
  }
  if ($mime === 'image/png') {
    return ord($bin[0]) === 0x89 && substr($bin, 1, 3) === 'PNG';
  }
  if ($mime === 'image/webp') {
    return substr($bin, 0, 4) === 'RIFF' && substr($bin, 8, 4) === 'WEBP';
  }
  if ($mime === 'video/mp4' || $mime === 'video/quicktime') {
    return substr($bin, 4, 4) === 'ftyp';
  }
  if ($mime === 'video/webm') {
    return ord($bin[0]) === 0x1a && ord($bin[1]) === 0x45 && ord($bin[2]) === 0xdf && ord($bin[3]) === 0xa3;
  }
  if ($mime === 'video/ogg') {
    return substr($bin, 0, 4) === 'OggS';
  }
  return false;
}

function cm_effective_price(array $p): float {
  $promo = isset($p['precoPromocional']) ? (float)$p['precoPromocional'] : 0.0;
  return $promo > 0 ? $promo : (float)($p['preco'] ?? 0);
}

function cm_product_weight(array $p): float {
  if (!empty($p['pesoKg']) && (float)$p['pesoKg'] > 0) return (float)$p['pesoKg'];
  return match ($p['categoria'] ?? '') {
    'Armas' => 1.8,
    'Munições' => 0.9,
    'Equipamentos' => 0.75,
    'Cutelaria' => 0.55,
    'Vestuário' => 0.35,
    'Para armas' => 0.45,
    'Peças de Armaria' => 0.3,
    default => 0.2,
  };
}

function cm_product_controlled(array $p): bool {
  if (isset($p['produtoControlado'])) return (bool)$p['produtoControlado'];
  $cat = $p['categoria'] ?? '';
  return $cat === 'Armas' || $cat === 'Munições';
}

function cm_to_public_ecommerce_config(array $pc, bool $mpTokenConfigured): array {
  return [
    'nomeFantasia' => $pc['nomeFantasia'] ?? 'Casamata Clube de Tiro e Caça',
    'cnpj' => $pc['cnpj'] ?? '',
    'cepOrigem' => $pc['cepOrigem'] ?? '32604-225',
    'cidadeOrigem' => $pc['cidadeOrigem'] ?? 'Betim',
    'ufOrigem' => $pc['ufOrigem'] ?? 'MG',
    'mercadoPagoAtivo' => !empty($pc['mercadoPagoAtivo']),
    'mercadoPagoAmbiente' => $pc['mercadoPagoAmbiente'] ?? 'sandbox',
    'mercadoPagoPublicKey' => $pc['mercadoPagoPublicKey'] ?? '',
    'mercadoPagoOnlineReady' => !empty($pc['mercadoPagoAtivo']) && $mpTokenConfigured,
    'aceitaPix' => !empty($pc['aceitaPix']),
    'aceitaCartao' => !empty($pc['aceitaCartao']),
    'aceitaBoleto' => !empty($pc['aceitaBoleto']),
    'descontoPixPercentual' => (float)($pc['descontoPixPercentual'] ?? 5),
    'maxParcelas' => (int)($pc['maxParcelas'] ?? 12),
    'maxParcelasSemJuros' => (int)($pc['maxParcelasSemJuros'] ?? 6),
    'freteGratisAcimaDe' => (float)($pc['freteGratisAcimaDe'] ?? 499),
    'retiradaLocalAtiva' => !empty($pc['retiradaLocalAtiva']),
    'prazoRetiradaLocal' => $pc['prazoRetiradaLocal'] ?? 'Disponível em até 2 horas úteis na Recepção (Betim - MG)',
  ];
}

function cm_shipping_quote(string $cepDigits, array $resolvedItems, array $cfg): array {
  $cep = substr((string)preg_replace('/\D+/', '', $cepDigits), 0, 8);
  $subtotal = 0.0;
  $pesoTotal = 0.0;
  $possuiControlado = false;
  foreach ($resolvedItems as $row) {
    $prod = $row['product'];
    $qty = (int)$row['quantidade'];
    $subtotal += cm_effective_price($prod) * $qty;
    $pesoTotal += cm_product_weight($prod) * $qty;
    if (cm_product_controlled($prod)) $possuiControlado = true;
  }
  $subtotal = round($subtotal, 2);
  $pesoTotal = round(max(0.1, $pesoTotal), 3);

  $prefix2 = (int)substr($cep, 0, 2);
  $prefix3 = (int)substr($cep, 0, 3);
  $regiao = 'Brasil (Nacional)';
  $ufEstimada = 'BR';
  $isRmBh = ($prefix3 >= 300 && $prefix3 <= 349);
  $isMg = ($prefix2 >= 30 && $prefix2 <= 39);
  $isSudeste = ($prefix2 >= 1 && $prefix2 <= 39);

  if ($isRmBh) {
    $regiao = 'Betim / Região Metropolitana de BH';
    $ufEstimada = 'MG';
  } elseif ($isMg) {
    $regiao = 'Minas Gerais';
    $ufEstimada = 'MG';
  } elseif ($prefix2 >= 1 && $prefix2 <= 19) {
    $regiao = 'Sudeste (SP)';
    $ufEstimada = 'SP';
  } elseif ($prefix2 >= 20 && $prefix2 <= 28) {
    $regiao = 'Sudeste (RJ)';
    $ufEstimada = 'RJ';
  } elseif ($prefix2 === 29) {
    $regiao = 'Sudeste (ES)';
    $ufEstimada = 'ES';
  } elseif ($prefix2 >= 80 && $prefix2 <= 99) {
    $regiao = 'Região Sul';
    $ufEstimada = 'PR';
  } elseif ($prefix2 >= 70 && $prefix2 <= 79) {
    $regiao = 'Centro-Oeste';
    $ufEstimada = 'DF';
  } elseif ($prefix2 >= 40 && $prefix2 <= 65) {
    $regiao = 'Região Nordeste';
    $ufEstimada = 'BA';
  } elseif ($prefix2 >= 66 && $prefix2 <= 69) {
    $regiao = 'Região Norte';
    $ufEstimada = 'PA';
  }

  $opcoes = [];
  if (!empty($cfg['retiradaLocalAtiva']) || $possuiControlado) {
    $opcoes[] = [
      'id' => 'retirada',
      'nome' => 'Retirada no Clube Casamata (Betim - MG)',
      'valor' => 0.0,
      'prazoDiasUteis' => $cfg['prazoRetiradaLocal'] ?? 'Disponível em até 2 horas úteis na Recepção (Betim - MG)',
      'gratis' => true,
      'descricao' => 'Sem custo de envio. Apresente documento com foto' . ($possuiControlado ? ' e CR/CRAF' : '') . '.',
    ];
  }

  if (!$possuiControlado) {
    $extraKg = max(0.0, ceil($pesoTotal) - 1);
    $adicional = $extraKg * (float)($cfg['freteAdicionalPorKg'] ?? 6.5);
    $freeThreshold = (float)($cfg['freteGratisAcimaDe'] ?? 499);
    $qualifiesFree = $freeThreshold > 0 && $subtotal >= $freeThreshold;

    if (!empty($cfg['freteMotoboyAtivo']) && $isRmBh) {
      $valMoto = $qualifiesFree ? 0.0 : round((float)($cfg['valorMotoboyRegiao'] ?? 24.9), 2);
      $opcoes[] = [
        'id' => 'motoboy',
        'nome' => 'Entrega Expressa Motoboy (Betim / RMBH)',
        'valor' => $valMoto,
        'prazoDiasUteis' => 'Mesmo dia ou até 1 dia útil',
        'gratis' => $valMoto === 0.0,
        'descricao' => 'Entrega rápida na região metropolitana de Betim e Belo Horizonte.',
      ];
    }

    $pacBase = $isMg
      ? (float)($cfg['freteBasePacMg'] ?? 21.9)
      : ($isSudeste ? (float)($cfg['freteBasePacSudeste'] ?? 29.9) : (float)($cfg['freteBasePacOutros'] ?? 42.9));
    $sedexBase = $isMg
      ? (float)($cfg['freteBaseSedexMg'] ?? 34.9)
      : ($isSudeste ? (float)($cfg['freteBaseSedexSudeste'] ?? 49.9) : (float)($cfg['freteBaseSedexOutros'] ?? 74.9));

    $pacVal = $qualifiesFree ? 0.0 : round($pacBase + $adicional, 2);
    $sedexVal = round($sedexBase + $adicional * 1.25, 2);

    $opcoes[] = [
      'id' => 'pac',
      'nome' => 'Correios PAC (Econômico)',
      'valor' => $pacVal,
      'prazoDiasUteis' => $isMg ? '3 a 5 dias úteis' : ($isSudeste ? '5 a 8 dias úteis' : '7 a 12 dias úteis'),
      'gratis' => $pacVal === 0.0,
      'descricao' => $qualifiesFree ? 'Frete grátis liberado para este pedido!' : 'Entrega econômica com código de rastreamento.',
    ];
    $opcoes[] = [
      'id' => 'sedex',
      'nome' => 'Correios SEDEX (Expresso)',
      'valor' => $sedexVal,
      'prazoDiasUteis' => $isMg ? '1 a 2 dias úteis' : ($isSudeste ? '2 a 4 dias úteis' : '3 a 6 dias úteis'),
      'gratis' => false,
      'descricao' => 'Envio prioritário com rastreio completo.',
    ];
  }

  return [
    'cepDestino' => cm_format_cep($cep),
    'regiao' => $regiao,
    'ufEstimada' => $ufEstimada,
    'pesoTotalKg' => $pesoTotal,
    'possuiItemControlado' => $possuiControlado,
    'avisoControlado' => $possuiControlado
      ? 'Seu carrinho possui produto controlado (Arma ou Munição). Conforme legislação vigente, a entrega é exclusiva via Retirada Presencial no Clube Casamata mediante conferência de CR/CRAF.'
      : null,
    'opcoes' => $opcoes,
  ];
}

function cm_crc16(string $str): string {
  $crc = 0xFFFF;
  $len = strlen($str);
  for ($i = 0; $i < $len; $i++) {
    $crc ^= (ord($str[$i]) << 8);
    for ($b = 0; $b < 8; $b++) {
      $crc = ($crc & 0x8000) ? (($crc << 1) ^ 0x1021) : ($crc << 1);
      $crc &= 0xFFFF;
    }
  }
  return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
}

function cm_tlv(string $id, string $val): string {
  return $id . str_pad((string)strlen($val), 2, '0', STR_PAD_LEFT) . $val;
}

function cm_generate_pix(string $chavePix, string $nome, string $cidade, float $valor, string $txid): string {
  $cleanAscii = fn(string $s, int $max) => substr(strtoupper((string)preg_replace('/[^A-Za-z0-9 ]/', '', @iconv('UTF-8', 'ASCII//TRANSLIT', $s) ?: $s)), 0, $max);
  $merchant = cm_tlv('00', 'br.gov.bcb.pix') . cm_tlv('01', substr(trim($chavePix), 0, 77));
  $cleanTx = substr((string)preg_replace('/[^A-Za-z0-9]/', '', $txid), 0, 25) ?: 'CASAMATA';
  $payload = cm_tlv('00', '01')
    . cm_tlv('26', $merchant)
    . cm_tlv('52', '0000')
    . cm_tlv('53', '986')
    . cm_tlv('54', number_format($valor, 2, '.', ''))
    . cm_tlv('58', 'BR')
    . cm_tlv('59', $cleanAscii($nome, 25) ?: 'CASAMATA CLUBE')
    . cm_tlv('60', $cleanAscii($cidade, 15) ?: 'BETIM')
    . cm_tlv('62', cm_tlv('05', $cleanTx))
    . '6304';
  return $payload . cm_crc16($payload);
}

function cm_generate_boleto(string $numero, float $valor): string {
  $cents = str_pad((string)(int)round($valor * 100), 10, '0', STR_PAD_LEFT);
  $digits = preg_replace('/\D+/', '', $numero);
  $seed = str_pad(substr((string)$digits, -8), 8, '0', STR_PAD_LEFT);
  return "32390.00105 {$seed}0.004281 59030.001682 1 9985{$cents}";
}
