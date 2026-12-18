<?php
declare(strict_types=1);

require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params([
    'httponly' => true,
    'secure' => $isHttps,
    'samesite' => 'Lax',
]);
session_start();

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function input(): array
{
    $data = json_decode(file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

function currentUser(PDO $pdo): ?array
{
    if (!isset($_SESSION['user_id'])) {
        return null;
    }

    $statement = $pdo->prepare(
        'SELECT id, username, name, wa, role FROM users WHERE id = ?'
    );
    $statement->execute([$_SESSION['user_id']]);
    $user = $statement->fetch();
    if (!$user) {
        session_destroy();
        return null;
    }

    return $user;
}

function requireUser(PDO $pdo): array
{
    $user = currentUser($pdo);
    if (!$user) {
        respond(['error' => 'Silakan masuk terlebih dahulu.'], 401);
    }
    return $user;
}

function requireAdmin(PDO $pdo): array
{
    $user = requireUser($pdo);
    if ($user['role'] !== 'admin') {
        respond(['error' => 'Akses hanya untuk admin.'], 403);
    }
    return $user;
}

function state(PDO $pdo, array $user): array
{
    $settings = $pdo->query(
        "SELECT setting_value FROM settings WHERE setting_key = 'whatsapp_toko'"
    )->fetchColumn();

    $products = $pdo->query(
        'SELECT id, name, price, category AS cat, description AS `desc`
         FROM products WHERE is_active = 1 ORDER BY id'
    )->fetchAll();

    $withProof = hasProofColumn($pdo);
    $proofExpr = $withProof ? ', o.payment_proof AS proof' : '';
    $proofExprSingle = $withProof ? ', payment_proof AS proof' : '';

    if ($user['role'] === 'admin') {
        $orders = $pdo->query(
            "SELECT o.id, u.username AS user, o.customer_name AS name,
                    o.customer_phone AS wa, o.product_name AS product,
                    o.quantity AS qty, o.pickup_date AS `date`,
                    o.total_amount AS total, o.dp_amount AS dp,
                    o.dp_paid AS dpPaid, o.production_status AS prod{$proofExpr}
             FROM orders o
             LEFT JOIN users u ON u.id = o.user_id
             ORDER BY o.id"
        )->fetchAll();
        $transactions = $pdo->query(
            'SELECT id, type, amount, description AS `desc`,
                    transaction_date AS `date`
             FROM transactions ORDER BY transaction_date, id'
        )->fetchAll();
    } else {
        $ordersStatement = $pdo->prepare(
            "SELECT id, ? AS user, customer_name AS name,
                    customer_phone AS wa, product_name AS product,
                    quantity AS qty, pickup_date AS `date`,
                    total_amount AS total, dp_amount AS dp,
                    dp_paid AS dpPaid, production_status AS prod{$proofExprSingle}
             FROM orders WHERE user_id = ? ORDER BY id"
        );
        $ordersStatement->execute([$user['username'], $user['id']]);
        $orders = $ordersStatement->fetchAll();
        $transactions = [];
    }

    foreach ($orders as &$order) {
        $order['id'] = (int) $order['id'];
        $order['qty'] = (int) $order['qty'];
        $order['total'] = (int) $order['total'];
        $order['dp'] = (int) $order['dp'];
        $order['dpPaid'] = (bool) $order['dpPaid'];
        $order['proof'] = $order['proof'] ?? null;
        $order['payType'] = $order['dp'] >= $order['total'] ? 'full' : 'dp';
    }
    unset($order);
    foreach ($products as &$product) {
        $product['id'] = (int) $product['id'];
        $product['price'] = (int) $product['price'];
    }
    unset($product);
    foreach ($transactions as &$transaction) {
        $transaction['id'] = (int) $transaction['id'];
        $transaction['amount'] = (int) $transaction['amount'];
    }
    unset($transaction);

    $userData = [
        'u' => $user['username'],
        'name' => $user['name'],
        'wa' => $user['wa'],
        'role' => $user['role'],
    ];

    return [
        'user' => $userData,
        'db' => [
            'wa' => $settings ?: '6285882077754',
            'users' => [$userData],
            'products' => $products,
            'orders' => $orders,
            'tx' => $transactions,
        ],
    ];
}

function requireString(array $data, string $key, int $maxLength): string
{
    $value = trim((string) ($data[$key] ?? ''));
    if ($value === '' || mb_strlen($value) > $maxLength) {
        respond(['error' => 'Data ' . $key . ' tidak valid.'], 422);
    }
    return $value;
}

function validateProof($raw): ?string
{
    if ($raw === null || $raw === '') {
        return null;
    }
    if (!is_string($raw)) {
        respond(['error' => 'Format bukti pembayaran tidak valid.'], 422);
    }
    $trimmed = trim($raw);
    if (!preg_match('/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=]+$/i', $trimmed)) {
        respond(['error' => 'Bukti pembayaran harus berupa gambar PNG, JPG, WEBP, atau GIF.'], 422);
    }
    if (strlen($trimmed) > 2 * 1024 * 1024) {
        respond(['error' => 'Ukuran bukti pembayaran terlalu besar (maksimal 2 MB).'], 422);
    }
    return $trimmed;
}

function hasProofColumn(PDO $pdo): bool
{
    static $ready = null;
    if ($ready !== null) {
        return $ready;
    }
    try {
        $cols = $pdo->query("SHOW COLUMNS FROM orders LIKE 'payment_proof'")->fetchAll();
        if (count($cols) > 0) {
            $ready = true;
            return true;
        }
        $pdo->exec('ALTER TABLE orders ADD COLUMN payment_proof MEDIUMTEXT NULL');
        $ready = true;
        return true;
    } catch (Throwable $e) {
        $ready = false;
        return false;
    }
}

try {
    $pdo = database();
    $action = (string) ($_GET['action'] ?? '');
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET' && $action === 'bootstrap') {
        $user = currentUser($pdo);
        respond($user ? state($pdo, $user) : [
            'user' => null,
            'db' => ['wa' => '6285882077754', 'users' => [], 'products' => [], 'orders' => [], 'tx' => []],
        ]);
    }

    if ($method !== 'POST') {
        respond(['error' => 'Metode tidak diizinkan.'], 405);
    }

    $data = input();

    if ($action === 'login') {
        $username = strtolower(trim((string) ($data['username'] ?? '')));
        $password = (string) ($data['password'] ?? '');
        $statement = $pdo->prepare(
            'SELECT id, password_hash FROM users WHERE username = ?'
        );
        $statement->execute([$username]);
        $account = $statement->fetch();
        if (!$account || !password_verify($password, $account['password_hash'])) {
            respond(['error' => 'Username atau password salah.'], 401);
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $account['id'];
        respond(['ok' => true]);
    }

    if ($action === 'register') {
        $username = strtolower(requireString($data, 'username', 50));
        $name = requireString($data, 'name', 100);
        $phone = requireString($data, 'wa', 30);
        $password = (string) ($data['password'] ?? '');

        if (!preg_match('/^[a-z0-9._-]{3,50}$/', $username)) {
            respond(['error' => 'Username harus 3-50 karakter: huruf, angka, titik, _ atau -.'], 422);
        }
        if (strlen($password) < 8) {
            respond(['error' => 'Password minimal 8 karakter.'], 422);
        }

        $check = $pdo->prepare('SELECT id FROM users WHERE username = ?');
        $check->execute([$username]);
        if ($check->fetch()) {
            respond(['error' => 'Username sudah dipakai. Coba yang lain.'], 409);
        }

        $insert = $pdo->prepare(
            "INSERT INTO users (username, password_hash, name, wa, role)
             VALUES (?, ?, ?, ?, 'user')"
        );
        $insert->execute([
            $username,
            password_hash($password, PASSWORD_DEFAULT),
            $name,
            $phone,
        ]);
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $pdo->lastInsertId();
        respond(['ok' => true], 201);
    }

    if ($action === 'logout') {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', [
                'expires' => time() - 42000,
                'path' => $params['path'],
                'domain' => $params['domain'],
                'secure' => $params['secure'],
                'httponly' => $params['httponly'],
                'samesite' => 'Lax',
            ]);
        }
        session_destroy();
        respond(['ok' => true]);
    }

    $user = requireUser($pdo);

    if ($action === 'password-change') {
        $currentPassword = (string) ($data['current_password'] ?? '');
        $newPassword = (string) ($data['new_password'] ?? '');
        $query = $pdo->prepare(
            'SELECT password_hash FROM users WHERE id = ?'
        );
        $query->execute([$user['id']]);
        $passwordHash = $query->fetchColumn();
        if (!$passwordHash || !password_verify($currentPassword, $passwordHash)) {
            respond(['error' => 'Password saat ini tidak sesuai.'], 422);
        }
        if (strlen($newPassword) < 8) {
            respond(['error' => 'Password baru minimal 8 karakter.'], 422);
        }
        $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            ->execute([password_hash($newPassword, PASSWORD_DEFAULT), $user['id']]);
        respond(['ok' => true]);
    }

    if ($action === 'order-create') {
        $pickupDate = (string) ($data['pickup_date'] ?? '');
        $date = DateTime::createFromFormat('!Y-m-d', $pickupDate);
        if (!$date || $date->format('Y-m-d') !== $pickupDate || $pickupDate < date('Y-m-d')) {
            respond(['error' => 'Tanggal ambil tidak valid.'], 422);
        }
        $payType = (($data['payment_type'] ?? 'dp') === 'full') ? 'full' : 'dp';

        $paymentProof = validateProof($data['payment_proof'] ?? null);
        if ($user['role'] !== 'admin' && $paymentProof === null) {
            respond(['error' => 'Bukti pembayaran wajib diunggah.'], 422);
        }

        $rawItems = (isset($data['items']) && is_array($data['items']) && count($data['items']) > 0)
            ? $data['items']
            : [['product_id' => $data['product_id'] ?? null, 'quantity' => $data['quantity'] ?? null]];
        if (count($rawItems) > 50) {
            respond(['error' => 'Terlalu banyak item dalam satu pesanan.'], 422);
        }

        $merged = [];
        foreach ($rawItems as $item) {
            if (!is_array($item)) {
                respond(['error' => 'Data pesanan tidak valid.'], 422);
            }
            $pid = filter_var($item['product_id'] ?? null, FILTER_VALIDATE_INT);
            $qty = filter_var($item['quantity'] ?? null, FILTER_VALIDATE_INT);
            if (!$pid || $pid < 1 || !$qty || $qty < 1 || $qty > 10000) {
                respond(['error' => 'Data pesanan tidak valid.'], 422);
            }
            $merged[$pid] = ($merged[$pid] ?? 0) + $qty;
        }

        $ids = array_keys($merged);
        $placeholders = implode(', ', array_fill(0, count($ids), '?'));
        $productQuery = $pdo->prepare(
            "SELECT id, name, price FROM products WHERE id IN ({$placeholders}) AND is_active = 1"
        );
        $productQuery->execute($ids);
        $productMap = [];
        foreach ($productQuery->fetchAll() as $row) {
            $productMap[(int) $row['id']] = $row;
        }

        $resolvedItems = [];
        foreach ($merged as $pid => $qty) {
            if (!isset($productMap[$pid])) {
                respond(['error' => 'Menu tidak tersedia.'], 404);
            }
            $prod = $productMap[$pid];
            $resolvedItems[] = [
                'id' => $pid,
                'name' => $prod['name'],
                'qty' => $qty,
                'price' => (int) $prod['price'],
            ];
        }

        if ($user['role'] === 'admin') {
            $customerName = requireString($data, 'name', 100);
            $phone = requireString($data, 'wa', 30);
            $userId = null;
        } else {
            $customerName = $user['name'];
            $phone = $user['wa'] !== '' ? $user['wa'] : requireString($data, 'wa', 30);
            if ($user['wa'] === '') {
                $pdo->prepare('UPDATE users SET wa = ? WHERE id = ?')->execute([$phone, $user['id']]);
            }
            $userId = $user['id'];
        }

        $total = 0;
        $totalQty = 0;
        $parts = [];
        foreach ($resolvedItems as $it) {
            $total += $it['price'] * $it['qty'];
            $totalQty += $it['qty'];
            $parts[] = $it['name'] . ' (' . $it['qty'] . ')';
        }
        if ($total > 4294967295 || $totalQty > 100000) {
            respond(['error' => 'Jumlah pesanan terlalu besar.'], 422);
        }
        $dp = $payType === 'full' ? $total : (int) (ceil(($total * 0.2) / 100) * 100);
        $productSummary = count($resolvedItems) === 1
            ? $resolvedItems[0]['name']
            : mb_substr(implode(', ', $parts), 0, 250);

        if (hasProofColumn($pdo)) {
            $insert = $pdo->prepare(
                "INSERT INTO orders
                 (user_id, product_id, customer_name, customer_phone, product_name,
                  quantity, pickup_date, total_amount, dp_amount, payment_proof)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $insert->execute([
                $userId,
                $resolvedItems[0]['id'],
                $customerName,
                $phone,
                $productSummary,
                $totalQty,
                $pickupDate,
                $total,
                $dp,
                $paymentProof,
            ]);
        } else {
            $insert = $pdo->prepare(
                "INSERT INTO orders
                 (user_id, product_id, customer_name, customer_phone, product_name,
                  quantity, pickup_date, total_amount, dp_amount)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $insert->execute([
                $userId,
                $resolvedItems[0]['id'],
                $customerName,
                $phone,
                $productSummary,
                $totalQty,
                $pickupDate,
                $total,
                $dp,
            ]);
        }
        respond(['ok' => true], 201);
    }

    if ($action === 'order-dp') {
        requireAdmin($pdo);
        $orderId = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
        if (!$orderId) {
            respond(['error' => 'ID pesanan tidak valid.'], 422);
        }
        $pdo->beginTransaction();
        $query = $pdo->prepare(
            'SELECT id, customer_name, total_amount, dp_amount FROM orders
             WHERE id = ? AND dp_paid = 0 FOR UPDATE'
        );
        $query->execute([$orderId]);
        $order = $query->fetch();
        if (!$order) {
            $pdo->rollBack();
            respond(['error' => 'Pesanan tidak ditemukan atau pembayaran sudah lunas.'], 409);
        }
        $pdo->prepare('UPDATE orders SET dp_paid = 1 WHERE id = ?')
            ->execute([$orderId]);
        $isFull = (int) $order['dp_amount'] >= (int) $order['total_amount'];
        $pdo->prepare(
            "INSERT INTO transactions (order_id, type, amount, description, transaction_date)
             VALUES (?, 'Pemasukan', ?, ?, CURDATE())"
        )->execute([
            $orderId,
            $order['dp_amount'],
            ($isFull ? 'Pelunasan pesanan #' : 'DP pesanan #') . $orderId . ' ' . $order['customer_name'],
        ]);
        $pdo->commit();
        respond(['ok' => true]);
    }

    if ($action === 'order-status') {
        requireAdmin($pdo);
        $orderId = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
        $status = (string) ($data['status'] ?? '');
        if (!$orderId || !in_array($status, ['Menunggu', 'Diproses', 'Siap'], true)) {
            respond(['error' => 'Status pesanan tidak valid.'], 422);
        }
        $update = $pdo->prepare(
            'UPDATE orders SET production_status = ? WHERE id = ? AND dp_paid = 1'
        );
        $update->execute([$status, $orderId]);
        if ($update->rowCount() === 0) {
            respond(['error' => 'Pesanan tidak ditemukan atau DP belum dibayar.'], 409);
        }
        respond(['ok' => true]);
    }

    if ($action === 'product-create') {
        requireAdmin($pdo);
        $name = requireString($data, 'name', 100);
        $category = requireString($data, 'cat', 50);
        $price = filter_var($data['price'] ?? null, FILTER_VALIDATE_INT);
        if (!$price || $price < 1) {
            respond(['error' => 'Harga menu tidak valid.'], 422);
        }
        $insert = $pdo->prepare(
            'INSERT INTO products (name, price, category, description)
             VALUES (?, ?, ?, ?)'
        );
        $insert->execute([
            $name,
            $price,
            $category,
            trim((string) ($data['desc'] ?? '')),
        ]);
        respond(['ok' => true], 201);
    }

    if ($action === 'product-delete') {
        requireAdmin($pdo);
        $productId = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
        if (!$productId) {
            respond(['error' => 'ID menu tidak valid.'], 422);
        }
        $delete = $pdo->prepare('DELETE FROM products WHERE id = ?');
        $delete->execute([$productId]);
        if ($delete->rowCount() === 0) {
            respond(['error' => 'Menu tidak ditemukan.'], 404);
        }
        respond(['ok' => true]);
    }

    if ($action === 'settings-wa') {
        requireAdmin($pdo);
        $phone = preg_replace('/\D/', '', requireString($data, 'wa', 30));
        if (substr($phone, 0, 1) === '0') {
            $phone = '62' . substr($phone, 1);
        } elseif (substr($phone, 0, 1) === '8') {
            $phone = '62' . $phone;
        }
        if (strlen($phone) < 8 || strlen($phone) > 20) {
            respond(['error' => 'Nomor WhatsApp tidak valid.'], 422);
        }
        $pdo->prepare(
            "INSERT INTO settings (setting_key, setting_value)
             VALUES ('whatsapp_toko', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)"
        )->execute([$phone]);
        respond(['ok' => true]);
    }

    if ($action === 'transaction-create') {
        requireAdmin($pdo);
        $type = (string) ($data['type'] ?? '');
        $amount = filter_var($data['amount'] ?? null, FILTER_VALIDATE_INT);
        $description = requireString($data, 'desc', 255);
        $transactionDate = (string) ($data['date'] ?? '');
        $date = DateTime::createFromFormat('!Y-m-d', $transactionDate);
        if (!in_array($type, ['Pemasukan', 'Pengeluaran'], true)
            || !$amount || $amount < 1
            || !$date || $date->format('Y-m-d') !== $transactionDate) {
            respond(['error' => 'Data transaksi tidak valid.'], 422);
        }
        $pdo->prepare(
            'INSERT INTO transactions (type, amount, description, transaction_date)
             VALUES (?, ?, ?, ?)'
        )->execute([$type, $amount, $description, $transactionDate]);
        respond(['ok' => true], 201);
    }

    respond(['error' => 'Aksi tidak ditemukan.'], 404);
} catch (Throwable $error) {
    error_log((string) $error);
    respond(['error' => 'Terjadi kesalahan server. Periksa log PHP XAMPP.'], 500);
}
