/* Ilustraciones de escenario: se muestran mientras no haya fotos reales. */
window.HDZ = window.HDZ || {};
(() => {
  const PAL = ["#f04a72", "#fdd06a", "#0ad69c", "#128db8", "#8b5cf6"];
  function rng(seed) {
    let s = (seed * 9301 + 49297) % 233280 || 1;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  }
  const svgCache = {};
  function escenario(seed, w = 600, h = 800) {
    const key = `${seed}-${w}-${h}`;
    if (svgCache[key]) return svgCache[key];
    const r = rng(seed + 7);
    const c1 = PAL[seed % 5], c2 = PAL[(seed + 2) % 5];
    let defs = `<radialGradient id="hz" cx="50%" cy="0%" r="85%"><stop offset="0" stop-color="${c1}" stop-opacity=".5"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>`;
    defs += `<radialGradient id="bk" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${c2}" stop-opacity=".85"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient>`;
    let body = `<rect width="${w}" height="${h}" fill="#06070b"/><rect width="${w}" height="${h}" fill="url(#hz)"/>`;
    const by = h * (0.7 + r() * 0.06);
    // haces de luz
    const n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const col = r() < 0.5 ? c1 : c2;
      const x0 = w * (0.08 + r() * 0.84);
      const x1 = x0 + (r() - 0.5) * w * 0.9;
      const sp = w * (0.07 + r() * 0.12);
      defs += `<linearGradient id="b${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".75"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>`;
      body += `<polygon points="${x0 - 3},0 ${x0 + 3},0 ${x1 + sp},${h} ${x1 - sp},${h}" fill="url(#b${i})"/>`;
      body += `<circle cx="${x0}" cy="4" r="16" fill="${col}" opacity=".55"/><circle cx="${x0}" cy="4" r="5" fill="#fff"/>`;
    }
    // artista
    const px = w * (0.32 + r() * 0.36), H = h * 0.42;
    body += `<ellipse cx="${px}" cy="${by - H * 0.6}" rx="${H * 0.55}" ry="${H * 0.6}" fill="url(#bk)"/>`;
    const k = "#030305";
    const up = r() < 0.5 ? 1 : -1;
    body += `<g fill="${k}" stroke="${k}" stroke-linecap="round">`;
    body += `<circle cx="${px}" cy="${by - H * 0.86}" r="${H * 0.075}" stroke="none"/>`;
    body += `<path stroke="none" d="M${px - H * 0.12},${by - H * 0.74} L${px + H * 0.12},${by - H * 0.74} L${px + H * 0.09},${by - H * 0.36} L${px + H * 0.13},${by} L${px + H * 0.04},${by} L${px},${by - H * 0.3} L${px - H * 0.04},${by} L${px - H * 0.13},${by} L${px - H * 0.09},${by - H * 0.36} Z"/>`;
    body += `<line x1="${px + up * H * 0.1}" y1="${by - H * 0.7}" x2="${px + up * H * 0.27}" y2="${by - H * 1.02}" stroke-width="${H * 0.055}"/>`;
    body += `<line x1="${px - up * H * 0.1}" y1="${by - H * 0.7}" x2="${px - up * H * 0.06}" y2="${by - H * 0.84}" stroke-width="${H * 0.055}"/>`;
    body += `<line x1="${px - up * H * 0.22}" y1="${by}" x2="${px - up * H * 0.1}" y2="${by - H * 0.82}" stroke-width="${H * 0.015}"/>`;
    body += `</g>`;
    // tarima
    body += `<rect y="${by}" width="${w}" height="${h - by}" fill="#08090e"/><rect y="${by}" width="${w}" height="2" fill="${c1}" opacity=".6"/>`;
    // público
    for (let row = 0; row < 3; row++) {
      const y = by + (h - by) * (0.35 + row * 0.28);
      const sc = 1 + row * 0.35;
      const step = 26 * sc;
      for (let x = -10; x < w + 20; x += step * (0.7 + r() * 0.5)) {
        const hr = (9 + r() * 5) * sc;
        const col = row === 2 ? "#000" : row === 1 ? "#030305" : "#06070a";
        if (r() < 0.22) {
          const ang = (r() - 0.5) * 0.7;
          const len = (55 + r() * 35) * sc;
          const ax = x + Math.sin(ang) * len, ay = y - Math.cos(ang) * len;
          body += `<line x1="${x}" y1="${y}" x2="${ax}" y2="${ay}" stroke="${col}" stroke-width="${5 * sc}" stroke-linecap="round"/>`;
          if (r() < 0.45) body += `<rect x="${ax - 4 * sc}" y="${ay - 12 * sc}" width="${8 * sc}" height="${13 * sc}" rx="${1.5 * sc}" fill="#d9ecff" opacity=".9"/>`;
        }
        body += `<circle cx="${x}" cy="${y}" r="${hr}" fill="${col}"/><rect x="${x - hr * 1.5}" y="${y + hr * 0.6}" width="${hr * 3}" height="${h}" rx="${hr}" fill="${col}"/>`;
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>`;
    return (svgCache[key] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
  }
  window.HDZ.escenario = escenario;
})();
