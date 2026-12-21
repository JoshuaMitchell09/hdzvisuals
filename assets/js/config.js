/*
 * Conexión con Supabase (donde se guardan las fotos, videos y categorías).
 * ---------------------------------------------------------------
 * Pegá aquí los datos de tu proyecto: Supabase → Project Settings → API
 *   - Project URL         -> SUPABASE_URL
 *   - anon / public key   -> SUPABASE_ANON_KEY
 * La "anon key" es pública por diseño (la protegen las reglas del SQL).
 * NUNCA pongas aquí la "service_role" key.
 *
 * Si se dejan vacíos, la página funciona en modo local (todo se guarda en el navegador).
 */
window.HDZ_CONFIG = {
  SUPABASE_URL: "https://yuogvbyafoagwqbzpoox.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_IYMgIDs4zPuaR67JcOXH1w_wh0rNv5u",
  // true = Supabase se usa SOLO para Contabilidad y Facturas (privadas, en línea).
  //        El portafolio y la galería siguen usando lo publicado en el sitio.
  SUPABASE_SOLO_PRIVADO: true,
  BUCKET: "portafolio",
  // WhatsApp con código de Costa Rica (506) + número, sin espacios ni signos
  WHATSAPP: "50672007928",
};
