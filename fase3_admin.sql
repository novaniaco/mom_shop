-- =====================================================================
--  FASE 3 · Ajustes de seguridad para el panel de administración
--  Cómo usarlo: Supabase → SQL Editor → pegar todo → Run
--  Se puede ejecutar varias veces ("drop policy if exists").
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. STORAGE: el admin necesita poder "ver" los archivos para BORRARLOS
-- ---------------------------------------------------------------------
-- Detalle poco obvio de Supabase: para borrar un archivo (remove) o
-- reemplazarlo, la política de "delete" NO basta; también hace falta
-- una de "select". Sin ella, borrar "funciona" sin error pero no borra
-- nada, y el logo viejo se quedaría ocupando espacio para siempre.
--
-- Esto NO cambia lo que ve el público: las imágenes se siguen viendo por
-- su URL pública porque el bucket es público. Solo permite al admin
-- LISTAR y gestionar los archivos.
drop policy if exists "storage: admin lee" on storage.objects;

create policy "storage: admin lee" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and public.es_admin());


-- ---------------------------------------------------------------------
-- 2. FOTOS y TALLAS: el público solo ve las de productos ACTIVOS
-- ---------------------------------------------------------------------
-- Antes: "using (true)" → cualquiera podía leer fotos y stock de
-- productos ocultos. Ahora: solo si el producto está activo (o si eres admin).
--
-- "exists (select 1 from productos ...)" = "existe un producto activo
-- con ese id". Esa consulta interna también pasa por el RLS de productos.
drop policy if exists "fotos: lectura publica" on public.producto_fotos;
drop policy if exists "fotos: lectura"         on public.producto_fotos;

create policy "fotos: lectura" on public.producto_fotos
  for select using (
    public.es_admin()
    or exists (
      select 1 from public.productos p
      where p.id = producto_id and p.activo
    )
  );

drop policy if exists "tallas: lectura publica" on public.producto_tallas;
drop policy if exists "tallas: lectura"         on public.producto_tallas;

create policy "tallas: lectura" on public.producto_tallas
  for select using (
    public.es_admin()
    or exists (
      select 1 from public.productos p
      where p.id = producto_id and p.activo
    )
  );
