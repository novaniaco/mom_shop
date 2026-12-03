// =====================================================================
// admin.js · Panel de administración
//   3a: login + ajustes · 3b: categorías · cambiar contraseña
//   (3c: productos y tallas están en admin-productos.js)
// =====================================================================
// RECORDATORIO IMPORTANTE:
// Este archivo NO es la seguridad de la tienda. Cualquiera puede abrir
// admin.html y hasta modificar este código en su navegador. Lo que de
// verdad impide que un extraño cambie algo son las políticas RLS de
// Supabase (es_admin()). Aquí solo hacemos que el panel sea cómodo.
// =====================================================================


// ---------- CONEXIÓN ----------
// Supabase guarda la sesión en el navegador: si tu mamá cierra la
// pestaña y vuelve, sigue dentro sin escribir la contraseña de nuevo.
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (id) => document.getElementById(id);


// ---------- ESTADO ----------
let ajustes = null;      // la fila de "ajustes" tal como está en la base
let logoNuevo = null;    // imagen ya comprimida, esperando a "Guardar" (o null)
let quitarLogo = false;  // true si tocó "Quitar logo"
let urlVistaPrevia = null; // dirección temporal para mostrar el logo nuevo
let categorias = [];     // [{ id, nombre, orden, productos: n }] en su orden
let editandoId = null;   // id de la categoría que se está renombrando (o null)


// ---------- VISTAS ----------
// Solo una vista se ve a la vez: "cargando", "login" o "panel".
function mostrarVista(nombre) {
  $("vista-cargando").hidden = nombre !== "cargando";
  $("vista-login").hidden = nombre !== "login";
  $("vista-panel").hidden = nombre !== "panel";
}

// Muestra un mensaje debajo de un formulario. tipo: "ok" o "error".
function mostrarMensaje(elemento, texto, tipo) {
  elemento.textContent = texto;
  elemento.className = (elemento.id === "login-error" ? "error" : "mensaje " + tipo);
  elemento.hidden = !texto;
}


// =====================================================================
// 1. LOGIN
// =====================================================================
$("form-login").addEventListener("submit", async (evento) => {
  // Un <form> por defecto recarga la página al enviarse. Esto lo evita.
  evento.preventDefault();

  const boton = $("login-boton");
  boton.disabled = true;              // evita que lo toque dos veces
  boton.textContent = "Entrando…";
  mostrarMensaje($("login-error"), "");

  const { error } = await db.auth.signInWithPassword({
    email: $("login-correo").value.trim(),
    password: $("login-clave").value,
  });

  boton.disabled = false;
  boton.textContent = "Entrar";

  if (error) {
    // Supabase responde en inglés; traducimos los casos comunes.
    const texto = error.message.includes("Invalid login credentials")
      ? "Correo o contraseña incorrectos."
      : "No se pudo entrar. Revisa tu conexión e inténtalo de nuevo.";
    mostrarMensaje($("login-error"), texto);
    console.error("Error de login:", error);
    return;
  }

  $("login-clave").value = "";        // no dejamos la contraseña en la pantalla
  await entrarAlPanel();
});


// Comprueba que la persona logueada sea admin y abre el panel.
async function entrarAlPanel() {
  mostrarVista("cargando");

  try {
    // rpc = llamar a una función de la base de datos. es_admin() la
    // creamos en schema.sql: responde true/false según la tabla admins.
    const { data: esAdmin, error } = await db.rpc("es_admin");
    if (error) throw error;

    if (!esAdmin) {
      // Tiene cuenta pero NO es admin: la sacamos. (Aunque se quedara,
      // RLS no le dejaría cambiar nada; esto es solo para que no se confunda.)
      await db.auth.signOut();
      mostrarVista("login");
      mostrarMensaje($("login-error"), "Esta cuenta no tiene permiso para administrar la tienda.");
      return;
    }

    // Ajustes, categorías y productos no dependen entre sí: los pedimos a la vez
    await Promise.all([cargarAjustes(), cargarCategorias(), cargarProductos()]);
    mostrarVista("panel");
  } catch (error) {
    console.error("Error al abrir el panel:", error);
    mostrarVista("login");
    mostrarMensaje($("login-error"), "No se pudo abrir el panel. Revisa tu conexión e inténtalo de nuevo.");
  }
}


