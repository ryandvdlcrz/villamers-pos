-- =====================================================================
-- Villamer's Pizzeria POS: FULL SETUP for a brand-new Supabase project
-- Paste this whole file into SQL Editor and run it once.
-- Order: schema (init) -> backend (RLS, functions) -> roles (owner/cashier) -> menu seed -> inventory (Phase 1) -> menu management & realtime.
-- Before running: edit the owner email in Part 2 and cashier email in Part 3
-- (search for "EDIT THIS LINE").
-- Do NOT run this on a project that already has the tables.
-- =====================================================================

-- ########## PART 1: 20260101_init.sql ##########
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Products Table
CREATE TABLE public.products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    category TEXT CHECK (category IN ('pizza', 'sides')) NOT NULL,
    base_price DECIMAL(10,2) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Product Variants (Sizes & Piece counts)
CREATE TABLE public.product_variants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    variant_name TEXT NOT NULL,
    price DECIMAL(10,2) NOT NULL
);

-- Product Modifiers (Flavors)
CREATE TABLE public.product_modifiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
    modifier_name TEXT NOT NULL
);

-- Orders Table
CREATE TABLE public.orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number SERIAL UNIQUE,
    status TEXT CHECK (status IN ('pending', 'in_prep', 'ready', 'completed', 'cancelled')) DEFAULT 'pending',
    order_type TEXT CHECK (order_type IN ('dine_in', 'take_out')) DEFAULT 'take_out',
    payment_method TEXT CHECK (payment_method IN ('cash', 'gcash', 'card')) DEFAULT 'cash',
    total_amount DECIMAL(10,2) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Order Line Items Table
CREATE TABLE public.order_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
    product_name TEXT NOT NULL,
    variant_name TEXT,
    selected_modifier TEXT,
    unit_price DECIMAL(10,2) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    subtotal DECIMAL(10,2) NOT NULL
);

-- Enable Supabase Realtime for Kitchen Screen WebSocket stream
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;

-- ########## PART 2: 20260102_backend.sql ##########
-- Villamer's Pizzeria POS: backend migration (single owner account)
-- Run AFTER 20260101_init.sql (seed.sql can run before or after).
-- Safe to re-run: it clears its own policies and functions first.
--
-- HANDOFF: the only line you need to edit is the owner email in section 2.
-- Adds: owner-only access (RLS), server-side order creation, status changes,
-- daily ticket numbers, realtime for order_items.

-- =========================================================
-- 0. CLEANUP (makes this file re-runnable)
-- =========================================================
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('profiles', 'products', 'product_variants',
                            'product_modifiers', 'orders', 'order_items')
    LOOP
        EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.staff_role() CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_created_owner ON auth.users;

-- =========================================================
-- 1. MENU: sold-out toggle, FK hardening
-- =========================================================
ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.product_variants  ALTER COLUMN product_id SET NOT NULL;
ALTER TABLE public.product_modifiers ALTER COLUMN product_id SET NOT NULL;
ALTER TABLE public.order_items       ALTER COLUMN order_id   SET NOT NULL;

-- =========================================================
-- 2. OWNER ACCESS
--    Only users listed in profiles can use the app. Anyone else who somehow
--    signs up gets nothing, because every policy checks is_owner().
-- =========================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.profiles DROP COLUMN IF EXISTS role;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid());
$$;

-- Which email(s) get owner access. The profile is created automatically
-- when a CONFIRMED user with one of these emails exists (now or later).
CREATE TABLE IF NOT EXISTS public.owner_emails (
    email TEXT PRIMARY KEY CHECK (email = lower(email))
);

-- >>>>>>>>>>>>>>>>>>>>>>  EDIT THIS LINE  <<<<<<<<<<<<<<<<<<<<<<
-- Dev now: your own email. At handoff on the client's project: the owner's email.
INSERT INTO public.owner_emails (email) VALUES (lower('YOUR_EMAIL_HERE@example.com'))
ON CONFLICT DO NOTHING;
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

CREATE OR REPLACE FUNCTION public.handle_owner_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.email_confirmed_at IS NOT NULL
       AND lower(NEW.email) IN (SELECT email FROM public.owner_emails) THEN
        INSERT INTO public.profiles (id, full_name)
        VALUES (NEW.id, 'Owner')
        ON CONFLICT (id) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_owner
    AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_owner_signup();

-- If the owner's user already exists, grant access now
INSERT INTO public.profiles (id, full_name)
SELECT id, 'Owner'
FROM auth.users
WHERE email_confirmed_at IS NOT NULL
  AND lower(email) IN (SELECT email FROM public.owner_emails)
ON CONFLICT (id) DO NOTHING;

-- =========================================================
-- 3. ORDERS: payment details, timestamps, daily ticket numbers
-- =========================================================
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS business_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Manila')::date),
    ADD COLUMN IF NOT EXISTS amount_tendered NUMERIC(10,2) CHECK (amount_tendered IS NULL OR amount_tendered >= 0),
    ADD COLUMN IF NOT EXISTS change_amount NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS payment_reference TEXT,
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS in_prep_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.order_items
    ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE SET NULL;

