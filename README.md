# Villamer's Pizzeria POS

React + Vite + Tailwind + PHP 8 + MySQL/MariaDB (Hostinger-ready). Installable as a PWA on tablets.
Needs Node 22.12+ to build the frontend, and PHP 8.0+ with PDO MySQL on Hostinger.

## Portals & Roles

- **`/` — Cashier POS Register**: Unlocked with a fast numeric **Cashier PIN** (default `0000`, changeable by the Owner in `/admin` → **Cashier PIN**). Uses persistent MySQL-backed 30-day sessions so tablets stay unlocked during busy shifts. Cashiers can take orders and view the menu, and cannot view sales history, trend graphs, or admin routes.
- **`/admin` — Owner Admin Portal**: Restricted to `owner` accounts. Shows sales history, trend graphs, item/payment breakdowns, CSV export, order cancellation, the **Menu** tab (`/admin/menu` — add/edit menu items, prices, sizes, flavors, and 1-tap Sold Out toggles synced to the cashier register via automatic polling), and the **Inventory** tab (`/admin/inventory` — ingredient/supply catalog, stock-in, waste logging, stock adjustments, low-stock alerts, and movement audit history).

## Build Locally

1. `npm install`
2. `npm run build` — outputs the frontend plus the PHP API (`dist/api/`) and `.htaccess` files ready to upload to Hostinger's `public_html/`.

## Deploy on Hostinger (PHP + MySQL)

1. **Create a MySQL Database** in Hostinger **hPanel → Databases → Management**. Note the database name, username, and password.
2. **Import the schema & starter seed**: Open **phpMyAdmin** for that database and import [`mysql/setup.sql`](mysql/setup.sql). This creates all tables and seeds the 10 menu items (with sizes/flavors) and 17 starter inventory items.
3. **Upload the built site**: Upload everything inside `dist/` (or extract `villamers-pos-hostinger.zip`) into `public_html/`. Make sure hidden `.htaccess` files in both `public_html/` and `public_html/api/` are included.
4. **Configure database credentials**: Inside `public_html/api/`, copy `config.example.php` to `config.php` and fill in your Hostinger MySQL `db_name`, `db_user`, and `db_pass`.
5. **Create Owner account**:
   - Temporarily set `'setup_secret' => 'a-long-random-password'` in `public_html/api/config.php`.
   - Open `https://yourdomain.com/api/setup.php` in your browser, unlock it with that secret, and add your **Owner** account. (Cashiers unlock `/` using the Cashier PIN — default `0000` — which the owner can change anytime inside `/admin` → **Cashier PIN**.)
   - Immediately clear `'setup_secret' => ''` in `public_html/api/config.php` (or delete `public_html/api/setup.php`) once done.

## Live Sync Note

Hostinger shared hosting does not run persistent WebSocket servers, so live updates poll automatically while tabs are visible (menu every 6s, sales every 8s, inventory every 10s) and refresh immediately on tab focus and after every save.

## Status

Done: Hostinger PHP 8 + MySQL/MariaDB backend (sessions, `password_hash`, role checks, transactional order/menu/inventory APIs), login, owner/cashier role separation (`/` and `/admin`), menu loading & polling sync, `/admin/menu` Menu & Sold-Out Manager, order entry, owner sales history & trend graph, Phase 1 inventory system, PWA setup.
Next: kitchen screen, receipt printing.
