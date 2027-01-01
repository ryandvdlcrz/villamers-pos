-- =====================================================================
-- Villamer's Pizzeria POS: MySQL / MariaDB Schema & Starter Seed
-- Compatible with Hostinger MariaDB 10.6+ and MySQL 8.0+.
-- Import this file once in Hostinger phpMyAdmin into your database.
-- Safe to re-run (uses CREATE TABLE IF NOT EXISTS and INSERT IGNORE).
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- 1. Staff Users (Owner & Cashier logins)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id CHAR(36) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NULL,
    role ENUM('owner', 'cashier') NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. Menu Products, Variants (Sizes/Piece Counts) & Modifiers (Flavors)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id CHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category ENUM('pizza', 'sides') NOT NULL,
    base_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    description TEXT NULL,
    is_available TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_products_category_price (category, base_price)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_variants (
    id CHAR(36) NOT NULL,
    product_id CHAR(36) NOT NULL,
    variant_name VARCHAR(255) NOT NULL,
    price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    PRIMARY KEY (id),
    KEY idx_variants_product_id (product_id),
    CONSTRAINT fk_variants_product
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_modifiers (
    id CHAR(36) NOT NULL,
    product_id CHAR(36) NOT NULL,
    modifier_name VARCHAR(255) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_modifiers_product_id (product_id),
    CONSTRAINT fk_modifiers_product
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. Daily Ticket Counters & Orders
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_ticket_counters (
    business_date DATE NOT NULL,
    last_number INT NOT NULL,
    PRIMARY KEY (business_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
    id CHAR(36) NOT NULL,
    ticket_number INT NOT NULL,
    business_date DATE NOT NULL,
    status ENUM('pending', 'in_prep', 'ready', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
    order_type ENUM('dine_in', 'take_out') NOT NULL DEFAULT 'take_out',
    payment_method ENUM('cash', 'gcash', 'card') NOT NULL DEFAULT 'cash',
    total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    amount_tendered DECIMAL(10,2) NULL,
    change_amount DECIMAL(10,2) NULL,
    payment_reference VARCHAR(255) NULL,
    notes TEXT NULL,
    created_by CHAR(36) NULL,
    in_prep_at DATETIME NULL,
    ready_at DATETIME NULL,
    completed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_orders_business_date_ticket (business_date, ticket_number),
    KEY idx_orders_status_created (status, created_at),
    KEY idx_orders_business_date (business_date),
    KEY idx_orders_created_by (created_by),
    CONSTRAINT fk_orders_created_by
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
    id CHAR(36) NOT NULL,
    order_id CHAR(36) NOT NULL,
    product_id CHAR(36) NULL,
    product_name VARCHAR(255) NOT NULL,
    variant_name VARCHAR(255) NULL,
    selected_modifier VARCHAR(255) NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    quantity INT NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_order_items_order_id (order_id),
    KEY idx_order_items_product_id (product_id),
    CONSTRAINT fk_order_items_order
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_order_items_product
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. Inventory Catalog & Stock Movements
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_items (
    id CHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category ENUM('dough_sauce', 'dairy', 'meats', 'produce', 'sides', 'seasonings', 'packaging', 'other') NOT NULL,
    unit ENUM('g', 'kg', 'ml', 'l', 'pcs', 'packs', 'bottles', 'boxes') NOT NULL,
    current_stock DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    min_stock DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    par_stock DECIMAL(12,3) NULL,
    last_unit_cost DECIMAL(10,4) NULL,
    default_supplier VARCHAR(255) NULL,
    notes TEXT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_inventory_items_name (name),
    KEY idx_inventory_items_active_category (is_active, category, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_movements (
    id CHAR(36) NOT NULL,
    item_id CHAR(36) NOT NULL,
    movement_type ENUM('stock_in', 'waste', 'adjustment', 'sale_deduction', 'cancel_return') NOT NULL,
    quantity_delta DECIMAL(12,3) NOT NULL,
    quantity_before DECIMAL(12,3) NOT NULL,
    quantity_after DECIMAL(12,3) NOT NULL,
    unit_cost DECIMAL(10,4) NULL,
    total_cost DECIMAL(10,2) NULL,
    supplier VARCHAR(255) NULL,
    reason VARCHAR(255) NULL,
    expiry_date DATE NULL,
    notes TEXT NULL,
    business_date DATE NOT NULL,
    created_by CHAR(36) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_inventory_movements_item_created (item_id, created_at),
    KEY idx_inventory_movements_created (created_at),
    KEY idx_inventory_movements_type_date (movement_type, business_date),
    KEY idx_inventory_movements_created_by (created_by),
    CONSTRAINT fk_inventory_movements_item
        FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE,
    CONSTRAINT fk_inventory_movements_created_by
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4b. App Settings, Persistent DB Sessions & Login Rate Limiting
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
    setting_key VARCHAR(64) NOT NULL,
    setting_value TEXT NOT NULL,
    updated_by CHAR(36) NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (setting_key),
    KEY idx_app_settings_updated_by (updated_by),
    CONSTRAINT fk_app_settings_updated_by
        FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
    ip_hash CHAR(64) NOT NULL,
    failed_count INT NOT NULL DEFAULT 0,
    first_failed_at DATETIME NOT NULL,
    locked_until DATETIME NULL,
    PRIMARY KEY (ip_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. Seed: 11-Inch Pizzas & Sides
-- ---------------------------------------------------------------------
INSERT IGNORE INTO products (id, name, category, base_price, description, is_available) VALUES
('11111111-1111-1111-1111-111111111111', 'Pancetta', 'pizza', 325.00, 'Smoky Bacon, Mozzarella', 1),
('22222222-2222-2222-2222-222222222222', 'Pepperoni', 'pizza', 330.00, 'Pepperoni, Mozzarella', 1),
('33333333-3333-3333-3333-333333333333', 'Formaggio', 'pizza', 330.00, 'Cheesy, Mozzarella', 1),
('44444444-4444-4444-4444-444444444444', 'Hawaiano', 'pizza', 350.00, 'Ham, Pineapple, Mozzarella', 1),
('55555555-5555-5555-5555-555555555555', 'Manzo E Funghi', 'pizza', 355.00, 'Seasoned Beef, Mushroom', 1),
('66666666-6666-6666-6666-666666666666', 'Ham E Formaggio', 'pizza', 360.00, 'Extra Ham, Mozzarella', 1),
('77777777-7777-7777-7777-777777777777', 'Carne Mista', 'pizza', 420.00, 'Pepperoni, Bacon, Ham, Beef', 1),
('88888888-8888-8888-8888-888888888888', 'Supremo', 'pizza', 460.00, 'The Villamer''s Signature Supreme', 1),
('99999999-9999-9999-9999-999999999999', 'Potato Wedges', 'sides', 110.00, 'Crispy wedges with custom flavors', 1),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Hashbrown', 'sides', 45.00, 'Golden crispy hashbrowns', 1);

-- Potato Wedges Variants (Sizes)
INSERT IGNORE INTO product_variants (id, product_id, variant_name, price) VALUES
('bbbbbbbb-0001-4000-8000-000000000001', '99999999-9999-9999-9999-999999999999', 'Small 100g', 110.00),
('bbbbbbbb-0001-4000-8000-000000000002', '99999999-9999-9999-9999-999999999999', 'Regular 150g', 145.00),
('bbbbbbbb-0001-4000-8000-000000000003', '99999999-9999-9999-9999-999999999999', 'Large 200g', 175.00);

-- Potato Wedges Modifiers (Flavors)
INSERT IGNORE INTO product_modifiers (id, product_id, modifier_name) VALUES
('cccccccc-0001-4000-8000-000000000001', '99999999-9999-9999-9999-999999999999', 'Sour Cream'),
('cccccccc-0001-4000-8000-000000000002', '99999999-9999-9999-9999-999999999999', 'BBQ'),
('cccccccc-0001-4000-8000-000000000003', '99999999-9999-9999-9999-999999999999', 'Cheese');

-- Hashbrown Variants (Piece Counts)
INSERT IGNORE INTO product_variants (id, product_id, variant_name, price) VALUES
('bbbbbbbb-0002-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1 piece', 45.00),
('bbbbbbbb-0002-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2 pieces', 75.00),
('bbbbbbbb-0002-4000-8000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '3 pieces', 105.00);

-- ---------------------------------------------------------------------
-- 6. Seed: Starter Inventory Items
-- ---------------------------------------------------------------------
INSERT IGNORE INTO inventory_items (id, name, category, unit, current_stock, min_stock, par_stock, is_active) VALUES
('dddddddd-0001-4000-8000-000000000001', 'Dough Balls (11")', 'dough_sauce', 'pcs', 0.000, 15.000, 40.000, 1),
('dddddddd-0001-4000-8000-000000000002', 'Pizza Sauce', 'dough_sauce', 'ml', 0.000, 1000.000, 3000.000, 1),
('dddddddd-0001-4000-8000-000000000003', 'Mozzarella Cheese', 'dairy', 'g', 0.000, 2000.000, 5000.000, 1),
('dddddddd-0001-4000-8000-000000000004', 'Pepperoni', 'meats', 'g', 0.000, 500.000, 1500.000, 1),
('dddddddd-0001-4000-8000-000000000005', 'Smoky Bacon', 'meats', 'g', 0.000, 500.000, 1500.000, 1),
('dddddddd-0001-4000-8000-000000000006', 'Ham', 'meats', 'g', 0.000, 500.000, 1500.000, 1),
('dddddddd-0001-4000-8000-000000000007', 'Seasoned Beef', 'meats', 'g', 0.000, 500.000, 1500.000, 1),
('dddddddd-0001-4000-8000-000000000008', 'Sliced Mushrooms', 'produce', 'g', 0.000, 400.000, 1000.000, 1),
('dddddddd-0001-4000-8000-000000000009', 'Pineapple Tidbits', 'produce', 'g', 0.000, 400.000, 1000.000, 1),
('dddddddd-0001-4000-8000-000000000010', 'Frozen Potato Wedges', 'sides', 'g', 0.000, 1500.000, 4000.000, 1),
('dddddddd-0001-4000-8000-000000000011', 'Hashbrown Patties', 'sides', 'pcs', 0.000, 15.000, 40.000, 1),
('dddddddd-0001-4000-8000-000000000012', 'Sour Cream Powder', 'seasonings', 'g', 0.000, 200.000, 500.000, 1),
('dddddddd-0001-4000-8000-000000000013', 'BBQ Powder', 'seasonings', 'g', 0.000, 200.000, 500.000, 1),
('dddddddd-0001-4000-8000-000000000014', 'Cheese Powder', 'seasonings', 'g', 0.000, 200.000, 500.000, 1),
('dddddddd-0001-4000-8000-000000000015', 'Cooking Oil', 'other', 'ml', 0.000, 2000.000, 5000.000, 1),
('dddddddd-0001-4000-8000-000000000016', '11" Pizza Boxes', 'packaging', 'pcs', 0.000, 25.000, 80.000, 1),
('dddddddd-0001-4000-8000-000000000017', 'Side Paper Bags', 'packaging', 'pcs', 0.000, 30.000, 100.000, 1);
