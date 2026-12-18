-- Villamer's Pizzeria POS: role separation (owner vs cashier)
-- Run AFTER 20260101_init.sql and 20260102_backend.sql.
-- Safe to re-run: drops its own triggers/policies before recreating them.
--
-- Enforces at the database layer:
--   - Owners ('owner' via owner_emails): read sales history/orders, cancel orders,
--     and manage menu items. Cannot place POS register orders.
--   - Cashiers ('cashier' via cashier_emails): read menu and create orders via
--     create_order(). Cannot read orders, order_items, or realtime order streams.

-- =========================================================
-- 1. PROFILES ROLE & CASHIER ALLOWLIST
-- =========================================================
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'owner';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check CHECK (role IN ('owner', 'cashier'));

CREATE TABLE IF NOT EXISTS public.cashier_emails (
    email TEXT PRIMARY KEY CHECK (email = lower(email))
);

ALTER TABLE public.cashier_emails ENABLE ROW LEVEL SECURITY; -- no policies: SQL editor only
REVOKE ALL ON public.cashier_emails FROM PUBLIC, anon, authenticated;

-- >>>>>>>>>>>>>>>>>>>>>>  EDIT THIS LINE  <<<<<<<<<<<<<<<<<<<<<<
-- Add cashier email(s) who are allowed to use the POS register:
-- INSERT INTO public.cashier_emails (email) VALUES (lower('CASHIER_EMAIL_HERE@example.com'))
-- ON CONFLICT DO NOTHING;
-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>

-- =========================================================
-- 2. ROLE-AWARE SIGNUP TRIGGER & BACKFILL
-- =========================================================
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

-- Backfill confirmed owners (takes precedence over cashier_emails)
INSERT INTO public.profiles (id, full_name, role)
SELECT id, 'Owner', 'owner'
FROM auth.users
WHERE email_confirmed_at IS NOT NULL
  AND lower(email) IN (SELECT email FROM public.owner_emails)
ON CONFLICT (id) DO UPDATE SET role = 'owner';

-- Backfill confirmed cashiers
INSERT INTO public.profiles (id, full_name, role)
SELECT id, 'Cashier', 'cashier'
FROM auth.users
WHERE email_confirmed_at IS NOT NULL
  AND lower(email) IN (SELECT email FROM public.cashier_emails)
  AND lower(email) NOT IN (SELECT email FROM public.owner_emails)
ON CONFLICT (id) DO UPDATE SET role = 'cashier';

-- =========================================================
-- 3. ROLE HELPER FUNCTIONS
-- =========================================================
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

-- =========================================================
-- 4. RLS POLICIES (MENU FOR STAFF READ, OWNER WRITE; SALES OWNER-ONLY)
-- =========================================================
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

-- =========================================================
-- 5. create_order: CASHIER ACCOUNTS ONLY
-- =========================================================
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

REVOKE ALL ON FUNCTION public.create_order(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT) TO authenticated;