-- Replace the global SERIAL ticket number with a per-day counter (#1, #2, ... each day)
ALTER TABLE public.orders ALTER COLUMN ticket_number DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.orders_ticket_number_seq;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_ticket_number_key;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_business_date_ticket_key;
ALTER TABLE public.orders
    ADD CONSTRAINT orders_business_date_ticket_key UNIQUE (business_date, ticket_number);

CREATE TABLE IF NOT EXISTS public.daily_ticket_counters (
    business_date DATE PRIMARY KEY,
    last_number INT NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_orders_status_created   ON public.orders (status, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_business_date    ON public.orders (business_date);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id    ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_variants_product_id     ON public.product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_modifiers_product_id    ON public.product_modifiers (product_id);

-- =========================================================
-- 4. REALTIME: kitchen screen also needs order_items
-- =========================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'order_items'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.order_items;
    END IF;
END $$;

-- =========================================================
-- 5. ROW LEVEL SECURITY
--    Menu: owner can read and edit.
--    Orders and order_items: read-only from the app; all writes go
--    through the functions in section 6.
-- =========================================================
ALTER TABLE public.profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_modifiers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_ticket_counters ENABLE ROW LEVEL SECURITY; -- no policies: functions only
ALTER TABLE public.owner_emails          ENABLE ROW LEVEL SECURITY; -- no policies: SQL editor only

CREATE POLICY "profiles_select_self" ON public.profiles
    FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()));

CREATE POLICY "products_owner_all" ON public.products
    FOR ALL TO authenticated
    USING ((SELECT public.is_owner()))
    WITH CHECK ((SELECT public.is_owner()));

CREATE POLICY "variants_owner_all" ON public.product_variants
    FOR ALL TO authenticated
    USING ((SELECT public.is_owner()))
    WITH CHECK ((SELECT public.is_owner()));

CREATE POLICY "modifiers_owner_all" ON public.product_modifiers
    FOR ALL TO authenticated
    USING ((SELECT public.is_owner()))
    WITH CHECK ((SELECT public.is_owner()));

CREATE POLICY "orders_owner_select" ON public.orders
    FOR SELECT TO authenticated
    USING ((SELECT public.is_owner()));

CREATE POLICY "order_items_owner_select" ON public.order_items
    FOR SELECT TO authenticated
    USING ((SELECT public.is_owner()));

-- Table privileges for logged-in users. Newer Supabase projects do not grant
-- these automatically, and RLS policies only work on top of them.
-- (Writes to orders / order_items are NOT granted: they go through the functions.)
GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.products, public.product_variants, public.product_modifiers
    TO authenticated;
GRANT SELECT ON public.orders, public.order_items, public.profiles TO authenticated;

-- Nothing here should be reachable without logging in
REVOKE ALL ON public.owner_emails FROM authenticated;
REVOKE ALL ON public.profiles, public.products, public.product_variants,
              public.product_modifiers, public.orders, public.order_items,
              public.daily_ticket_counters, public.owner_emails
    FROM anon;

-- =========================================================
-- 6. FUNCTIONS (called from the app with supabase.rpc)
-- =========================================================

-- 6a. create_order: validates items, takes prices from the database,
--     assigns the daily ticket number, saves order + items in one transaction.
--
-- p_items example:
-- [
--   {"product_id": "<uuid>", "variant_id": "<uuid or null>", "modifier_id": "<uuid or null>", "quantity": 2}
-- ]
CREATE OR REPLACE FUNCTION public.create_order(
    p_order_type TEXT,
    p_payment_method TEXT,
    p_items JSONB,
    p_notes TEXT DEFAULT NULL,
    p_amount_tendered NUMERIC DEFAULT NULL,
    p_payment_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_date DATE := (NOW() AT TIME ZONE 'Asia/Manila')::date;
    v_order_id UUID;
    v_ticket INT;
    v_total NUMERIC(10,2) := 0;
    v_change NUMERIC(10,2);
    v_tendered NUMERIC(10,2);
    v_item JSONB;
    v_qty INT;
    v_product public.products%ROWTYPE;
    v_variant public.product_variants%ROWTYPE;
    v_modifier public.product_modifiers%ROWTYPE;
    v_variant_name TEXT;
    v_modifier_name TEXT;
    v_unit NUMERIC(10,2);
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
    END IF;

    IF p_order_type NOT IN ('dine_in', 'take_out') THEN
        RAISE EXCEPTION 'Invalid order type';
    END IF;

    IF p_payment_method NOT IN ('cash', 'gcash', 'card') THEN
        RAISE EXCEPTION 'Invalid payment method';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order has no items';
    END IF;

    -- Next ticket number for today (row lock keeps this safe with two tablets)
    INSERT INTO public.daily_ticket_counters AS c (business_date, last_number)
    VALUES (v_date, 1)
    ON CONFLICT (business_date) DO UPDATE SET last_number = c.last_number + 1
    RETURNING c.last_number INTO v_ticket;

    INSERT INTO public.orders (
        ticket_number, business_date, order_type, payment_method,
        total_amount, notes, payment_reference, created_by
    )
    VALUES (
        v_ticket, v_date, p_order_type, p_payment_method,
        0, NULLIF(TRIM(p_notes), ''), NULLIF(TRIM(p_payment_reference), ''), auth.uid()
    )
    RETURNING id INTO v_order_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_variant_name := NULL;
        v_modifier_name := NULL;

        v_qty := COALESCE((v_item->>'quantity')::INT, 0);
        IF v_qty < 1 OR v_qty > 99 THEN
            RAISE EXCEPTION 'Invalid quantity';
        END IF;

        SELECT * INTO v_product
        FROM public.products
        WHERE id = (v_item->>'product_id')::UUID;

        IF NOT FOUND OR NOT v_product.is_available THEN
            RAISE EXCEPTION 'Product not found or unavailable';
        END IF;

        -- Variant (size / piece count): required if the product has any
        IF EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product.id) THEN
            SELECT * INTO v_variant
            FROM public.product_variants
            WHERE id = (v_item->>'variant_id')::UUID
              AND product_id = v_product.id;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'A valid variant is required for %', v_product.name;
            END IF;

            v_variant_name := v_variant.variant_name;
            v_unit := v_variant.price;
        ELSE
            v_unit := v_product.base_price;
        END IF;

        -- Modifier (flavor): required if the product has any
        IF EXISTS (SELECT 1 FROM public.product_modifiers WHERE product_id = v_product.id) THEN
            SELECT * INTO v_modifier
            FROM public.product_modifiers
            WHERE id = (v_item->>'modifier_id')::UUID
              AND product_id = v_product.id;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'A valid flavor is required for %', v_product.name;
            END IF;

            v_modifier_name := v_modifier.modifier_name;
        END IF;

        INSERT INTO public.order_items (
            order_id, product_id, product_name, variant_name,
            selected_modifier, unit_price, quantity, subtotal
        )
        VALUES (
            v_order_id, v_product.id, v_product.name, v_variant_name,
            v_modifier_name, v_unit, v_qty, v_unit * v_qty
        );

        v_total := v_total + (v_unit * v_qty);
    END LOOP;

    -- Cash handling
    IF p_payment_method = 'cash' AND p_amount_tendered IS NOT NULL THEN
        IF p_amount_tendered < v_total THEN
            RAISE EXCEPTION 'Amount tendered is less than the total';
        END IF;
        v_tendered := p_amount_tendered;
        v_change := p_amount_tendered - v_total;
    END IF;

    UPDATE public.orders
    SET total_amount = v_total,
        amount_tendered = v_tendered,
        change_amount = v_change
    WHERE id = v_order_id;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'ticket_number', v_ticket,
        'total_amount', v_total,
        'amount_tendered', v_tendered,
        'change_amount', v_change
    );
END;
$$;

