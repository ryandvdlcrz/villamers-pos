<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

function format_product_row(array $row, array $variants, array $modifiers): array
{
    return [
        'id' => (string) $row['id'],
        'name' => (string) $row['name'],
        'category' => (string) $row['category'],
        'base_price' => (float) $row['base_price'],
        'description' => $row['description'] !== null ? (string) $row['description'] : null,
        'is_available' => (bool) (int) $row['is_available'],
        'product_variants' => $variants,
        'product_modifiers' => $modifiers,
    ];
}

function fetch_product_by_id(PDO $pdo, string $productId): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, name, category, base_price, description, is_available FROM products WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$productId]);
    $product = $stmt->fetch();
    if (!$product) {
        return null;
    }

    $vStmt = $pdo->prepare(
        'SELECT id, variant_name, price FROM product_variants WHERE product_id = ? ORDER BY price ASC, variant_name ASC'
    );
    $vStmt->execute([$productId]);
    $variants = array_map(
        static fn(array $v): array => [
            'id' => (string) $v['id'],
            'variant_name' => (string) $v['variant_name'],
            'price' => (float) $v['price'],
        ],
        $vStmt->fetchAll()
    );

    $mStmt = $pdo->prepare(
        'SELECT id, modifier_name FROM product_modifiers WHERE product_id = ? ORDER BY modifier_name ASC'
    );
    $mStmt->execute([$productId]);
    $modifiers = array_map(
        static fn(array $m): array => [
            'id' => (string) $m['id'],
            'modifier_name' => (string) $m['modifier_name'],
        ],
        $mStmt->fetchAll()
    );

    return format_product_row($product, $variants, $modifiers);
}

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if ($method === 'GET') {
    api_require_user(['owner', 'cashier']);
    $pdo = api_db();

    $productsRows = $pdo->query(
        'SELECT id, name, category, base_price, description, is_available FROM products ORDER BY category ASC, base_price ASC, name ASC'
    )->fetchAll();

    $variantsByProduct = [];
    $modifiersByProduct = [];

    if (!empty($productsRows)) {
        $ids = array_map(static fn(array $r): string => (string) $r['id'], $productsRows);
        $placeholders = implode(',', array_fill(0, count($ids), '?'));

        $vStmt = $pdo->prepare(
            "SELECT id, product_id, variant_name, price FROM product_variants WHERE product_id IN ($placeholders) ORDER BY price ASC, variant_name ASC"
        );
        $vStmt->execute($ids);
        foreach ($vStmt->fetchAll() as $v) {
            $pid = (string) $v['product_id'];
            $variantsByProduct[$pid][] = [
                'id' => (string) $v['id'],
                'variant_name' => (string) $v['variant_name'],
                'price' => (float) $v['price'],
            ];
        }

        $mStmt = $pdo->prepare(
            "SELECT id, product_id, modifier_name FROM product_modifiers WHERE product_id IN ($placeholders) ORDER BY modifier_name ASC"
        );
        $mStmt->execute($ids);
        foreach ($mStmt->fetchAll() as $m) {
            $pid = (string) $m['product_id'];
            $modifiersByProduct[$pid][] = [
                'id' => (string) $m['id'],
                'modifier_name' => (string) $m['modifier_name'],
            ];
        }
    }

    $products = array_map(
        static function (array $row) use ($variantsByProduct, $modifiersByProduct): array {
            $id = (string) $row['id'];
            return format_product_row(
                $row,
                $variantsByProduct[$id] ?? [],
                $modifiersByProduct[$id] ?? []
            );
        },
        $productsRows
    );

    api_json(['products' => $products]);
}

