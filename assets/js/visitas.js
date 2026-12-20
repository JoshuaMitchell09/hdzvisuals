/*
 * HDZVisuals — Estadísticas de visitas (sin cookies ni datos personales).
 * Registra en Supabase: página vista, de dónde llegó (dominio), tipo de dispositivo
 * y un identificador aleatorio para contar visitantes únicos. Se ve en el panel → Estadísticas.
 * No cuenta: tus propias visitas (dispositivos donde entraste al panel), «No rastrear»
 * del navegador, ni pruebas locales (solo cuenta en https).
 */
(() => {
  const C = window.HDZ_CONFIG || {};
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) return;
  const forzar = /[?&]medir=1\b/.test(location.search);
  if (!forzar && location.protocol !== "https:") return;
  try {
    if (navigator.doNotTrack === "1" || window.doNotTrack === "1") return;
    if (localStorage.getItem("hdz-no-medir") === "1" || sessionStorage.getItem("hdz-admin") === "ok") return;
  } catch (e) { return; }

  const url = C.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/visitas";
  let vid = "";
  try {
    vid = localStorage.getItem("hdz-vid") || "";
    if (!vid) {
      vid = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 36);
      localStorage.setItem("hdz-vid", vid);
    }
  } catch (e) { /* modo privado: sin visitante único */ }
  const ua = navigator.userAgent || "";
  const dispositivo = /iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "tablet" : /Mobi|Android|iPhone/i.test(ua) ? "movil" : "compu";
  const referente = (() => {
    try {
      const h = new URL(document.referrer).hostname.replace(/^(www|l|lm|m|out)\./, "");
      return h === location.hostname ? "" : h.slice(0, 80);
    } catch (e) { return ""; }
  })();
  const yaVistas = new Set();
  function enviar(pagina, conReferente) {
    if (!pagina || (!pagina.startsWith("evento:") && yaVistas.has(pagina))) return;
    yaVistas.add(pagina);
    if (window.HDZ_VISITAS_LOG) window.HDZ_VISITAS_LOG.push(pagina);
    fetch(url, {
      method: "POST",
      keepalive: true,
      headers: { apikey: C.SUPABASE_ANON_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ pagina: pagina.slice(0, 120), referente: conReferente ? referente : "", dispositivo, visitante: vid }),
    }).catch(() => {});
  }
  const ruta = () => {
    const h = decodeURIComponent(location.hash || "");
    const m = h.match(/^#\/(c|blog)\/([^/?#]+)(?:\/([^/?#]+))?/);
    if (!m) return "";
    return m[1] === "blog" ? `blog/${m[2]}` : m[3] ? `c/${m[2]}/${m[3]}` : `c/${m[2]}`;
  };

  enviar("inicio", true);
  const r0 = ruta();
  if (r0) enviar(r0, false);
  window.addEventListener("hashchange", () => { const r = ruta(); if (r) enviar(r, false); });
  // Clientes potenciales: clics a WhatsApp y pedidos de cotización
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="wa.me"]');
    if (a && !a.closest("#admin")) enviar("evento:whatsapp", false);
  }, true);
  document.addEventListener("submit", (e) => { if (e.target && e.target.id === "contactForm") enviar("evento:cotizacion", false); }, true);
})();
