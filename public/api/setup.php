<?php
declare(strict_types=1);

define('API_IS_HTML_PAGE', true);
require_once __DIR__ . '/bootstrap.php';

header('Content-Type: text/html; charset=utf-8');

$config = api_load_config();
$secret = trim((string) ($config['setup_secret'] ?? ''));

if ($secret === '') {
    http_response_code(403);
    ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Setup Disabled — Villamer's POS</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #161211; color: #f5f5f4; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1rem; }
    .card { background: #fff; color: #1c1917; max-width: 460px; width: 100%; border-radius: 16px; border-top: 4px solid #cc1d1d; padding: 1.5rem 2rem; box-shadow: 0 20px 40px rgba(0,0,0,.35); }
    code { background: #f5f5f4; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.9em; }
  </style>
</head>
<body>
  <div class="card">
    <h1 style="margin-top:0;font-size:1.35rem;">Setup tool is disabled</h1>
    <p>For security, <code>api/setup.php</code> is locked whenever <code>setup_secret</code> is empty in <code>api/config.php</code>.</p>
    <p style="margin-bottom:0;">To create or reset Owner/Cashier accounts, set a temporary <code>setup_secret</code> in <code>api/config.php</code>, refresh this page, then clear it when finished.</p>
  </div>
</body>
</html>
    <?php
    exit;
}

api_start_setup_session();
if (empty($_SESSION['setup_csrf'])) {
    $_SESSION['setup_csrf'] = bin2hex(random_bytes(32));
}
$csrf = (string) $_SESSION['setup_csrf'];

$message = '';
$error = '';
$unlocked = !empty($_SESSION['setup_unlocked']);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $postedCsrf = (string) ($_POST['csrf'] ?? '');
    if (!hash_equals($csrf, $postedCsrf)) {
        $error = 'Invalid form token. Refresh the page and try again.';
    } else {
        $action = (string) ($_POST['action'] ?? '');

        if ($action === 'unlock') {
            $providedSecret = (string) ($_POST['secret'] ?? '');
            if (hash_equals($secret, $providedSecret)) {
                session_regenerate_id(true);
                $_SESSION['setup_unlocked'] = true;
                $unlocked = true;
            } else {
                $error = 'Wrong setup secret.';
            }
        } elseif ($action === 'lock') {
            unset($_SESSION['setup_unlocked']);
            $unlocked = false;
            $message = 'Setup session locked.';
        } elseif ($action === 'save_user' && $unlocked) {
            $email = strtolower(trim((string) ($_POST['email'] ?? '')));
            $password = (string) ($_POST['password'] ?? '');
            $fullName = trim((string) ($_POST['full_name'] ?? ''));
            $role = (string) ($_POST['role'] ?? 'cashier');
            $isActive = isset($_POST['is_active']) ? 1 : 0;

            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $error = 'Enter a valid email address.';
            } elseif (!in_array($role, ['owner', 'cashier'], true)) {
                $error = 'Select a valid role.';
            } else {
                $pdo = api_db();
                $existing = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
                $existing->execute([$email]);
                $existingRow = $existing->fetch();

                if ($existingRow) {
                    if ($password !== '') {
                        if (strlen($password) < 6) {
                            $error = 'Password must be at least 6 characters.';
                        } else {
                            $upd = $pdo->prepare(
                                'UPDATE users SET password_hash = ?, full_name = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?'
                            );
                            $upd->execute([
                                password_hash($password, PASSWORD_DEFAULT),
                                $fullName !== '' ? $fullName : ucfirst($role),
                                $role,
                                $isActive,
                                api_utc_now(),
                                (string) $existingRow['id'],
                            ]);
                            $message = "Updated account for $email ($role) with a new password.";
                        }
                    } else {
                        $upd = $pdo->prepare(
                            'UPDATE users SET full_name = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?'
                        );
                        $upd->execute([
                            $fullName !== '' ? $fullName : ucfirst($role),
                            $role,
                            $isActive,
                            api_utc_now(),
                            (string) $existingRow['id'],
                        ]);
                        $message = "Updated account for $email ($role). Password unchanged.";
                    }
                } else {
                    if (strlen($password) < 6) {
                        $error = 'New accounts require a password of at least 6 characters.';
                    } else {
                        $ins = $pdo->prepare(
                            'INSERT INTO users (id, email, password_hash, full_name, role, is_active, created_at, updated_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                        );
                        $now = api_utc_now();
                        $ins->execute([
                            api_uuid_v4(),
                            $email,
                            password_hash($password, PASSWORD_DEFAULT),
                            $fullName !== '' ? $fullName : ucfirst($role),
                            $role,
                            $isActive,
                            $now,
                            $now,
                        ]);
                        $message = "Created $role account for $email.";
                    }
                }
            }
        }
    }
}

$users = [];
if ($unlocked) {
    $pdo = api_db();
    $users = $pdo->query('SELECT email, full_name, role, is_active, created_at FROM users ORDER BY role ASC, email ASC')->fetchAll();
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Staff Account Setup — Villamer's POS</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #161211; color: #1c1917; margin: 0; padding: 2rem 1rem; }
    .wrap { max-width: 680px; margin: 0 auto; background: #fff; border-radius: 16px; border-top: 4px solid #cc1d1d; padding: 1.5rem 2rem; box-shadow: 0 20px 40px rgba(0,0,0,.35); }
    h1 { margin: 0 0 0.25rem; font-size: 1.4rem; }
    .sub { margin: 0 0 1.25rem; color: #57534e; font-size: 0.92rem; }
    .warn { background: #fffbeb; border: 1px solid #fcd34d; color: #78350f; padding: 0.75rem 1rem; border-radius: 10px; font-size: 0.88rem; margin-bottom: 1rem; }
    .ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 0.75rem 1rem; border-radius: 10px; font-size: 0.9rem; margin-bottom: 1rem; }
    .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 0.75rem 1rem; border-radius: 10px; font-size: 0.9rem; margin-bottom: 1rem; }
    label { display: block; font-size: 0.88rem; font-weight: 600; margin-top: 0.85rem; }
    input[type="text"], input[type="email"], input[type="password"], select { width: 100%; padding: 0.65rem 0.75rem; margin-top: 0.25rem; border: 1px solid #d6d3d1; border-radius: 8px; font-size: 0.98rem; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    button { cursor: pointer; border: 0; border-radius: 8px; padding: 0.7rem 1.1rem; font-weight: 700; font-size: 0.95rem; }
    .btn-primary { background: #cc1d1d; color: #fff; margin-top: 1rem; }
    .btn-secondary { background: #e7e5e4; color: #1c1917; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.75rem; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.55rem 0.5rem; border-bottom: 1px solid #e7e5e4; }
    th { font-size: 0.78rem; text-transform: uppercase; color: #57534e; }
    code { background: #f5f5f4; padding: 0.1rem 0.3rem; border-radius: 4px; }
    @media (max-width: 520px) { .row { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Villamer's POS — Staff Account Setup</h1>
    <p class="sub">Create or update Owner accounts in MySQL. Cashiers unlock <code>/</code> using the Cashier PIN (default <code>0000</code>, changeable inside Owner Admin).</p>

    <div class="warn">
      <strong>Security reminder:</strong> Clear <code>setup_secret</code> back to <code>''</code> in <code>api/config.php</code> (or delete <code>api/setup.php</code>) as soon as you finish creating accounts.
    </div>

    <?php if ($message !== ''): ?>
      <div class="ok"><?= htmlspecialchars($message, ENT_QUOTES, 'UTF-8') ?></div>
    <?php endif; ?>
    <?php if ($error !== ''): ?>
      <div class="err"><?= htmlspecialchars($error, ENT_QUOTES, 'UTF-8') ?></div>
    <?php endif; ?>

    <?php if (!$unlocked): ?>
      <form method="post">
        <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
        <input type="hidden" name="action" value="unlock">
        <label for="secret">Setup Secret (from <code>api/config.php</code>)</label>
        <input id="secret" name="secret" type="password" required autofocus>
        <button type="submit" class="btn-primary">Unlock Setup</button>
      </form>
    <?php else: ?>
      <form method="post">
        <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
        <input type="hidden" name="action" value="save_user">
        <div class="row">
          <div>
            <label for="email">Email</label>
            <input id="email" name="email" type="email" required placeholder="owner@villamers.com">
          </div>
          <div>
            <label for="full_name">Full Name</label>
            <input id="full_name" name="full_name" type="text" placeholder="Owner / Cashier">
          </div>
        </div>
        <div class="row">
          <div>
            <label for="role">Role</label>
            <select id="role" name="role">
              <option value="owner">Owner (Admin Portal)</option>
              <option value="cashier">Cashier (POS Register)</option>
            </select>
          </div>
          <div>
            <label for="password">Password (blank keeps existing)</label>
            <input id="password" name="password" type="password" minlength="6" placeholder="Min. 6 characters">
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:0.5rem;font-weight:500;">
          <input type="checkbox" name="is_active" value="1" checked> Account is active
        </label>
        <button type="submit" class="btn-primary">Save Account</button>
      </form>

      <h2 style="margin:1.75rem 0 0.25rem;font-size:1.1rem;">Existing Accounts</h2>
      <?php if (empty($users)): ?>
        <p style="color:#57534e;font-size:0.9rem;">No accounts created yet. Add one Owner and one Cashier above.</p>
      <?php else: ?>
        <table>
          <thead>
            <tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th></tr>
          </thead>
          <tbody>
            <?php foreach ($users as $u): ?>
              <tr>
                <td><?= htmlspecialchars((string) $u['email'], ENT_QUOTES, 'UTF-8') ?></td>
                <td><?= htmlspecialchars((string) ($u['full_name'] ?? ''), ENT_QUOTES, 'UTF-8') ?></td>
                <td><?= htmlspecialchars((string) $u['role'], ENT_QUOTES, 'UTF-8') ?></td>
                <td><?= (int) $u['is_active'] === 1 ? 'Active' : 'Disabled' ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      <?php endif; ?>

      <form method="post" style="margin-top:1.25rem;">
        <input type="hidden" name="csrf" value="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
        <input type="hidden" name="action" value="lock">
        <button type="submit" class="btn-secondary">Lock Setup Session</button>
      </form>
    <?php endif; ?>
  </div>
</body>
</html>
