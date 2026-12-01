// =====================================================================
// admin.js · Panel de administración (paso 3a: login + ajustes)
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

    await cargarAjustes();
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

iniciar();