-- 6b. set_order_status: the only way the app changes an order's status
--     pending -> in_prep | cancelled
--     in_prep -> ready | pending | cancelled
--     ready   -> completed | in_prep | cancelled
CREATE OR REPLACE FUNCTION public.set_order_status(p_order_id UUID, p_status TEXT)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.orders%ROWTYPE;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found';
    END IF;

    IF NOT (
        (v_order.status = 'pending' AND p_status IN ('in_prep', 'cancelled')) OR
        (v_order.status = 'in_prep' AND p_status IN ('ready', 'pending', 'cancelled')) OR
        (v_order.status = 'ready'   AND p_status IN ('completed', 'in_prep', 'cancelled'))
    ) THEN
        RAISE EXCEPTION 'Cannot change order from % to %', v_order.status, p_status;
    END IF;

    UPDATE public.orders
    SET status = p_status,
        in_prep_at = CASE
            WHEN p_status = 'in_prep' THEN COALESCE(in_prep_at, NOW())
            WHEN p_status = 'pending' THEN NULL
            ELSE in_prep_at END,
        ready_at = CASE
            WHEN p_status = 'ready' THEN NOW()
            WHEN p_status IN ('pending', 'in_prep') THEN NULL
            ELSE ready_at END,
        completed_at = CASE
            WHEN p_status = 'completed' THEN NOW()
            ELSE completed_at END,
        updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

    RETURN v_order;
END;
$$;

-- Only signed-in users can call these (they also check is_owner() inside)
REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_order(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_order_status(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.handle_owner_signup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_order_status(UUID, TEXT) TO authenticated;

-- =========================================================
-- 7. CREATING THE OWNER LOGIN
--    Supabase dashboard > Authentication > Users > Add user, using the
--    email from section 2 (tick "Auto Confirm User"). The profile is
--    created automatically. Then turn off public sign-ups.
--
--    At handoff, to remove your own dev access on the same project:
--      DELETE FROM public.owner_emails WHERE email = 'your-dev-email';
--      DELETE FROM public.profiles WHERE id = (SELECT id FROM auth.users WHERE email = 'your-dev-email');
--    then add the owner's email to owner_emails and create their user.
-- =========================================================


-- ########## PART 3: 20260103_roles.sql ##########
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'owner';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check CHECK (role IN ('owner', 'cashier'));

CREATE TABLE IF NOT EXISTS public.cashier_emails (
    email TEXT PRIMARY KEY CHECK (email = lower(email))
);

ALTER TABLE public.cashier_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cashier_emails FROM PUBLIC, anon, authenticated;

-- >>>>>>>>>>>>>>>>>>>>>>  EDIT THIS LINE  <<<<<<<<<<<<<<<<<<<<<<
-- Add cashier email(s) who are allowed to use the POS register:
-- INSERT INTO public.cashier_emails (email) VALUES (lower('CASHIER_EMAIL_HERE@example.com'))
-- ON CONFLICT DO NOTHING;
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

DROP TRIGGER IF EXISTS on_auth_user_created_owner ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_staff ON auth.users;

CREATE OR REPLACE FUNCTION public.handle_staff_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.email_confirmed_at IS NOT NULL THEN
        IF lower(NEW.email) IN (SELECT email FROM public.owner_emails) THEN
            INSERT INTO public.profiles (id, full_name, role)
            VALUES (NEW.id, 'Owner', 'owner')
            ON CONFLICT (id) DO UPDATE SET role = 'owner';
        ELSIF lower(NEW.email) IN (SELECT email FROM public.cashier_emails) THEN
            INSERT INTO public.profiles (id, full_name, role)
            VALUES (NEW.id, 'Cashier', 'cashier')
            ON CONFLICT (id) DO UPDATE SET role = 'cashier';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_staff
    AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_staff_signup();

INSERT INTO public.profiles (id, full_name, role)
SELECT id, 'Owner', 'owner'
FROM auth.users
WHERE email_confirmed_at IS NOT NULL
  AND lower(email) IN (SELECT email FROM public.owner_emails)
ON CONFLICT (id) DO UPDATE SET role = 'owner';

INSERT INTO public.profiles (id, full_name, role)
SELECT id, 'Cashier', 'cashier'
FROM auth.users
WHERE email_confirmed_at IS NOT NULL
  AND lower(email) IN (SELECT email FROM public.cashier_emails)
  AND lower(email) NOT IN (SELECT email FROM public.owner_emails)
ON CONFLICT (id) DO UPDATE SET role = 'cashier';

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'owner'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_cashier()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'cashier'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('owner', 'cashier')
    );
$$;

REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_cashier() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.handle_staff_signup() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_cashier() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;

DROP POLICY IF EXISTS "products_owner_all" ON public.products;
DROP POLICY IF EXISTS "variants_owner_all" ON public.product_variants;
DROP POLICY IF EXISTS "modifiers_owner_all" ON public.product_modifiers;

DROP POLICY IF EXISTS "products_staff_select" ON public.products;
DROP POLICY IF EXISTS "products_owner_insert" ON public.products;
DROP POLICY IF EXISTS "products_owner_update" ON public.products;
DROP POLICY IF EXISTS "products_owner_delete" ON public.products;

DROP POLICY IF EXISTS "variants_staff_select" ON public.product_variants;
DROP POLICY IF EXISTS "variants_owner_insert" ON public.product_variants;
DROP POLICY IF EXISTS "variants_owner_update" ON public.product_variants;
DROP POLICY IF EXISTS "variants_owner_delete" ON public.product_variants;

DROP POLICY IF EXISTS "modifiers_staff_select" ON public.product_modifiers;
DROP POLICY IF EXISTS "modifiers_owner_insert" ON public.product_modifiers;
DROP POLICY IF EXISTS "modifiers_owner_update" ON public.product_modifiers;
DROP POLICY IF EXISTS "modifiers_owner_delete" ON public.product_modifiers;

CREATE POLICY "products_staff_select" ON public.products
    FOR SELECT TO authenticated
    USING ((SELECT public.is_staff()));
CREATE POLICY "products_owner_insert" ON public.products
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.is_owner()));
CREATE POLICY "products_owner_update" ON public.products
    FOR UPDATE TO authenticated
    USING ((SELECT public.is_owner()))
    WITH CHECK ((SELECT public.is_owner()));
CREATE POLICY "products_owner_delete" ON public.products
    FOR DELETE TO authenticated
    USING ((SELECT public.is_owner()));

