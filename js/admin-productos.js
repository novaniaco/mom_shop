// =====================================================================
// admin-productos.js · Panel: productos y tallas (paso 3c)
// =====================================================================
// Este archivo se carga DESPUÉS de admin.js y usa cosas de allí:
//   db, $, mostrarMensaje, traducirError, borrarArchivo, categorias,
//   cargarCategorias. (Los scripts normales comparten las variables
//   de primer nivel, por eso podemos usarlas sin importarlas.)
// =====================================================================


// ---------- ESTADO ----------
let productos = [];          // todos los productos (también los ocultos)
let productoEditando = null; // producto abierto en el editor (null = uno nuevo)
let tallasOriginales = [];   // tallas como estaban al abrir el editor: [{ id, talla }]

const formatoPrecio = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });


// =====================================================================
// 1. CARGAR Y DIBUJAR LA LISTA
// =====================================================================
async function cargarProductos() {
  // Como somos admin, RLS nos deja ver también los productos ocultos.
  const { data, error } = await db
    .from("productos")
    .select(`
      id, nombre, descripcion, precio, activo, categoria_id,
      producto_fotos ( url, orden ),
      producto_tallas ( id, talla, stock )
    `)
    .order("creado_en", { ascending: false });
  if (error) throw error;
  productos = data;
  dibujarProductos();
}

// Se llama desde admin.js cada vez que se recargan las categorías
function alCambiarCategorias() {
  dibujarOpcionesCategoria();
  dibujarProductos();
}

function nombreCategoria(id) {
  return categorias.find((c) => c.id === id)?.nombre ?? "Sin categoría";
}

function dibujarProductos() {
  const lista = $("lista-productos");
  lista.replaceChildren();

  if (productos.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "ayuda";
    vacio.textContent = "Todavía no hay productos. Toca \"+ Nuevo\" para crear el primero.";
    lista.append(vacio);
    return;
  }

  productos.forEach((p) => {
    const item = document.createElement("li");

    // Toda la fila es un botón: más fácil de tocar en el celular
    const fila = document.createElement("button");
    fila.type = "button";
    fila.className = "fila-producto";
    fila.addEventListener("click", () => abrirEditor(p));

    // Miniatura: la foto de orden más bajo
    const img = document.createElement("img");
    img.className = "miniatura";
    img.alt = "";
    img.loading = "lazy";
    const principal = [...p.producto_fotos].sort((a, b) => a.orden - b.orden)[0];
    if (principal) img.src = principal.url;

    const datos = document.createElement("div");
    datos.className = "datos";

    const nombre = document.createElement("div");
    nombre.className = "nombre";
    nombre.textContent = p.nombre;

    // reduce suma el stock de todas las tallas (empieza en 0)
    const stockTotal = p.producto_tallas.reduce((suma, t) => suma + t.stock, 0);
    const detalle = document.createElement("div");
    detalle.className = "detalle";
    detalle.textContent =
      formatoPrecio.format(Number(p.precio)) + " · " +
      nombreCategoria(p.categoria_id) + " · " +
      stockTotal + " en stock";

    datos.append(nombre, detalle);

    // Etiquetas de aviso: oculto y/o agotado
    if (!p.activo) datos.append(crearEtiqueta("Oculto", ""));
    if (stockTotal === 0) datos.append(" ", crearEtiqueta("Agotado", "alerta"));

    fila.append(img, datos);
    item.append(fila);
    lista.append(item);
  });
}

function crearEtiqueta(texto, clase) {
  const etiqueta = document.createElement("span");
  etiqueta.className = "etiqueta " + clase;
  etiqueta.textContent = texto;
  return etiqueta;
}


// =====================================================================
// 2. EDITOR: ABRIR Y CERRAR
// =====================================================================

// Llena la lista desplegable de categorías del editor
function dibujarOpcionesCategoria() {
  const select = $("prod-categoria");
  const elegida = select.value;   // recordamos la elegida para no perderla
  select.replaceChildren();

  const ninguna = document.createElement("option");
  ninguna.value = "";
  ninguna.textContent = "Sin categoría";
  select.append(ninguna);

  categorias.forEach((c) => {
    const opcion = document.createElement("option");
    opcion.value = c.id;
    opcion.textContent = c.nombre;
    select.append(opcion);
  });

  // Si la categoría elegida fue borrada, queda en "Sin categoría"
  select.value = categorias.some((c) => c.id === elegida) ? elegida : "";
}

