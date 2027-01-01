<?php
declare(strict_types=1);

$isHtmlPage = defined('API_IS_HTML_PAGE') && API_IS_HTML_PAGE;

if (!$isHtmlPage) {
    header('Content-Type: application/json; charset=utf-8');
}
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
header('X-LiteSpeed-Cache-Control: no-cache');

const API_CASHIER_SESSION_TTL = 2592000; // 30 days
const API_OWNER_SESSION_TTL = 604800;    // 7 days
const API_SESSION_REFRESH_INTERVAL = 3600; // refresh sliding expiry if >1h since last_seen_at

function api_json(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function api_error(string $message, int $status = 400, string $code = 'ERROR'): never
{
    api_json([
        'error' => $message,
        'code' => $code,
    ], $status);
}

set_exception_handler(static function (Throwable $e) use ($isHtmlPage): void {
    if ($e instanceof PDOException) {
        if ($isHtmlPage) {
            http_response_code(500);
            echo '<!doctype html><meta charset="utf-8"><title>Database Error</title><p>Database error. Check config.php and ensure mysql/setup.sql has been imported.</p>';
            exit;
        }
        api_handle_pdo_error($e, 'Database error.');
    }

    if ($isHtmlPage) {
        http_response_code(500);
        echo '<!doctype html><meta charset="utf-8"><title>Server Error</title><p>An unexpected server error occurred.</p>';
        exit;
    }

    api_error('Internal server error.', 500, 'SERVER_ERROR');
});

function api_load_config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }

    $configPath = __DIR__ . '/config.php';
    if (!is_file($configPath)) {
        if (defined('API_IS_HTML_PAGE') && API_IS_HTML_PAGE) {
            http_response_code(503);
            echo '<!doctype html><meta charset="utf-8"><title>Config Missing</title><p>Missing <code>api/config.php</code>. Copy <code>api/config.example.php</code> to <code>api/config.php</code> and enter your Hostinger MySQL credentials.</p>';
            exit;
        }
        api_error(
            'Server configuration missing. Copy api/config.example.php to api/config.php and enter your Hostinger MySQL credentials.',
            503,
            'CONFIG_MISSING'
        );
    }

    $loaded = require $configPath;
    if (!is_array($loaded)) {
        api_error('Invalid server configuration file.', 503, 'CONFIG_MISSING');
    }

    $config = $loaded;
    return $config;
}

function api_db(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $config = api_load_config();
    $host = (string) ($config['db_host'] ?? 'localhost');
    $port = (int) ($config['db_port'] ?? 3306);
    $name = (string) ($config['db_name'] ?? '');
    $user = (string) ($config['db_user'] ?? '');
    $pass = (string) ($config['db_pass'] ?? '');

    if ($name === '' || $user === '' || $name === 'YOUR_HOSTINGER_DB_NAME') {
        api_error(
            'Database credentials are not configured in api/config.php yet.',
            503,
            'CONFIG_MISSING'
        );
    }

    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $host, $port, $name);
    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec("SET time_zone = '+00:00'");
    } catch (PDOException $e) {
        api_handle_pdo_error($e, 'Could not connect to the MySQL database.');
    }

    return $pdo;
}

function api_handle_pdo_error(PDOException $e, string $fallback): never
{
    $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());
    $driverCode = isset($e->errorInfo[1]) ? (int) $e->errorInfo[1] : 0;

    if ($sqlState === '42S02' || $driverCode === 1146) {
        api_error(
            'Database tables are missing. Import mysql/setup.sql in Hostinger phpMyAdmin.',
            503,
            'SCHEMA_MISSING'
        );
    }

    if ($sqlState === '23000' || $driverCode === 1062) {
        api_error('A record with that value already exists.', 409, 'DUPLICATE');
    }

    if ($driverCode === 1045 || $driverCode === 1049 || $driverCode === 2002) {
        api_error(
            'Database connection failed. Check db_host, db_name, db_user, and db_pass in api/config.php.',
            503,
            'DB_CONNECTION_ERROR'
        );
    }

    api_error($fallback, 500, 'DB_ERROR');
}

