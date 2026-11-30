-- =====================================================================
--  FASE 2.5 · Categorías de productos
--  Cómo usarlo: Supabase → SQL Editor → pegar todo → Run
--  Se puede ejecutar varias veces sin romper nada ("if not exists",
--  "drop policy if exists" y "on conflict do nothing").
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABLA CATEGORIAS
-- ---------------------------------------------------------------------
-- Una fila por categoría. Ej: "Ropa interior femenina".
-- "orden" decide en qué posición aparece en la tienda (0 = primera).
create table if not exists public.categorias (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null unique,      -- no se puede repetir el nombre
  orden     smallint not null default 0,
  creado_en timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 2. CADA PRODUCTO PERTENECE A UNA CATEGORÍA (o a ninguna)
-- ---------------------------------------------------------------------
-- "on delete set null" = si tu mamá borra una categoría, sus productos
-- NO se borran: solo quedan sin categoría (y siguen visibles en "Todas").
alter table public.productos
  add column if not exists categoria_id uuid
  references public.categorias(id) on delete set null;

create index if not exists productos_categoria_id_idx
  on public.productos (categoria_id);


-- ---------------------------------------------------------------------
-- 3. SEGURIDAD (RLS): igual que las otras tablas
-- ---------------------------------------------------------------------
-- Todos leen (la tienda necesita mostrar el menú); solo el admin edita.
alter table public.categorias enable row level security;

drop policy if exists "categorias: lectura publica"  on public.categorias;
drop policy if exists "categorias: admin inserta"    on public.categorias;
drop policy if exists "categorias: admin actualiza"  on public.categorias;
drop policy if exists "categorias: admin elimina"    on public.categorias;

create policy "categorias: lectura publica" on public.categorias
  for select using (true);
create policy "categorias: admin inserta" on public.categorias
  for insert with check (public.es_admin());
create policy "categorias: admin actualiza" on public.categorias
  for update using (public.es_admin()) with check (public.es_admin());
create policy "categorias: admin elimina" on public.categorias
  for delete using (public.es_admin());


-- ---------------------------------------------------------------------
-- 4. CATEGORÍAS INICIALES
-- ---------------------------------------------------------------------
-- IDs fijos para poder usarlos abajo. Después tu mamá podrá crear
-- más desde el panel de administración (fase 3).
insert into public.categorias (id, nombre, orden) values
  ('00000000-0000-0000-00ca-000000000001', 'Ropa interior femenina',  0),
  ('00000000-0000-0000-00ca-000000000002', 'Ropa interior masculina', 1)
on conflict (id) do nothing;


-- =====================================================================
-- 5. SOLO PARA PRUEBAS: asignar categorías a los productos de ejemplo
--    y agregar un producto masculino. Bórralo cuando ya no lo necesites.
-- =====================================================================
update public.productos
set categoria_id = '00000000-0000-0000-00ca-000000000001'   -- femenina
where id in (
  '00000000-0000-0000-0000-00000000000a',
  '00000000-0000-0000-0000-00000000000b',
  '00000000-0000-0000-0000-00000000000c'
);

insert into public.productos (id, nombre, descripcion, precio, activo, categoria_id) values
  ('00000000-0000-0000-0000-00000000000d',
   'Bóxer Algodón Pack x2',
   'Pack de 2 bóxers de algodón elástico.',
   12.00, true,
   '00000000-0000-0000-00ca-000000000002')                    -- masculina
on conflict (id) do nothing;

insert into public.producto_fotos (id, producto_id, url, orden) values
  ('00000000-0000-0000-0001-00000000000d', '00000000-0000-0000-0000-00000000000d', 'https://picsum.photos/seed/boxer1/600/800', 0),
  ('00000000-0000-0000-0002-00000000000d', '00000000-0000-0000-0000-00000000000d', 'https://picsum.photos/seed/boxer2/600/800', 1)
on conflict (id) do nothing;

insert into public.producto_tallas (producto_id, talla, stock) values
  ('00000000-0000-0000-0000-00000000000d', 'M',  3),
  ('00000000-0000-0000-0000-00000000000d', 'L',  0),
  ('00000000-0000-0000-0000-00000000000d', 'XL', 2)
on conflict (producto_id, talla) do nothing;