// producto = el que se va a editar, o null para crear uno nuevo
function abrirEditor(producto) {
  productoEditando = producto;
  mostrarMensaje($("editor-mensaje"), "");
  mostrarMensaje($("prod-mensaje"), "");

  $("editor-titulo").textContent = producto ? "Editar producto" : "Nuevo producto";
  $("prod-nombre").value = producto?.nombre ?? "";
  $("prod-descripcion").value = producto?.descripcion ?? "";
  $("prod-precio").value = producto ? Number(producto.precio).toFixed(2) : "";
  dibujarOpcionesCategoria();
  $("prod-categoria").value = producto?.categoria_id ?? "";
  $("prod-activo").checked = producto ? producto.activo : true;
  $("prod-eliminar").hidden = !producto;   // solo se elimina lo que ya existe

  // Tallas: las del producto, o S-M-L vacías para uno nuevo (lo más común)
  $("prod-tallas").replaceChildren();
  tallasOriginales = producto ? producto.producto_tallas.map((t) => ({ id: t.id, talla: t.talla })) : [];
  const tallas = producto
    ? [...producto.producto_tallas].sort((a, b) => compararTallasAdmin(a.talla, b.talla))
    : [{ talla: "S", stock: 0 }, { talla: "M", stock: 0 }, { talla: "L", stock: 0 }];
  tallas.forEach((t) => agregarFilaTalla(t.talla, t.stock));

  // Mostramos el editor EN LUGAR de la lista (en celular no caben ambos)
  $("seccion-productos").hidden = true;
  $("form-producto").hidden = false;
  $("form-producto").scrollIntoView({ behavior: "smooth" });
}

function cerrarEditor() {
  productoEditando = null;
  $("form-producto").hidden = true;
  $("seccion-productos").hidden = false;
  $("seccion-productos").scrollIntoView({ behavior: "smooth" });
}

$("prod-nuevo").addEventListener("click", () => abrirEditor(null));
$("prod-cancelar").addEventListener("click", cerrarEditor);

// Mismo orden de tallas que la tienda: XS, S, M, L, XL… y números
const ORDEN_TALLAS_ADMIN = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
function compararTallasAdmin(a, b) {
  const ia = ORDEN_TALLAS_ADMIN.indexOf(a.toUpperCase());
  const ib = ORDEN_TALLAS_ADMIN.indexOf(b.toUpperCase());
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (!isNaN(a) && !isNaN(b)) return Number(a) - Number(b);
  return a.localeCompare(b);
}


// =====================================================================
// 3. TALLAS EN EL EDITOR
// =====================================================================
function agregarFilaTalla(talla = "", stock = 0) {
  const fila = document.createElement("div");
  fila.className = "fila-talla";

  const campoTalla = document.createElement("input");
  campoTalla.type = "text";
  campoTalla.maxLength = 10;
  campoTalla.value = talla;
  campoTalla.placeholder = "Talla";
  campoTalla.className = "talla";
  campoTalla.setAttribute("aria-label", "Talla");

  const campoStock = document.createElement("input");
  campoStock.type = "number";
  campoStock.inputMode = "numeric";
  campoStock.min = "0";
  campoStock.step = "1";
  campoStock.value = stock;
  campoStock.className = "stock";
  campoStock.setAttribute("aria-label", "Cantidad en stock");

  const quitar = crearBoton("✕", "Quitar talla", () => fila.remove(), "boton-icono peligro");

  fila.append(campoTalla, campoStock, quitar);
  $("prod-tallas").append(fila);
  return campoTalla;
}

$("prod-agregar-talla").addEventListener("click", () => {
  agregarFilaTalla().focus();   // el cursor va directo a la talla nueva
});

// Lee las filas de tallas del editor y las valida.
// Devuelve { tallas: [{ talla, stock }] } o { error: "mensaje" }.
function leerTallas() {
  const tallas = [];
  const vistas = new Set();   // para detectar tallas repetidas

  for (const fila of $("prod-tallas").querySelectorAll(".fila-talla")) {
    const talla = fila.querySelector(".talla").value.trim();
    const textoStock = fila.querySelector(".stock").value.trim();

    if (!talla) return { error: "Hay una talla sin nombre. Escríbelo o quita esa fila." };

    // Repetidas: "M" y "m" cuentan como la misma talla (sin importar mayúsculas).
    // Por eso comparamos y guardamos en el Set la versión en MAYÚSCULAS.
    const clave = talla.toUpperCase();
    if (vistas.has(clave)) return { error: "La talla " + talla + " está repetida." };
    vistas.add(clave);

    // Number.isInteger: el stock debe ser un número entero (nada de 2.5)
    const stock = Number(textoStock);
    if (textoStock === "" || !Number.isInteger(stock) || stock < 0) {
      return { error: "El stock de la talla " + talla + " debe ser un número entero de 0 o más." };
    }

    tallas.push({ talla, stock });
  }
  return { tallas };
}


