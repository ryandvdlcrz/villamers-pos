<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

function format_order_row(array $row, array $items): array
{
    return [
        'id' => (string) $row['id'],
        'ticket_number' => (int) $row['ticket_number'],
        'business_date' => (string) $row['business_date'],
        'status' => (string) $row['status'],
        'order_type' => (string) $row['order_type'],
        'payment_method' => (string) $row['payment_method'],
        'total_amount' => (float) $row['total_amount'],
        'amount_tendered' => $row['amount_tendered'] !== null ? (float) $row['amount_tendered'] : null,
        'change_amount' => $row['change_amount'] !== null ? (float) $row['change_amount'] : null,
        'payment_reference' => $row['payment_reference'] !== null ? (string) $row['payment_reference'] : null,
        'notes' => $row['notes'] !== null ? (string) $row['notes'] : null,
        'in_prep_at' => api_iso_utc($row['in_prep_at'] ?? null),
        'ready_at' => api_iso_utc($row['ready_at'] ?? null),
        'completed_at' => api_iso_utc($row['completed_at'] ?? null),
        'created_at' => api_iso_utc($row['created_at'] ?? null),
        'updated_at' => api_iso_utc($row['updated_at'] ?? null),
        'order_items' => $items,
    ];
}

function format_order_item_row(array $row): array
{
    return [
        'id' => (string) $row['id'],
        'product_name' => (string) $row['product_name'],
        'variant_name' => $row['variant_name'] !== null ? (string) $row['variant_name'] : null,
        'selected_modifier' => $row['selected_modifier'] !== null ? (string) $row['selected_modifier'] : null,
        'unit_price' => (float) $row['unit_price'],
        'quantity' => (int) $row['quantity'],
        'subtotal' => (float) $row['subtotal'],
    ];
}

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if ($method === 'GET') {
    api_require_user(['owner']);
    $pdo = api_db();

    $exactDate = isset($_GET['date']) ? trim((string) $_GET['date']) : '';
    $fromDate = isset($_GET['from']) ? trim((string) $_GET['from']) : '';

    if ($exactDate !== '') {
        if (!api_is_valid_date_key($exactDate)) {
            api_error('Invalid date filter.', 400);
        }
        $stmt = $pdo->prepare(
            'SELECT id, ticket_number, business_date, status, order_type, payment_method,
                    total_amount, amount_tendered, change_amount, payment_reference, notes,
                    in_prep_at, ready_at, completed_at, created_at, updated_at
             FROM orders
             WHERE business_date = ?
             ORDER BY created_at DESC, ticket_number DESC'
        );
        $stmt->execute([$exactDate]);
    } elseif ($fromDate !== '') {
        if (!api_is_valid_date_key($fromDate)) {
            api_error('Invalid start date filter.', 400);
        }
        $stmt = $pdo->prepare(
            'SELECT id, ticket_number, business_date, status, order_type, payment_method,
                    total_amount, amount_tendered, change_amount, payment_reference, notes,
                    in_prep_at, ready_at, completed_at, created_at, updated_at
             FROM orders
             WHERE business_date >= ?
             ORDER BY created_at DESC, ticket_number DESC'
        );
        $stmt->execute([$fromDate]);
    } else {
        $stmt = $pdo->query(
            'SELECT id, ticket_number, business_date, status, order_type, payment_method,
                    total_amount, amount_tendered, change_amount, payment_reference, notes,
                    in_prep_at, ready_at, completed_at, created_at, updated_at
             FROM orders
             ORDER BY created_at DESC, ticket_number DESC'
        );
    }

    $orderRows = $stmt->fetchAll();
    $itemsByOrder = [];

    if (!empty($orderRows)) {
        $orderIds = array_map(static fn(array $r): string => (string) $r['id'], $orderRows);
        // Chunk IN (...) queries safely for large histories.
        foreach (array_chunk($orderIds, 500) as $chunk) {
            $placeholders = implode(',', array_fill(0, count($chunk), '?'));
            $iStmt = $pdo->prepare(
                "SELECT id, order_id, product_name, variant_name, selected_modifier, unit_price, quantity, subtotal
                 FROM order_items
                 WHERE order_id IN ($placeholders)"
            );
            $iStmt->execute($chunk);
            foreach ($iStmt->fetchAll() as $itemRow) {
                $oid = (string) $itemRow['order_id'];
                $itemsByOrder[$oid][] = format_order_item_row($itemRow);
            }
        }
    }

    $orders = array_map(
        static fn(array $row): array => format_order_row($row, $itemsByOrder[(string) $row['id']] ?? []),
        $orderRows
    );

    api_json(['orders' => $orders]);
}

