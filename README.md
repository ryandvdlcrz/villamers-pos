# Villamer's Pizzeria POS

React + Vite + Tailwind + Supabase. Installable as a PWA on tablets.
Needs Node 22.12 or newer.

## Portals & Roles

- **`/` — Cashier POS Register**: Restricted to cashier accounts (`public.cashier_emails`, `role = 'cashier'`). Cashiers can take orders and view the menu, and cannot view sales history, trend graphs, or admin routes.
- **`/admin` — Owner Admin Portal**: Restricted to owner accounts (`public.owner_emails`, `role = 'owner'`). Shows live sales history, up/down sales trend graphs, item/payment breakdowns, CSV export, order cancellation, the **Menu** tab (`/admin/menu` — add/edit menu items, prices, sizes, flavors, and 1-tap Sold Out toggles synced live to the cashier register via Supabase Realtime), and the **Inventory** tab (`/admin/inventory` — ingredient/supply catalog, stock-in, waste logging, stock adjustments, low-stock alerts, and movement audit history).

## Run it

1. `npm install`
2. Copy `.env.example` to `.env` and fill in the two values from
   Supabase dashboard > Project Settings > API Keys (project URL and publishable key).
3. `npm run dev`, then open `/` for the cashier register or `/admin` for the owner dashboard.

## Database

`supabase/migrations/` holds the schema, backend, role separation (`20260103_roles.sql`), inventory (`20260104_inventory.sql`), and menu management + Realtime sync (`20260105_menu_management.sql`), in order. `supabase/seed.sql` is the menu.
For a brand-new Supabase project, paste `supabase/setup_all.sql` into the SQL Editor once
(edit the owner email in Part 2 and cashier email in Part 3, see "EDIT THIS LINE").
For an existing database that already ran `20260102_backend.sql`, run `supabase/migrations/20260103_roles.sql`, `supabase/migrations/20260104_inventory.sql`, and `supabase/migrations/20260105_menu_management.sql`, add cashier email(s) to `public.cashier_emails`, and create their confirmed users in Supabase Authentication > Users.

## Handoff to the owner

- Same project transferred to the owner's organization: keep `.env` as is, then swap the owner
  email in `owner_emails` (cleanup steps are at the bottom of the backend migration) and manage cashier accounts in `cashier_emails`.
- New project on the owner's account: run `setup_all.sql` there and change the two values in `.env`.

## Status

Done: login, owner/cashier role separation (RLS + separate `/admin` and `/` portals), menu loading & live POS Realtime sync, `/admin/menu` Menu & Sold-Out Manager (add/edit items, prices, sizes, flavors, 1-tap & bulk Sold Out toggles), order entry, owner sales history & trend graph, Phase 1 inventory system (catalog, stock-in, waste/adjustment ledger, low-stock alerts), PWA setup.
Next: kitchen screen, receipt printing.