// =====================================================================
// 4. GUARDAR
// =====================================================================
$("form-producto").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const mensaje = $("editor-mensaje");

  // ---- 1) Validar todo ANTES de tocar la base de datos ----
  const nombre = $("prod-nombre").value.trim();
  const textoPrecio = $("prod-precio").value;
  const precio = Number(textoPrecio);

  if (!nombre) return mostrarMensaje(mensaje, "Escribe el nombre del producto.", "error");
  if (textoPrecio === "" || !(precio >= 0)) {
    return mostrarMensaje(mensaje, "Escribe un precio válido (0 o más).", "error");
  }
  const { tallas, error: errorTallas } = leerTallas();
  if (errorTallas) return mostrarMensaje(mensaje, errorTallas, "error");

  const datos = {
    nombre,
    descripcion: $("prod-descripcion").value.trim() || null,
    precio: Math.round(precio * 100) / 100,   // máximo 2 decimales
    categoria_id: $("prod-categoria").value || null,
    activo: $("prod-activo").checked,
  };

  const boton = $("prod-guardar");
  boton.disabled = true;
  boton.textContent = "Guardando…";
  mostrarMensaje(mensaje, "");

  try {
    // ---- 2) Guardar el producto (crear o actualizar) ----
    let id;
    if (productoEditando) {
      const { data, error } = await db
        .from("productos").update(datos).eq("id", productoEditando.id).select().single();
      if (error) throw error;
      id = data.id;
    } else {
      const { data, error } = await db.from("productos").insert(datos).select().single();
      if (error) throw error;
      id = data.id;
      // Desde aquí ya existe: si las tallas fallan y vuelve a tocar
      // "Guardar", se ACTUALIZA este producto en vez de crear otro repetido.
      productoEditando = { id, producto_tallas: [] };
      $("prod-eliminar").hidden = false;
    }

    // ---- 3) Guardar tallas ----
    // upsert = "inserta, y si ya existe esa talla para este producto, actualiza".
    // Supabase sabe que "ya existe" gracias a unique(producto_id, talla).
    if (tallas.length > 0) {
      const filas = tallas.map((t) => ({ producto_id: id, talla: t.talla, stock: t.stock }));
      const { error } = await db
        .from("producto_tallas")
        .upsert(filas, { onConflict: "producto_id,talla" });
      if (error) throw error;
    }

    // ---- 4) Borrar las tallas que quitó del editor ----
    const quedan = new Set(tallas.map((t) => t.talla));
    const aBorrar = tallasOriginales.filter((t) => !quedan.has(t.talla)).map((t) => t.id);
    if (aBorrar.length > 0) {
      const { error } = await db.from("producto_tallas").delete().in("id", aBorrar);
      if (error) throw error;
    }

    // ---- 5) Recargar todo y volver a la lista ----
    // (las categorías también: su contador de productos pudo cambiar)
    await Promise.all([cargarProductos(), cargarCategorias()]);
    cerrarEditor();
    mostrarMensaje($("prod-mensaje"), "\"" + nombre + "\" guardado ✓", "ok");
  } catch (error) {
    console.error("Error al guardar producto:", error);
    mostrarMensaje(mensaje, traducirErrorProducto(error), "error");
  } finally {
    boton.disabled = false;
    boton.textContent = "Guardar producto";
  }
});


// =====================================================================
// 5. ELIMINAR
// =====================================================================
$("prod-eliminar").addEventListener("click", async () => {
  const producto = productoEditando;
  if (!producto) return;

  const nombre = $("prod-nombre").value.trim() || "este producto";
  const ok = confirm(
    "¿Eliminar \"" + nombre + "\"?\n\n" +
    "Se borrarán también sus fotos y tallas. Esto NO se puede deshacer.\n" +
    "Si solo quieres esconderlo, mejor desmarca \"Visible en la tienda\"."
  );
  if (!ok) return;

  const boton = $("prod-eliminar");
  boton.disabled = true;

  try {
    // Guardamos las URLs de las fotos ANTES de borrar: después ya no existirán
    const { data: fotos } = await db
      .from("producto_fotos").select("url").eq("producto_id", producto.id);

    // "on delete cascade" borra solo sus filas de fotos y tallas
    const { data, error } = await db.from("productos").delete().eq("id", producto.id).select();
    if (error) throw error;
    if (data.length === 0) throw { code: "PGRST116" };   // RLS lo bloqueó

    // Las IMÁGENES en storage no se borran con cascade: las borramos aquí
    // para que no sigan ocupando espacio de tu 1 GB.
    for (const foto of fotos ?? []) await borrarArchivo(foto.url);

    await Promise.all([cargarProductos(), cargarCategorias()]);
    cerrarEditor();
    mostrarMensaje($("prod-mensaje"), "\"" + nombre + "\" eliminado ✓", "ok");
  } catch (error) {
    console.error("Error al eliminar producto:", error);
    mostrarMensaje($("editor-mensaje"), traducirErrorProducto(error), "error");
  } finally {
    boton.disabled = false;
  }
});


function traducirErrorProducto(error) {
  // 23505 = unique roto: dos tallas iguales en el mismo producto
  if (error.code === "23505") return "Hay tallas repetidas en este producto.";
  // 23514 = una regla "check": precio negativo o stock negativo
  if (error.code === "23514") return "El precio y el stock no pueden ser negativos.";
  return traducirError(error);
}
