// =====================================================================
// tienda.js · Lógica de la tienda pública
// =====================================================================
// Orden de lo que pasa al abrir la página:
//   1. Conectar con Supabase
//   2. Cargar ajustes (nombre, logo, colores, WhatsApp) y aplicarlos
//   3. Cargar categorías y productos activos (con fotos y tallas)
//   4. Dibujar los filtros (buscador, categorías, tallas) y el catálogo
//   5. Mirar la dirección (#producto/<id>) para saber qué vista mostrar
// =====================================================================


// ---------- 1. CONEXIÓN ----------
// "supabase" (en minúscula) es la librería que cargamos desde el CDN.
// createClient crea nuestra conexión usando los datos de config.js.
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);


// ---------- ESTADO: lo que la página "recuerda" mientras está abierta ----------
let ajustes = null;        // la fila de la tabla ajustes
let categorias = [];       // lista de categorías, en su orden
let productos = [];        // lista de productos con fotos y tallas
let filtroCategoria = null; // id de la categoría elegida (null = todas)
let filtroTalla = null;    // talla elegida en el filtro (null = todas)
let textoBusqueda = "";    // lo que la clienta escribió en el buscador
let tallaElegida = null;   // talla elegida en la vista de detalle


// ---------- ATAJOS a elementos del HTML ----------
// document.getElementById busca en index.html el elemento con ese id.
const $ = (id) => document.getElementById(id);


// ---------- UTILIDADES ----------

// Convierte 15 en "$15,00". Intl es una herramienta del navegador para
// mostrar números como dinero según el país (es-EC = español de Ecuador).
const formatoPrecio = new Intl.NumberFormat("es-EC", {
  style: "currency",
  currency: "USD",
});

function precioBonito(precio) {
  // Supabase devuelve numeric como texto o número; Number() lo asegura.
  return formatoPrecio.format(Number(precio));
}

// Ordena tallas de forma lógica: XS, S, M, L, XL… y números (32, 34…).
// Si sort usara orden alfabético, quedaría "L, M, S, XL", que confunde.
const ORDEN_TALLAS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

function compararTallas(a, b) {
  const ia = ORDEN_TALLAS.indexOf(a.toUpperCase());
  const ib = ORDEN_TALLAS.indexOf(b.toUpperCase());
  if (ia !== -1 && ib !== -1) return ia - ib;               // las dos son letras
  if (!isNaN(a) && !isNaN(b)) return Number(a) - Number(b); // las dos son números
  return a.localeCompare(b);                                 // cualquier otra cosa
}

// Devuelve las fotos ordenadas: la primera es la principal (orden 0).
// Si el producto no tiene fotos, devuelve una lista vacía.
function fotosOrdenadas(producto) {
  return [...producto.producto_fotos].sort((a, b) => a.orden - b.orden);
}

// Tallas con al menos 1 unidad, ya ordenadas.
function tallasConStock(producto) {
  return producto.producto_tallas
    .filter((t) => t.stock > 0)
    .map((t) => t.talla)
    .sort(compararTallas);
}

