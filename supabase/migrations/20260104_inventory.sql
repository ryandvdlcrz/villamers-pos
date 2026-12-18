-- Villamer's Pizzeria POS: Inventory System (Phase 1)
-- Run AFTER 20260101_init.sql, 20260102_backend.sql, and 20260103_roles.sql.
-- Safe to re-run: creates tables/indexes if missing, replaces policies and RPCs.
--
-- Enforces at the database layer:
--   - Owner-only read access (public.is_owner()) on inventory_items and inventory_movements.
--   - All stock and item writes go through SECURITY DEFINER RPCs so current_stock
--     can never drift from the immutable movement ledger.

-- =========================================================
-- 1. TABLES
-- =========================================================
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

-- =========================================================
-- 2. INDEXES
-- =========================================================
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

-- =========================================================
-- 3. REALTIME PUBLICATION
-- =========================================================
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

-- =========================================================
-- 4. ROW LEVEL SECURITY & PRIVILEGES (OWNER-ONLY)
-- =========================================================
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

-- =========================================================
-- 5. FUNCTIONS (called from Admin UI via supabase.rpc)
-- =========================================================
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

-- =========================================================
-- 6. STARTER INVENTORY SEED (Villamer's Pizzeria)
-- =========================================================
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
