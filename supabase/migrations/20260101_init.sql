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