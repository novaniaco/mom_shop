# Tienda virtual de mi mamá (mom_shop)

## Qué es este proyecto
Tienda virtual de reventa de ropa interior. Los clientes ven los productos y piden por WhatsApp.
Mi mamá administra todo desde su celular: productos, fotos, tallas, stock, nombre, logo y colores de la tienda.
También es un proyecto de portafolio para mí (Alejandro), bajo mi emprendimiento DUXIVA.

## Tecnologías
- Frontend: HTML, CSS y JavaScript puro (sin frameworks, sin build). Quiero poder leer y entender cada línea.
- Backend: Supabase (Postgres + Auth + Storage), usando la librería supabase-js desde CDN.
- Publicación: Netlify o GitHub Pages.
- La base de datos ya está creada: ver `schema.sql` (tablas: admins, ajustes, productos, producto_fotos, producto_tallas; RLS activado; bucket público `fotos`).

## Estructura esperada
Todo lo que se publica vive en `public/` (Netlify publica solo esa carpeta, ver `netlify.toml`).
Los `.sql`, `CLAUDE.md` y `.claude/` quedan fuera de `public/` y no se publican.
- `public/index.html`: tienda pública (catálogo, filtro por talla, detalle de producto, botón de pedido por WhatsApp).
- `public/admin.html`: panel con login (agregar/editar/eliminar productos, 2–3 fotos por producto, stock por talla, ajustes de marca).
- `public/js/config.js`: URL del proyecto y anon/publishable key de Supabase.
- `public/css/`: estilos. Los colores salen de la tabla `ajustes` y se aplican con variables CSS.

## Reglas técnicas
- Diseño mobile-first y responsive: debe verse bien en celular, tablet y computadora.
- NUNCA usar la service_role key en el frontend. Solo la anon/publishable key.
- Toda la seguridad vive en RLS. El frontend no es una barrera de seguridad.
- Comprimir y redimensionar las imágenes en el navegador antes de subirlas (el plan gratis tiene 1 GB de almacenamiento).
- Máximo 3 fotos por producto. Stock por talla nunca negativo.
- El mensaje de WhatsApp se arma con el producto, la talla y el precio elegidos (wa.me + texto codificado).
- Todo el texto de la interfaz en español.

## Cómo quiero trabajar (modo aprendizaje)
- No soy experto escribiendo código a mano, pero quiero ENTENDERLO: explícame qué hace cada archivo y cada parte importante, en español y con palabras simples.
- Avanza en pasos pequeños. Después de cada paso, explícame qué hiciste y dónde podría fallar.
- Yo reviso el código como jefe técnico. Si se me pasa un error, avísame claramente ("aquí hay un error que no viste"), enséñame cómo encontrarlo y cómo arreglarlo.
- De vez en cuando, cuando no sea código de seguridad, deja un error pequeño a propósito y retame a encontrarlo. Avísame que hay un reto, no dónde está.
- Antes de cambios grandes, muéstrame el plan y espera mi visto bueno.