if ($method === 'POST') {
    api_require_same_origin();
    api_require_user(['owner']);
    $body = api_read_json_body();
    $action = (string) ($body['action'] ?? '');
    $pdo = api_db();

    if ($action === 'save_item') {
        $id = api_trim_or_null($body['id'] ?? null);
        $name = api_trim_or_null($body['name'] ?? null);
        $category = (string) ($body['category'] ?? 'pizza');
        $description = api_trim_or_null($body['description'] ?? null);
        $isAvailable = array_key_exists('is_available', $body) ? (bool) $body['is_available'] : true;
        $variants = $body['variants'] ?? [];
        $modifiers = $body['modifiers'] ?? [];

        if ($name === null) {
            api_error('Menu item name is required.', 400);
        }
        if (!in_array($category, ['pizza', 'sides'], true)) {
            api_error('Invalid menu category.', 400);
        }
        if (!is_array($variants)) {
            api_error('Variants must be a list.', 400);
        }
        if (!is_array($modifiers)) {
            api_error('Modifiers must be a list.', 400);
        }

        // Validate variants
        $normalizedVariants = [];
        $seenVariantNames = [];
        $minVariantPrice = null;
        foreach ($variants as $item) {
            if (!is_array($item)) {
                api_error('Invalid size/option entry.', 400);
            }
            $vName = api_trim_or_null($item['variant_name'] ?? null);
            if ($vName === null) {
                api_error('Every size/option must have a name.', 400);
            }
            $key = strtolower($vName);
            if (isset($seenVariantNames[$key])) {
                api_error("Duplicate size/option name: $vName", 400);
            }
            $seenVariantNames[$key] = true;

            if (!isset($item['price']) || !is_numeric($item['price'])) {
                api_error("Invalid price for size \"$vName\".", 400);
            }
            $vPrice = round((float) $item['price'], 2);
            if ($vPrice < 0) {
                api_error("Price for size \"$vName\" must be 0 or greater.", 400);
            }
            if ($minVariantPrice === null || $vPrice < $minVariantPrice) {
                $minVariantPrice = $vPrice;
            }

            $normalizedVariants[] = [
                'id' => api_trim_or_null($item['id'] ?? null),
                'variant_name' => $vName,
                'price' => $vPrice,
            ];
        }

        // Validate modifiers
        $normalizedModifiers = [];
        $seenModifierNames = [];
        foreach ($modifiers as $item) {
            if (!is_array($item)) {
                api_error('Invalid flavor entry.', 400);
            }
            $mName = api_trim_or_null($item['modifier_name'] ?? null);
            if ($mName === null) {
                api_error('Every flavor must have a name.', 400);
            }
            $key = strtolower($mName);
            if (isset($seenModifierNames[$key])) {
                api_error("Duplicate flavor name: $mName", 400);
            }
            $seenModifierNames[$key] = true;

            $normalizedModifiers[] = [
                'id' => api_trim_or_null($item['id'] ?? null),
                'modifier_name' => $mName,
            ];
        }

        if (!empty($normalizedVariants)) {
            $effectiveBasePrice = $minVariantPrice;
        } else {
            if (!isset($body['base_price']) || !is_numeric($body['base_price'])) {
                api_error('Base price must be 0 or greater.', 400);
            }
            $effectiveBasePrice = round((float) $body['base_price'], 2);
            if ($effectiveBasePrice < 0) {
                api_error('Base price must be 0 or greater.', 400);
            }
        }

        $pdo->beginTransaction();
        try {
            // Case-insensitive duplicate name check
            if ($id === null) {
                $dupStmt = $pdo->prepare('SELECT id FROM products WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1');
                $dupStmt->execute([$name]);
            } else {
                $dupStmt = $pdo->prepare('SELECT id FROM products WHERE LOWER(TRIM(name)) = LOWER(?) AND id <> ? LIMIT 1');
                $dupStmt->execute([$name, $id]);
            }
            if ($dupStmt->fetch()) {
                $pdo->rollBack();
                api_error("A menu item named \"$name\" already exists.", 409, 'DUPLICATE');
            }

            $now = api_utc_now();
            if ($id === null) {
                $id = api_uuid_v4();
                $ins = $pdo->prepare(
                    'INSERT INTO products (id, name, category, base_price, description, is_available, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                );
                $ins->execute([$id, $name, $category, number_format($effectiveBasePrice, 2, '.', ''), $description, $isAvailable ? 1 : 0, $now, $now]);
            } else {
                $check = $pdo->prepare('SELECT id FROM products WHERE id = ? FOR UPDATE');
                $check->execute([$id]);
                if (!$check->fetch()) {
                    $pdo->rollBack();
                    api_error('Menu item not found.', 404, 'NOT_FOUND');
                }
                $upd = $pdo->prepare(
                    'UPDATE products SET name = ?, category = ?, base_price = ?, description = ?, is_available = ?, updated_at = ?
                     WHERE id = ?'
                );
                $upd->execute([$name, $category, number_format($effectiveBasePrice, 2, '.', ''), $description, $isAvailable ? 1 : 0, $now, $id]);
            }

            // Sync variants
            $existingVarStmt = $pdo->prepare('SELECT id FROM product_variants WHERE product_id = ?');
            $existingVarStmt->execute([$id]);
            $existingVarIds = array_fill_keys(array_column($existingVarStmt->fetchAll(), 'id'), true);

            $keepVarIds = [];
            foreach ($normalizedVariants as $v) {
                if ($v['id'] !== null && isset($existingVarIds[$v['id']])) {
                    $keepVarIds[] = $v['id'];
                }
            }

            if (empty($keepVarIds)) {
                $delVars = $pdo->prepare('DELETE FROM product_variants WHERE product_id = ?');
                $delVars->execute([$id]);
            } else {
                $keepPh = implode(',', array_fill(0, count($keepVarIds), '?'));
                $delVars = $pdo->prepare("DELETE FROM product_variants WHERE product_id = ? AND id NOT IN ($keepPh)");
                $delVars->execute(array_merge([$id], $keepVarIds));
            }

            $updVar = $pdo->prepare(
                'UPDATE product_variants SET variant_name = ?, price = ? WHERE id = ? AND product_id = ?'
            );
            $insVar = $pdo->prepare(
                'INSERT INTO product_variants (id, product_id, variant_name, price) VALUES (?, ?, ?, ?)'
            );
            foreach ($normalizedVariants as $v) {
                $priceStr = number_format($v['price'], 2, '.', '');
                if ($v['id'] !== null && isset($existingVarIds[$v['id']])) {
                    $updVar->execute([$v['variant_name'], $priceStr, $v['id'], $id]);
                } else {
                    $insVar->execute([api_uuid_v4(), $id, $v['variant_name'], $priceStr]);
                }
            }

            // Sync modifiers
            $existingModStmt = $pdo->prepare('SELECT id FROM product_modifiers WHERE product_id = ?');
            $existingModStmt->execute([$id]);
            $existingModIds = array_fill_keys(array_column($existingModStmt->fetchAll(), 'id'), true);

            $keepModIds = [];
            foreach ($normalizedModifiers as $m) {
                if ($m['id'] !== null && isset($existingModIds[$m['id']])) {
                    $keepModIds[] = $m['id'];
                }
            }

            if (empty($keepModIds)) {
                $delMods = $pdo->prepare('DELETE FROM product_modifiers WHERE product_id = ?');
                $delMods->execute([$id]);
            } else {
                $keepPh = implode(',', array_fill(0, count($keepModIds), '?'));
                $delMods = $pdo->prepare("DELETE FROM product_modifiers WHERE product_id = ? AND id NOT IN ($keepPh)");
                $delMods->execute(array_merge([$id], $keepModIds));
            }

            $updMod = $pdo->prepare(
                'UPDATE product_modifiers SET modifier_name = ? WHERE id = ? AND product_id = ?'
            );
            $insMod = $pdo->prepare(
                'INSERT INTO product_modifiers (id, product_id, modifier_name) VALUES (?, ?, ?)'
            );
            foreach ($normalizedModifiers as $m) {
                if ($m['id'] !== null && isset($existingModIds[$m['id']])) {
                    $updMod->execute([$m['modifier_name'], $m['id'], $id]);
                } else {
                    $insMod->execute([api_uuid_v4(), $id, $m['modifier_name']]);
                }
            }

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not save menu item.');
        }

        $saved = fetch_product_by_id($pdo, $id);
        api_json(['product' => $saved]);
    }

    if ($action === 'set_availability') {
        $rawIds = $body['product_ids'] ?? [];
        if (!is_array($rawIds)) {
            api_error('Select at least one menu item.', 400);
        }
        $ids = array_values(array_unique(array_filter(
            array_map(static fn($v): ?string => api_trim_or_null($v), $rawIds),
            static fn(?string $v): bool => $v !== null
        )));
        if (empty($ids)) {
            api_error('Select at least one menu item.', 400);
        }

        $isAvailable = array_key_exists('is_available', $body) ? (bool) $body['is_available'] : true;
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $pdo->prepare(
            "UPDATE products SET is_available = ?, updated_at = ? WHERE id IN ($placeholders)"
        );
        $stmt->execute(array_merge([$isAvailable ? 1 : 0, api_utc_now()], $ids));

        api_json(['updated' => $stmt->rowCount()]);
    }

    if ($action === 'delete_item') {
        $productId = api_trim_or_null($body['product_id'] ?? null);
        if ($productId === null) {
            api_error('Invalid menu item.', 400);
        }

        $stmt = $pdo->prepare('DELETE FROM products WHERE id = ?');
        $stmt->execute([$productId]);
        if ($stmt->rowCount() === 0) {
            api_error('Menu item not found.', 404, 'NOT_FOUND');
        }

        api_json(['deleted_id' => $productId]);
    }

    api_error('Unknown menu action.', 400, 'INVALID_ACTION');
}

api_error('Method not allowed.', 405, 'METHOD_NOT_ALLOWED');