CREATE POLICY "variants_staff_select" ON public.product_variants
    FOR SELECT TO authenticated
    USING ((SELECT public.is_staff()));
CREATE POLICY "variants_owner_insert" ON public.product_variants
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.is_owner()));
CREATE POLICY "variants_owner_update" ON public.product_variants
    FOR UPDATE TO authenticated
    USING ((SELECT public.is_owner()))
    WITH CHECK ((SELECT public.is_owner()));
CREATE POLICY "variants_owner_delete" ON public.product_variants
    FOR DELETE TO authenticated
    USING ((SELECT public.is_owner()));

CREATE POLICY "modifiers_staff_select" ON public.product_modifiers
    FOR SELECT TO authenticated
    USING ((SELECT public.is_staff()));
CREATE POLICY "modifiers_owner_insert" ON public.product_modifiers
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT public.is_owner()));
CREATE POLICY "modifiers_owner_update" ON public.product_modifiers
    FOR UPDATE TO authenticated
    USING ((SELECT public.is_owner()))
    WITH CHECK ((SELECT public.is_owner()));
CREATE POLICY "modifiers_owner_delete" ON public.product_modifiers
    FOR DELETE TO authenticated
    USING ((SELECT public.is_owner()));

DROP POLICY IF EXISTS "orders_owner_select" ON public.orders;
CREATE POLICY "orders_owner_select" ON public.orders
    FOR SELECT TO authenticated
    USING ((SELECT public.is_owner()));

DROP POLICY IF EXISTS "order_items_owner_select" ON public.order_items;
CREATE POLICY "order_items_owner_select" ON public.order_items
    FOR SELECT TO authenticated
    USING ((SELECT public.is_owner()));

CREATE OR REPLACE FUNCTION public.create_order(
    p_order_type TEXT,
    p_payment_method TEXT,
    p_items JSONB,
    p_notes TEXT DEFAULT NULL,
    p_amount_tendered NUMERIC DEFAULT NULL,
    p_payment_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_date DATE := (NOW() AT TIME ZONE 'Asia/Manila')::date;
    v_order_id UUID;
    v_ticket INT;
    v_total NUMERIC(10,2) := 0;
    v_change NUMERIC(10,2);
    v_tendered NUMERIC(10,2);
    v_item JSONB;
    v_qty INT;
    v_product public.products%ROWTYPE;
    v_variant public.product_variants%ROWTYPE;
    v_modifier public.product_modifiers%ROWTYPE;
    v_variant_name TEXT;
    v_modifier_name TEXT;
    v_unit NUMERIC(10,2);
BEGIN
    IF NOT public.is_cashier() THEN
        RAISE EXCEPTION 'Only cashier accounts can place orders' USING ERRCODE = '42501';
    END IF;

    IF p_order_type NOT IN ('dine_in', 'take_out') THEN
        RAISE EXCEPTION 'Invalid order type';
    END IF;

    IF p_payment_method NOT IN ('cash', 'gcash') THEN
        RAISE EXCEPTION 'Invalid payment method';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'Order has no items';
    END IF;

    INSERT INTO public.daily_ticket_counters AS c (business_date, last_number)
    VALUES (v_date, 1)
    ON CONFLICT (business_date) DO UPDATE SET last_number = c.last_number + 1
    RETURNING c.last_number INTO v_ticket;

    INSERT INTO public.orders (
        ticket_number, business_date, order_type, payment_method,
        total_amount, notes, payment_reference, created_by
    )
    VALUES (
        v_ticket, v_date, p_order_type, p_payment_method,
        0, NULLIF(TRIM(p_notes), ''), NULLIF(TRIM(p_payment_reference), ''), auth.uid()
    )
    RETURNING id INTO v_order_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_variant_name := NULL;
        v_modifier_name := NULL;

        v_qty := COALESCE((v_item->>'quantity')::INT, 0);
        IF v_qty < 1 OR v_qty > 99 THEN
            RAISE EXCEPTION 'Invalid quantity';
        END IF;

        SELECT * INTO v_product
        FROM public.products
        WHERE id = (v_item->>'product_id')::UUID;

        IF NOT FOUND OR NOT v_product.is_available THEN
            RAISE EXCEPTION 'Product not found or unavailable';
        END IF;

        IF EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product.id) THEN
            SELECT * INTO v_variant
            FROM public.product_variants
            WHERE id = (v_item->>'variant_id')::UUID
              AND product_id = v_product.id;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'A valid variant is required for %', v_product.name;
            END IF;

            v_variant_name := v_variant.variant_name;
            v_unit := v_variant.price;
        ELSE
            v_unit := v_product.base_price;
        END IF;

        IF EXISTS (SELECT 1 FROM public.product_modifiers WHERE product_id = v_product.id) THEN
            SELECT * INTO v_modifier
            FROM public.product_modifiers
            WHERE id = (v_item->>'modifier_id')::UUID
              AND product_id = v_product.id;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'A valid flavor is required for %', v_product.name;
            END IF;

            v_modifier_name := v_modifier.modifier_name;
        END IF;

        INSERT INTO public.order_items (
            order_id, product_id, product_name, variant_name,
            selected_modifier, unit_price, quantity, subtotal
        )
        VALUES (
            v_order_id, v_product.id, v_product.name, v_variant_name,
            v_modifier_name, v_unit, v_qty, v_unit * v_qty
        );

        v_total := v_total + (v_unit * v_qty);
    END LOOP;

    IF p_payment_method = 'cash' AND p_amount_tendered IS NOT NULL THEN
        IF p_amount_tendered < v_total THEN
            RAISE EXCEPTION 'Amount tendered is less than the total';
        END IF;
        v_tendered := p_amount_tendered;
        v_change := p_amount_tendered - v_total;
    END IF;

    UPDATE public.orders
    SET total_amount = v_total,
        amount_tendered = v_tendered,
        change_amount = v_change
    WHERE id = v_order_id;

    RETURN jsonb_build_object(
        'order_id', v_order_id,
        'ticket_number', v_ticket,
        'total_amount', v_total,
        'amount_tendered', v_tendered,
        'change_amount', v_change
    );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT) TO authenticated;