// ---------- SALIR ----------
$("boton-salir").addEventListener("click", async () => {
  await db.auth.signOut();
  // El listener de abajo se encarga de mostrar el login.
});

// Supabase avisa cuando la sesión cambia: al salir, o si la sesión
// vence / se cierra en otra pestaña. En esos casos volvemos al login.
db.auth.onAuthStateChange((evento) => {
  if (evento === "SIGNED_OUT") mostrarVista("login");
});


// =====================================================================
// 2. AJUSTES DE LA TIENDA
// =====================================================================
async function cargarAjustes() {
  const { data, error } = await db.from("ajustes").select("*").eq("id", 1).single();
  if (error) throw error;
  ajustes = data;

  // Llenamos el formulario con lo que hay en la base
  $("aj-nombre").value = ajustes.nombre_tienda;
  $("aj-color-primario").value = ajustes.color_primario;
  $("aj-color-secundario").value = ajustes.color_secundario;
  $("aj-whatsapp").value = ajustes.whatsapp ?? "";
  $("panel-titulo").textContent = "Panel · " + ajustes.nombre_tienda;

  reiniciarLogo();
  actualizarVistaPrevia();
}

// Deja el logo "sin cambios pendientes"
function reiniciarLogo() {
  logoNuevo = null;
  quitarLogo = false;
  $("aj-logo").value = "";
  if (urlVistaPrevia) URL.revokeObjectURL(urlVistaPrevia);   // liberar memoria
  urlVistaPrevia = null;
}


// ---------- VISTA PREVIA EN VIVO ----------
// Muestra cómo quedará el encabezado ANTES de guardar.
function actualizarVistaPrevia() {
  const previa = $("vista-previa");
  previa.style.background = $("aj-color-primario").value;
  previa.style.color = $("aj-color-secundario").value;
  $("previa-nombre").textContent = $("aj-nombre").value.trim() || "Mi Tienda";

  // ¿Qué logo mostrar? El nuevo (si eligió uno), ninguno (si lo quitó),
  // o el que ya estaba guardado.
  let logo = ajustes.logo_url;
  if (logoNuevo) logo = urlVistaPrevia;
  if (quitarLogo) logo = null;

  $("previa-logo").hidden = !logo;
  if (logo) $("previa-logo").src = logo;
  $("aj-quitar-logo").hidden = !logo;
}

// "input" salta con cada letra o cada cambio de color
["aj-nombre", "aj-color-primario", "aj-color-secundario"].forEach((id) =>
  $(id).addEventListener("input", actualizarVistaPrevia)
);


// ---------- ELEGIR LOGO ----------
$("aj-logo").addEventListener("change", async () => {
  const archivo = $("aj-logo").files[0];
  if (!archivo) return;

  mostrarMensaje($("aj-mensaje"), "Preparando imagen…", "ok");
  try {
    // El logo se ve pequeño: 512 px es más que suficiente.
    const blob = await comprimirImagen(archivo, 512, 0.85);
    reiniciarLogo();
    logoNuevo = blob;
    // createObjectURL crea una dirección temporal para ver el Blob sin subirlo
    urlVistaPrevia = URL.createObjectURL(blob);
    mostrarMensaje($("aj-mensaje"), "Logo listo. Toca \"Guardar cambios\" para subirlo.", "ok");
  } catch (error) {
    reiniciarLogo();
    mostrarMensaje($("aj-mensaje"), error.message, "error");
  }
  actualizarVistaPrevia();
});

$("aj-quitar-logo").addEventListener("click", () => {
  reiniciarLogo();
  quitarLogo = true;
  actualizarVistaPrevia();
  mostrarMensaje($("aj-mensaje"), "El logo se quitará al guardar.", "ok");
});


