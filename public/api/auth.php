<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

const API_PIN_MAX_FAILURES = 8;
const API_PIN_WINDOW_SECONDS = 600; // 10 minutes
const API_PIN_LOCKOUT_SECONDS = 300; // 5 minutes

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if ($method === 'GET') {
    api_load_config();
    $pdo = api_db();
    // Ensure core schema is present even when nobody is logged in yet.
    $pdo->query('SELECT 1 FROM users LIMIT 1');
    api_ensure_auth_tables($pdo);

    $pinMeta = api_get_cashier_pin_meta($pdo);
    $user = api_current_user();

    api_json([
        'user' => $user,
        'pin_length' => $pinMeta['length'],
    ]);
}

if ($method === 'POST') {
    api_require_same_origin();
    $body = api_read_json_body();
    $action = (string) ($body['action'] ?? '');

    if ($action === 'login') {
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');

        if ($email === '' || $password === '') {
            api_error('Email and password are required.', 400, 'INVALID_INPUT');
        }

        $pdo = api_db();
        $stmt = $pdo->prepare(
            'SELECT id, email, password_hash, full_name, role, is_active FROM users WHERE email = ? LIMIT 1'
        );
        $stmt->execute([$email]);
        $row = $stmt->fetch();

        if (!$row || (int) $row['is_active'] !== 1 || !password_verify($password, (string) $row['password_hash'])) {
            api_error('Wrong email or password. Check them and try again.', 401, 'INVALID_CREDENTIALS');
        }

        $role = (string) $row['role'];
        api_create_session($pdo, (string) $row['id'], $role);

        api_json([
            'user' => [
                'id' => (string) $row['id'],
                'email' => (string) $row['email'],
                'full_name' => $row['full_name'] !== null ? (string) $row['full_name'] : null,
                'role' => $role,
                'auth_type' => 'password',
            ],
        ]);
    }

    if ($action === 'login_pin') {
        $pin = trim((string) ($body['pin'] ?? ''));
        if (!preg_match('/^\d{4,8}$/', $pin)) {
            api_error('Enter a valid 4 to 8 digit PIN.', 400, 'INVALID_PIN');
        }

        $pdo = api_db();
        api_ensure_auth_tables($pdo);

        $ipHash = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
        $nowTs = time();
        $nowStr = gmdate('Y-m-d H:i:s', $nowTs);

        $attStmt = $pdo->prepare(
            'SELECT failed_count, first_failed_at, locked_until FROM login_attempts WHERE ip_hash = ? LIMIT 1'
        );
        $attStmt->execute([$ipHash]);
        $attempt = $attStmt->fetch();

        if ($attempt && !empty($attempt['locked_until'])) {
            $lockedUntilTs = strtotime((string) $attempt['locked_until'] . ' UTC') ?: 0;
            if ($lockedUntilTs > $nowTs) {
                $waitMinutes = (int) ceil(($lockedUntilTs - $nowTs) / 60);
                api_error(
                    sprintf('Too many wrong PIN attempts. Try again in %d minute%s.', $waitMinutes, $waitMinutes === 1 ? '' : 's'),
                    429,
                    'TOO_MANY_ATTEMPTS'
                );
            }
        }

        $pinMeta = api_get_cashier_pin_meta($pdo);
        if (!password_verify($pin, $pinMeta['hash'])) {
            $failedCount = 1;
            $firstFailedStr = $nowStr;
            $lockedUntilStr = null;

            if ($attempt) {
                $firstFailedTs = strtotime((string) $attempt['first_failed_at'] . ' UTC') ?: 0;
                $withinWindow = ($nowTs - $firstFailedTs) <= API_PIN_WINDOW_SECONDS;
                $failedCount = $withinWindow ? ((int) $attempt['failed_count'] + 1) : 1;
                $firstFailedStr = $withinWindow ? (string) $attempt['first_failed_at'] : $nowStr;
            }

            if ($failedCount >= API_PIN_MAX_FAILURES) {
                $lockedUntilStr = gmdate('Y-m-d H:i:s', $nowTs + API_PIN_LOCKOUT_SECONDS);
            }

            $upsertAtt = $pdo->prepare(
                'INSERT INTO login_attempts (ip_hash, failed_count, first_failed_at, locked_until)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                     failed_count = VALUES(failed_count),
                     first_failed_at = VALUES(first_failed_at),
                     locked_until = VALUES(locked_until)'
            );
            $upsertAtt->execute([$ipHash, $failedCount, $firstFailedStr, $lockedUntilStr]);

            if ($lockedUntilStr !== null) {
                api_error('Too many wrong PIN attempts. Try again in 5 minutes.', 429, 'TOO_MANY_ATTEMPTS');
            }

            api_error('Incorrect PIN. Try again.', 401, 'INVALID_PIN');
        }

        $pdo->prepare('DELETE FROM login_attempts WHERE ip_hash = ?')->execute([$ipHash]);
        api_create_session($pdo, null, 'cashier');

        api_json([
            'user' => [
                'id' => null,
                'email' => null,
                'full_name' => 'Cashier',
                'role' => 'cashier',
                'auth_type' => 'pin',
            ],
        ]);
    }

    if ($action === 'logout') {
        api_clear_session(api_db());
        api_json(['ok' => true]);
    }

    api_error('Unknown auth action.', 400, 'INVALID_ACTION');
}

api_error('Method not allowed.', 405, 'METHOD_NOT_ALLOWED');