// Pasa un texto a minúsculas y le quita las tildes, para que buscar
// "boxer" encuentre "Bóxer". normalize("NFD") separa la "ó" en "o" + tilde,
// y el replace borra las tildes sueltas.
function normalizarTexto(texto) {
  return texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function mostrarMensaje(texto) {
  $("mensaje").textContent = texto;
  $("mensaje").hidden = !texto;   // si el texto está vacío, se oculta
}


// ---------- 2. AJUSTES DE LA TIENDA ----------
async function cargarAjustes() {
  // .single() = esperamos exactamente una fila (la de id = 1)
  const { data, error } = await db.from("ajustes").select("*").eq("id", 1).single();
  if (error) throw error;
  ajustes = data;

  // Nombre: en el encabezado y en la pestaña del navegador
  $("nombre-tienda").textContent = ajustes.nombre_tienda;
  document.title = ajustes.nombre_tienda;

  // Logo: solo si tu mamá subió uno
  if (ajustes.logo_url) {
    $("logo").src = ajustes.logo_url;
    $("logo").alt = "Logo de " + ajustes.nombre_tienda;
    $("logo").hidden = false;
  }

  // Colores: cambiamos las variables CSS de :root (ver estilos.css).
  // Todo lo que usa var(--color-primario) cambia de color al instante.
  const raiz = document.documentElement.style;
  raiz.setProperty("--color-primario", ajustes.color_primario);
  raiz.setProperty("--color-secundario", ajustes.color_secundario);
}


// ---------- 3a. CATEGORÍAS ----------
async function cargarCategorias() {
  const { data, error } = await db
    .from("categorias")
    .select("id, nombre")
    .order("orden");
  if (error) throw error;
  categorias = data;
}


// ---------- 3b. PRODUCTOS ----------
async function cargarProductos() {
  // Una sola consulta trae cada producto CON sus fotos y sus tallas.
  // Supabase entiende "producto_fotos(...)" porque esa tabla tiene
  // una llave foránea (producto_id) que apunta a productos.
  const { data, error } = await db
    .from("productos")
    .select(`
      id, nombre, descripcion, precio, categoria_id,
      producto_fotos ( url, orden ),
      producto_tallas ( talla, stock )
    `)
    .eq("activo", true)   // RLS ya oculta los inactivos al público; esto lo deja claro
    .order("creado_en", { ascending: false });   // los más nuevos primero

  if (error) throw error;
  productos = data;
}


// ---------- 4a. FILTROS ----------

// Dibuja una fila de botones de filtro. La usan categorías Y tallas,
// así la lógica de "botón activo" está escrita una sola vez.
//   contenedor: el <nav> donde van los botones
//   opciones:   lista de { valor, texto }
//   activo:     el valor elegido ahora (null = "Todas")
//   alElegir:   qué hacer cuando tocan un botón
function dibujarBotones(contenedor, opciones, activo, alElegir) {
  contenedor.replaceChildren();   // borra los botones anteriores

  // Si no hay opciones, ocultamos el filtro y su título (el <h2> de arriba).
  const vacio = opciones.length === 0;
  contenedor.hidden = vacio;
  contenedor.previousElementSibling.hidden = vacio;
  if (vacio) return;

  // Botón "Todas" (valor null) + un botón por opción
  [{ valor: null, texto: "Todas" }, ...opciones].forEach((opcion) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = opcion.texto;
    boton.classList.toggle("activo", opcion.valor === activo);
    boton.addEventListener("click", () => alElegir(opcion.valor));
    contenedor.append(boton);
  });
}

// Productos de la categoría elegida (o todos si no hay categoría elegida).
function productosDeCategoria() {
  if (!filtroCategoria) return productos;
  return productos.filter((p) => p.categoria_id === filtroCategoria);
}

function dibujarFiltros() {
  // --- Categorías: solo las que tienen al menos un producto ---
  const conProductos = categorias.filter((c) =>
    productos.some((p) => p.categoria_id === c.id)
  );
  dibujarBotones(
    $("filtro-categorias"),
    conProductos.map((c) => ({ valor: c.id, texto: c.nombre })),
    filtroCategoria,
    (valor) => {
      filtroCategoria = valor;
      actualizarCatalogo();
    }
  );

  // --- Tallas: solo las que tienen stock DENTRO de la categoría elegida ---
  // Set = una lista que no admite repetidos.
  const todas = new Set();
  productosDeCategoria().forEach((p) => tallasConStock(p).forEach((t) => todas.add(t)));
  const tallas = [...todas].sort(compararTallas);

  // Si la talla elegida ya no existe en esta categoría, se quita el filtro.
  if (filtroTalla && !tallas.includes(filtroTalla)) filtroTalla = null;

  dibujarBotones(
    $("filtro-tallas"),
    tallas.map((t) => ({ valor: t, texto: t })),
    filtroTalla,
    (valor) => {
      filtroTalla = valor;
      actualizarCatalogo();
    }
  );
}