// ---------- GUARDAR ----------
$("form-ajustes").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  // Nota: si el WhatsApp no cumple el "pattern" del HTML, el navegador
  // ni siquiera deja llegar aquí y muestra su propio aviso.

  const boton = $("aj-guardar");
  boton.disabled = true;
  boton.textContent = "Guardando…";

  const logoAnterior = ajustes.logo_url;
  let logoUrl = logoAnterior;
  let rutaSubida = null;   // para poder borrarla si algo falla después

  try {
    // 1) Si hay logo nuevo, primero lo subimos al bucket "fotos".
    //    El nombre lleva la hora (Date.now()) para que sea único: así
    //    nunca se muestra una versión vieja guardada en caché.
    if (logoNuevo) {
      rutaSubida = "logo/logo-" + Date.now() + "." + extensionDe(logoNuevo);
      const { error } = await db.storage.from("fotos").upload(rutaSubida, logoNuevo, {
        contentType: logoNuevo.type,
        cacheControl: "31536000",   // el navegador puede guardarlo 1 año
      });
      if (error) throw error;
      logoUrl = db.storage.from("fotos").getPublicUrl(rutaSubida).data.publicUrl;
    } else if (quitarLogo) {
      logoUrl = null;
    }

    // 2) Guardamos los datos en la tabla ajustes.
    const cambios = {
      nombre_tienda: $("aj-nombre").value.trim(),
      color_primario: $("aj-color-primario").value,
      color_secundario: $("aj-color-secundario").value,
      whatsapp: $("aj-whatsapp").value.trim() || null,   // vacío → null
      logo_url: logoUrl,
      actualizado_en: new Date().toISOString(),
    };

    // OJO: si RLS bloquea un UPDATE, Supabase NO da error: simplemente
    // actualiza 0 filas. Por eso pedimos la fila de vuelta (.select().single()):
    // si no vuelve ninguna, .single() sí da error y nos enteramos.
    const { data, error } = await db
      .from("ajustes")
      .update(cambios)
      .eq("id", 1)
      .select()
      .single();
    if (error) throw error;

    ajustes = data;
    rutaSubida = null;   // ya quedó guardado: no hay que limpiarla

    // 3) Si el logo cambió, borramos el archivo viejo para no gastar espacio.
    if (logoAnterior !== ajustes.logo_url) await borrarArchivo(logoAnterior);

    reiniciarLogo();
    actualizarVistaPrevia();
    $("panel-titulo").textContent = "Panel · " + ajustes.nombre_tienda;
    mostrarMensaje($("aj-mensaje"), "Cambios guardados ✓", "ok");
  } catch (error) {
    console.error("Error al guardar ajustes:", error);
    // Si subimos un logo pero no se pudo guardar la tabla, lo borramos
    if (rutaSubida) await db.storage.from("fotos").remove([rutaSubida]);
    mostrarMensaje($("aj-mensaje"), traducirError(error), "error");
  } finally {
    // finally se ejecuta SIEMPRE, haya salido bien o mal
    boton.disabled = false;
    boton.textContent = "Guardar cambios";
  }
});


// =====================================================================
// 3. CATEGORÍAS
// =====================================================================
async function cargarCategorias() {
  // "productos(count)" le pide a Supabase que cuente cuántos productos
  // apuntan a cada categoría, sin traerlos todos. Llega como [{ count: 3 }].
  const { data, error } = await db
    .from("categorias")
    .select("id, nombre, orden, productos(count)")
    .order("orden")
    .order("nombre");   // si dos tienen el mismo "orden", desempata por nombre
  if (error) throw error;

  categorias = data.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    orden: c.orden,
    productos: c.productos[0]?.count ?? 0,   // ?. = "si existe"
  }));
  dibujarCategorias();
  // La sección de productos muestra nombres de categoría y una lista
  // para elegirla: si las categorías cambian, también se actualiza.
  alCambiarCategorias();
}

// Pequeño atajo para crear botones con menos líneas
function crearBoton(texto, titulo, alTocar, clase = "boton-icono") {
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = clase;
  boton.textContent = texto;
  boton.title = titulo;                       // texto al pasar el mouse
  boton.setAttribute("aria-label", titulo);   // texto para lectores de pantalla
  boton.addEventListener("click", alTocar);
  return boton;
}

