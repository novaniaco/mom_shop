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
// Todo se vende por caja: el precio de cada producto es el de la caja completa.
const PRESENTACION = "Caja de 3 unidades";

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

  // Pie de página: el nombre otra vez, en grande
  $("pie-nombre").textContent = ajustes.nombre_tienda;

  // Enlaces de WhatsApp del encabezado y del pie (solo si hay número)
  if (ajustes.whatsapp) {
    const saludo = "Hola, quiero información de sus productos.";
    const enlace = "https://wa.me/" + ajustes.whatsapp + "?text=" + encodeURIComponent(saludo);
    ["whatsapp-encabezado", "whatsapp-pie"].forEach((id) => {
      $(id).href = enlace;
      $(id).hidden = false;
    });
  }
}

// Nombre de la categoría de un producto (o "" si no tiene)
function nombreCategoria(producto) {
  const categoria = categorias.find((c) => c.id === producto.categoria_id);
  return categoria ? categoria.nombre : "";
}

// Versión corta para botones y etiquetas: "Ropa interior femenina" → "Femenina".
// Si tu mamá crea una categoría con otro nombre, se muestra tal cual.
function nombreCorto(nombre) {
  const corto = nombre.replace(/^ropa interior\s+/i, "");
  return corto.charAt(0).toUpperCase() + corto.slice(1);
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
    conProductos.map((c) => ({ valor: c.id, texto: nombreCorto(c.nombre) })),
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


// ---------- 4a. MODELOS Y COLORES ----------
// Regla simple que tu mamá puede manejar desde el panel:
//   "Bóxer Moll – Rojo"  →  modelo "Bóxer Moll", color "Rojo"
// Todo lo que va ANTES del guion es el modelo; lo que va DESPUÉS, el color.
// Si el nombre no tiene guion, el producto es un modelo de un solo color.
function partesNombre(producto) {
  const partes = producto.nombre.split(/\s+[–—-]\s+/);   // guion largo o corto con espacios
  if (partes.length < 2) return { modelo: producto.nombre.trim(), color: "" };
  const color = partes.pop().trim();
  return { modelo: partes.join(" – ").trim(), color };
}

// Clave para agrupar: mismo modelo Y misma categoría
function claveModelo(producto) {
  return normalizarTexto(partesNombre(producto).modelo) + "|" + (producto.categoria_id ?? "");
}

// Todos los colores (productos) del mismo modelo, en el orden de la lista
function coloresDelModelo(producto) {
  const clave = claveModelo(producto);
  return productos.filter((p) => claveModelo(p) === clave);
}

// Color del círculo a partir del nombre del color. Se busca la palabra
// más larga que coincida ("verde menta" gana sobre "verde").
const COLORES = {
  "azul marino": "#1f2a4a", "verde menta": "#6fe0c8", "verde agua": "#3fd0c0",
  "celeste aqua": "#a8d8d8", "amarillo pastel": "#f6eba0",
  lila: "#c8a2c8", piel: "#e3c9a8", amarillo: "#f2dc6b", rojo: "#d40037",
  celeste: "#7fb2e0", turquesa: "#0e6e7a", gris: "#5b5b60", negro: "#1e1e20",
  durazno: "#f3c9a5", blanco: "#ffffff", vino: "#73213f", coral: "#ed757a",
  fucsia: "#d0157a", marfil: "#f3efe0", rosa: "#f4a6c0", morado: "#7b3fa0",
  azul: "#2f5fb3", verde: "#3cb371", crema: "#f5ecd7", beige: "#e3d3b5",
};
function hexDeColor(nombreColor) {
  const texto = normalizarTexto(nombreColor);
  let mejor = null;
  Object.keys(COLORES).forEach((clave) => {
    if (texto.includes(normalizarTexto(clave)) && (!mejor || clave.length > mejor.length)) mejor = clave;
  });
  return mejor ? COLORES[mejor] : "#d9cfd2";   // gris rosado si no lo reconoce
}

// Un círculo de color. Si recibe "alElegir", es un botón; si no, solo un punto.
function crearCirculo(producto, alElegir) {
  const { color } = partesNombre(producto);
  const circulo = document.createElement(alElegir ? "button" : "span");
  circulo.className = "circulo-color";
  circulo.style.setProperty("--circulo", hexDeColor(color));
  circulo.title = color;
  if (alElegir) {
    circulo.type = "button";
    circulo.setAttribute("aria-label", "Color " + color);
    circulo.addEventListener("click", alElegir);
  } else {
    circulo.setAttribute("aria-hidden", "true");
  }
  return circulo;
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
  $("contador").textContent =
    visibles.length + (visibles.length === 1 ? " producto" : " productos");
  if (visibles.length === 0) {
    mostrarMensaje("No encontramos productos con estos filtros.");
    return;
  }
  mostrarMensaje("");

  // Una tarjeta por MODELO: si varios colores pasan los filtros,
  // se muestra el primero y debajo los círculos de todos sus colores.
  const vistos = new Set();
  let modelos = 0;
  visibles.forEach((p) => {
    const clave = claveModelo(p);
    if (vistos.has(clave)) return;
    vistos.add(clave);
    modelos++;
    lista.append(crearTarjeta(p));
  });
  $("contador").textContent = modelos + (modelos === 1 ? " modelo" : " modelos");
}

// Crea la tarjeta de UN producto.
// Usamos textContent (nunca innerHTML) para los datos que vienen de la base:
// así, si un nombre trae código, se muestra como texto y no se ejecuta.
function crearTarjeta(producto) {
  const tarjeta = document.createElement("a");
  tarjeta.className = "tarjeta";
  tarjeta.href = "#producto/" + producto.id;   // al tocarla, va al detalle

  // Caja de la foto: foto principal + (si existe) la segunda foto,
  // que el CSS muestra al pasar el mouse en computadora.
  const caja = document.createElement("div");
  caja.className = "tarjeta-foto";

  const fotos = fotosOrdenadas(producto);
  fotos.slice(0, 2).forEach((f, i) => {
    const img = document.createElement("img");
    img.src = f.url;
    img.alt = i === 0 ? producto.nombre : "";   // la 2ª es decorativa
    img.loading = "lazy";   // la foto se descarga solo cuando está por verse
    if (i === 1) img.className = "foto-hover";
    caja.append(img);
  });

  const info = document.createElement("div");
  info.className = "tarjeta-info";

  // Si el modelo tiene varios colores, el título es solo el modelo
  const colores = coloresDelModelo(producto);
  const nombre = document.createElement("h2");
  nombre.textContent = colores.length > 1 ? partesNombre(producto).modelo : producto.nombre;

  const precio = document.createElement("p");
  precio.className = "precio";
  precio.textContent = precioBonito(producto.precio);
  const textoCaja = document.createElement("span");
  textoCaja.className = "precio-caja";
  textoCaja.textContent = " · caja x3";
  precio.append(textoCaja);

  const tallas = document.createElement("p");
  tallas.className = "tallas-mini";
  // Reutilizamos tallasConStock: así esta regla está escrita en un solo lugar
  // Si el modelo tiene varios colores, mostramos las tallas de TODOS sus colores
  // (por ejemplo, un color en talla 40 y otro en 42).
  const disponibles = [...new Set(coloresDelModelo(producto).flatMap(tallasConStock))].sort(compararTallas);

  // Etiqueta sobre la foto: "Agotado" o el nombre de la categoría
  const etiqueta = document.createElement("span");
  etiqueta.className = "etiqueta";
  if (disponibles.length > 0) {
    tallas.textContent = "Tallas: " + disponibles.join(" · ");
    etiqueta.textContent = nombreCorto(nombreCategoria(producto));
  } else {
    tallas.textContent = "Agotado";
    tallas.classList.add("agotado-etiqueta");
    etiqueta.textContent = "Agotado";
    etiqueta.classList.add("agotado");
  }
  if (etiqueta.textContent) caja.append(etiqueta);

  info.append(nombre, precio, tallas);

  // Puntos de color (solo informativos en la tarjeta)
  if (colores.length > 1) {
    const puntos = document.createElement("div");
    puntos.className = "colores-mini";
    colores.forEach((c) => puntos.append(crearCirculo(c)));
    const cuantos = document.createElement("span");
    cuantos.textContent = colores.length + " colores";
    puntos.append(cuantos);
    info.append(puntos);
  }

  tarjeta.append(caja, info);
  return tarjeta;
}


// ---------- 4c. DETALLE DE UN PRODUCTO ----------
function dibujarDetalle(producto) {
  tallaElegida = null;   // cada vez que se abre un producto, sin talla elegida

  $("detalle-categoria").textContent = nombreCategoria(producto);
  $("detalle-nombre").textContent = producto.nombre;
  $("detalle-precio").textContent = precioBonito(producto.precio);
  $("detalle-presentacion").textContent = PRESENTACION + " · precio por caja";
  $("detalle-descripcion").textContent = producto.descripcion ?? "";

  // Colores del mismo modelo: al tocar uno, vamos a ese producto.
  // Cada color es su propio producto, con sus fotos, tallas y stock.
  const colores = coloresDelModelo(producto);
  $("detalle-colores").hidden = colores.length < 2;
  $("detalle-color-nombre").textContent = partesNombre(producto).color;
  const listaColores = $("detalle-colores-lista");
  listaColores.replaceChildren();
  colores.forEach((c) => {
    const circulo = crearCirculo(c, () => { location.hash = "#producto/" + c.id; });
    if (c.id === producto.id) circulo.classList.add("activo");
    if (tallasConStock(c).length === 0) circulo.classList.add("agotado");
    listaColores.append(circulo);
  });

  // Fotos (hasta 3): se deslizan de lado en el celular
  const fotos = $("detalle-fotos");
  const miniaturas = $("detalle-miniaturas");
  fotos.replaceChildren();
  miniaturas.replaceChildren();
  const lista = fotosOrdenadas(producto);

  lista.forEach((f, i) => {
    const img = document.createElement("img");
    img.src = f.url;
    img.alt = producto.nombre + " · foto " + (i + 1);
    fotos.append(img);

    // Miniatura: al tocarla, desliza la galería hasta esa foto
    const boton = document.createElement("button");
    boton.type = "button";
    boton.setAttribute("aria-label", "Ver foto " + (i + 1));
    boton.classList.toggle("activa", i === 0);
    const mini = document.createElement("img");
    mini.src = f.url;
    mini.alt = "";
    boton.append(mini);
    boton.addEventListener("click", () => {
      fotos.scrollTo({ left: img.offsetLeft - fotos.offsetLeft, behavior: "smooth" });
    });
    miniaturas.append(boton);
  });
  miniaturas.hidden = lista.length < 2;   // con 1 sola foto no hacen falta

  // Al deslizar con el dedo, marcamos la miniatura de la foto que se ve
  fotos.onscroll = () => {
    const actual = Math.round(fotos.scrollLeft / fotos.clientWidth);
    miniaturas.querySelectorAll("button").forEach((b, i) =>
      b.classList.toggle("activa", i === actual)
    );
  };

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
  // Mensaje del pedido: la clienta llega a WhatsApp con todo ya escrito
  const mensaje =
    "Hola, quiero pedir:\n" +
    "• Producto: " + producto.nombre + "\n" +
    "• Talla: " + tallaElegida + "\n" +
    "• Presentación: " + PRESENTACION + "\n" +
    "• Precio: " + precioBonito(producto.precio) + " la caja";

  // encodeURIComponent convierte espacios, tildes y saltos de línea
  // en un formato seguro para ir dentro de una dirección web.
  boton.href = "https://wa.me/" + ajustes.whatsapp + "?text=" + encodeURIComponent(mensaje);
  boton.textContent = "Pedir por WhatsApp · talla " + tallaElegida;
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

    // "#catalogo" (botón de la portada): bajar hasta los productos
    if (location.hash === "#catalogo") {
      $("catalogo").scrollIntoView();
      return;
    }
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