// Redibuja filtros (para marcar el botón activo) y productos.
function actualizarCatalogo() {
  dibujarFiltros();
  dibujarCatalogo();
}


// ---------- 4b. CATÁLOGO ----------

// Aplica los 3 filtros a la vez: categoría + talla + texto buscado.
function productosVisibles() {
  const busqueda = normalizarTexto(textoBusqueda.trim());

  return productosDeCategoria().filter((p) => {
    if (filtroTalla && !tallasConStock(p).includes(filtroTalla)) return false;
    if (busqueda && !normalizarTexto(p.nombre).includes(busqueda)) return false;
    return true;
  });
}

function dibujarCatalogo() {
  const lista = $("lista-productos");
  lista.replaceChildren();

  if (productos.length === 0) {
    mostrarMensaje("Todavía no hay productos en la tienda.");
    return;
  }

  const visibles = productosVisibles();
  if (visibles.length === 0) {
    mostrarMensaje("No encontramos productos con estos filtros.");
    return;
  }
  mostrarMensaje("");

  visibles.forEach((p) => lista.append(crearTarjeta(p)));
}

// Crea la tarjeta de UN producto.
// Usamos textContent (nunca innerHTML) para los datos que vienen de la base:
// así, si un nombre trae código, se muestra como texto y no se ejecuta.
function crearTarjeta(producto) {
  const tarjeta = document.createElement("a");
  tarjeta.className = "tarjeta";
  tarjeta.href = "#producto/" + producto.id;   // al tocarla, va al detalle

  const fotos = fotosOrdenadas(producto);
  const img = document.createElement("img");
  img.alt = producto.nombre;
  img.loading = "lazy";   // la foto se descarga solo cuando está por verse
  if (fotos.length > 0) img.src = fotos[0].url;

  const info = document.createElement("div");
  info.className = "tarjeta-info";

  const nombre = document.createElement("h2");
  nombre.textContent = producto.nombre;

  const precio = document.createElement("p");
  precio.className = "precio";
  precio.textContent = precioBonito(producto.precio);

  const tallas = document.createElement("p");
  tallas.className = "tallas-mini";
  // Reutilizamos tallasConStock: así esta regla está escrita en un solo lugar
  const disponibles = tallasConStock(producto);
  if (disponibles.length > 0) {
    tallas.textContent = "Tallas: " + disponibles.join(" · ");
  } else {
    tallas.textContent = "Agotado";
    tallas.classList.add("agotado-etiqueta");
  }

  info.append(nombre, precio, tallas);
  tarjeta.append(img, info);
  return tarjeta;
}


// ---------- 4c. DETALLE DE UN PRODUCTO ----------
function dibujarDetalle(producto) {
  tallaElegida = null;   // cada vez que se abre un producto, sin talla elegida

  $("detalle-nombre").textContent = producto.nombre;
  $("detalle-precio").textContent = precioBonito(producto.precio);
  $("detalle-descripcion").textContent = producto.descripcion ?? "";

  // Fotos (hasta 3): se deslizan de lado en el celular
  const fotos = $("detalle-fotos");
  fotos.replaceChildren();
  fotosOrdenadas(producto).forEach((f, i) => {
    const img = document.createElement("img");
    img.src = f.url;
    img.alt = producto.nombre + " · foto " + (i + 1);
    fotos.append(img);
  });

  // Botones de talla: TODAS las tallas, pero las agotadas desactivadas
  const contenedor = $("detalle-tallas");
  contenedor.replaceChildren();
  const tallas = [...producto.producto_tallas].sort((a, b) =>
    compararTallas(a.talla, b.talla)
  );

  tallas.forEach((t) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = t.talla;

    if (t.stock <= 0) {
      // disabled = el navegador no deja tocarlo (y el CSS lo tacha)
      boton.disabled = true;
      boton.title = "Agotado";
    } else {
      boton.addEventListener("click", () => {
        tallaElegida = t.talla;
        // Quitamos la marca de todos y se la ponemos solo a este
        contenedor.querySelectorAll("button").forEach((b) => b.classList.remove("elegida"));
        boton.classList.add("elegida");
        actualizarBotonWhatsapp(producto);
      });
    }
    contenedor.append(boton);
  });

  actualizarBotonWhatsapp(producto);
}