function dibujarCategorias() {
  const lista = $("lista-categorias");
  lista.replaceChildren();

  if (categorias.length === 0) {
    const vacio = document.createElement("li");
    vacio.className = "ayuda";
    vacio.textContent = "Todavía no hay categorías.";
    lista.append(vacio);
    return;
  }

  categorias.forEach((cat, i) => {
    const fila = document.createElement("li");
    fila.className = "fila-categoria";

    if (cat.id === editandoId) {
      // --- Modo "renombrar": un campo de texto + Guardar / Cancelar ---
      const campo = document.createElement("input");
      campo.type = "text";
      campo.maxLength = 40;
      campo.value = cat.nombre;
      campo.setAttribute("aria-label", "Nuevo nombre");
      // Enter guarda, Escape cancela (cómodo en computadora)
      campo.addEventListener("keydown", (e) => {
        if (e.key === "Enter") renombrarCategoria(cat, campo.value);
        if (e.key === "Escape") cancelarEdicion();
      });

      fila.append(
        campo,
        crearBoton("✓", "Guardar nombre", () => renombrarCategoria(cat, campo.value)),
        crearBoton("✕", "Cancelar", cancelarEdicion)
      );
      lista.append(fila);
      campo.focus();
      return;
    }

    // --- Modo normal: nombre, cantidad y botones ---
    const nombre = document.createElement("span");
    nombre.className = "nombre";
    nombre.textContent = cat.nombre;

    const cantidad = document.createElement("span");
    cantidad.className = "cantidad";
    cantidad.textContent = "(" + cat.productos + ")";
    cantidad.title = cat.productos + " producto(s)";

    const subir = crearBoton("↑", "Subir", () => moverCategoria(i, -1));
    const bajar = crearBoton("↓", "Bajar", () => moverCategoria(i, +1));
    // La primera no puede subir y la última no puede bajar
    subir.disabled = i === 0;
    bajar.disabled = i === categorias.length - 1;

    const editar = crearBoton("✎", "Renombrar", () => {
      editandoId = cat.id;
      dibujarCategorias();
    });
    const borrar = crearBoton("🗑", "Eliminar", () => eliminarCategoria(cat), "boton-icono peligro");

    fila.append(nombre, cantidad, subir, bajar, editar, borrar);
    lista.append(fila);
  });
}

function cancelarEdicion() {
  editandoId = null;
  dibujarCategorias();
}

// Desactiva todos los botones de la sección mientras se guarda algo,
// para que no se toquen dos cosas a la vez.
function bloquearCategorias(bloquear) {
  document
    .querySelectorAll("#lista-categorias button, #cat-agregar")
    .forEach((b) => (b.disabled = bloquear));
}

// Ejecuta una acción de categorías con el manejo de errores común:
// bloquear botones → hacer la acción → recargar la lista → mostrar mensaje.
async function accionCategoria(accion, textoExito) {
  bloquearCategorias(true);
  mostrarMensaje($("cat-mensaje"), "");
  try {
    await accion();
    editandoId = null;
    await cargarCategorias();          // redibuja con datos frescos de la base
    mostrarMensaje($("cat-mensaje"), textoExito, "ok");
  } catch (error) {
    console.error("Error en categorías:", error);
    await cargarCategorias().catch(() => dibujarCategorias());
    mostrarMensaje($("cat-mensaje"), traducirErrorCategoria(error), "error");
  } finally {
    // Los botones de la lista se crean de nuevo al redibujar, pero el de
    // "Agregar" es fijo del HTML: hay que reactivarlo a mano.
    $("cat-agregar").disabled = false;
  }
}


// ---------- CREAR ----------
$("form-nueva-categoria").addEventListener("submit", (evento) => {
  evento.preventDefault();
  const nombre = $("cat-nueva").value.trim();
  if (!nombre) return;

  // La nueva va al final: su orden es el mayor que exista + 1
  const ordenNuevo = categorias.reduce((max, c) => Math.max(max, c.orden), -1) + 1;

  accionCategoria(async () => {
    const { error } = await db.from("categorias").insert({ nombre, orden: ordenNuevo });
    if (error) throw error;
    $("cat-nueva").value = "";
  }, "Categoría \"" + nombre + "\" creada ✓");
});


