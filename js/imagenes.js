// =====================================================================
// imagenes.js · Achicar y comprimir imágenes EN EL NAVEGADOR
// =====================================================================
// ¿Por qué? Una foto del celular pesa 3–8 MB. El plan gratis de Supabase
// tiene 1 GB. Si la achicamos antes de subirla, pesa ~100–300 KB:
// cabe ~20 veces más y la tienda carga mucho más rápido.
//
// Cómo funciona:
//   1. Abrimos la imagen
//   2. La dibujamos en un "canvas" (un lienzo invisible) más pequeño
//   3. Le pedimos al lienzo que la guarde comprimida (WebP o JPEG)
// =====================================================================

const TAMANO_MAXIMO_ORIGINAL = 25 * 1024 * 1024;   // 25 MB: rechazamos archivos más grandes

// archivo:  lo que eligió la persona en <input type="file">
// maxLado:  el lado más largo (ancho o alto) que tendrá el resultado, en píxeles
// calidad:  de 0 a 1 (0.8 = buen equilibrio entre peso y nitidez)
// Devuelve: un Blob (un "archivo en memoria") listo para subir.
async function comprimirImagen(archivo, maxLado = 1200, calidad = 0.8) {
  // 1. Validaciones básicas
  if (!archivo.type.startsWith("image/")) {
    throw new Error("El archivo elegido no es una imagen.");
  }
  if (archivo.size > TAMANO_MAXIMO_ORIGINAL) {
    throw new Error("La imagen es demasiado grande (máximo 25 MB).");
  }

  // 2. Abrir la imagen. createImageBitmap la decodifica y además
  //    respeta la rotación del celular (fotos tomadas "de lado").
  let imagen;
  try {
    imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  } catch {
    // Pasa con formatos que el navegador no sabe abrir (ej. HEIC en Android)
    throw new Error("No se pudo abrir la imagen. Prueba con una foto JPG o PNG.");
  }

  // 3. Calcular el nuevo tamaño sin deformarla (misma proporción).
  //    Math.min(1, …) evita AGRANDAR imágenes que ya son pequeñas.
  const escala = Math.min(1, maxLado / Math.max(imagen.width, imagen.height));
  const ancho = Math.round(imagen.width * escala);
  const alto = Math.round(imagen.height * escala);

  // 4. Dibujarla en el lienzo
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  lienzo.getContext("2d").drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();   // liberar memoria (importante en celulares)

  // 5. Guardarla comprimida. Primero intentamos WebP (pesa menos).
  //    Si el navegador no sabe crear WebP, devuelve PNG: entonces usamos JPEG.
  let blob = await lienzoABlob(lienzo, "image/webp", calidad);
  if (!blob || blob.type !== "image/webp") {
    blob = await lienzoABlob(lienzo, "image/jpeg", calidad);
  }
  if (!blob) throw new Error("No se pudo comprimir la imagen.");
  return blob;
}

// canvas.toBlob usa "callbacks" (una función que se llama al terminar).
// Lo envolvemos en una Promesa para poder usar "await", que es más fácil de leer.
function lienzoABlob(lienzo, tipo, calidad) {
  return new Promise((resolver) => lienzo.toBlob(resolver, tipo, calidad));
}

// "image/webp" → "webp", "image/jpeg" → "jpg". Para el nombre del archivo.
function extensionDe(blob) {
  return blob.type === "image/webp" ? "webp" : "jpg";
}