if ($method === 'POST') {
    api_require_same_origin();
    $body = api_read_json_body();
    $action = (string) ($body['action'] ?? '');
    $pdo = api_db();

    if ($action === 'create_order') {
        $user = api_require_user(['cashier']);

        $orderType = (string) ($body['order_type'] ?? '');
        $paymentMethod = (string) ($body['payment_method'] ?? '');
        $items = $body['items'] ?? null;
        $notes = api_trim_or_null($body['notes'] ?? null);
        $paymentReference = api_trim_or_null($body['payment_reference'] ?? null);
        $rawTendered = $body['amount_tendered'] ?? null;

        if (!in_array($orderType, ['dine_in', 'take_out'], true)) {
            api_error('Invalid order type.', 400);
        }
        if (!in_array($paymentMethod, ['cash', 'gcash'], true)) {
            api_error('Invalid payment method.', 400);
        }
        if (!is_array($items) || empty($items)) {
            api_error('Order has no items.', 400);
        }
        if ($rawTendered !== null && $rawTendered !== '') {
            if (!is_numeric($rawTendered) || (float) $rawTendered < 0) {
                api_error('Invalid amount tendered.', 400);
            }
        }

        $businessDate = api_manila_today();
        $now = api_utc_now();
        $orderId = api_uuid_v4();

        $pdo->beginTransaction();
        try {
            // Atomic daily ticket counter
            $initCounter = $pdo->prepare(
                'INSERT IGNORE INTO daily_ticket_counters (business_date, last_number) VALUES (?, 0)'
            );
            $initCounter->execute([$businessDate]);

            $lockCounter = $pdo->prepare(
                'SELECT last_number FROM daily_ticket_counters WHERE business_date = ? FOR UPDATE'
            );
            $lockCounter->execute([$businessDate]);
            $currentCounter = (int) $lockCounter->fetchColumn();
            $ticketNumber = $currentCounter + 1;

            $updCounter = $pdo->prepare(
                'UPDATE daily_ticket_counters SET last_number = ? WHERE business_date = ?'
            );
            $updCounter->execute([$ticketNumber, $businessDate]);

            $insOrder = $pdo->prepare(
                'INSERT INTO orders (
                    id, ticket_number, business_date, status, order_type, payment_method,
                    total_amount, notes, payment_reference, created_by, created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $insOrder->execute([
                $orderId,
                $ticketNumber,
                $businessDate,
                'pending',
                $orderType,
                $paymentMethod,
                '0.00',
                $notes,
                $paymentMethod !== 'cash' ? $paymentReference : null,
                $user['id'],
                $now,
                $now,
            ]);

            $prodStmt = $pdo->prepare(
                'SELECT id, name, base_price, is_available FROM products WHERE id = ? LIMIT 1'
            );
            $hasVarStmt = $pdo->prepare(
                'SELECT 1 FROM product_variants WHERE product_id = ? LIMIT 1'
            );
            $varStmt = $pdo->prepare(
                'SELECT id, variant_name, price FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1'
            );
            $hasModStmt = $pdo->prepare(
                'SELECT 1 FROM product_modifiers WHERE product_id = ? LIMIT 1'
            );
            $modStmt = $pdo->prepare(
                'SELECT id, modifier_name FROM product_modifiers WHERE id = ? AND product_id = ? LIMIT 1'
            );
            $insItem = $pdo->prepare(
                'INSERT INTO order_items (
                    id, order_id, product_id, product_name, variant_name,
                    selected_modifier, unit_price, quantity, subtotal
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );

            $totalCents = 0;

            foreach ($items as $item) {
                if (!is_array($item)) {
                    $pdo->rollBack();
                    api_error('Invalid order item.', 400);
                }

                $qty = isset($item['quantity']) && is_numeric($item['quantity']) ? (int) $item['quantity'] : 0;
                if ($qty < 1 || $qty > 99) {
                    $pdo->rollBack();
                    api_error('Invalid quantity.', 400);
                }

                $productId = api_trim_or_null($item['product_id'] ?? null);
                if ($productId === null) {
                    $pdo->rollBack();
                    api_error('Product not found or unavailable.', 400);
                }

                $prodStmt->execute([$productId]);
                $product = $prodStmt->fetch();
                if (!$product || (int) $product['is_available'] !== 1) {
                    $pdo->rollBack();
                    api_error('Product not found or unavailable.', 400);
                }

                $variantName = null;
                $modifierName = null;
                $unitCents = api_to_centavos($product['base_price']);

                $hasVarStmt->execute([$productId]);
                if ($hasVarStmt->fetchColumn()) {
                    $variantId = api_trim_or_null($item['variant_id'] ?? null);
                    if ($variantId === null) {
                        $pdo->rollBack();
                        api_error('A valid variant is required for ' . $product['name'] . '.', 400);
                    }
                    $varStmt->execute([$variantId, $productId]);
                    $variant = $varStmt->fetch();
                    if (!$variant) {
                        $pdo->rollBack();
                        api_error('A valid variant is required for ' . $product['name'] . '.', 400);
                    }
                    $variantName = (string) $variant['variant_name'];
                    $unitCents = api_to_centavos($variant['price']);
                }

                $hasModStmt->execute([$productId]);
                if ($hasModStmt->fetchColumn()) {
                    $modifierId = api_trim_or_null($item['modifier_id'] ?? null);
                    if ($modifierId === null) {
                        $pdo->rollBack();
                        api_error('A valid flavor is required for ' . $product['name'] . '.', 400);
                    }
                    $modStmt->execute([$modifierId, $productId]);
                    $modifier = $modStmt->fetch();
                    if (!$modifier) {
                        $pdo->rollBack();
                        api_error('A valid flavor is required for ' . $product['name'] . '.', 400);
                    }
                    $modifierName = (string) $modifier['modifier_name'];
                }

                $subtotalCents = $unitCents * $qty;
                $totalCents += $subtotalCents;

                $insItem->execute([
                    api_uuid_v4(),
                    $orderId,
                    $productId,
                    (string) $product['name'],
                    $variantName,
                    $modifierName,
                    number_format($unitCents / 100, 2, '.', ''),
                    $qty,
                    number_format($subtotalCents / 100, 2, '.', ''),
                ]);
            }

            $tenderedCents = null;
            $changeCents = null;
            if ($paymentMethod === 'cash' && $rawTendered !== null && $rawTendered !== '') {
                $tenderedCents = api_to_centavos($rawTendered);
                if ($tenderedCents < $totalCents) {
                    $pdo->rollBack();
                    api_error('Amount tendered is less than the total.', 400);
                }
                $changeCents = $tenderedCents - $totalCents;
            }

            $updOrder = $pdo->prepare(
                'UPDATE orders SET total_amount = ?, amount_tendered = ?, change_amount = ?, updated_at = ? WHERE id = ?'
            );
            $updOrder->execute([
                number_format($totalCents / 100, 2, '.', ''),
                $tenderedCents !== null ? number_format($tenderedCents / 100, 2, '.', '') : null,
                $changeCents !== null ? number_format($changeCents / 100, 2, '.', '') : null,
                $now,
                $orderId,
            ]);

            $pdo->commit();

            api_json([
                'order_id' => $orderId,
                'ticket_number' => $ticketNumber,
                'total_amount' => $totalCents / 100,
                'amount_tendered' => $tenderedCents !== null ? $tenderedCents / 100 : null,
                'change_amount' => $changeCents !== null ? $changeCents / 100 : null,
            ]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not place order.');
        }
    }

    if ($action === 'set_status') {
        api_require_user(['owner']);
        $orderId = api_trim_or_null($body['order_id'] ?? null);
        $nextStatus = (string) ($body['status'] ?? '');

        if ($orderId === null || $nextStatus === '') {
            api_error('Order ID and status are required.', 400);
        }

        $allowedTransitions = [
            'pending' => ['in_prep', 'cancelled'],
            'in_prep' => ['ready', 'pending', 'cancelled'],
            'ready' => ['completed', 'in_prep', 'cancelled'],
        ];

        $pdo->beginTransaction();
        try {
            $sel = $pdo->prepare(
                'SELECT id, ticket_number, business_date, status, order_type, payment_method,
                        total_amount, amount_tendered, change_amount, payment_reference, notes,
                        in_prep_at, ready_at, completed_at, created_at, updated_at
                 FROM orders WHERE id = ? FOR UPDATE'
            );
            $sel->execute([$orderId]);
            $order = $sel->fetch();

            if (!$order) {
                $pdo->rollBack();
                api_error('Order not found.', 404, 'NOT_FOUND');
            }

            $currentStatus = (string) $order['status'];
            $allowed = $allowedTransitions[$currentStatus] ?? [];
            if (!in_array($nextStatus, $allowed, true)) {
                $pdo->rollBack();
                api_error("Cannot change order from $currentStatus to $nextStatus.", 400);
            }

            $now = api_utc_now();
            $inPrepAt = $order['in_prep_at'];
            $readyAt = $order['ready_at'];
            $completedAt = $order['completed_at'];

            if ($nextStatus === 'in_prep') {
                $inPrepAt = $inPrepAt ?: $now;
                $readyAt = null;
            } elseif ($nextStatus === 'pending') {
                $inPrepAt = null;
                $readyAt = null;
            } elseif ($nextStatus === 'ready') {
                $readyAt = $now;
            } elseif ($nextStatus === 'completed') {
                $completedAt = $now;
            }

            $upd = $pdo->prepare(
                'UPDATE orders
                 SET status = ?, in_prep_at = ?, ready_at = ?, completed_at = ?, updated_at = ?
                 WHERE id = ?'
            );
            $upd->execute([$nextStatus, $inPrepAt, $readyAt, $completedAt, $now, $orderId]);

            $pdo->commit();

            $order['status'] = $nextStatus;
            $order['in_prep_at'] = $inPrepAt;
            $order['ready_at'] = $readyAt;
            $order['completed_at'] = $completedAt;
            $order['updated_at'] = $now;

            api_json(['order' => format_order_row($order, [])]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not update order status.');
        }
    }

    if ($action === 'delete_order') {
        api_require_user(['owner']);
        $orderId = api_trim_or_null($body['order_id'] ?? null);

        if ($orderId === null) {
            api_error('Order ID is required.', 400);
        }

        $pdo->beginTransaction();
        try {
            $sel = $pdo->prepare(
                'SELECT id, business_date, ticket_number
                 FROM orders
                 WHERE id = ?
                 FOR UPDATE'
            );
            $sel->execute([$orderId]);
            $order = $sel->fetch();

            if (!$order) {
                $pdo->rollBack();
                api_error('Order not found.', 404, 'NOT_FOUND');
            }

            $businessDate = (string) $order['business_date'];

            $del = $pdo->prepare('DELETE FROM orders WHERE id = ?');
            $del->execute([$orderId]);

            // Re-sync daily ticket counter so deleting the day's test orders resets cleanly.
            $lockCounter = $pdo->prepare(
                'SELECT last_number FROM daily_ticket_counters WHERE business_date = ? FOR UPDATE'
            );
            $lockCounter->execute([$businessDate]);

            $maxStmt = $pdo->prepare(
                'SELECT COALESCE(MAX(ticket_number), 0) FROM orders WHERE business_date = ?'
            );
            $maxStmt->execute([$businessDate]);
            $maxTicket = (int) $maxStmt->fetchColumn();

            if ($maxTicket === 0) {
                $delCounter = $pdo->prepare('DELETE FROM daily_ticket_counters WHERE business_date = ?');
                $delCounter->execute([$businessDate]);
            } else {
                $updCounter = $pdo->prepare(
                    'UPDATE daily_ticket_counters SET last_number = ? WHERE business_date = ?'
                );
                $updCounter->execute([$maxTicket, $businessDate]);
            }

            $pdo->commit();

            api_json([
                'deleted' => true,
                'order_id' => $orderId,
            ]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            api_handle_pdo_error($e, 'Could not delete order.');
        }
    }

    api_error('Unknown orders action.', 400, 'INVALID_ACTION');
}

api_error('Method not allowed.', 405, 'METHOD_NOT_ALLOWED');