// ---------- 5. BOTÓN DE WHATSAPP ----------
function actualizarBotonWhatsapp(producto) {
  const boton = $("boton-whatsapp");

  // Caso 1: la tienda no tiene número configurado
  if (!ajustes.whatsapp) {
    apagarBoton(boton, "La tienda aún no tiene WhatsApp configurado");
    return;
  }

  // Caso 2: el producto está totalmente agotado
  if (tallasConStock(producto).length === 0) {
    apagarBoton(boton, "Producto agotado");
    return;
  }

  // Caso 3: todavía no eligió talla
  if (!tallaElegida) {
    apagarBoton(boton, "Elige una talla para pedir");
    return;
  }

  // Caso 4: todo listo → armamos el mensaje
  const mensaje =
    "Hola, quiero pedir:\n" +
    "• Producto: " + producto.nombre + "\n" +
    "• Talla: " + tallaElegida + "\n" +
    "• Precio: " + precioBonito(producto.precio);

  // encodeURIComponent convierte espacios, tildes y saltos de línea
  // en un formato seguro para ir dentro de una dirección web.
  boton.href = "https://wa.me/" + ajustes.whatsapp + "?text=" + encodeURIComponent(mensaje);
  boton.textContent = "Pedir talla " + tallaElegida + " por WhatsApp";
  boton.classList.remove("desactivado");
  boton.removeAttribute("aria-disabled");
}

function apagarBoton(boton, texto) {
  boton.removeAttribute("href");   // sin href, el enlace no lleva a ningún lado
  boton.textContent = texto;
  boton.classList.add("desactivado");
  boton.setAttribute("aria-disabled", "true");
}


// ---------- 6. NAVEGACIÓN ENTRE VISTAS ----------
// Usamos la parte "#..." de la dirección:
//   (vacío)         → catálogo
//   #producto/<id>  → detalle de ese producto
// Ventaja: el botón "atrás" del celular regresa al catálogo.
function mostrarVistaSegunDireccion() {
  const coincide = location.hash.match(/^#producto\/(.+)$/);
  const producto = coincide && productos.find((p) => p.id === coincide[1]);

  if (producto) {
    dibujarDetalle(producto);
    $("vista-catalogo").hidden = true;
    $("vista-detalle").hidden = false;
  } else {
    // Dirección vacía, o un producto que ya no existe/no está activo
    $("vista-detalle").hidden = true;
    $("vista-catalogo").hidden = false;
  }
  window.scrollTo(0, 0);   // empezar arriba al cambiar de vista
}

// Cada vez que cambia el "#..." (tocar tarjeta, "Volver", botón atrás)
window.addEventListener("hashchange", mostrarVistaSegunDireccion);

// Buscador: el evento "input" salta con cada letra que se escribe o borra.
// Solo redibujamos los productos (los filtros no cambian al escribir).
$("buscador").addEventListener("input", (evento) => {
  textoBusqueda = evento.target.value;
  dibujarCatalogo();
});


// ---------- ARRANQUE ----------
async function iniciar() {
  try {
    // Ajustes, categorías y productos no dependen entre sí: los pedimos a la vez.
    await Promise.all([cargarAjustes(), cargarCategorias(), cargarProductos()]);
    actualizarCatalogo();
    mostrarVistaSegunDireccion();
  } catch (error) {
    // El detalle técnico va a la consola (F12); a la clienta, un mensaje simple.
    console.error("Error al cargar la tienda:", error);
    $("nombre-tienda").textContent = "Tienda";
    mostrarMensaje("No se pudo cargar la tienda. Revisa tu conexión e inténtalo de nuevo.");
  }
}

iniciar();
