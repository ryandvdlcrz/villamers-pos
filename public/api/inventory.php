<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

const VALID_INVENTORY_CATEGORIES = [
    'dough_sauce',
    'dairy',
    'meats',
    'produce',
    'sides',
    'seasonings',
    'packaging',
    'other',
];

const VALID_INVENTORY_UNITS = [
    'g',
    'kg',
    'ml',
    'l',
    'pcs',
    'packs',
    'bottles',
    'boxes',
];

function format_inventory_item(array $row): array
{
    return [
        'id' => (string) $row['id'],
        'name' => (string) $row['name'],
        'category' => (string) $row['category'],
        'unit' => (string) $row['unit'],
        'current_stock' => (float) $row['current_stock'],
        'min_stock' => (float) $row['min_stock'],
        'par_stock' => $row['par_stock'] !== null ? (float) $row['par_stock'] : null,
        'last_unit_cost' => $row['last_unit_cost'] !== null ? (float) $row['last_unit_cost'] : null,
        'default_supplier' => $row['default_supplier'] !== null ? (string) $row['default_supplier'] : null,
        'notes' => $row['notes'] !== null ? (string) $row['notes'] : null,
        'is_active' => (bool) (int) $row['is_active'],
        'created_at' => api_iso_utc($row['created_at'] ?? null),
        'updated_at' => api_iso_utc($row['updated_at'] ?? null),
    ];
}

function format_inventory_movement(array $row): array
{
    return [
        'id' => (string) $row['id'],
        'item_id' => (string) $row['item_id'],
        'movement_type' => (string) $row['movement_type'],
        'quantity_delta' => (float) $row['quantity_delta'],
        'quantity_before' => (float) $row['quantity_before'],
        'quantity_after' => (float) $row['quantity_after'],
        'unit_cost' => $row['unit_cost'] !== null ? (float) $row['unit_cost'] : null,
        'total_cost' => $row['total_cost'] !== null ? (float) $row['total_cost'] : null,
        'supplier' => $row['supplier'] !== null ? (string) $row['supplier'] : null,
        'reason' => $row['reason'] !== null ? (string) $row['reason'] : null,
        'expiry_date' => $row['expiry_date'] !== null ? (string) $row['expiry_date'] : null,
        'notes' => $row['notes'] !== null ? (string) $row['notes'] : null,
        'business_date' => (string) $row['business_date'],
        'created_at' => api_iso_utc($row['created_at'] ?? null),
        'inventory_items' => [
            'name' => isset($row['item_name']) ? (string) $row['item_name'] : '',
            'unit' => isset($row['item_unit']) ? (string) $row['item_unit'] : '',
            'category' => isset($row['item_category']) ? (string) $row['item_category'] : '',
        ],
    ];
}

function fetch_inventory_item_by_id(PDO $pdo, string $itemId): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, name, category, unit, current_stock, min_stock, par_stock,
                last_unit_cost, default_supplier, notes, is_active, created_at, updated_at
         FROM inventory_items WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$itemId]);
    $row = $stmt->fetch();
    return $row ? format_inventory_item($row) : null;
}

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if ($method === 'GET') {
    api_require_user(['owner']);
    $pdo = api_db();

    $itemRows = $pdo->query(
        'SELECT id, name, category, unit, current_stock, min_stock, par_stock,
                last_unit_cost, default_supplier, notes, is_active, created_at, updated_at
         FROM inventory_items
         ORDER BY name ASC'
    )->fetchAll();

    $movementRows = $pdo->query(
        'SELECT m.id, m.item_id, m.movement_type, m.quantity_delta, m.quantity_before, m.quantity_after,
                m.unit_cost, m.total_cost, m.supplier, m.reason, m.expiry_date, m.notes,
                m.business_date, m.created_at,
                i.name AS item_name, i.unit AS item_unit, i.category AS item_category
         FROM inventory_movements m
         LEFT JOIN inventory_items i ON i.id = m.item_id
         ORDER BY m.created_at DESC
         LIMIT 500'
    )->fetchAll();

    api_json([
        'items' => array_map('format_inventory_item', $itemRows),
        'movements' => array_map('format_inventory_movement', $movementRows),
    ]);
}

