-- =====================================================================
--  DATOS DE PRUEBA · Fase 2 (tienda pública)
--  Cómo usarlo: Supabase → SQL Editor → pegar todo → Run
--
--  ANTES de ejecutarlo: cambia 593990000000 (abajo, en "ajustes")
--  por TU número de WhatsApp, con código de país y sin "+" ni espacios.
--  Así el mensaje de prueba te llega a ti.
--
--  Se puede ejecutar varias veces: usa IDs fijos y "on conflict do nothing",
--  así que no duplica productos.
--  Desde el SQL Editor RLS no aplica (entras como dueño de la base),
--  por eso este script puede insertar sin estar logueado como admin.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. AJUSTES: nombre y WhatsApp de prueba
-- ---------------------------------------------------------------------
update public.ajustes
set nombre_tienda  = 'Tienda de Prueba',
    whatsapp       = '593990000000',     -- ← CAMBIA ESTO por tu número
    actualizado_en = now()
where id = 1;


-- ---------------------------------------------------------------------
-- 2. PRODUCTOS
-- ---------------------------------------------------------------------
-- Tres casos para probar:
--   A) Todas las tallas con stock
--   B) Una talla agotada (M) → debe verse tachada y no dejar elegirla
--   C) Todo agotado        → la tarjeta debe decir "Agotado"
insert into public.productos (id, nombre, descripcion, precio, activo) values
  ('00000000-0000-0000-0000-00000000000a',
   'Brasier Encaje Clásico',
   'Brasier de encaje suave con varilla.
Copa con relleno ligero.',
   15.00, true),
  ('00000000-0000-0000-0000-00000000000b',
   'Panty Algodón Pack x3',
   'Pack de 3 pantys de algodón, colores surtidos.',
   9.50, true),
  ('00000000-0000-0000-0000-00000000000c',
   'Pijama Satín Corta',
   'Conjunto de short y blusa de satín.',
   22.90, true)
on conflict (id) do nothing;


-- ---------------------------------------------------------------------
-- 3. FOTOS (picsum.photos = fotos aleatorias de prueba, no ropa real)
-- ---------------------------------------------------------------------
-- No se guardan en tu bucket, así que no gastan tus 1 GB.
-- "seed/xxx" hace que siempre salga la misma foto para ese nombre.
insert into public.producto_fotos (id, producto_id, url, orden) values
  -- A: 3 fotos
  ('00000000-0000-0000-0001-00000000000a', '00000000-0000-0000-0000-00000000000a', 'https://picsum.photos/seed/brasier1/600/800', 0),
  ('00000000-0000-0000-0002-00000000000a', '00000000-0000-0000-0000-00000000000a', 'https://picsum.photos/seed/brasier2/600/800', 1),
  ('00000000-0000-0000-0003-00000000000a', '00000000-0000-0000-0000-00000000000a', 'https://picsum.photos/seed/brasier3/600/800', 2),
  -- B: 2 fotos
  ('00000000-0000-0000-0001-00000000000b', '00000000-0000-0000-0000-00000000000b', 'https://picsum.photos/seed/panty1/600/800', 0),
  ('00000000-0000-0000-0002-00000000000b', '00000000-0000-0000-0000-00000000000b', 'https://picsum.photos/seed/panty2/600/800', 1),
  -- C: 1 foto
  ('00000000-0000-0000-0001-00000000000c', '00000000-0000-0000-0000-00000000000c', 'https://picsum.photos/seed/pijama1/600/800', 0)
on conflict (id) do nothing;


-- ---------------------------------------------------------------------
-- 4. TALLAS Y STOCK
-- ---------------------------------------------------------------------
-- La regla unique(producto_id, talla) del schema evita repetir tallas.
insert into public.producto_tallas (producto_id, talla, stock) values
  -- A: todo con stock
  ('00000000-0000-0000-0000-00000000000a', 'S', 3),
  ('00000000-0000-0000-0000-00000000000a', 'M', 5),
  ('00000000-0000-0000-0000-00000000000a', 'L', 2),
  -- B: la M está agotada
  ('00000000-0000-0000-0000-00000000000b', 'S',  4),
  ('00000000-0000-0000-0000-00000000000b', 'M',  0),
  ('00000000-0000-0000-0000-00000000000b', 'L',  6),
  ('00000000-0000-0000-0000-00000000000b', 'XL', 1),
  -- C: todo agotado
  ('00000000-0000-0000-0000-00000000000c', 'S', 0),
  ('00000000-0000-0000-0000-00000000000c', 'M', 0)
on conflict (producto_id, talla) do nothing;


-- ---------------------------------------------------------------------
-- 5. PARA BORRAR LOS DATOS DE PRUEBA (cuando ya no los necesites)
-- ---------------------------------------------------------------------
-- Descomenta y ejecuta. Por "on delete cascade" se borran también
-- sus fotos y tallas.
--
-- delete from public.productos where id in (
--   '00000000-0000-0000-0000-00000000000a',
--   '00000000-0000-0000-0000-00000000000b',
--   '00000000-0000-0000-0000-00000000000c'
-- );