-- ########## PART 4: seed.sql ##########
-- Insert 11-Inch Pizzas
INSERT INTO public.products (id, name, category, base_price, description) VALUES
('11111111-1111-1111-1111-111111111111', 'Pancetta', 'pizza', 325.00, 'Smoky Bacon, Mozzarella'),
('22222222-2222-2222-2222-222222222222', 'Pepperoni', 'pizza', 330.00, 'Pepperoni, Mozzarella'),
('33333333-3333-3333-3333-333333333333', 'Formaggio', 'pizza', 330.00, 'Cheesy, Mozzarella'),
('44444444-4444-4444-4444-444444444444', 'Hawaiano', 'pizza', 350.00, 'Ham, Pineapple, Mozzarella'),
('55555555-5555-5555-5555-555555555555', 'Manzo E Funghi', 'pizza', 355.00, 'Seasoned Beef, Mushroom'),
('66666666-6666-6666-6666-666666666666', 'Ham E Formaggio', 'pizza', 360.00, 'Extra Ham, Mozzarella'),
('77777777-7777-7777-7777-777777777777', 'Carne Mista', 'pizza', 420.00, 'Pepperoni, Bacon, Ham, Beef'),
('88888888-8888-8888-8888-888888888888', 'Supremo', 'pizza', 460.00, 'The Villamer''s Signature Supreme');

-- Insert Sides
INSERT INTO public.products (id, name, category, base_price, description) VALUES
('99999999-9999-9999-9999-999999999999', 'Potato Wedges', 'sides', 110.00, 'Crispy wedges with custom flavors'),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Hashbrown', 'sides', 45.00, 'Golden crispy hashbrowns');

-- Potato Wedges Variants (Sizes)
INSERT INTO public.product_variants (product_id, variant_name, price) VALUES
('99999999-9999-9999-9999-999999999999', 'Small 100g', 110.00),
('99999999-9999-9999-9999-999999999999', 'Regular 150g', 145.00),
('99999999-9999-9999-9999-999999999999', 'Large 200g', 175.00);

-- Potato Wedges Modifiers (Flavors)
INSERT INTO public.product_modifiers (product_id, modifier_name) VALUES
('99999999-9999-9999-9999-999999999999', 'Sour Cream'),
('99999999-9999-9999-9999-999999999999', 'BBQ'),
('99999999-9999-9999-9999-999999999999', 'Cheese');

-- Hashbrown Variants (Piece Counts)
INSERT INTO public.product_variants (product_id, variant_name, price) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1 piece', 45.00),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2 pieces', 75.00),
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '3 pieces', 105.00);


-- ########## PART 5: 20260104_inventory.sql ##########
-- Villamer's Pizzeria POS: Inventory System (Phase 1)
-- Enforces owner-only reads and atomic SECURITY DEFINER RPCs for all writes.

