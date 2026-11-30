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