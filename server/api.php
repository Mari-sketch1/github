<?php
declare(strict_types=1);

const MAX_BODY = 4000000;
const SESSION_SECONDS = 2592000;
const COOKIE_SECURE = '__Host-put_session';
const COOKIE_DEV = 'put_dev_session';
const USER_ERROR = 'Проверьте имя и личный код.';

function send(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}
function requestData(): array {
    if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) send(415, ['error' => 'Ожидается JSON.']);
    $body = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if ($body === false || strlen($body) > MAX_BODY) send(413, ['error' => 'Объём данных превышает 4 МБ.']);
    try {
        $data = json_decode($body, true, 96, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        send(400, ['error' => 'Некорректный JSON.']);
    }
    if (!is_array($data)) send(400, ['error' => 'Некорректный запрос.']);
    return $data;
}
function query(PDO $db, string $sql, array $args = []): PDOStatement {
    $stmt = $db->prepare($sql);
    $stmt->execute($args);
    return $stmt;
}
function cookieName(array $config): string {
    return $config['dev'] ? COOKIE_DEV : COOKIE_SECURE;
}
function setSessionCookie(array $config, string $value, int $expires): void {
    setcookie(cookieName($config), $value, [
        'expires' => $expires, 'path' => '/', 'secure' => !$config['dev'], 'httponly' => true, 'samesite' => 'Strict'
    ]);
}
function sessionHash(array $config): ?string {
    $token = $_COOKIE[cookieName($config)] ?? '';
    return preg_match('/^[a-f0-9]{64}$/D', $token) ? hash('sha256', $token) : null;
}
function profile(PDO $db, array $config): array|false {
    $hash = sessionHash($config);
    if ($hash === null) return false;
    return query($db, 'SELECT profiles.id, profiles.name, profiles.revision, profiles.snapshot
        FROM sessions JOIN profiles ON profiles.id = sessions.profile_id WHERE token = ? AND expires > ?',
        [$hash, time()])->fetch();
}
function startsSession(PDO $db, array $config, string $id): void {
    $token = bin2hex(random_bytes(32));
    $expires = time() + SESSION_SECONDS;
    query($db, 'DELETE FROM sessions WHERE expires <= ? OR token = ?', [time(), sessionHash($config)]);
    query($db, 'INSERT INTO sessions(token, profile_id, expires) VALUES(?, ?, ?)', [hash('sha256', $token), $id, $expires]);
    setSessionCookie($config, $token, $expires);
}
function profileSummary(array $profile): array {
    return ['id' => $profile['id'], 'name' => $profile['name']];
}
function profileName(mixed $name): string {
    if (!is_string($name) || strlen($name) > 160) send(400, ['error' => 'Проверьте длину имени.']);
    $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
    if (!preg_match('/^[\p{L}\p{M}\p{N} _.-]{2,40}$/uD', $name)) {
        send(400, ['error' => 'Имя должно содержать от 2 до 40 букв, цифр или пробелов.']);
    }
    return $name;
}
function credentials(array $body, bool $register, bool $nameOnly): array {
    $name = profileName($body['name'] ?? '');
    $password = $nameOnly ? '' : ($body['password'] ?? '');
    if (!is_string($password) || strlen($password) > 256) send(400, ['error' => 'Проверьте длину личного кода.']);
    if (!$nameOnly && $register && (mb_strlen($password) < 12 || trim($password) === '')) {
        send(400, ['error' => 'Выберите личный код длиной не менее 12 символов.']);
    }
    return [$name, mb_strtolower($name, 'UTF-8'), $password];
}
function attempt(PDO $db, string $name): void {
    $time = time();
    $window = intdiv($time, 900);
    query($db, 'DELETE FROM attempts WHERE bucket < ?', [$window - 1]);
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    foreach (['ip:' . $ip => 25, 'name:' . $name => 8] as $identifier => $limit) {
        $key = hash('sha256', $identifier);
        $count = query($db, 'INSERT INTO attempts(key, bucket, hits) VALUES(?, ?, 1)
            ON CONFLICT(key, bucket) DO UPDATE SET hits = hits + 1 RETURNING hits', [$key, $window])->fetchColumn();
        if ((int) $count > $limit) {
            header('Retry-After: ' . (900 - $time % 900));
            send(429, ['error' => 'Слишком много попыток. Попробуйте позже.']);
        }
    }
}
function encodeSnapshot(string $json, array $config): string {
    if ($config['key'] === null) return $json;
    $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
    return base64_encode($nonce . sodium_crypto_secretbox($json, $nonce, $config['key']));
}
function decodeSnapshot(?string $value, array $config): mixed {
    if ($value === null) return null;
    if ($config['key'] !== null) {
        $raw = base64_decode($value, true);
        $length = SODIUM_CRYPTO_SECRETBOX_NONCEBYTES;
        if ($raw === false || strlen($raw) < $length + SODIUM_CRYPTO_SECRETBOX_MACBYTES) throw new RuntimeException('Invalid storage format');
        $value = sodium_crypto_secretbox_open(substr($raw, $length), substr($raw, 0, $length), $config['key']);
        if ($value === false) throw new RuntimeException('Invalid storage key');
    }
    return json_decode($value, false, 96, JSON_THROW_ON_ERROR);
}
function snapshotBody(mixed $value): string {
    if (!is_string($value) || strlen($value) > MAX_BODY) send(400, ['error' => 'Неверный формат дневника.']);
    try {
        $data = json_decode($value, false, 96, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        send(400, ['error' => 'Неверный документ дневника.']);
    }
    if (!is_object($data) || ($data->version ?? null) !== 2 ||
        !is_string($data->created ?? null) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $data->created)) {
        send(400, ['error' => 'Неверный формат дневника.']);
    }
    foreach (['logs', 'settings', 'spiritualDates', 'reviews', 'pauses'] as $name) {
        if (!is_object($data->{$name} ?? null)) send(400, ['error' => 'Неверная структура дневника.']);
    }
    return $value;
}
function snapshotResponse(array $profile, array $config): array {
    return [
        'profile' => profileSummary($profile), 'revision' => (int) $profile['revision'],
        'state' => decodeSnapshot($profile['snapshot'], $config), ...authMode($config)
    ];
}
function authMode(array $config): array {
    return $config['nameOnly'] ? ['nameOnly' => true] : [];
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: same-origin');
try {
    $privateDir = getenv('PUT_PRIVATE_DIR') ?: dirname(__DIR__) . '/put-private';
    $dev = PHP_SAPI === 'cli-server' && getenv('PUT_DEV') === '1';
    $file = $privateDir . '/config.php';
    $settings = is_file($file) ? require $file : [];
    $origin = $dev ? getenv('PUT_ORIGIN') : ($settings['origin'] ?? null);
    if (!is_string($origin) || (!$dev && !str_starts_with($origin, 'https://'))) send(503, ['error' => 'Облачное хранилище ещё не настроено.']);
    $key = $settings['storageKey'] ?? null;
    if (!$dev && (!is_string($key) || !preg_match('/^[a-f0-9]{64}$/D', $key))) throw new RuntimeException('Missing storage key');
    $config = ['dev' => $dev, 'key' => $key === null ? null : hex2bin($key), 'invite' => $settings['invite'] ?? '', 'limit' => $dev ? 50 : 1,
        'nameOnly' => $dev ? getenv('PUT_NAME_ONLY') === '1' : ($settings['nameOnly'] ?? false) === true];
    if (!$dev) header('Strict-Transport-Security: max-age=31536000');
    if (!is_dir($privateDir)) {
        if (!$dev || !mkdir($privateDir, 0700, true)) throw new RuntimeException('Missing private directory');
    }
    $action = $_GET['action'] ?? 'profile';
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if (($method === 'POST' && ($_SERVER['HTTP_ORIGIN'] ?? '') !== $origin) ||
        ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') send(403, ['error' => 'Запрос должен быть отправлен с сайта дневника.']);
    if (($action === 'profile' && $method !== 'GET') || ($action !== 'profile' && $method !== 'POST')) {
        send(405, ['error' => 'Неверный метод запроса.']);
    }

    umask(0077);
    $db = new PDO('sqlite:' . $privateDir . '/journal.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
    ]);
    $db->exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;');
    $schema = (int) $db->query('PRAGMA user_version')->fetchColumn();
    if ($schema === 0) $db->exec(file_get_contents(__DIR__ . '/schema.sql'));
    elseif ($schema !== 1) throw new RuntimeException('Unexpected database schema');

    if ($action === 'profile') {
        $user = profile($db, $config);
        send(200, $user ? snapshotResponse($user, $config) : ['profile' => null, ...authMode($config)]);
    }
    $body = requestData();
    if ($action === 'register' || $action === 'login') {
        [$name, $normalized, $password] = credentials($body, $action === 'register', $config['nameOnly']);
        attempt($db, $normalized);
        if ($action === 'register') {
            if (!$dev && ($config['invite'] === '' || !is_string($body['invite'] ?? null) ||
                !hash_equals($config['invite'], $body['invite']))) send(403, ['error' => 'Проверьте приглашение для регистрации.']);
            $id = bin2hex(random_bytes(16));
            $hash = $config['nameOnly'] ? '' : password_hash($password, PASSWORD_ARGON2ID, ['memory_cost' => 19456, 'time_cost' => 2, 'threads' => 1]);
            $insert = query($db, 'INSERT OR IGNORE INTO profiles(id, name, normalized, password_hash)
                SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM profiles) < CAST(? AS INTEGER)', [$id, $name, $normalized, $hash, $config['limit']]);
            if ($insert->rowCount() !== 1) send(409, ['error' => 'Профиль с таким именем уже есть или регистрация закрыта.']);
            startsSession($db, $config, $id);
            send(201, ['profile' => ['id' => $id, 'name' => $name], 'revision' => 0, 'state' => null, ...authMode($config)]);
        }
        $record = query($db, 'SELECT * FROM profiles WHERE normalized = ?', [$normalized])->fetch();
        // Keep password verification cost comparable for unknown usernames.
        $fallback = '$argon2id$v=19$m=19456,t=2,p=1$RXlaUE0za1lBWmFCNVFNag$8uKQYCULv1u426CxZqk/wSXZhY0YOET0bjKg5Fzk4YI';
        $validated = $config['nameOnly'] || password_verify($password, $record['password_hash'] ?? $fallback);
        if (!$validated || !$record) send(401, ['error' => $config['nameOnly'] ? 'Проверьте имя профиля.' : USER_ERROR]);
        startsSession($db, $config, $record['id']);
        send(200, snapshotResponse($record, $config));
    }
    $user = profile($db, $config);
    if (!$user) send(401, ['error' => 'Войдите снова для синхронизации.']);
    if ($action === 'logout') {
        query($db, 'DELETE FROM sessions WHERE token = ?', [sessionHash($config)]);
        setSessionCookie($config, '', time() - 3600);
        send(200, ['ok' => true]);
    }
    if ($action === 'save') {
        $revision = $body['revision'] ?? null;
        if (!is_int($revision) || $revision < 0) send(400, ['error' => 'Неверная версия журнала.']);
        $snapshot = encodeSnapshot(snapshotBody($body['snapshot'] ?? null), $config);
        $update = query($db, 'UPDATE profiles SET snapshot = ?, revision = revision + 1 WHERE id = ? AND revision = ?',
            [$snapshot, $user['id'], $revision]);
        if ($update->rowCount() !== 1) {
            $fresh = profile($db, $config);
            if (!$fresh) send(401, ['error' => 'Войдите снова.']);
            send(409, ['conflict' => true, ...snapshotResponse($fresh, $config)]);
        }
        send(200, ['revision' => $revision + 1]);
    }
    if ($action === 'delete') {
        $normalized = mb_strtolower($user['name'], 'UTF-8');
        attempt($db, $normalized);
        if ($config['nameOnly']) {
            if (mb_strtolower(profileName($body['name'] ?? ''), 'UTF-8') !== $normalized) send(400, ['error' => 'Введите имя открытого профиля.']);
        } else {
            $password = $body['password'] ?? '';
            $hash = query($db, 'SELECT password_hash FROM profiles WHERE id = ?', [$user['id']])->fetchColumn();
            if (!is_string($password) || strlen($password) > 256 || !is_string($hash) || !password_verify($password, $hash)) {
                send(401, ['error' => 'Личный код не подошёл.']);
            }
        }
        query($db, 'DELETE FROM profiles WHERE id = ?', [$user['id']]);
        setSessionCookie($config, '', time() - 3600);
        send(200, ['ok' => true]);
    }
    send(404, ['error' => 'Действие не найдено.']);
} catch (Throwable $error) {
    error_log('put api: ' . get_class($error) . ' at line ' . $error->getLine());
    send(500, ['error' => 'Ошибка облачного хранилища. Повторите позже.']);
}