CREATE TABLE IF NOT EXISTS public.inventory_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (
        category IN ('dough_sauce', 'dairy', 'meats', 'produce', 'sides', 'seasonings', 'packaging', 'other')
    ),
    unit TEXT NOT NULL CHECK (
        unit IN ('g', 'kg', 'ml', 'l', 'pcs', 'packs', 'bottles', 'boxes')
    ),
    current_stock NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    min_stock NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
    par_stock NUMERIC(12,3) CHECK (par_stock IS NULL OR par_stock >= 0),
    last_unit_cost NUMERIC(10,4) CHECK (last_unit_cost IS NULL OR last_unit_cost >= 0),
    default_supplier TEXT,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (
        movement_type IN ('stock_in', 'waste', 'adjustment', 'sale_deduction', 'cancel_return')
    ),
    quantity_delta NUMERIC(12,3) NOT NULL CHECK (quantity_delta <> 0),
    quantity_before NUMERIC(12,3) NOT NULL,
    quantity_after NUMERIC(12,3) NOT NULL CHECK (quantity_after >= 0),
    unit_cost NUMERIC(10,4) CHECK (unit_cost IS NULL OR unit_cost >= 0),
    total_cost NUMERIC(10,2) CHECK (total_cost IS NULL OR total_cost >= 0),
    supplier TEXT,
    reason TEXT,
    expiry_date DATE,
    notes TEXT,
    business_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Manila')::date),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_items_name_lower
    ON public.inventory_items (lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_inventory_items_active_category
    ON public.inventory_items (is_active, category, name);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_item_created
    ON public.inventory_movements (item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_created
    ON public.inventory_movements (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_type_date
    ON public.inventory_movements (movement_type, business_date DESC);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'inventory_items'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_items;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'inventory_movements'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.inventory_movements;
    END IF;
END $$;

ALTER TABLE public.inventory_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "inventory_items_owner_select" ON public.inventory_items;
CREATE POLICY "inventory_items_owner_select" ON public.inventory_items
    FOR SELECT TO authenticated
    USING ((SELECT public.is_owner()));

DROP POLICY IF EXISTS "inventory_movements_owner_select" ON public.inventory_movements;
CREATE POLICY "inventory_movements_owner_select" ON public.inventory_movements
    FOR SELECT TO authenticated
    USING ((SELECT public.is_owner()));

REVOKE ALL ON public.inventory_items, public.inventory_movements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.inventory_items, public.inventory_movements TO authenticated;

CREATE OR REPLACE FUNCTION public.save_inventory_item(
    p_id UUID DEFAULT NULL,
    p_name TEXT DEFAULT NULL,
    p_category TEXT DEFAULT 'other',
    p_unit TEXT DEFAULT 'pcs',
    p_min_stock NUMERIC DEFAULT 0,
    p_par_stock NUMERIC DEFAULT NULL,
    p_default_supplier TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_initial_stock NUMERIC DEFAULT 0,
    p_initial_total_cost NUMERIC DEFAULT NULL
)
RETURNS public.inventory_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_name TEXT := NULLIF(TRIM(p_name), '');
    v_supplier TEXT := NULLIF(TRIM(p_default_supplier), '');
    v_notes TEXT := NULLIF(TRIM(p_notes), '');
    v_min NUMERIC(12,3) := ROUND(COALESCE(p_min_stock, 0), 3);
    v_par NUMERIC(12,3) := CASE WHEN p_par_stock IS NULL THEN NULL ELSE ROUND(p_par_stock, 3) END;
    v_initial NUMERIC(12,3) := ROUND(COALESCE(p_initial_stock, 0), 3);
    v_initial_cost NUMERIC(10,2) := CASE WHEN p_initial_total_cost IS NULL THEN NULL ELSE ROUND(p_initial_total_cost, 2) END;
    v_unit_cost NUMERIC(10,4);
    v_item public.inventory_items%ROWTYPE;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Only owner accounts can manage inventory' USING ERRCODE = '42501';
    END IF;

    IF v_name IS NULL THEN
        RAISE EXCEPTION 'Item name is required';
    END IF;

    IF p_category NOT IN ('dough_sauce', 'dairy', 'meats', 'produce', 'sides', 'seasonings', 'packaging', 'other') THEN
        RAISE EXCEPTION 'Invalid inventory category';
    END IF;

    IF p_unit NOT IN ('g', 'kg', 'ml', 'l', 'pcs', 'packs', 'bottles', 'boxes') THEN
        RAISE EXCEPTION 'Invalid inventory unit';
    END IF;

    IF v_min < 0 THEN
        RAISE EXCEPTION 'Minimum stock cannot be negative';
    END IF;

    IF v_par IS NOT NULL AND v_par < 0 THEN
        RAISE EXCEPTION 'Par stock cannot be negative';
    END IF;

    IF v_initial < 0 THEN
        RAISE EXCEPTION 'Opening stock cannot be negative';
    END IF;

    IF v_initial_cost IS NOT NULL AND v_initial_cost < 0 THEN
        RAISE EXCEPTION 'Opening stock cost cannot be negative';
    END IF;

    IF p_id IS NULL THEN
        IF v_initial > 0 AND v_initial_cost IS NOT NULL THEN
            v_unit_cost := ROUND(v_initial_cost / v_initial, 4);
        END IF;

        INSERT INTO public.inventory_items (
            name, category, unit, current_stock, min_stock, par_stock,
            last_unit_cost, default_supplier, notes
        )
        VALUES (
            v_name, p_category, p_unit, v_initial, v_min, v_par,
            v_unit_cost, v_supplier, v_notes
        )
        RETURNING * INTO v_item;

        IF v_initial > 0 THEN
            INSERT INTO public.inventory_movements (
                item_id, movement_type, quantity_delta, quantity_before, quantity_after,
                unit_cost, total_cost, supplier, reason, notes, created_by
            )
            VALUES (
                v_item.id, 'stock_in', v_initial, 0, v_initial,
                v_unit_cost, v_initial_cost, v_supplier, 'Opening Stock', v_notes, auth.uid()
            );
        END IF;
    ELSE
        UPDATE public.inventory_items
        SET name = v_name,
            category = p_category,
            unit = p_unit,
            min_stock = v_min,
            par_stock = v_par,
            default_supplier = v_supplier,
            notes = v_notes,
            updated_at = NOW()
        WHERE id = p_id
        RETURNING * INTO v_item;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Inventory item not found';
        END IF;
    END IF;

    RETURN v_item;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'An inventory item with that name already exists';
END;
$$;

CREATE OR REPLACE FUNCTION public.set_inventory_item_active(
    p_item_id UUID,
    p_is_active BOOLEAN
)
RETURNS public.inventory_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item public.inventory_items%ROWTYPE;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Only owner accounts can manage inventory' USING ERRCODE = '42501';
    END IF;

    UPDATE public.inventory_items
    SET is_active = COALESCE(p_is_active, TRUE),
        updated_at = NOW()
    WHERE id = p_item_id
    RETURNING * INTO v_item;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory item not found';
    END IF;

    RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_inventory_movement(
    p_item_id UUID,
    p_movement_type TEXT,
    p_quantity_delta NUMERIC,
    p_total_cost NUMERIC DEFAULT NULL,
    p_supplier TEXT DEFAULT NULL,
    p_reason TEXT DEFAULT NULL,
    p_expiry_date DATE DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item public.inventory_items%ROWTYPE;
    v_movement public.inventory_movements%ROWTYPE;
    v_delta NUMERIC(12,3) := ROUND(COALESCE(p_quantity_delta, 0), 3);
    v_after NUMERIC(12,3);
    v_total_cost NUMERIC(10,2) := CASE WHEN p_total_cost IS NULL THEN NULL ELSE ROUND(p_total_cost, 2) END;
    v_unit_cost NUMERIC(10,4);
    v_supplier TEXT := NULLIF(TRIM(p_supplier), '');
    v_reason TEXT := NULLIF(TRIM(p_reason), '');
    v_notes TEXT := NULLIF(TRIM(p_notes), '');
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Only owner accounts can record inventory movements' USING ERRCODE = '42501';
    END IF;

    IF p_movement_type NOT IN ('stock_in', 'waste', 'adjustment') THEN
        RAISE EXCEPTION 'Invalid movement type';
    END IF;

    IF p_movement_type = 'stock_in' AND v_delta <= 0 THEN
        RAISE EXCEPTION 'Stock-in quantity must be greater than zero';
    END IF;

    IF p_movement_type = 'waste' AND v_delta >= 0 THEN
        RAISE EXCEPTION 'Waste quantity must reduce stock';
    END IF;

    IF p_movement_type = 'adjustment' AND v_delta = 0 THEN
        RAISE EXCEPTION 'Adjustment quantity cannot be zero';
    END IF;

    IF v_total_cost IS NOT NULL AND v_total_cost < 0 THEN
        RAISE EXCEPTION 'Total cost cannot be negative';
    END IF;

    SELECT * INTO v_item
    FROM public.inventory_items
    WHERE id = p_item_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory item not found';
    END IF;

    v_after := ROUND(v_item.current_stock + v_delta, 3);
    IF v_after < 0 THEN
        RAISE EXCEPTION 'Insufficient stock: current balance is % %', v_item.current_stock, v_item.unit;
    END IF;

    IF p_movement_type = 'stock_in' AND v_total_cost IS NOT NULL THEN
        v_unit_cost := ROUND(v_total_cost / v_delta, 4);
    END IF;

    INSERT INTO public.inventory_movements (
        item_id, movement_type, quantity_delta, quantity_before, quantity_after,
        unit_cost, total_cost, supplier, reason, expiry_date, notes,
        business_date, created_by
    )
    VALUES (
        v_item.id, p_movement_type, v_delta, v_item.current_stock, v_after,
        v_unit_cost,
        CASE WHEN p_movement_type = 'stock_in' THEN v_total_cost ELSE NULL END,
        v_supplier, v_reason, p_expiry_date, v_notes,
        (NOW() AT TIME ZONE 'Asia/Manila')::date, auth.uid()
    )
    RETURNING * INTO v_movement;

    UPDATE public.inventory_items
    SET current_stock = v_after,
        last_unit_cost = COALESCE(v_unit_cost, last_unit_cost),
        default_supplier = COALESCE(v_supplier, default_supplier),
        updated_at = NOW()
    WHERE id = v_item.id
    RETURNING * INTO v_item;

    RETURN jsonb_build_object(
        'item', to_jsonb(v_item),
        'movement', to_jsonb(v_movement)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.save_inventory_item(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, NUMERIC, NUMERIC) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_inventory_item_active(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_inventory_movement(UUID, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, DATE, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.save_inventory_item(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_inventory_item_active(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_inventory_movement(UUID, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, DATE, TEXT) TO authenticated;

INSERT INTO public.inventory_items (name, category, unit, current_stock, min_stock, par_stock) VALUES
('Dough Balls (11")', 'dough_sauce', 'pcs', 0, 15, 40),
('Pizza Sauce', 'dough_sauce', 'ml', 0, 1000, 3000),
('Mozzarella Cheese', 'dairy', 'g', 0, 2000, 5000),
('Pepperoni', 'meats', 'g', 0, 500, 1500),
('Smoky Bacon', 'meats', 'g', 0, 500, 1500),
('Ham', 'meats', 'g', 0, 500, 1500),
('Seasoned Beef', 'meats', 'g', 0, 500, 1500),
('Sliced Mushrooms', 'produce', 'g', 0, 400, 1000),
('Pineapple Tidbits', 'produce', 'g', 0, 400, 1000),
('Frozen Potato Wedges', 'sides', 'g', 0, 1500, 4000),
('Hashbrown Patties', 'sides', 'pcs', 0, 15, 40),
('Sour Cream Powder', 'seasonings', 'g', 0, 200, 500),
('BBQ Powder', 'seasonings', 'g', 0, 200, 500),
('Cheese Powder', 'seasonings', 'g', 0, 200, 500),
('Cooking Oil', 'other', 'ml', 0, 2000, 5000),
('11" Pizza Boxes', 'packaging', 'pcs', 0, 25, 80),
('Side Paper Bags', 'packaging', 'pcs', 0, 30, 100)
ON CONFLICT DO NOTHING;


-- ########## PART 6: 20260105_menu_management.sql ##########
-- Villamer's Pizzeria POS: Menu Management & Live POS Realtime Sync
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'products'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'product_variants'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.product_variants;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'product_modifiers'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.product_modifiers;
    END IF;
END $$;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_base_price_non_negative;
ALTER TABLE public.products
    ADD CONSTRAINT products_base_price_non_negative CHECK (base_price >= 0);

ALTER TABLE public.product_variants DROP CONSTRAINT IF EXISTS product_variants_price_non_negative;
ALTER TABLE public.product_variants
    ADD CONSTRAINT product_variants_price_non_negative CHECK (price >= 0);

CREATE OR REPLACE FUNCTION public.save_menu_item(
    p_id UUID DEFAULT NULL,
    p_name TEXT DEFAULT NULL,
    p_category TEXT DEFAULT 'pizza',
    p_base_price NUMERIC DEFAULT 0,
    p_description TEXT DEFAULT NULL,
    p_is_available BOOLEAN DEFAULT TRUE,
    p_variants JSONB DEFAULT '[]'::jsonb,
    p_modifiers JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_name TEXT := NULLIF(TRIM(p_name), '');
    v_description TEXT := NULLIF(TRIM(p_description), '');
    v_variants JSONB := COALESCE(p_variants, '[]'::jsonb);
    v_modifiers JSONB := COALESCE(p_modifiers, '[]'::jsonb);
    v_product public.products%ROWTYPE;
    v_item JSONB;
    v_variant_id UUID;
    v_variant_name TEXT;
    v_variant_price NUMERIC(10,2);
    v_min_variant_price NUMERIC(10,2);
    v_effective_base_price NUMERIC(10,2);
    v_modifier_id UUID;
    v_modifier_name TEXT;
    v_keep_variant_ids UUID[] := ARRAY[]::UUID[];
    v_keep_modifier_ids UUID[] := ARRAY[]::UUID[];
    v_seen_names TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Only owner accounts can manage the menu' USING ERRCODE = '42501';
    END IF;

    IF v_name IS NULL THEN
        RAISE EXCEPTION 'Menu item name is required';
    END IF;

    IF p_category NOT IN ('pizza', 'sides') THEN
        RAISE EXCEPTION 'Invalid menu category';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.products
        WHERE lower(trim(name)) = lower(v_name)
          AND (p_id IS NULL OR id <> p_id)
    ) THEN
        RAISE EXCEPTION 'A menu item named "%" already exists', v_name;
    END IF;

    IF jsonb_typeof(v_variants) <> 'array' THEN
        RAISE EXCEPTION 'Variants must be a JSON array';
    END IF;

    IF jsonb_typeof(v_modifiers) <> 'array' THEN
        RAISE EXCEPTION 'Modifiers must be a JSON array';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_variants)
    LOOP
        v_variant_name := NULLIF(TRIM(v_item->>'variant_name'), '');
        IF v_variant_name IS NULL THEN
            RAISE EXCEPTION 'Every size/option must have a name';
        END IF;

        IF lower(v_variant_name) = ANY(v_seen_names) THEN
            RAISE EXCEPTION 'Duplicate size/option name: %', v_variant_name;
        END IF;
        v_seen_names := array_append(v_seen_names, lower(v_variant_name));

        BEGIN
            v_variant_price := ROUND((v_item->>'price')::NUMERIC, 2);
        EXCEPTION
            WHEN invalid_text_representation OR numeric_value_out_of_range THEN
                RAISE EXCEPTION 'Invalid price for size "%"', v_variant_name;
        END;

        IF v_variant_price IS NULL OR v_variant_price < 0 THEN
            RAISE EXCEPTION 'Price for size "%" must be 0 or greater', v_variant_name;
        END IF;

        IF v_min_variant_price IS NULL OR v_variant_price < v_min_variant_price THEN
            v_min_variant_price := v_variant_price;
        END IF;

        IF p_id IS NOT NULL AND NULLIF(TRIM(v_item->>'id'), '') IS NOT NULL THEN
            BEGIN
                v_variant_id := (v_item->>'id')::UUID;
                IF EXISTS (
                    SELECT 1 FROM public.product_variants
                    WHERE id = v_variant_id AND product_id = p_id
                ) THEN
                    v_keep_variant_ids := array_append(v_keep_variant_ids, v_variant_id);
                END IF;
            EXCEPTION
                WHEN invalid_text_representation THEN
                    NULL;
            END;
        END IF;
    END LOOP;

    v_seen_names := ARRAY[]::TEXT[];
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_modifiers)
    LOOP
        v_modifier_name := NULLIF(TRIM(v_item->>'modifier_name'), '');
        IF v_modifier_name IS NULL THEN
            RAISE EXCEPTION 'Every flavor must have a name';
        END IF;

        IF lower(v_modifier_name) = ANY(v_seen_names) THEN
            RAISE EXCEPTION 'Duplicate flavor name: %', v_modifier_name;
        END IF;
        v_seen_names := array_append(v_seen_names, lower(v_modifier_name));

        IF p_id IS NOT NULL AND NULLIF(TRIM(v_item->>'id'), '') IS NOT NULL THEN
            BEGIN
                v_modifier_id := (v_item->>'id')::UUID;
                IF EXISTS (
                    SELECT 1 FROM public.product_modifiers
                    WHERE id = v_modifier_id AND product_id = p_id
                ) THEN
                    v_keep_modifier_ids := array_append(v_keep_modifier_ids, v_modifier_id);
                END IF;
            EXCEPTION
                WHEN invalid_text_representation THEN
                    NULL;
            END;
        END IF;
    END LOOP;

    IF jsonb_array_length(v_variants) > 0 THEN
        v_effective_base_price := v_min_variant_price;
    ELSE
        v_effective_base_price := ROUND(COALESCE(p_base_price, -1), 2);
        IF v_effective_base_price < 0 THEN
            RAISE EXCEPTION 'Base price must be 0 or greater';
        END IF;
    END IF;

    IF p_id IS NULL THEN
        INSERT INTO public.products (name, category, base_price, description, is_available)
        VALUES (v_name, p_category, v_effective_base_price, v_description, COALESCE(p_is_available, TRUE))
        RETURNING * INTO v_product;
    ELSE
        SELECT * INTO v_product
        FROM public.products
        WHERE id = p_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Menu item not found';
        END IF;

        UPDATE public.products
        SET name = v_name,
            category = p_category,
            base_price = v_effective_base_price,
            description = v_description,
            is_available = COALESCE(p_is_available, is_available)
        WHERE id = p_id
        RETURNING * INTO v_product;
    END IF;

    DELETE FROM public.product_variants
    WHERE product_id = v_product.id
      AND (cardinality(v_keep_variant_ids) = 0 OR NOT (id = ANY(v_keep_variant_ids)));

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_variants)
    LOOP
        v_variant_name := TRIM(v_item->>'variant_name');
        v_variant_price := ROUND((v_item->>'price')::NUMERIC, 2);
        v_variant_id := NULL;

        IF p_id IS NOT NULL AND NULLIF(TRIM(v_item->>'id'), '') IS NOT NULL THEN
            BEGIN
                v_variant_id := (v_item->>'id')::UUID;
            EXCEPTION
                WHEN invalid_text_representation THEN
                    v_variant_id := NULL;
            END;
        END IF;

        IF v_variant_id IS NOT NULL AND v_variant_id = ANY(v_keep_variant_ids) THEN
            UPDATE public.product_variants
            SET variant_name = v_variant_name,
                price = v_variant_price
            WHERE id = v_variant_id
              AND product_id = v_product.id;
        ELSE
            INSERT INTO public.product_variants (product_id, variant_name, price)
            VALUES (v_product.id, v_variant_name, v_variant_price);
        END IF;
    END LOOP;

    DELETE FROM public.product_modifiers
    WHERE product_id = v_product.id
      AND (cardinality(v_keep_modifier_ids) = 0 OR NOT (id = ANY(v_keep_modifier_ids)));

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_modifiers)
    LOOP
        v_modifier_name := TRIM(v_item->>'modifier_name');
        v_modifier_id := NULL;

        IF p_id IS NOT NULL AND NULLIF(TRIM(v_item->>'id'), '') IS NOT NULL THEN
            BEGIN
                v_modifier_id := (v_item->>'id')::UUID;
            EXCEPTION
                WHEN invalid_text_representation THEN
                    v_modifier_id := NULL;
            END;
        END IF;

        IF v_modifier_id IS NOT NULL AND v_modifier_id = ANY(v_keep_modifier_ids) THEN
            UPDATE public.product_modifiers
            SET modifier_name = v_modifier_name
            WHERE id = v_modifier_id
              AND product_id = v_product.id;
        ELSE
            INSERT INTO public.product_modifiers (product_id, modifier_name)
            VALUES (v_product.id, v_modifier_name);
        END IF;
    END LOOP;

    RETURN to_jsonb(v_product) || jsonb_build_object(
        'product_variants', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object('id', pv.id, 'variant_name', pv.variant_name, 'price', pv.price)
                ORDER BY pv.price ASC, pv.variant_name ASC
            )
            FROM public.product_variants pv
            WHERE pv.product_id = v_product.id
        ), '[]'::jsonb),
        'product_modifiers', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object('id', pm.id, 'modifier_name', pm.modifier_name)
                ORDER BY pm.modifier_name ASC
            )
            FROM public.product_modifiers pm
            WHERE pm.product_id = v_product.id
        ), '[]'::jsonb)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_menu_items_availability(
    p_product_ids UUID[],
    p_is_available BOOLEAN
)
RETURNS SETOF public.products
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Only owner accounts can manage the menu' USING ERRCODE = '42501';
    END IF;

    IF p_product_ids IS NULL OR COALESCE(cardinality(p_product_ids), 0) = 0 THEN
        RAISE EXCEPTION 'Select at least one menu item';
    END IF;

    RETURN QUERY
    UPDATE public.products
    SET is_available = COALESCE(p_is_available, TRUE)
    WHERE id = ANY(p_product_ids)
    RETURNING *;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_menu_item(
    p_product_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted_id UUID;
BEGIN
    IF NOT public.is_owner() THEN
        RAISE EXCEPTION 'Only owner accounts can manage the menu' USING ERRCODE = '42501';
    END IF;

    DELETE FROM public.products
    WHERE id = p_product_id
    RETURNING id INTO v_deleted_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Menu item not found';
    END IF;

    RETURN v_deleted_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_menu_item(UUID, TEXT, TEXT, NUMERIC, TEXT, BOOLEAN, JSONB, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_menu_items_availability(UUID[], BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_menu_item(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.save_menu_item(UUID, TEXT, TEXT, NUMERIC, TEXT, BOOLEAN, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_menu_items_availability(UUID[], BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_menu_item(UUID) TO authenticated;