// ---------- RENOMBRAR ----------
function renombrarCategoria(cat, nombreNuevo) {
  const nombre = nombreNuevo.trim();
  if (!nombre) {
    mostrarMensaje($("cat-mensaje"), "El nombre no puede quedar vacío.", "error");
    return;
  }
  if (nombre === cat.nombre) return cancelarEdicion();   // no cambió nada

  accionCategoria(async () => {
    // .select().single(): si RLS lo bloquea, nos enteramos (ver ajustes)
    const { error } = await db
      .from("categorias")
      .update({ nombre })
      .eq("id", cat.id)
      .select()
      .single();
    if (error) throw error;
  }, "Nombre cambiado ✓");
}


// ---------- MOVER (subir / bajar) ----------
// direccion: -1 = subir, +1 = bajar
function moverCategoria(indice, direccion) {
  const destino = indice + direccion;
  if (destino < 0 || destino >= categorias.length) return;   // fuera de la lista

  // 1. Armamos la lista en el NUEVO orden (intercambiando las dos)
  const nuevaLista = [...categorias];
  [nuevaLista[indice], nuevaLista[destino]] = [nuevaLista[destino], nuevaLista[indice]];

  // 2. Cada categoría pasa a tener como "orden" su posición (0, 1, 2…).
  //    Solo guardamos las que cambiaron. Así también se arregla si alguna
  //    vez dos categorías quedaron con el mismo número de orden.
  const cambios = nuevaLista
    .map((c, posicion) => ({ id: c.id, orden: posicion, antes: c.orden }))
    .filter((c) => c.orden !== c.antes);

  accionCategoria(async () => {
    // Promise.all lanza todas las actualizaciones a la vez y espera a todas
    const resultados = await Promise.all(
      cambios.map((c) =>
        db.from("categorias").update({ orden: c.orden }).eq("id", c.id).select().single()
      )
    );
    const fallo = resultados.find((r) => r.error);
    if (fallo) throw fallo.error;
  }, "Orden actualizado ✓");
}


// ---------- ELIMINAR ----------
function eliminarCategoria(cat) {
  // confirm() muestra una ventanita del navegador con Aceptar / Cancelar
  const aviso = cat.productos > 0
    ? "Tiene " + cat.productos + " producto(s). No se borrarán: quedarán sin categoría."
    : "No tiene productos.";
  if (!confirm("¿Eliminar la categoría \"" + cat.nombre + "\"?\n\n" + aviso)) return;

  accionCategoria(async () => {
    const { data, error } = await db.from("categorias").delete().eq("id", cat.id).select();
    if (error) throw error;
    // Igual que con update: si RLS bloquea un delete, no da error, borra 0 filas
    if (data.length === 0) throw { code: "PGRST116" };
  }, "Categoría \"" + cat.nombre + "\" eliminada ✓");
}


function traducirErrorCategoria(error) {
  // 23505 = se rompió una regla "unique": el nombre ya existe
  if (error.code === "23505") return "Ya existe una categoría con ese nombre.";
  return traducirError(error);
}


// =====================================================================
// 4. CAMBIAR CONTRASEÑA
// =====================================================================

// "Mostrar contraseñas": cambia los campos de tipo "password" (puntitos)
// a tipo "text" (se lee). Útil en el celular para revisar lo escrito.
$("clave-mostrar").addEventListener("change", () => {
  const tipo = $("clave-mostrar").checked ? "text" : "password";
  ["clave-actual", "clave-nueva", "clave-repetir"].forEach((id) => ($(id).type = tipo));
});

