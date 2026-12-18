-- Villamer's Pizzeria POS: Menu Management & Live POS Realtime Sync
-- Run AFTER 20260101_init.sql, 20260102_backend.sql, and 20260103_roles.sql.
-- Safe to re-run: idempotent constraints, publication additions, and RPC replacements.
--
-- Adds:
--   - Supabase Realtime publication for products, product_variants, and product_modifiers
--     so cashier registers sync immediately when items are added, edited, or marked Sold Out.
--   - Non-negative price constraints on products and product_variants.
--   - Owner-only transactional RPCs: save_menu_item, set_menu_items_availability, delete_menu_item.

-- =========================================================
-- 1. REALTIME PUBLICATION FOR MENU TABLES
-- =========================================================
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

-- =========================================================
-- 2. PRICE INTEGRITY CONSTRAINTS
-- =========================================================
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_base_price_non_negative;
ALTER TABLE public.products
    ADD CONSTRAINT products_base_price_non_negative CHECK (base_price >= 0);

ALTER TABLE public.product_variants DROP CONSTRAINT IF EXISTS product_variants_price_non_negative;
ALTER TABLE public.product_variants
    ADD CONSTRAINT product_variants_price_non_negative CHECK (price >= 0);

-- =========================================================
-- 3. OWNER-ONLY MENU RPC FUNCTIONS
-- =========================================================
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

    -- Validate variants and collect preserved IDs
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

    -- Validate modifiers and collect preserved IDs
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

    -- Reconcile product_variants while preserving matching UUIDs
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

    -- Reconcile product_modifiers while preserving matching UUIDs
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
