-- =====================================================================
--  TIENDA VIRTUAL · FASE 1 · Base de datos en Supabase
--  Cómo usarlo: Supabase → SQL Editor → pegar todo → Run
--  Léelo antes de ejecutarlo: cada bloque explica qué hace y por qué.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. ADMINS: quién puede editar la tienda
-- ---------------------------------------------------------------------
-- Supabase tiene su propia tabla de usuarios (auth.users).
-- Aquí guardamos SOLO los usuarios que son administradores (tu mamá).
-- ¿Por qué no basta con "tener login"? Porque si alguien logra crearse
-- una cuenta, también tendría login. Ser admin es una lista aparte.
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.admins enable row level security;
-- Sin políticas: nadie puede leer ni tocar esta tabla desde la web.

-- Función que responde: "¿el usuario que está haciendo esta petición es admin?"
-- auth.uid() = id del usuario logueado (o null si es un visitante).
-- "security definer" = la función corre con permisos de su dueño,
-- por eso puede leer la tabla admins aunque esté bloqueada.
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  );
$$;


-- ---------------------------------------------------------------------
-- 2. AJUSTES: nombre, logo, colores y WhatsApp de la tienda
-- ---------------------------------------------------------------------
-- Una sola fila (id siempre = 1). El "check" impide que exista otra.
create table public.ajustes (
  id               smallint primary key default 1 check (id = 1),
  nombre_tienda    text not null default 'Mi Tienda',
  logo_url         text,
  -- Colores en formato hexadecimal: #RRGGBB
  color_primario   text not null default '#1f3a5f'
                   check (color_primario ~ '^#[0-9a-fA-F]{6}$'),
  color_secundario text not null default '#ffffff'
                   check (color_secundario ~ '^#[0-9a-fA-F]{6}$'),
  -- WhatsApp con código de país y sin el 0 inicial. Ej: 593991234567
  whatsapp         text check (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$'),
  actualizado_en   timestamptz not null default now()
);

insert into public.ajustes (id) values (1);


-- ---------------------------------------------------------------------
-- 3. PRODUCTOS
-- ---------------------------------------------------------------------
create table public.productos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  descripcion text,
  -- numeric(10,2) = dinero exacto con 2 decimales (nunca uses float para dinero)
  precio      numeric(10,2) not null check (precio >= 0),
  -- activo = false → el producto se oculta de la tienda sin borrarlo
  activo      boolean not null default true,
  creado_en   timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 4. FOTOS DE CADA PRODUCTO (máximo 3)
-- ---------------------------------------------------------------------
-- Tabla aparte porque un producto tiene VARIAS fotos (relación 1 a muchos).
-- "on delete cascade" = si se borra el producto, se borran sus fotos.
create table public.producto_fotos (
  id          uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos(id) on delete cascade,
  url         text not null,
  orden       smallint not null default 0   -- 0 = foto principal
);

create index on public.producto_fotos (producto_id);

-- Regla en la base de datos: no más de 3 fotos por producto.
-- Aunque el frontend también lo controle, la base de datos es la última defensa.
create or replace function public.limitar_fotos()
returns trigger
language plpgsql
as $$
begin
  if (select count(*) from public.producto_fotos
      where producto_id = new.producto_id) >= 3 then
    raise exception 'Máximo 3 fotos por producto';
  end if;
  return new;
end;
$$;

create trigger trg_limitar_fotos
  before insert on public.producto_fotos
  for each row execute function public.limitar_fotos();


-- ---------------------------------------------------------------------
-- 5. TALLAS Y STOCK DE CADA PRODUCTO
-- ---------------------------------------------------------------------
-- Una fila por cada talla de cada producto. Ej:
--   Brasier Encaje | S | 3
--   Brasier Encaje | M | 0   ← agotado en M
create table public.producto_tallas (
  id          uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos(id) on delete cascade,
  talla       text not null,
  stock       integer not null default 0 check (stock >= 0),
  unique (producto_id, talla)   -- no se puede repetir la misma talla en un producto
);

create index on public.producto_tallas (producto_id);


-- =====================================================================
-- 6. SEGURIDAD (RLS · Row Level Security)
-- =====================================================================
-- La parte MÁS importante. Al activar RLS, la tabla queda cerrada por
-- defecto: nadie lee ni escribe nada, salvo lo que una política permita.
-- Regla general de esta tienda:
--   · Cualquiera puede LEER (los clientes necesitan ver productos).
--   · Solo un admin puede CREAR, EDITAR o BORRAR.

alter table public.ajustes         enable row level security;
alter table public.productos       enable row level security;
alter table public.producto_fotos  enable row level security;
alter table public.producto_tallas enable row level security;

-- AJUSTES: todos leen, solo admin actualiza (no se crean ni borran filas)
create policy "ajustes: lectura publica" on public.ajustes
  for select using (true);
create policy "ajustes: admin actualiza" on public.ajustes
  for update using (public.es_admin()) with check (public.es_admin());

-- PRODUCTOS: el público solo ve los activos; el admin ve todos
create policy "productos: lectura" on public.productos
  for select using (activo or public.es_admin());
create policy "productos: admin inserta" on public.productos
  for insert with check (public.es_admin());
create policy "productos: admin actualiza" on public.productos
  for update using (public.es_admin()) with check (public.es_admin());
create policy "productos: admin elimina" on public.productos
  for delete using (public.es_admin());

-- FOTOS
create policy "fotos: lectura publica" on public.producto_fotos
  for select using (true);
create policy "fotos: admin inserta" on public.producto_fotos
  for insert with check (public.es_admin());
create policy "fotos: admin actualiza" on public.producto_fotos
  for update using (public.es_admin()) with check (public.es_admin());
create policy "fotos: admin elimina" on public.producto_fotos
  for delete using (public.es_admin());

-- TALLAS
create policy "tallas: lectura publica" on public.producto_tallas
  for select using (true);
create policy "tallas: admin inserta" on public.producto_tallas
  for insert with check (public.es_admin());
create policy "tallas: admin actualiza" on public.producto_tallas
  for update using (public.es_admin()) with check (public.es_admin());
create policy "tallas: admin elimina" on public.producto_tallas
  for delete using (public.es_admin());


-- =====================================================================
-- 7. ALMACENAMIENTO DE IMÁGENES (fotos de productos y logo)
-- =====================================================================
-- Bucket público: cualquiera puede VER las imágenes por su URL,
-- pero solo el admin puede subir, reemplazar o borrar.
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do nothing;

create policy "storage: admin sube" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and public.es_admin());
create policy "storage: admin actualiza" on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and public.es_admin());
create policy "storage: admin elimina" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and public.es_admin());


-- =====================================================================
-- 8. DESPUÉS DE EJECUTAR ESTO (pasos manuales en el panel de Supabase)
-- =====================================================================
-- a) Authentication → Users → "Add user": crea el usuario de tu mamá
--    (correo + contraseña; la contraseña la pone ella).
-- b) Authentication → ajustes de registro: DESACTIVA que usuarios nuevos
--    puedan registrarse solos ("Allow new users to sign up").
-- c) Ejecuta esto, cambiando el correo, para hacerla admin:
--
--    insert into public.admins (user_id)
--    select id from auth.users where email = 'correo-de-tu-mama@gmail.com';