$("form-clave").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const mensaje = $("clave-mensaje");
  const actual = $("clave-actual").value;
  const nueva = $("clave-nueva").value;
  const repetir = $("clave-repetir").value;

  // ---- 1) Revisar los datos ANTES de enviar nada ----
  if (!actual) return mostrarMensaje(mensaje, "Escribe tu contraseña actual.", "error");
  if (nueva.length < 8) return mostrarMensaje(mensaje, "La contraseña nueva debe tener al menos 8 caracteres.", "error");
  if (nueva !== repetir) return mostrarMensaje(mensaje, "Las dos contraseñas nuevas no coinciden.", "error");
  if (nueva === actual) return mostrarMensaje(mensaje, "La contraseña nueva debe ser distinta de la actual.", "error");

  const boton = $("clave-guardar");
  boton.disabled = true;
  boton.textContent = "Cambiando…";
  mostrarMensaje(mensaje, "");

  try {
    // ---- 2) Comprobar la contraseña ACTUAL ----
    // updateUser no la pide: le basta con que haya una sesión abierta.
    // Entonces, si tu mamá deja el celular desbloqueado con el panel
    // abierto, otra persona podría cambiarle la contraseña y dejarla
    // afuera. Volviendo a iniciar sesión con la actual lo evitamos.
    const { data: usuario } = await db.auth.getUser();
    const correo = usuario?.user?.email;
    if (!correo) throw { code: "sin_sesion" };

    const { error: errorActual } = await db.auth.signInWithPassword({ email: correo, password: actual });
    if (errorActual) throw { code: "clave_actual_incorrecta" };

    // ---- 3) Cambiar la contraseña ----
    const { error } = await db.auth.updateUser({ password: nueva });
    if (error) throw error;

    // Limpiamos los campos: no dejamos contraseñas escritas en la pantalla
    $("form-clave").reset();
    ["clave-actual", "clave-nueva", "clave-repetir"].forEach((id) => ($(id).type = "password"));
    mostrarMensaje(mensaje, "Contraseña cambiada ✓ Úsala la próxima vez que entres.", "ok");
  } catch (error) {
    console.error("Error al cambiar contraseña:", error?.code ?? error);
    mostrarMensaje(mensaje, traducirErrorClave(error), "error");
  } finally {
    boton.disabled = false;
    boton.textContent = "Cambiar contraseña";
  }
});

function traducirErrorClave(error) {
  switch (error?.code) {
    case "clave_actual_incorrecta":
      return "La contraseña actual no es correcta.";
    case "sin_sesion":
      return "Tu sesión se cerró. Sal y vuelve a entrar.";
    case "same_password":            // Supabase: igual a la que ya tenía
      return "La contraseña nueva debe ser distinta de la actual.";
    case "weak_password":            // Supabase: no cumple sus reglas
      return "La contraseña nueva es muy débil. Usa una más larga, con letras, números y símbolos.";
    case "reauthentication_needed":  // Supabase pide reconfirmar la identidad
      return "Por seguridad, sal del panel, vuelve a entrar e inténtalo de nuevo.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
    default:
      return "No se pudo cambiar la contraseña. Revisa tu conexión e inténtalo de nuevo.";
  }
}


// ---------- UTILIDADES ----------

// Borra un archivo del bucket a partir de su URL pública.
// Solo borra archivos de NUESTRO bucket "fotos" (no toca URLs externas).
async function borrarArchivo(url) {
  const marca = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  if (!url || !url.startsWith(marca)) return;

  const ruta = decodeURIComponent(url.slice(marca.length));
  const { error } = await db.storage.from("fotos").remove([ruta]);
  // Si falla, no molestamos a tu mamá: los datos ya se guardaron bien.
  if (error) console.warn("No se pudo borrar el archivo viejo:", ruta, error);
}

// Convierte errores técnicos en mensajes entendibles.
function traducirError(error) {
  // PGRST116 = ".single() esperaba 1 fila y llegaron 0" → RLS lo bloqueó
  if (error.code === "PGRST116") return "No tienes permiso para guardar estos cambios.";
  // 23514 = no cumple una regla "check" de la tabla (colores, WhatsApp…)
  if (error.code === "23514") return "Algún dato no es válido. Revisa el WhatsApp y los colores.";
  if (error.message) return "No se pudo guardar: " + error.message;
  return "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.";
}


// =====================================================================
// ARRANQUE
// =====================================================================
async function iniciar() {
  // ¿Ya había una sesión abierta de antes?
  const { data } = await db.auth.getSession();
  if (data.session) {
    await entrarAlPanel();
  } else {
    mostrarVista("login");
  }
}

// Esperamos a "DOMContentLoaded" (la página y TODOS los scripts cargados)
// antes de arrancar. Si arrancáramos aquí mismo, admin-productos.js
// podría no haberse cargado todavía y cargarProductos() no existiría.
document.addEventListener("DOMContentLoaded", iniciar);
