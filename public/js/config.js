// =====================================================================
// config.js · Datos para conectarse a Supabase
// =====================================================================
// Estos dos valores son PÚBLICOS a propósito: cualquiera que abra la
// tienda puede verlos en el navegador. Está bien, porque la seguridad
// vive en RLS (las políticas de la base de datos), no en esconder la clave.
//
// ⚠️ NUNCA pongas aquí la "service_role" ni una clave "sb_secret_...".
//    Esa clave se salta RLS y daría control total de la base de datos.

const SUPABASE_URL = "https://vmoixpuyhauxfckzbsly.supabase.co";
const SUPABASE_KEY = "sb_publishable_RgpUwVeIk6nRyrDLTYHl9g_C_Zi002I";
