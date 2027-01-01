<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if ($method === 'GET') {
    api_require_user(['owner']);
    $pdo = api_db();
    $pinMeta = api_get_cashier_pin_meta($pdo);

    api_json([
        'cashier_pin' => [
            'length' => $pinMeta['length'],
            'is_default' => $pinMeta['is_default'],
            'updated_at' => $pinMeta['updated_at'],
        ],
    ]);
}

if ($method === 'POST') {
    api_require_same_origin();
    $owner = api_require_user(['owner']);
    $body = api_read_json_body();
    $action = (string) ($body['action'] ?? '');

    if ($action === 'update_cashier_pin') {
        $pin = trim((string) ($body['pin'] ?? ''));
        if (!preg_match('/^\d{4,8}$/', $pin)) {
            api_error('Cashier PIN must be 4 to 8 digits.', 400, 'INVALID_PIN');
        }

        $invalidateSessions = !empty($body['invalidate_sessions']);
        $pinHash = password_hash($pin, PASSWORD_DEFAULT);
        $pinLength = (string) strlen($pin);
        $isDefault = $pin === '0000' ? '1' : '0';
        $now = api_utc_now();

        $pdo = api_db();
        api_ensure_auth_tables($pdo);

        $pdo->beginTransaction();
        try {
            $upsert = $pdo->prepare(
                'INSERT INTO app_settings (setting_key, setting_value, updated_by, updated_at)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                     setting_value = VALUES(setting_value),
                     updated_by = VALUES(updated_by),
                     updated_at = VALUES(updated_at)'
            );
            $upsert->execute(['cashier_pin_hash', $pinHash, $owner['id'], $now]);
            $upsert->execute(['cashier_pin_length', $pinLength, $owner['id'], $now]);
            $upsert->execute(['cashier_pin_is_default', $isDefault, $owner['id'], $now]);

            // Reset PIN lockout counters whenever the owner updates the PIN.
            $pdo->exec('DELETE FROM login_attempts');

            if ($invalidateSessions) {
                $pdo->exec("DELETE FROM user_sessions WHERE role = 'cashier'");
            }

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not update cashier PIN.');
        }

        api_json([
            'cashier_pin' => [
                'length' => strlen($pin),
                'is_default' => $pin === '0000',
                'updated_at' => api_iso_utc($now),
            ],
        ]);
    }

    api_error('Unknown settings action.', 400, 'INVALID_ACTION');
}

api_error('Method not allowed.', 405, 'METHOD_NOT_ALLOWED');
