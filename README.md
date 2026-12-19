# suave · tienda virtual de ropa interior

Tienda virtual real para el negocio de mi mamá. Los clientes ven el catálogo, eligen producto y talla, y **piden por WhatsApp** con el mensaje ya armado (producto, talla y precio). Mi mamá administra todo desde su celular.

Hecha con HTML, CSS y JavaScript puro (sin frameworks ni build) + Supabase + Netlify.

## Qué hace

**Tienda pública (`public/index.html`)**
- Catálogo con categorías y filtro por talla
- Detalle de producto con fotos y stock por talla
- Botón de pedido por WhatsApp (`wa.me` con texto codificado)
- Diseño mobile-first, colores y logo configurables desde el panel

**Panel de administración (`public/admin.html`)**
- Login con Supabase Auth (solo usuarios en la lista de administradores)
- Crear, editar y eliminar productos; fotos (máx. 3) comprimidas en el navegador antes de subirlas
- Stock por talla, nunca negativo
- Ajustes de marca: nombre, logo y colores

## Tecnologías
HTML5 · CSS3 (variables CSS) · JavaScript · Supabase (Postgres, Auth, Storage, RLS) · Netlify

## Estructura
| Ruta | Contenido |
|---|---|
| `public/` | Todo lo que se publica (tienda, panel, CSS y JS) |
| `public/js/config.js` | URL y clave *publishable* de Supabase (pública por diseño) |
| `public/js/imagenes.js` | Comprime y redimensiona fotos antes de subirlas |
| `schema.sql`, `fase2_5_categorias.sql`, `fase3_admin.sql` | Base de datos por fases: tablas, políticas RLS y permisos |
| `datos_prueba.sql` | Productos de ejemplo |
| `marca/` | Logo y piezas de la marca *suave* |
| `netlify.toml` | Publica solo la carpeta `public/` |

## Seguridad
- La seguridad vive en **RLS** (políticas de la base de datos), no en el frontend.
- Solo se usa la clave *publishable*; la `service_role` nunca va en el código.
- Los `.sql` y la configuración quedan fuera de `public/`, así que no se publican.

## Cómo probarla
1. Crea un proyecto en [supabase.com](https://supabase.com) y ejecuta en el SQL Editor: `schema.sql`, `fase2_5_categorias.sql` y `fase3_admin.sql` (opcional: `datos_prueba.sql`).
2. Crea el usuario administrador y agrégalo a la tabla `admins`.
3. Pon tu URL y clave *publishable* en `public/js/config.js`.
4. Sirve la carpeta `public/` (por ejemplo `python -m http.server` dentro de `public/`) o súbela a Netlify.

## Autor
Alejandro Corregidor · estudiante de Desarrollo de Software