function api_ensure_auth_tables(PDO $pdo): void
{
    static $ensured = false;
    if ($ensured) {
        return;
    }

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS app_settings (
            setting_key VARCHAR(64) NOT NULL,
            setting_value TEXT NOT NULL,
            updated_by CHAR(36) NULL,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (setting_key),
            KEY idx_app_settings_updated_by (updated_by),
            CONSTRAINT fk_app_settings_updated_by
                FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS user_sessions (
            token_hash CHAR(64) NOT NULL,
            user_id CHAR(36) NULL,
            role ENUM('owner', 'cashier') NOT NULL,
            expires_at DATETIME NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (token_hash),
            KEY idx_user_sessions_expires_at (expires_at),
            KEY idx_user_sessions_role (role),
            KEY idx_user_sessions_user_id (user_id),
            CONSTRAINT fk_user_sessions_user
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS login_attempts (
            ip_hash CHAR(64) NOT NULL,
            failed_count INT NOT NULL DEFAULT 0,
            first_failed_at DATETIME NOT NULL,
            locked_until DATETIME NULL,
            PRIMARY KEY (ip_hash)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    $ensured = true;
}

function api_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    if (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') {
        return true;
    }
    return false;
}

function api_session_cookie_name(): string
{
    $config = api_load_config();
    $sessionName = preg_replace('/[^A-Za-z0-9_]/', '', (string) ($config['session_name'] ?? 'villamers_pos_sid'));
    return $sessionName !== '' ? $sessionName : 'villamers_pos_sid';
}

function api_set_session_cookie(string $token, int $expiresTimestamp): void
{
    setcookie(api_session_cookie_name(), $token, [
        'expires' => $expiresTimestamp,
        'path' => '/',
        'domain' => '',
        'secure' => api_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function api_clear_session_cookie(): void
{
    setcookie(api_session_cookie_name(), '', [
        'expires' => time() - 42000,
        'path' => '/',
        'domain' => '',
        'secure' => api_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function api_create_session(PDO $pdo, ?string $userId, string $role): void
{
    api_ensure_auth_tables($pdo);

    $ttl = $role === 'cashier' ? API_CASHIER_SESSION_TTL : API_OWNER_SESSION_TTL;
    $nowTs = time();
    $expiresTs = $nowTs + $ttl;
    $nowStr = gmdate('Y-m-d H:i:s', $nowTs);
    $expiresStr = gmdate('Y-m-d H:i:s', $expiresTs);

    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);

    // Replace any existing session token sent by this browser.
    $oldToken = $_COOKIE[api_session_cookie_name()] ?? null;
    if (is_string($oldToken) && $oldToken !== '') {
        $delOld = $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?');
        $delOld->execute([hash('sha256', $oldToken)]);
    }

    // Best-effort cleanup of expired sessions.
    $pdo->prepare('DELETE FROM user_sessions WHERE expires_at <= ?')->execute([$nowStr]);

    $ins = $pdo->prepare(
        'INSERT INTO user_sessions (token_hash, user_id, role, expires_at, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    $ins->execute([$tokenHash, $userId, $role, $expiresStr, $nowStr, $nowStr]);

    api_set_session_cookie($token, $expiresTs);
}

function api_clear_session(?PDO $pdo = null): void
{
    $cookieName = api_session_cookie_name();
    $token = $_COOKIE[$cookieName] ?? null;

    if (is_string($token) && $token !== '' && $pdo !== null) {
        api_ensure_auth_tables($pdo);
        $stmt = $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?');
        $stmt->execute([hash('sha256', $token)]);
    }

    api_clear_session_cookie();
}

function api_start_setup_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $lifetime = 3600; // 1 hour
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', (string) $lifetime);

    session_name('villamers_setup_sid');
    session_set_cookie_params([
        'lifetime' => $lifetime,
        'path' => '/',
        'domain' => '',
        'secure' => api_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    session_start();
}

function api_get_cashier_pin_meta(PDO $pdo): array
{
    api_ensure_auth_tables($pdo);

    $stmt = $pdo->prepare(
        "SELECT setting_key, setting_value, updated_at
         FROM app_settings
         WHERE setting_key IN ('cashier_pin_hash', 'cashier_pin_length', 'cashier_pin_is_default')"
    );
    $stmt->execute();
    $rows = $stmt->fetchAll();

    $map = [];
    $updatedAt = null;
    foreach ($rows as $row) {
        $key = (string) $row['setting_key'];
        $map[$key] = (string) $row['setting_value'];
        if ($key === 'cashier_pin_hash' && !empty($row['updated_at'])) {
            $updatedAt = (string) $row['updated_at'];
        }
    }

    if (!isset($map['cashier_pin_hash']) || $map['cashier_pin_hash'] === '') {
        $defaultHash = password_hash('0000', PASSWORD_DEFAULT);
        $now = api_utc_now();

        $upsert = $pdo->prepare(
            'INSERT IGNORE INTO app_settings (setting_key, setting_value, updated_by, updated_at)
             VALUES (?, ?, NULL, ?)'
        );
        $upsert->execute(['cashier_pin_hash', $defaultHash, $now]);
        $upsert->execute(['cashier_pin_length', '4', $now]);
        $upsert->execute(['cashier_pin_is_default', '1', $now]);

        // Re-read in case of concurrent first request.
        $stmt->execute();
        $map = [];
        $updatedAt = null;
        foreach ($stmt->fetchAll() as $row) {
            $key = (string) $row['setting_key'];
            $map[$key] = (string) $row['setting_value'];
            if ($key === 'cashier_pin_hash' && !empty($row['updated_at'])) {
                $updatedAt = (string) $row['updated_at'];
            }
        }
    }

    $length = isset($map['cashier_pin_length']) ? (int) $map['cashier_pin_length'] : 4;
    if ($length < 4 || $length > 8) {
        $length = 4;
    }

    return [
        'hash' => (string) ($map['cashier_pin_hash'] ?? ''),
        'length' => $length,
        'is_default' => ($map['cashier_pin_is_default'] ?? '1') === '1',
        'updated_at' => api_iso_utc($updatedAt),
    ];
}

function api_require_same_origin(): void
{
    $hostHeader = strtolower(trim((string) ($_SERVER['HTTP_HOST'] ?? '')));
    $requestHost = parse_url('http://' . $hostHeader, PHP_URL_HOST);

    $origin = trim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
    if ($origin !== '') {
        $originHost = parse_url($origin, PHP_URL_HOST);
        if (!$originHost || !$requestHost || strtolower($originHost) !== strtolower($requestHost)) {
            api_error('Cross-origin request rejected.', 403, 'ORIGIN_MISMATCH');
        }
    } else {
        $referer = trim((string) ($_SERVER['HTTP_REFERER'] ?? ''));
        if ($referer !== '') {
            $refHost = parse_url($referer, PHP_URL_HOST);
            if (!$refHost || !$requestHost || strtolower($refHost) !== strtolower($requestHost)) {
                api_error('Cross-origin request rejected.', 403, 'ORIGIN_MISMATCH');
            }
        }
    }

    $requestedWith = strtolower(trim((string) ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '')));
    $contentType = strtolower(trim((string) ($_SERVER['CONTENT_TYPE'] ?? '')));
    if ($requestedWith !== 'fetch' && strpos($contentType, 'application/json') !== 0) {
        api_error('Invalid request headers.', 403, 'CSRF_HEADER_REQUIRED');
    }
}

function api_read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        api_error('Invalid JSON request body.', 400, 'INVALID_JSON');
    }

    return $decoded;
}

function api_current_user(): ?array
{
    $token = $_COOKIE[api_session_cookie_name()] ?? null;
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/', $token)) {
        return null;
    }

    $pdo = api_db();
    api_ensure_auth_tables($pdo);

    $tokenHash = hash('sha256', $token);
    $nowTs = time();
    $nowStr = gmdate('Y-m-d H:i:s', $nowTs);

    $stmt = $pdo->prepare(
        'SELECT token_hash, user_id, role, expires_at, last_seen_at
         FROM user_sessions
         WHERE token_hash = ? AND expires_at > ?
         LIMIT 1'
    );
    $stmt->execute([$tokenHash, $nowStr]);
    $sessionRow = $stmt->fetch();

    if (!$sessionRow) {
        api_clear_session_cookie();
        return null;
    }

    $role = (string) $sessionRow['role'];
    $userId = $sessionRow['user_id'] !== null ? (string) $sessionRow['user_id'] : null;
    $userPayload = null;

    if ($role === 'cashier' && $userId === null) {
        $userPayload = [
            'id' => null,
            'email' => null,
            'full_name' => 'Cashier',
            'role' => 'cashier',
            'auth_type' => 'pin',
        ];
    } elseif ($userId !== null) {
        $uStmt = $pdo->prepare(
            'SELECT id, email, full_name, role, is_active FROM users WHERE id = ? LIMIT 1'
        );
        $uStmt->execute([$userId]);
        $userRow = $uStmt->fetch();

        if (!$userRow || (int) $userRow['is_active'] !== 1) {
            $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$tokenHash]);
            api_clear_session_cookie();
            return null;
        }

        $role = (string) $userRow['role'];
        $userPayload = [
            'id' => (string) $userRow['id'],
            'email' => (string) $userRow['email'],
            'full_name' => $userRow['full_name'] !== null ? (string) $userRow['full_name'] : null,
            'role' => $role,
            'auth_type' => 'password',
        ];
    } else {
        $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$tokenHash]);
        api_clear_session_cookie();
        return null;
    }

    // Sliding expiry refresh if last_seen_at is older than 1 hour.
    $lastSeenTs = strtotime((string) $sessionRow['last_seen_at'] . ' UTC') ?: 0;
    if ($nowTs - $lastSeenTs >= API_SESSION_REFRESH_INTERVAL) {
        $ttl = $role === 'cashier' ? API_CASHIER_SESSION_TTL : API_OWNER_SESSION_TTL;
        $newExpiresTs = $nowTs + $ttl;
        $newExpiresStr = gmdate('Y-m-d H:i:s', $newExpiresTs);
        $upd = $pdo->prepare(
            'UPDATE user_sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?'
        );
        $upd->execute([$nowStr, $newExpiresStr, $tokenHash]);
        api_set_session_cookie($token, $newExpiresTs);
    }

    return $userPayload;
}

function api_require_user(?array $allowedRoles = null): array
{
    $user = api_current_user();
    if ($user === null) {
        api_error('Please sign in to continue.', 401, 'UNAUTHENTICATED');
    }

    if ($allowedRoles !== null && !in_array($user['role'], $allowedRoles, true)) {
        api_error('You do not have permission to perform this action.', 403, 'FORBIDDEN');
    }

    return $user;
}

function api_uuid_v4(): string
{
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function api_utc_now(): string
{
    return gmdate('Y-m-d H:i:s');
}

function api_manila_today(): string
{
    $config = api_load_config();
    $tzName = (string) ($config['timezone'] ?? 'Asia/Manila');
    try {
        $tz = new DateTimeZone($tzName);
    } catch (Exception) {
        $tz = new DateTimeZone('Asia/Manila');
    }
    return (new DateTimeImmutable('now', $tz))->format('Y-m-d');
}

function api_iso_utc(?string $datetime): ?string
{
    if ($datetime === null || $datetime === '') {
        return null;
    }
    $dt = DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $datetime, new DateTimeZone('UTC'));
    if ($dt !== false) {
        return $dt->format('Y-m-d\TH:i:s\Z');
    }
    try {
        return (new DateTimeImmutable($datetime, new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s\Z');
    } catch (Exception) {
        return $datetime;
    }
}

function api_is_valid_date_key(string $value): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
        return false;
    }
    [$y, $m, $d] = array_map('intval', explode('-', $value));
    return checkdate($m, $d, $y);
}

function api_trim_or_null(mixed $value): ?string
{
    if (!is_string($value)) {
        return null;
    }
    $trimmed = trim($value);
    return $trimmed === '' ? null : $trimmed;
}

function api_to_centavos(float|int|string $value): int
{
    return (int) round(((float) $value) * 100);
}