if ($method === 'POST') {
    api_require_same_origin();
    $user = api_require_user(['owner']);
    $body = api_read_json_body();
    $action = (string) ($body['action'] ?? '');
    $pdo = api_db();

    if ($action === 'save_item') {
        $id = api_trim_or_null($body['id'] ?? null);
        $name = api_trim_or_null($body['name'] ?? null);
        $category = (string) ($body['category'] ?? 'other');
        $unit = (string) ($body['unit'] ?? 'pcs');
        $minStock = isset($body['min_stock']) && is_numeric($body['min_stock']) ? round((float) $body['min_stock'], 3) : 0.0;
        $parStock = array_key_exists('par_stock', $body) && $body['par_stock'] !== null && $body['par_stock'] !== ''
            ? (is_numeric($body['par_stock']) ? round((float) $body['par_stock'], 3) : -1.0)
            : null;
        $supplier = api_trim_or_null($body['default_supplier'] ?? null);
        $notes = api_trim_or_null($body['notes'] ?? null);
        $initialStock = isset($body['initial_stock']) && is_numeric($body['initial_stock']) ? round((float) $body['initial_stock'], 3) : 0.0;
        $initialTotalCost = array_key_exists('initial_total_cost', $body) && $body['initial_total_cost'] !== null && $body['initial_total_cost'] !== ''
            ? (is_numeric($body['initial_total_cost']) ? round((float) $body['initial_total_cost'], 2) : -1.0)
            : null;

        if ($name === null) {
            api_error('Item name is required.', 400);
        }
        if (!in_array($category, VALID_INVENTORY_CATEGORIES, true)) {
            api_error('Invalid inventory category.', 400);
        }
        if (!in_array($unit, VALID_INVENTORY_UNITS, true)) {
            api_error('Invalid inventory unit.', 400);
        }
        if ($minStock < 0) {
            api_error('Minimum stock cannot be negative.', 400);
        }
        if ($parStock !== null && $parStock < 0) {
            api_error('Par stock cannot be negative.', 400);
        }
        if ($initialStock < 0) {
            api_error('Opening stock cannot be negative.', 400);
        }
        if ($initialTotalCost !== null && $initialTotalCost < 0) {
            api_error('Opening stock cost cannot be negative.', 400);
        }

        $pdo->beginTransaction();
        try {
            if ($id === null) {
                $dupStmt = $pdo->prepare('SELECT id FROM inventory_items WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1');
                $dupStmt->execute([$name]);
            } else {
                $dupStmt = $pdo->prepare('SELECT id FROM inventory_items WHERE LOWER(TRIM(name)) = LOWER(?) AND id <> ? LIMIT 1');
                $dupStmt->execute([$name, $id]);
            }
            if ($dupStmt->fetch()) {
                $pdo->rollBack();
                api_error('An inventory item with that name already exists.', 409, 'DUPLICATE');
            }

            $now = api_utc_now();
            if ($id === null) {
                $id = api_uuid_v4();
                $unitCost = ($initialStock > 0 && $initialTotalCost !== null)
                    ? round($initialTotalCost / $initialStock, 4)
                    : null;

                $ins = $pdo->prepare(
                    'INSERT INTO inventory_items (
                        id, name, category, unit, current_stock, min_stock, par_stock,
                        last_unit_cost, default_supplier, notes, is_active, created_at, updated_at
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)'
                );
                $ins->execute([
                    $id,
                    $name,
                    $category,
                    $unit,
                    number_format($initialStock, 3, '.', ''),
                    number_format($minStock, 3, '.', ''),
                    $parStock !== null ? number_format($parStock, 3, '.', '') : null,
                    $unitCost !== null ? number_format($unitCost, 4, '.', '') : null,
                    $supplier,
                    $notes,
                    $now,
                    $now,
                ]);

                if ($initialStock > 0) {
                    $movIns = $pdo->prepare(
                        'INSERT INTO inventory_movements (
                            id, item_id, movement_type, quantity_delta, quantity_before, quantity_after,
                            unit_cost, total_cost, supplier, reason, notes, business_date, created_by, created_at
                         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                    );
                    $movIns->execute([
                        api_uuid_v4(),
                        $id,
                        'stock_in',
                        number_format($initialStock, 3, '.', ''),
                        '0.000',
                        number_format($initialStock, 3, '.', ''),
                        $unitCost !== null ? number_format($unitCost, 4, '.', '') : null,
                        $initialTotalCost !== null ? number_format($initialTotalCost, 2, '.', '') : null,
                        $supplier,
                        'Opening Stock',
                        $notes,
                        api_manila_today(),
                        $user['id'],
                        $now,
                    ]);
                }
            } else {
                $check = $pdo->prepare('SELECT id FROM inventory_items WHERE id = ? FOR UPDATE');
                $check->execute([$id]);
                if (!$check->fetch()) {
                    $pdo->rollBack();
                    api_error('Inventory item not found.', 404, 'NOT_FOUND');
                }

                $upd = $pdo->prepare(
                    'UPDATE inventory_items
                     SET name = ?, category = ?, unit = ?, min_stock = ?, par_stock = ?,
                         default_supplier = ?, notes = ?, updated_at = ?
                     WHERE id = ?'
                );
                $upd->execute([
                    $name,
                    $category,
                    $unit,
                    number_format($minStock, 3, '.', ''),
                    $parStock !== null ? number_format($parStock, 3, '.', '') : null,
                    $supplier,
                    $notes,
                    $now,
                    $id,
                ]);
            }

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not save inventory item.');
        }

        $saved = fetch_inventory_item_by_id($pdo, $id);
        api_json(['item' => $saved]);
    }

    if ($action === 'set_active') {
        $itemId = api_trim_or_null($body['item_id'] ?? null);
        if ($itemId === null) {
            api_error('Invalid inventory item.', 400);
        }
        $isActive = array_key_exists('is_active', $body) ? (bool) $body['is_active'] : true;

        $stmt = $pdo->prepare('UPDATE inventory_items SET is_active = ?, updated_at = ? WHERE id = ?');
        $stmt->execute([$isActive ? 1 : 0, api_utc_now(), $itemId]);
        $item = fetch_inventory_item_by_id($pdo, $itemId);
        if ($item === null) {
            api_error('Inventory item not found.', 404, 'NOT_FOUND');
        }

        api_json(['item' => $item]);
    }

    if ($action === 'record_movement') {
        $itemId = api_trim_or_null($body['item_id'] ?? null);
        $movementType = (string) ($body['movement_type'] ?? '');
        $delta = isset($body['quantity_delta']) && is_numeric($body['quantity_delta'])
            ? round((float) $body['quantity_delta'], 3)
            : 0.0;
        $totalCost = array_key_exists('total_cost', $body) && $body['total_cost'] !== null && $body['total_cost'] !== ''
            ? (is_numeric($body['total_cost']) ? round((float) $body['total_cost'], 2) : -1.0)
            : null;
        $supplier = api_trim_or_null($body['supplier'] ?? null);
        $reason = api_trim_or_null($body['reason'] ?? null);
        $expiryDate = api_trim_or_null($body['expiry_date'] ?? null);
        $notes = api_trim_or_null($body['notes'] ?? null);

        if ($itemId === null) {
            api_error('Inventory item is required.', 400);
        }
        if (!in_array($movementType, ['stock_in', 'waste', 'adjustment'], true)) {
            api_error('Invalid movement type.', 400);
        }
        if ($movementType === 'stock_in' && $delta <= 0) {
            api_error('Stock-in quantity must be greater than zero.', 400);
        }
        if ($movementType === 'waste' && $delta >= 0) {
            api_error('Waste quantity must reduce stock.', 400);
        }
        if ($movementType === 'adjustment' && $delta == 0.0) {
            api_error('Adjustment quantity cannot be zero.', 400);
        }
        if ($totalCost !== null && $totalCost < 0) {
            api_error('Total cost cannot be negative.', 400);
        }
        if ($expiryDate !== null && !api_is_valid_date_key($expiryDate)) {
            api_error('Invalid expiry date.', 400);
        }

        $pdo->beginTransaction();
        try {
            $sel = $pdo->prepare(
                'SELECT id, name, category, unit, current_stock, min_stock, par_stock,
                        last_unit_cost, default_supplier, notes, is_active, created_at, updated_at
                 FROM inventory_items WHERE id = ? FOR UPDATE'
            );
            $sel->execute([$itemId]);
            $itemRow = $sel->fetch();

            if (!$itemRow) {
                $pdo->rollBack();
                api_error('Inventory item not found.', 404, 'NOT_FOUND');
            }

            $before = round((float) $itemRow['current_stock'], 3);
            $after = round($before + $delta, 3);
            if ($after < 0) {
                $pdo->rollBack();
                api_error(
                    sprintf('Insufficient stock: current balance is %s %s.', rtrim(rtrim(number_format($before, 3, '.', ''), '0'), '.'), $itemRow['unit']),
                    400
                );
            }

            $unitCost = ($movementType === 'stock_in' && $totalCost !== null)
                ? round($totalCost / $delta, 4)
                : null;
            $storedTotalCost = $movementType === 'stock_in' ? $totalCost : null;
            $now = api_utc_now();
            $businessDate = api_manila_today();
            $movementId = api_uuid_v4();

            $insMov = $pdo->prepare(
                'INSERT INTO inventory_movements (
                    id, item_id, movement_type, quantity_delta, quantity_before, quantity_after,
                    unit_cost, total_cost, supplier, reason, expiry_date, notes,
                    business_date, created_by, created_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $insMov->execute([
                $movementId,
                $itemId,
                $movementType,
                number_format($delta, 3, '.', ''),
                number_format($before, 3, '.', ''),
                number_format($after, 3, '.', ''),
                $unitCost !== null ? number_format($unitCost, 4, '.', '') : null,
                $storedTotalCost !== null ? number_format($storedTotalCost, 2, '.', '') : null,
                $supplier,
                $reason,
                $expiryDate,
                $notes,
                $businessDate,
                $user['id'],
                $now,
            ]);

            $nextLastUnitCost = $unitCost !== null ? number_format($unitCost, 4, '.', '') : $itemRow['last_unit_cost'];
            $nextSupplier = $supplier !== null ? $supplier : $itemRow['default_supplier'];

            $updItem = $pdo->prepare(
                'UPDATE inventory_items
                 SET current_stock = ?, last_unit_cost = ?, default_supplier = ?, updated_at = ?
                 WHERE id = ?'
            );
            $updItem->execute([
                number_format($after, 3, '.', ''),
                $nextLastUnitCost,
                $nextSupplier,
                $now,
                $itemId,
            ]);

            $pdo->commit();

            $itemRow['current_stock'] = $after;
            $itemRow['last_unit_cost'] = $nextLastUnitCost;
            $itemRow['default_supplier'] = $nextSupplier;
            $itemRow['updated_at'] = $now;

            $movRow = [
                'id' => $movementId,
                'item_id' => $itemId,
                'movement_type' => $movementType,
                'quantity_delta' => $delta,
                'quantity_before' => $before,
                'quantity_after' => $after,
                'unit_cost' => $unitCost,
                'total_cost' => $storedTotalCost,
                'supplier' => $supplier,
                'reason' => $reason,
                'expiry_date' => $expiryDate,
                'notes' => $notes,
                'business_date' => $businessDate,
                'created_at' => $now,
                'item_name' => $itemRow['name'],
                'item_unit' => $itemRow['unit'],
                'item_category' => $itemRow['category'],
            ];

            api_json([
                'item' => format_inventory_item($itemRow),
                'movement' => format_inventory_movement($movRow),
            ]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not record stock movement.');
        }
    }

    api_error('Unknown inventory action.', 400, 'INVALID_ACTION');
}

api_error('Method not allowed.', 405, 'METHOD_NOT_ALLOWED');
