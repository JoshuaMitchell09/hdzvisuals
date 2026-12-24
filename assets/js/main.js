(() => {
  const H = window.HDZ;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = window.matchMedia("(pointer: fine)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let data = null;
  H.WHATSAPP = (window.HDZ_CONFIG || {}).WHATSAPP || "50672007928";

  /* ---------- Ayudas de medios ---------- */
  // Recorte de portada: punto que siempre se ve (x, y en %) y zoom
  H.aplicarFoco = (el, f) => {
    if (!el || !f) return;
    el.style.objectPosition = `${f.x}% ${f.y}%`;
    el.style.transformOrigin = `${f.x}% ${f.y}%`;
    el.style.setProperty("--z", f.z || 1);
  };
  // Intenta reproducir; si el navegador lo bloquea (ahorro de batería, etc.), reintenta al primer toque o scroll
  function reproducir(v) {
    const p = v.play();
    if (p && p.catch) p.catch(() => {
      const otraVez = () => { v.play().catch(() => {}); ["pointerdown", "touchstart", "scroll", "keydown"].forEach((ev) => window.removeEventListener(ev, otraVez)); };
      ["pointerdown", "touchstart", "scroll", "keydown"].forEach((ev) => window.addEventListener(ev, otraVez, { once: true, passive: true }));
    });
  }
  // Crea un <img> o <video> para una referencia (o ilustración si no hay)
  function medio(ref, { fondo = 0, w = 600, h = 800, autoplay = false, controls = false, lazy = true, full = false } = {}) {
    const url = H.url(ref);
    if (ref && ref.tipo === "video" && url) {
      const v = document.createElement("video");
      // Safari/iPhone exige estos atributos para reproducir solo
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
      v.src = url;
      v.preload = autoplay ? "auto" : "metadata";
      if (autoplay) { v.autoplay = true; reproducir(v); }
      if (controls) { v.controls = true; v.muted = false; v.loop = false; }
      return v;
    }
    const img = new Image();
    if (lazy) img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    const usarMini = !full && w < 1200 && ref && ref.mini;
    img.src = (usarMini ? ref.mini : url) || H.escenario(fondo, w, h);
    return img;
  }
  const portadaCat = (c) =>
    c.portada || (H.conRamas(c) ? (c.artistas || []).map((a) => a.portada || (a.fotos || [])[0]).find(Boolean) : (c.fotos || [])[0]) || null;
  const fotosCat = (c) => (H.conRamas(c) ? (c.artistas || []).flatMap((a) => (a.fotos || []).map((f) => ({ ref: f, titulo: a.nombre }))) : (c.fotos || []).map((f) => ({ ref: f, titulo: c.nombre })));
  const contar = (c) => (c.tipo === "deportes" ? `${(c.artistas || []).length} partidos · ${fotosCat(c).length} archivos` : c.tipo === "artistas" ? `${(c.artistas || []).length} artistas · ${fotosCat(c).length} archivos` : `${(c.fotos || []).length} archivos`);
  const COLORES = ["var(--pink)", "var(--yellow)", "var(--green)", "var(--blue)", "#8b5cf6"];
  const ICONOS = {
    conciertos: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    deportes: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c3.5 3.5 3.5 9.3 0 12.8M18.4 5.6c-3.5 3.5-3.5 9.3 0 12.8"/>',
    retratos: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
    actividades: '<path d="M3 21h18"/><path d="M5 21V10l7-6 7 6v11"/><path d="M9 21v-6h6v6"/>',
    _: '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
  };
  const icono = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONOS[id] || ICONOS._}</svg>`;

  // Artistas de ejemplo cuando Conciertos está vacío
  const artistasDemo = () =>
    ["Artista uno", "Banda invitada", "Solista tica", "DJ residente", "Rock nacional", "Headliner"].map((n, i) => ({
      id: "demo-" + i, nombre: n, lugar: "Venue · San José", fecha: "", demo: true, portada: null, fotos: [],
      _seed: i * 5 + 3,
    }));

  /* =========================================================
   * Pantalla de carga
   * ========================================================= */
  const loader = $("#loader");
  const mensajes = ["Prueba de sonido…", "Encendiendo luces…", "Ajustando el lente…", "¡Showtime!"];
  const MIN = reduce ? 200 : 1100;
  const t0 = performance.now();
  let cargado = false, datosListos = false;
  window.addEventListener("load", () => (cargado = true));
  setTimeout(() => (cargado = true), 4000);
  (function tick(t) {
    const p = clamp((t - t0) / MIN, 0, cargado && datosListos ? 1 : 0.92);
    $("#loaderCount").textContent = Math.round(p * 100);
    $("#loaderMsg").textContent = mensajes[Math.min(mensajes.length - 1, Math.floor(p * mensajes.length))];
    if (p < 1) return requestAnimationFrame(tick);
    setTimeout(() => {
      loader.classList.add("is-done");
      document.body.classList.remove("is-loading");
      document.body.classList.add("is-ready");
      setTimeout(() => loader.remove(), 1400);
    }, 250);
  })(t0);

  /* =========================================================
   * Nav
   * ========================================================= */
  const nav = $("#nav"), toggle = $("#navToggle"), links = $("#navLinks");
  toggle.addEventListener("click", () => toggle.setAttribute("aria-expanded", links.classList.toggle("is-open")));
  $$("a", links).forEach((a) => a.addEventListener("click", () => { links.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); }));

  /* =========================================================
   * Intro: el visor se abre al hacer scroll
   * ========================================================= */
  const intro = $("#inicio"), introMedia = $("#introMedia"), hud = $("#hud");
  // Lista de clips del intro: varios videos que van rotando dentro del visor
  H.introClips = (d) => (d.intros && d.intros.length ? d.intros : d.intro ? [d.intro] : []);
  let introTimer = null;
  const CLIP_SEG = 6500; // cuánto dura cada clip en pantalla (ms)
  function renderIntro() {
    clearTimeout(introTimer);
    introMedia.innerHTML = "";
    let clips = H.introClips(data);
    if (!clips.length) {
      const c0 = data.categorias[0];
      clips = [c0 && portadaCat(c0)];
    }
    const els = clips.map((ref, i) => {
      const el = medio(ref, { fondo: 7 + i, w: 1600, h: 1000, lazy: false });
      el.classList.add("intro__clip");
      if (ref && ref.foco) el.style.setProperty("--foco", ref.foco);
      if (el.tagName === "VIDEO") {
        el.preload = i < 2 ? "auto" : "none";
        // empezar un poco después del inicio (evita la pantalla negra del principio)
        el.addEventListener("loadedmetadata", () => { if (el.duration > 12) el.currentTime = Math.min(el.duration * 0.12, 8); }, { once: true });
      }
      introMedia.appendChild(el);
      return el;
    });
    const af = document.createElement("span");
    af.className = "intro__af";
    af.innerHTML = "<i></i><i></i><i></i><i></i><b>AF</b>";
    introMedia.appendChild(af);
    let actual = -1;
    const mostrar = (i) => {
      const prev = els[actual];
      actual = i;
      const el = els[i];
      el.classList.add("is-on");
      if (el.tagName === "VIDEO") { el.preload = "auto"; reproducir(el); }
      if (prev && prev !== el) {
        prev.classList.remove("is-on");
        if (prev.tagName === "VIDEO") setTimeout(() => prev.pause(), 900);
      }
      const next = els[(i + 1) % els.length];
      if (next && next.tagName === "VIDEO") next.preload = "auto";
      if (!reduce) {
        introMedia.classList.remove("is-focusing");
        void introMedia.offsetWidth;
        introMedia.classList.add("is-focusing");
      }
      if (els.length > 1 && !reduce) introTimer = setTimeout(() => mostrar((actual + 1) % els.length), CLIP_SEG);
    };
    mostrar(0);
    // Pausa/reanuda la rotación de la burbuja mientras se ve el reel horizontal
    H.introPausar = () => { clearTimeout(introTimer); const el = els[actual]; if (el && el.tagName === "VIDEO") el.pause(); };
    H.introReanudar = () => { clearTimeout(introTimer); mostrar(actual < 0 ? 0 : actual); };
    if (reel) { introMedia.appendChild(reel); if (reelVisible) H.introPausar(); }
  }

  /* ---------- Reel horizontal en cámara lenta ----------
   * La burbuja queda igual. Cuando ya se abrió y aparece «Narrando
   * historias a través del lente», se reproduce UNA vez el reel
   * (≈10 s por video) y termina en el logo. No se repite. */
  let reel = null, reelVisible = false, reelTermino = false;
  if (!reduce) {
    reel = document.createElement("video");
    reel.className = "intro__reel";
    reel.setAttribute("muted", ""); reel.setAttribute("playsinline", ""); reel.setAttribute("webkit-playsinline", "");
    reel.muted = true; reel.defaultMuted = true; reel.playsInline = true; reel.loop = false; reel.preload = "auto";
    reel.src = `assets/video/historias-${window.matchMedia("(max-width: 760px)").matches ? "540" : "720"}.mp4`;
    reel.addEventListener("ended", () => { reelTermino = true; });
  }
  function reelMostrar(si) {
    if (!reel || si === reelVisible) return;
    reelVisible = si;
    reel.classList.toggle("is-on", si);
    if (si) {
      H.introPausar && H.introPausar();
      if (!reelTermino) reel.play().catch(() => {});
    } else {
      reel.pause();
      H.introReanudar && H.introReanudar();
    }
  }
  const recEl = $("#recTime");
  const recStart = Date.now();
  setInterval(() => {
    const s = Math.floor((Date.now() - recStart) / 1000);
    recEl.textContent = [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
  }, 1000);

  /* =========================================================
   * Marquee
   * ========================================================= */
  function renderMarquee() {
    const items = data.categorias.map((c) => `<span>${esc(c.nombre)}</span><i>✦</i>`).join("") + "<span>Costa Rica</span><i>✦</i>";
    $("#marquee").innerHTML = items + items + items;
  }

  /* =========================================================
   * Paneles de categorías
   * ========================================================= */
  function renderPaneles() {
    const cont = $("#panels");
    cont.innerHTML = "";
    data.categorias.forEach((c, i) => {
      const b = document.createElement("button");
      b.className = "panel";
      b.style.setProperty("--c", COLORES[i % COLORES.length]);
      b.dataset.cursor = "";
      const ref = portadaCat(c);
      const vacio = !ref && !(c.tipo === "artistas");
      b.innerHTML = `<span class="panel__num">${String(i + 1).padStart(2, "0")} / ${String(data.categorias.length).padStart(2, "0")}</span>
        <span class="panel__go">→</span>
        <span class="panel__info"><span class="panel__name">${esc(c.nombre)}</span><span class="panel__meta">${esc(contar(c))}</span></span>`;
      if (vacio) {
        const e = document.createElement("span");
        e.className = "panel__empty";
        e.innerHTML = icono(c.id);
        b.prepend(e);
      } else {
        const m = document.createElement("span");
        m.className = "panel__media";
        const el = medio(ref, { fondo: i * 4 + 2, w: 700, h: 1000 });
        if (el.tagName === "VIDEO") {
          b.addEventListener("mouseenter", () => el.play().catch(() => {}));
          b.addEventListener("mouseleave", () => el.pause());
        }
        m.appendChild(el);
        b.prepend(m);
      }
      b.addEventListener("click", (e) => { origen(e); location.hash = `#/c/${c.id}`; });
      cont.appendChild(b);
    });
  }

  /* =========================================================
   * Manifiesto
   * ========================================================= */
  const manifesto = $("#manifesto"), mText = $("#manifestoText");
  const destacar = ["momento", "imagen.", "show,", "gol,", "mirada:", "siempre."];
  mText.innerHTML = mText.textContent.trim().split(/\s+/).map((w) => `<span class="w${destacar.includes(w) ? " hl" : ""}">${w}</span>`).join(" ");
  const palabras = $$(".w", mText);

  /* =========================================================
   * Momentos: polaroids arrastrables
   * ========================================================= */
  let zTop = 10;
  function renderMomentos() {
    const mesa = $("#table");
    mesa.innerHTML = "";
    let todas = data.categorias.flatMap((c) => fotosCat(c).map((f) => ({ ...f, cat: c.nombre })));
    if (data.categorias[0] && data.categorias[0].tipo === "artistas") {
      (data.categorias[0].artistas || []).forEach((a) => a.portada && todas.push({ ref: a.portada, titulo: a.nombre }));
    }
    todas = todas.sort(() => Math.random() - 0.5).slice(0, window.innerWidth < 700 ? 8 : 14);
    const demo = !todas.length;
    if (demo) todas = Array.from({ length: window.innerWidth < 700 ? 7 : 12 }, (_, i) => ({ ref: null, titulo: "Tu foto aquí", seed: i + 30 }));
    const lista = todas.map((t, i) => ({ url: H.url(t.ref) || H.escenario(t.seed ?? i, 900, 900), tipo: t.ref?.tipo || "img", titulo: t.titulo }));
    todas.forEach((t, i) => {
      const p = document.createElement("div");
      p.className = "polaroid";
      p.appendChild(medio(t.ref, { fondo: t.seed ?? i, w: 500, h: 500 }));
      const cap = document.createElement("span");
      cap.textContent = t.titulo || "";
      p.appendChild(cap);
      const W = mesa.clientWidth, Hh = mesa.clientHeight;
      const pw = Math.min(210, Math.max(130, window.innerWidth * 0.15));
      const cols = Math.ceil(Math.sqrt(todas.length * (W / Hh)));
      const rows = Math.ceil(todas.length / cols);
      const cx = (i % cols + 0.5) / cols, cy = (Math.floor(i / cols) + 0.5) / rows;
      p.style.left = clamp(cx * W - pw / 2 + (Math.random() - 0.5) * 60, 0, W - pw) + "px";
      p.style.top = clamp(cy * Hh - pw * 0.65 + (Math.random() - 0.5) * 50, 0, Hh - pw * 1.25) + "px";
      p.style.rotate = (Math.random() - 0.5) * 26 + "deg";
      p.style.zIndex = i;
      arrastrable(p, mesa, () => abrirLb(lista, i));
      mesa.appendChild(p);
    });
  }
  function arrastrable(el, cont, onTap) {
    let sx, sy, ox, oy, movido = false, activo = false;
    el.addEventListener("pointerdown", (e) => {
      activo = true; movido = false;
      sx = e.clientX; sy = e.clientY;
      ox = el.offsetLeft; oy = el.offsetTop;
      el.setPointerCapture(e.pointerId);
      el.style.zIndex = ++zTop;
    });
    el.addEventListener("pointermove", (e) => {
      if (!activo) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!movido && Math.hypot(dx, dy) < 5) return;
      movido = true;
      el.classList.add("is-drag");
      el.style.left = clamp(ox + dx, -40, cont.clientWidth - el.offsetWidth + 40) + "px";
      el.style.top = clamp(oy + dy, -40, cont.clientHeight - el.offsetHeight + 40) + "px";
    });
    const fin = () => {
      if (!activo) return;
      activo = false;
      el.classList.remove("is-drag");
      if (!movido) onTap();
    };
    el.addEventListener("pointerup", fin);
    el.addEventListener("pointercancel", () => { activo = false; el.classList.remove("is-drag"); });
  }

  /* =========================================================
   * Servicios colgados (física)
   * ========================================================= */
  const lineEl = $("#line"), lineInner = $("#lineInner"), linePath = $("#linePath");
  const colgadas = $$(".hang").map((el) => ({ el, a: 0, v: 0, fase: Math.random() * 6, vel: 0.6 + Math.random() * 0.5 }));
  function renderServicios() {
    colgadas.forEach(({ el }, i) => {
      const ph = $(".hang__photo", el);
      const cat = data.categorias.find((c) => c.id === el.dataset.cat);
      ph.innerHTML = "";
      ph.appendChild(medio(cat && portadaCat(cat), { fondo: i * 4 + 3, w: 600, h: 450 }));
    });
  }
  function dibujarHilo() {
    const W = lineInner.scrollWidth;
    const pts = colgadas.map(({ el }) => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop - 12 }));
    if (!pts.length) return;
    let d = `M0,${pts[0].y - 30} Q${pts[0].x / 2},${pts[0].y + 10} ${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      d += ` Q${(a.x + b.x) / 2},${Math.max(a.y, b.y) + 45} ${b.x},${b.y}`;
    }
    const l = pts[pts.length - 1];
    d += ` Q${(l.x + W) / 2},${l.y + 10} ${W},${l.y - 30}`;
    linePath.setAttribute("d", d);
  }
  window.addEventListener("resize", dibujarHilo);
  window.addEventListener("load", dibujarHilo);
  colgadas.forEach((c) => {
    let lastX = null;
    c.el.addEventListener("pointermove", (e) => { if (lastX !== null) c.v += clamp(e.clientX - lastX, -30, 30) * 0.08; lastX = e.clientX; });
    c.el.addEventListener("pointerleave", () => (lastX = null));
    c.el.addEventListener("click", () => (c.v += (Math.random() < 0.5 ? -1 : 1) * 3));
  });
  let lineaVisible = false, scrollLat = 0, velScroll = 0;
  new IntersectionObserver(([e]) => (lineaVisible = e.isIntersecting)).observe(lineEl);
  (function animarHilo(t) {
    if (lineaVisible && !reduce) {
      const lat = lineEl.scrollLeft - scrollLat;
      scrollLat = lineEl.scrollLeft;
      for (const c of colgadas) {
        c.v += clamp(velScroll, -60, 60) * 0.012 + lat * 0.03;
        c.v += -c.a * 0.025;
        c.v *= 0.94;
        c.a = clamp(c.a + c.v, -28, 28);
        c.el.style.transform = `rotate(${(c.a + Math.sin(t * 0.001 * c.vel + c.fase) * 1.6).toFixed(2)}deg)`;
      }
      velScroll *= 0.85;
    }
    requestAnimationFrame(animarHilo);
  })(0);

  /* =========================================================
   * Collage del contacto
   * ========================================================= */
  function renderCollage() {
    const track = $("#collageTrack");
    track.innerHTML = "";
    let refs = data.categorias.flatMap((c) => fotosCat(c).map((f) => f.ref)).filter((r) => r.tipo !== "video");
    const n = 24;
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < n; i++) {
        const img = new Image();
        img.loading = "lazy"; img.alt = "";
        img.src = refs.length ? (refs[i % refs.length].mini || H.url(refs[i % refs.length])) : H.escenario(i + 60, 300, 400);
        track.appendChild(img);
      }
  }

  /* Tipos en el formulario */
  function renderTipos() {
    $("#tipoSelect").innerHTML = data.categorias.map((c) => `<option>${esc(c.nombre)}</option>`).join("") + "<option>Otro</option>";
  }

  /* =========================================================
   * Scroll: intro + manifiesto + nav
   * ========================================================= */
  let ultimo = window.scrollY;
  function onScroll() {
    const y = window.scrollY, vh = window.innerHeight;
    nav.classList.toggle("is-scrolled", y > 40);
    velScroll = y - ultimo;
    ultimo = y;
    if (reduce) return;
    // intro
    const ir = intro.getBoundingClientRect();
    const p = clamp(-ir.top / (ir.height - vh), 0, 1);
    const e = 1 - Math.pow(1 - clamp(p / 0.75, 0, 1), 3);
    const r0 = Math.min(window.innerWidth, vh) * (window.innerWidth < 700 ? 0.34 : 0.2);
    const W = window.innerWidth;
    const w = 2 * r0 + (W - 2 * r0) * e, h = 2 * r0 + (vh - 2 * r0) * e;
    introMedia.style.setProperty("--w", w + "px");
    introMedia.style.setProperty("--h", h + "px");
    introMedia.style.setProperty("--br", r0 * (1 - e) + "px");
    introMedia.style.setProperty("--zoom", (1.08 - 0.08 * e).toFixed(3));
    hud.style.setProperty("--r", Math.min(w, h) / 2 + "px");
    hud.style.opacity = 1 - clamp(p / 0.35, 0, 1);
    const wt = $("#wordTop"), wb = $("#wordBottom");
    wt.style.transform = `translate(${-e * 70}vw, ${-e * 45}vh)`;
    wb.style.transform = `translate(${e * 70}vw, ${e * 45}vh)`;
    wt.style.opacity = wb.style.opacity = document.body.classList.contains("is-ready") ? 1 - e : "";
    $("#introHint").style.opacity = 1 - clamp(p / 0.15, 0, 1);
    const tp = clamp((p - 0.7) / 0.25, 0, 1);
    const tag = $("#introTagline");
    tag.style.opacity = tp;
    tag.style.transform = `translateY(${(1 - tp) * 30}px)`;
    $("#introShade").style.opacity = tp;
    // reel horizontal: entra con la frase, sale al volver a la burbuja o al dejar el intro
    if (tp > 0.6 && ir.bottom > vh * 0.4) reelMostrar(true);
    else if (tp < 0.3 || ir.bottom < 0) reelMostrar(false);
    // manifiesto
    const mr = manifesto.getBoundingClientRect();
    const mp = clamp(-mr.top / (mr.height - vh), 0, 1);
    const enc = Math.floor(mp * 1.15 * palabras.length);
    palabras.forEach((w, i) => w.classList.toggle("on", i < enc));
  }
  window.addEventListener("scroll", () => requestAnimationFrame(onScroll), { passive: true });
  window.addEventListener("resize", onScroll);

  /* =========================================================
   * Vistas internas: categoría y artista (#/c/<cat>/<artista>)
   * ========================================================= */
  const view = $("#view"), viewBody = $("#viewBody"), viewBack = $("#viewBack");
  let scrollAntes = 0;
  function origen(e) {
    view.style.setProperty("--ox", e.clientX + "px");
    view.style.setProperty("--oy", e.clientY + "px");
  }
  function abrirVista() {
    if (!view.classList.contains("is-open")) {
      scrollAntes = window.scrollY;
      view.classList.add("is-open");
      view.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    }
  }
  function cerrarVista() {
    view.classList.remove("is-open");
    view.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    $$("video", viewBody).forEach((v) => v.pause());
  }
  function router() {
    if (!data) return;
    view.onscroll = null; // la barra de lectura solo vive en las crónicas
    const mb = location.hash.match(/^#\/blog\/([^/]+)/);
    if (mb) {
      const post = publicados().find((b) => b.id === decodeURIComponent(mb[1]));
      if (!post) { location.hash = "#blog"; return; }
      vistaPost(post);
      viewBack.querySelector("span").textContent = "Blog";
      viewBack.onclick = () => (location.hash = "#blog");
      abrirVista();
      view.scrollTop = 0;
      return;
    }
    const m = location.hash.match(/^#\/c\/([^/]+)(?:\/([^/]+))?/);
    if (!m) { if (view.classList.contains("is-open")) cerrarVista(); return; }
    const cat = data.categorias.find((c) => c.id === decodeURIComponent(m[1]));
    if (!cat) { location.hash = "#portafolio"; return; }
    if (m[2]) {
      const lista = cat.artistas && cat.artistas.length ? cat.artistas : cat.tipo === "deportes" ? [] : artistasDemo();
      const art = lista.find((a) => a.id === decodeURIComponent(m[2]));
      if (!art) { location.hash = `#/c/${cat.id}`; return; }
      vistaArtista(cat, art);
      viewBack.querySelector("span").textContent = cat.nombre;
      viewBack.onclick = () => (location.hash = `#/c/${cat.id}`);
    } else {
      cat.tipo === "deportes" ? vistaDeportes(cat) : cat.tipo === "artistas" ? vistaArtistas(cat) : vistaGeneral(cat);
      viewBack.querySelector("span").textContent = "Portafolio";
      viewBack.onclick = () => (location.hash = "#portafolio");
    }
    abrirVista();
    view.scrollTop = 0;
  }
  $("#viewClose").addEventListener("click", () => (location.hash = "#portafolio"));
  window.addEventListener("hashchange", () => {
    router();
    const destino = { "#portafolio": "#portafolio", "#blog": "#blog" }[location.hash];
    if (destino && !view.classList.contains("is-open")) {
      requestAnimationFrame(() => $(destino).scrollIntoView({ behavior: "instant" }));
    }
  });

  // Índice de artistas (Conciertos)
  function vistaArtistas(cat) {
    const reales = cat.artistas || [];
    const lista = reales.length ? reales : artistasDemo();
    viewBody.innerHTML = `
      <div class="artists">
        <div class="artists__stage" id="stage"></div>
        <div class="artists__side">
          <p class="artists__label">${esc(cat.nombre)} — ${lista.length} artistas${reales.length ? "" : " (ejemplo)"}</p>
          <ul class="artists__list" id="artList"></ul>
          <p class="artists__cta">${fine ? "Pasá el mouse por un nombre · clic para ver la galería" : "Tocá un nombre para ver la galería"}</p>
        </div>
        <div class="artists__big" id="artBig"></div>
      </div>`;
    const stage = $("#stage", viewBody), ul = $("#artList", viewBody), big = $("#artBig", viewBody);
    const medios = lista.map((a, i) => {
      const el = medio(a.portada || (a.fotos || [])[0], { fondo: a._seed ?? i * 5 + 3, w: 800, h: 1000, lazy: false });
      stage.appendChild(el);
      return el;
    });
    const activar = (i) => {
      medios.forEach((m, k) => {
        m.classList.toggle("is-on", k === i);
        if (m.tagName === "VIDEO") k === i ? m.play().catch(() => {}) : m.pause();
      });
      $$("button", ul).forEach((b, k) => b.classList.toggle("is-on", k === i));
      big.textContent = lista[i].nombre;
    };
    lista.forEach((a, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.innerHTML = `${esc(a.nombre)}<small>${esc([a.lugar, a.fecha].filter(Boolean).join(" · ") || `${(a.fotos || []).length} fotos`)}</small>`;
      b.addEventListener("mouseenter", () => activar(i));
      b.addEventListener("focus", () => activar(i));
      b.addEventListener("click", () => (location.hash = `#/c/${cat.id}/${a.id}`));
      li.appendChild(b);
      ul.appendChild(li);
    });
    stage.addEventListener("click", () => {
      const i = medios.findIndex((m) => m.classList.contains("is-on"));
      if (i >= 0) location.hash = `#/c/${cat.id}/${lista[i].id}`;
    });
    stage.dataset.cursor = "";
    activar(0);
  }

  // Detalle de un artista
  function vistaArtista(cat, a) {
    const fotos = a.fotos || [];
    viewBody.innerHTML = `
      <div class="artist__hero" id="artHero">
        <div class="artist__info">
          <h2 class="view__title">${esc(a.nombre)}</h2>
          ${a.division ? `<p class="artist__meta">${esc([a.division, [a.torneo, a.anio].filter(Boolean).join(" "), a.jornada].filter(Boolean).join(" · "))}</p>` : ""}
          <p class="artist__meta">${esc([a.lugar, a.division && a.fecha ? fechaDep(a.fecha) : a.fecha, `${fotos.length} archivos`].filter(Boolean).join(" · "))}</p>
        </div>
      </div>
      <div class="grid" id="grid"></div>`;
    const hero = $("#artHero", viewBody);
    hero.prepend(medio(a.portada || fotos[0], { fondo: a._seed ?? 3, w: 1600, h: 900, autoplay: true, lazy: false }));
    if (a.demo) {
      rejilla(Array.from({ length: 9 }, (_, i) => ({ ref: null, titulo: a.nombre, seed: (a._seed || 0) + i * 3, demo: true })));
    } else if (!fotos.length) {
      $("#grid", viewBody).outerHTML = `<div class="view__empty"><strong>Galería en camino</strong>Pronto habrá fotos de ${esc(a.nombre)}.</div>`;
    } else {
      rejilla(fotos.map((f) => ({ ref: f, titulo: a.nombre })));
    }
  }

  // Deportes: división → torneo → partidos

  const fechaDep = (iso) => { const d = new Date(iso + "T12:00:00"); return isNaN(d) ? iso : d.toLocaleDateString("es-CR", { day: "numeric", month: "short", year: "numeric" }); };
  const filtroDep = {};
  function vistaDeportes(cat) {
    const D = H.deporte || { ordenJornada: () => 0, claveTorneo: (a) => `${a.torneo || ""} ${a.anio || ""}`.trim(), ordenTorneo: () => 0 };
    const partidos = cat.artistas || [];
    const divs = [...(cat.divisiones || [])];
    partidos.forEach((a) => a.division && !divs.includes(a.division) && divs.push(a.division));
    const conPartidos = divs.filter((d) => partidos.some((a) => a.division === d));
    const f = (filtroDep[cat.id] = filtroDep[cat.id] || {});
    if (!conPartidos.includes(f.div)) f.div = conPartidos[0];
    const pintarDep = () => {
      const ps = partidos.filter((a) => a.division === f.div);
      const torneos = [...new Set(ps.map(D.claveTorneo))].sort((x, y) => D.ordenTorneo(x) - D.ordenTorneo(y));
      if (!torneos.includes(f.torneo)) f.torneo = torneos[0];
      const lista = ps.filter((a) => D.claveTorneo(a) === f.torneo).sort((x, y) => D.ordenJornada(x.jornada) - D.ordenJornada(y.jornada));
      $("#depTorneos", viewBody).innerHTML = torneos.map((t) => `<button class="dep__chip ${t === f.torneo ? "is-on" : ""}" data-t="${esc(t)}">${esc(t)}</button>`).join("");
      const grid = $("#depGrid", viewBody);
      grid.innerHTML = "";
      lista.forEach((a, i) => {
        const b = document.createElement("button");
        b.className = "dep__card";
        b.dataset.cursor = "";
        b.style.transitionDelay = (i % 3) * 0.06 + "s";
        const n = (a.fotos || []).length;
        b.innerHTML = `<span class="dep__media"></span>
          <span class="dep__info">
            ${a.jornada ? `<span class="dep__jornada">${esc(a.jornada)}</span>` : ""}
            <span class="dep__vs"><span>${esc(a.local || "")}</span><i>vs</i><span>${esc(a.visitante || "")}</span></span>
            <small>${esc([a.lugar, a.fecha ? fechaDep(a.fecha) : "", n ? `${n} ${n === 1 ? "foto" : "fotos"}` : ""].filter(Boolean).join(" · "))}</small>
          </span>`;
        b.querySelector(".dep__media").appendChild(medio(a.portada || (a.fotos || [])[0], { fondo: i * 7 + 2, w: 800, h: 600 }));
        b.addEventListener("click", (e) => { origen(e); location.hash = `#/c/${cat.id}/${a.id}`; });
        grid.appendChild(b);
        requestAnimationFrame(() => b.classList.add("is-visible"));
      });
      $$("[data-t]", viewBody).forEach((x) => x.addEventListener("click", () => { f.torneo = x.dataset.t; pintarDep(); }));
    };
    viewBody.innerHTML = `
      <div class="view__head">
        <h2 class="view__title">${esc(cat.nombre)}</h2>
        ${cat.descripcion ? `<p class="view__desc">${esc(cat.descripcion)}</p>` : ""}
        <p class="view__count">${partidos.length} ${partidos.length === 1 ? "partido" : "partidos"} · ${fotosCat(cat).length} archivos</p>
      </div>
      ${conPartidos.length ? `
        <div class="dep__tabs" role="tablist">${conPartidos.map((d) => `<button role="tab" class="dep__tab ${d === f.div ? "is-on" : ""}" data-d="${esc(d)}">${esc(d)}</button>`).join("")}</div>
        <div class="dep__torneos" id="depTorneos"></div>
        <div class="dep__grid" id="depGrid"></div>`
      : `<div class="view__empty"><strong>Galería en camino</strong>Pronto habrá partidos de ${esc(divs.join(" y ").toLowerCase() || "fútbol")}.</div>`}`;
    if (!conPartidos.length) return;
    $$("[data-d]", viewBody).forEach((x) => x.addEventListener("click", () => {
      f.div = x.dataset.d; f.torneo = null;
      $$("[data-d]", viewBody).forEach((y) => y.classList.toggle("is-on", y === x));
      pintarDep();
    }));
    pintarDep();
  }

  // Categoría general (Retratos, Actividades, …)
  function vistaGeneral(cat) {
    const fotos = cat.fotos || [];
    viewBody.innerHTML = `
      <div class="view__head">
        <h2 class="view__title">${esc(cat.nombre)}</h2>
        ${cat.descripcion ? `<p class="view__desc">${esc(cat.descripcion)}</p>` : ""}
        <p class="view__count">${fotos.length} archivos</p>
      </div>
      ${fotos.length ? '<div class="grid" id="grid"></div>' : `<div class="view__empty"><strong>Galería en camino</strong>Pronto habrá fotos de ${esc(cat.nombre.toLowerCase())}.</div>`}`;
    if (fotos.length) rejilla(fotos.map((f) => ({ ref: f, titulo: cat.nombre })));
  }

  const gio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-visible"); gio.unobserve(e.target); } }), { root: view, rootMargin: "0px 0px -5% 0px" });
  const ratios = [[600, 800], [800, 600], [600, 900], [700, 700], [640, 800], [900, 600]];
  function rejilla(items) {
    const grid = $("#grid", viewBody);
    const lista = items.map((it, i) => {
      const [w, h] = ratios[i % ratios.length];
      return { url: H.url(it.ref) || H.escenario(it.seed ?? i, w, h), tipo: it.ref?.tipo || "img", titulo: it.titulo };
    });
    items.forEach((it, i) => {
      const fig = document.createElement("figure");
      fig.className = "grid__item";
      fig.dataset.cursor = "";
      fig.style.transitionDelay = (i % 3) * 0.07 + "s";
      const [w, h] = ratios[i % ratios.length];
      const el = medio(it.ref, { fondo: it.seed ?? i, w, h });
      fig.appendChild(el);
      if (el.tagName === "VIDEO") {
        fig.insertAdjacentHTML("beforeend", '<span class="grid__play">▶ VIDEO</span>');
        fig.addEventListener("mouseenter", () => el.play().catch(() => {}));
        fig.addEventListener("mouseleave", () => el.pause());
      }
      if (it.demo) fig.insertAdjacentHTML("beforeend", '<span class="badge-demo">Ejemplo</span>');
      fig.addEventListener("click", () => abrirLb(lista, i));
      grid.appendChild(fig);
      gio.observe(fig);
    });
  }

  /* =========================================================
   * Lightbox con flash
   * ========================================================= */
  const lb = $("#lightbox"), lbMedia = $("#lbMedia"), lbCap = $("#lbCaption"), flash = $("#flash");
  let lbLista = [], lbI = 0;
  function mostrar(i) {
    lbI = i;
    const it = lbLista[i];
    lbMedia.innerHTML = "";
    if (it.tipo === "video") {
      const v = document.createElement("video");
      v.src = it.url; v.controls = true; v.autoplay = true; v.playsInline = true;
      lbMedia.appendChild(v);
    } else {
      const img = new Image();
      img.src = it.url; img.alt = it.titulo || "";
      lbMedia.appendChild(img);
    }
    lbCap.textContent = `${it.titulo || ""}  ·  ${i + 1} / ${lbLista.length}`;
  }
  function abrirLb(lista, i) {
    lbLista = lista;
    if (!reduce) { flash.classList.remove("is-on"); void flash.offsetWidth; flash.classList.add("is-on"); }
    mostrar(i);
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    $("#lbPrev").hidden = $("#lbNext").hidden = lista.length < 2;
  }
  function cerrarLb() {
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lbMedia.innerHTML = "";
  }
  const paso = (d) => lbLista.length > 1 && mostrar((lbI + d + lbLista.length) % lbLista.length);
  $("#lbClose").addEventListener("click", cerrarLb);
  $("#lbPrev").addEventListener("click", (e) => { e.stopPropagation(); paso(-1); });
  $("#lbNext").addEventListener("click", (e) => { e.stopPropagation(); paso(1); });
  lb.addEventListener("click", (e) => { if (e.target === lb) cerrarLb(); });
  document.addEventListener("keydown", (e) => {
    if (lb.classList.contains("is-open")) {
      if (e.key === "Escape") cerrarLb();
      if (e.key === "ArrowLeft") paso(-1);
      if (e.key === "ArrowRight") paso(1);
    } else if (e.key === "Escape" && view.classList.contains("is-open")) {
      viewBack.click();
    }
  });
  let tx = null;
  lb.addEventListener("touchstart", (e) => (tx = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", (e) => {
    if (tx === null) return;
    const dx = e.changedTouches[0].clientX - tx;
    if (Math.abs(dx) > 50) paso(dx < 0 ? 1 : -1);
    tx = null;
  });

  /* =========================================================
   * Cursor visor
   * ========================================================= */
  const cursor = $("#cursor");
  if (fine) {
    let cx = -200, cy = -200, tx2 = -200, ty2 = -200;
    window.addEventListener("pointermove", (e) => {
      tx2 = e.clientX; ty2 = e.clientY;
      cursor.classList.toggle("is-on", !!e.target.closest("[data-cursor]") && !lb.classList.contains("is-open"));
    }, { passive: true });
    (function mover() {
      cx += (tx2 - cx) * 0.2; cy += (ty2 - cy) * 0.2;
      cursor.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      requestAnimationFrame(mover);
    })();
  }

  /* =========================================================
   * Entradas + contadores + formulario
   * ========================================================= */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  $$(".section__head, .about__media, .about__text, .contact__box, .contact__pill, .panels, .table").forEach((el) => { el.classList.add("reveal"); io.observe(el); });
  const countIo = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const el = e.target, end = +el.dataset.count, s = performance.now();
    const tick = (t) => { const p = Math.min((t - s) / 1400, 1); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    countIo.unobserve(el);
  }));
  $$("[data-count]").forEach((el) => countIo.observe(el));

  const WHATSAPP = H.WHATSAPP;
  $("#contactForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const msg = `¡Hola HDZVisuals! 👋\n\n*Nombre:* ${d.get("nombre")}\n*Tipo:* ${d.get("tipo")}\n` +
      (d.get("fecha") ? `*Fecha:* ${d.get("fecha")}\n` : "") + (d.get("lugar") ? `*Lugar:* ${d.get("lugar")}\n` : "") +
      (d.get("mensaje") ? `\n${d.get("mensaje")}` : "");
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  });
  $("#year").textContent = new Date().getFullYear();

  /* =========================================================
   * Agenda de próximos eventos
   * ========================================================= */
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const TIPOS_EV = { concierto: "Concierto", futbol: "Fútbol", deporte: "Deporte", retrato: "Sesión", actividad: "Actividad", otro: "Evento" };
  const proximos = () =>
    (data?.eventos || []).filter((e) => e.publico !== false && e.fecha && e.fecha >= hoyISO())
      .sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || "")));
  function fechaLarga(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("es-CR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function ics(e) {
    const f = e.fecha.replace(/-/g, "");
    const [hh, mm] = (e.hora || "20:00").split(":");
    const ini = `${f}T${hh}${mm}00`;
    const finH = String((+hh + 3) % 24).padStart(2, "0");
    const lim = (t) => String(t || "").replace(/[,;\\]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HDZVisuals//Agenda//ES", "BEGIN:VEVENT",
      `UID:${e.id}@hdzvisuals`, `DTSTART;TZID=America/Costa_Rica:${ini}`, `DTEND;TZID=America/Costa_Rica:${f}T${finH}${mm}00`,
      `SUMMARY:${lim(e.nombre)}`, `LOCATION:${lim([e.lugar, e.ciudad].filter(Boolean).join(", "))}`,
      `DESCRIPTION:${lim(e.nota || "")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    return URL.createObjectURL(new Blob([txt], { type: "text/calendar" }));
  }
  function renderAgenda() {
    const cont = $("#agendaList");
    if (!cont) return;
    const lista = proximos();
    cont.innerHTML = "";
    lista.forEach((e, i) => {
      const [, m, d] = e.fecha.split("-").map(Number);
      const art = document.createElement("article");
      art.className = "ev";
      art.style.setProperty("--c", COLORES[i % COLORES.length]);
      const enlace = /^https?:\/\//i.test(e.enlace || "") ? e.enlace : "";
      art.innerHTML = `
        <div class="ev__date"><b>${d}</b><span>${MESES[m - 1]}</span></div>
        <div class="ev__info">
          <span class="ev__tipo">${esc(TIPOS_EV[e.tipo] || "Evento")}</span>
          <h3>${esc(e.nombre)}</h3>
          <p>${esc([e.lugar, e.ciudad].filter(Boolean).join(" · "))}${e.hora ? ` · ${esc(e.hora)}` : ""}</p>
          ${e.nota ? `<p class="ev__nota">${esc(e.nota)}</p>` : ""}
        </div>
        <div class="ev__acc">
          ${enlace ? `<a class="btn btn--sm" href="${esc(enlace)}" target="_blank" rel="noopener">Entradas</a>` : ""}
          <a class="btn btn--sm btn--ghost" download="${esc(H.slug(e.nombre))}.ics">+ Calendario</a>
        </div>`;
      art.querySelector("[download]").addEventListener("click", function () { this.href = ics(e); });
      cont.appendChild(art);
    });
  }

  /* =========================================================
   * Blog
   * ========================================================= */
  const TIPOS_POST = { concierto: "Concierto", futbol: "Fútbol", otro: "Otro" };
  let filtroBlog = "todos";
  const publicados = () =>
    (data?.blog || []).filter((b) => b.publicado)
      .sort((a, b) => (b.destacado ? 1 : 0) - (a.destacado ? 1 : 0) || (b.fecha || b.creado || "").localeCompare(a.fecha || a.creado || ""));
  const detalleEvento = (b) => {
    if (b.tipo === "futbol") {
      const eq = [b.local, b.visitante].filter(Boolean).join(" vs ");
      return [eq, b.marcador ? `Marcador ${b.marcador}` : "", b.competicion].filter(Boolean);
    }
    if (b.tipo === "concierto") return [b.artista, b.gira].filter(Boolean);
    return [b.protagonista].filter(Boolean);
  };
  const ICB = {
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    wa: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>',
  };
  const icb = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICB[k]}</svg>`;
  const minutosLectura = (b) => Math.max(1, Math.round((`${b.resumen || ""} ${b.contenido || ""}`.trim().split(/\s+/).length) / 200));
  const fechaCortaPost = (iso) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("es-CR", { day: "numeric", month: "short", year: "numeric" }).replace(".", "") : "");

  function renderBlog() {
    const cont = $("#posts"), filtros = $("#blogFiltros");
    if (!cont) return;
    const todos = publicados();
    const tipos = ["todos", ...Object.keys(TIPOS_POST).filter((t) => todos.some((b) => b.tipo === t))];
    if (!tipos.includes(filtroBlog)) filtroBlog = "todos";
    filtros.innerHTML = tipos.length > 2 ? tipos.map((t) => `<button class="filter ${t === filtroBlog ? "is-active" : ""}" data-f="${t}">${t === "todos" ? "Todas" : TIPOS_POST[t]}</button>`).join("") : "";
    $$("[data-f]", filtros).forEach((b) => b.addEventListener("click", () => { filtroBlog = b.dataset.f; renderBlog(); }));
    cont.innerHTML = "";
    const lista = todos.filter((b) => filtroBlog === "todos" || b.tipo === filtroBlog);
    lista.forEach((b, i) => {
      const grande = i === 0;
      const a = document.createElement("a");
      a.className = grande ? "bp bp--hero" : "bp";
      a.href = `#/blog/${encodeURIComponent(b.id)}`;
      a.dataset.cursor = "";
      const media = document.createElement("div");
      media.className = "bp__media";
      const el = medio(b.portada || (b.fotos || [])[0], { fondo: i * 3 + 11, w: grande ? 1600 : 800, h: grande ? 900 : 1000 });
      H.aplicarFoco(el, b.portadaFoco);
      if (el.tagName === "VIDEO") { a.addEventListener("mouseenter", () => reproducir(el)); a.addEventListener("mouseleave", () => el.pause()); }
      media.appendChild(el);
      a.appendChild(media);
      const det = detalleEvento(b);
      const nf = (b.fotos || []).length;
      a.insertAdjacentHTML("beforeend", `
        <div class="bp__shade"></div>
        <div class="bp__body">
          <p class="bp__kicker"><span class="bp__tipo">${grande ? (b.destacado ? "Crónica destacada" : "Última crónica") : esc(TIPOS_POST[b.tipo] || "Crónica")}</span>
            <span>${esc(fechaCortaPost(b.fecha))}</span>${b.lugar ? `<span class="bp__dot">${icb("pin")}${esc(b.lugar)}</span>` : ""}</p>
          <h3 class="bp__title">${esc(b.titulo)}</h3>
          ${grande && b.resumen ? `<p class="bp__res">${esc(b.resumen)}</p>` : det.length && !grande ? `<p class="bp__det">${esc(det.join(" · "))}</p>` : ""}
          <p class="bp__foot">
            ${nf ? `<span>${icb("cam")} ${nf} ${nf === 1 ? "foto" : "fotos"}</span>` : ""}
            <span>${icb("clock")} ${minutosLectura(b)} min</span>
            <span class="bp__cta">Leer crónica ${icb("arrow")}</span>
          </p>
        </div>`);
      a.addEventListener("click", (e) => origen(e));
      cont.appendChild(a);
    });
  }

  function vistaPost(b) {
    const fotos = b.fotos || [];
    const det = detalleEvento(b);
    const parrafos = String(b.contenido || "").split(/\n{2,}|\r\n\r\n/).map((t) => t.trim()).filter(Boolean);
    const enlace = location.origin && location.origin !== "null" ? `${location.origin}${location.pathname}#/blog/${encodeURIComponent(b.id)}` : "";
    const wa = `https://wa.me/?text=${encodeURIComponent(`${b.titulo} — HDZVisuals${enlace ? "\n" + enlace : ""}`)}`;
    const cotizar = `https://wa.me/${H.WHATSAPP}?text=${encodeURIComponent(`¡Hola HDZVisuals! Vi la crónica «${b.titulo}» y quiero cotizar la cobertura de mi evento.`)}`;
    const otras = publicados().filter((x) => x.id !== b.id).slice(0, 3);
    const ficha = [
      b.fecha && ["Fecha", fechaLarga(b.fecha)],
      b.lugar && ["Lugar", b.lugar],
      b.tipo === "concierto" && b.artista && ["Artista", b.artista],
      b.tipo === "concierto" && b.gira && ["Gira", b.gira],
      b.tipo === "concierto" && b.teloneros && ["Teloneros", b.teloneros],
      b.tipo === "futbol" && (b.local || b.visitante) && ["Partido", [b.local, b.visitante].filter(Boolean).join(" vs ")],
      b.tipo === "futbol" && b.competicion && ["Competición", b.competicion],
      b.tipo !== "concierto" && b.tipo !== "futbol" && b.protagonista && ["Protagonista", b.protagonista],
      b.productora && [b.tipo === "futbol" ? "Organiza" : "Productora", b.productora],
    ].filter(Boolean);
    viewBody.innerHTML = `
      <div class="rp"><span id="rpBar"></span></div>
      <article class="cr">
        <header class="cr__hero" id="postHero">
          <div class="cr__shade"></div>
          <div class="cr__intro">
            <p class="cr__kicker"><span class="bp__tipo">${esc(TIPOS_POST[b.tipo] || "Crónica")}</span>${det.length ? `<span>${esc(det.join(" · "))}</span>` : ""}</p>
            <h2 class="cr__title">${esc(b.titulo)}</h2>
            <p class="cr__meta">
              ${b.fecha ? `<span>${icb("cal")} ${esc(fechaLarga(b.fecha))}</span>` : ""}
              ${b.lugar ? `<span>${icb("pin")} ${esc(b.lugar)}</span>` : ""}
              <span>${icb("clock")} ${minutosLectura(b)} min de lectura</span>
              ${fotos.length ? `<span>${icb("cam")} ${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"}</span>` : ""}
            </p>
            ${b.tipo === "futbol" && b.marcador ? `<p class="cr__score"><span>${esc(b.local || "Local")}</span><b>${esc(b.marcador)}</b><span>${esc(b.visitante || "Visitante")}</span></p>` : ""}
          </div>
          <span class="cr__scroll">${icb("arrow")}</span>
        </header>

        <div class="cr__body">
          <div class="cr__text">
            ${b.resumen ? `<p class="cr__lead">${esc(b.resumen)}</p>` : ""}
            ${parrafos.map((t, i) => `<p class="${i === 0 ? "cr__first" : ""}">${esc(t).replace(/\n/g, "<br>")}</p>`).join("")}
            ${(b.etiquetas || []).length ? `<p class="cr__tags">${b.etiquetas.map((t) => `<span>#${esc(t)}</span>`).join("")}</p>` : ""}
          </div>
          <aside class="cr__ficha">
            <p class="cr__fichaT">Ficha del evento</p>
            ${ficha.map(([k, v]) => `<p><small>${esc(k)}</small>${esc(v)}</p>`).join("")}
            ${b.tipo === "futbol" && b.marcador ? `<p><small>Marcador</small><b class="article__marcador">${esc(b.marcador)}</b></p>` : ""}
            <div class="cr__share">
              <a class="btn btn--sm btn--ghost" href="${wa}" target="_blank" rel="noopener">${icb("wa")} Compartir</a>
              ${enlace ? `<button class="btn btn--sm btn--ghost" id="copiarLink" type="button">${icb("link")} Copiar enlace</button>` : ""}
            </div>
          </aside>
        </div>

        ${fotos.length ? `
          <section class="cr__gal">
            <div class="cr__galHead"><p class="eyebrow">Galería</p><h3>Desde el foso · ${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"}</h3><p class="cr__galSub">Tocá cualquier foto para verla en grande.</p></div>
            <div class="grid" id="grid"></div>
          </section>` : ""}

        <section class="cr__cta">
          <p class="eyebrow">¿Tenés un show o un partido?</p>
          <h3>Contá tu historia con fotos como estas</h3>
          <a class="btn" href="${cotizar}" target="_blank" rel="noopener">${icb("wa")} Cotizar por WhatsApp</a>
        </section>

        ${otras.length ? `
          <section class="cr__more">
            <div class="cr__galHead"><p class="eyebrow">Seguí leyendo</p><h3>Más crónicas</h3></div>
            <div class="posts posts--more" id="masCronicas"></div>
          </section>` : ""}
      </article>`;
    const hero = $("#postHero", viewBody);
    const portadaEl = medio(b.portada || fotos[0], { fondo: 11, w: 1600, h: 900, autoplay: true, lazy: false, full: true });
    H.aplicarFoco(portadaEl, b.portadaFoco);
    hero.prepend(portadaEl);
    if (fotos.length) rejilla(fotos.map((f) => ({ ref: f, titulo: b.titulo })));
    // Más crónicas
    const mas = $("#masCronicas", viewBody);
    otras.forEach((o, i) => {
      const a = document.createElement("a");
      a.className = "bp";
      a.href = `#/blog/${encodeURIComponent(o.id)}`;
      const media = document.createElement("div");
      media.className = "bp__media";
      const elO = medio(o.portada || (o.fotos || [])[0], { fondo: i * 3 + 21, w: 800, h: 1000 });
      H.aplicarFoco(elO, o.portadaFoco);
      media.appendChild(elO);
      a.appendChild(media);
      a.insertAdjacentHTML("beforeend", `<div class="bp__shade"></div><div class="bp__body"><p class="bp__kicker"><span class="bp__tipo">${esc(TIPOS_POST[o.tipo] || "Crónica")}</span><span>${esc(fechaCortaPost(o.fecha))}</span></p><h3 class="bp__title">${esc(o.titulo)}</h3><p class="bp__foot"><span class="bp__cta">Leer ${icb("arrow")}</span></p></div>`);
      mas.appendChild(a);
    });
    // Copiar enlace
    $("#copiarLink", viewBody)?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      try { await navigator.clipboard.writeText(enlace); btn.lastChild.textContent = " ¡Copiado!"; } catch { prompt("Copiá el enlace:", enlace); }
      setTimeout(() => { btn.lastChild.textContent = " Copiar enlace"; }, 2000);
    });
    // Barra de progreso de lectura y zoom suave de la portada
    const bar = $("#rpBar", viewBody);
    const art = $(".cr", viewBody);
    const alScroll = () => {
      const max = art.offsetHeight - view.clientHeight;
      bar.style.width = `${Math.min(100, Math.max(0, (view.scrollTop / Math.max(1, max)) * 100))}%`;
      hero.style.setProperty("--py", `${Math.min(view.scrollTop, hero.offsetHeight) * 0.35}px`);
    };
    view.onscroll = alScroll;
    alScroll();
  }

  /* =========================================================
   * Secciones activables (se cambian desde el panel oculto)
   * ========================================================= */
  H.SECCIONES = [
    ["manifiesto", "Frase «HDZVisuals es el espacio…»"],
    ["momentos", "Momentos (polaroids)"],
    ["sobreMi", "Sobre mí"],
    ["servicios", "Servicios"],
    ["contacto", "Contacto + botón «Cotizar»"],
    ["agenda", "Agenda de próximos eventos (se oculta sola si no hay eventos)"],
    ["blog", "Blog (se oculta solo si no hay publicaciones)"],
    ["whatsapp", "Botón flotante de WhatsApp"],
  ];
  H.secciones = (d) => {
    const s = {};
    H.SECCIONES.forEach(([k]) => (s[k] = true));
    return Object.assign(s, window.HDZ_SECCIONES || {}, (d && d.secciones) || {});
  };
  function aplicarSecciones() {
    const s = H.secciones(data);
    const hay = { agenda: proximos().length > 0, blog: publicados().length > 0 };
    $$("[data-seccion]").forEach((el) => (el.hidden = !s[el.dataset.seccion] || (el.dataset.siHay && !hay[el.dataset.siHay])));
  }

  // «Sobre mí»: textos y foto editables desde el panel (si no hay nada guardado, queda lo del HTML)
  const SOBRE_ORIGINAL = {};
  function renderSobre() {
    const ids = ["sobreEtiqueta", "sobreTitulo", "sobreTexto", "sobreBadge", "sobreBadgeTxt"];
    ids.forEach((id) => { const el = document.getElementById(id); if (el && !(id in SOBRE_ORIGINAL)) SOBRE_ORIGINAL[id] = el.innerHTML; });
    const img = document.getElementById("sobreFoto");
    if (img && !SOBRE_ORIGINAL.foto) SOBRE_ORIGINAL.foto = img.getAttribute("src");
    const s = data.sobre || {};
    const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const lineas = (t) => e(t).replace(/\n/g, "<br />");
    const poner = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v && String(v).trim() ? v : SOBRE_ORIGINAL[id]; };
    poner("sobreEtiqueta", s.etiqueta && e(s.etiqueta));
    poner("sobreTitulo", s.titulo && lineas(s.titulo));
    poner("sobreTexto", s.texto && s.texto.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${lineas(x)}</p>`).join(""));
    poner("sobreBadge", s.badge && e(s.badge));
    poner("sobreBadgeTxt", s.badgeTxt && lineas(s.badgeTxt));
    const badge = document.querySelector(".about__badge");
    if (badge) badge.hidden = s.badgeOculto === true;
    if (img) {
      const url = s.foto ? H.url(s.foto) : "";
      const nuevo = url || SOBRE_ORIGINAL.foto;
      if (img.getAttribute("src") !== nuevo) img.src = nuevo;
      if (s.foco) H.aplicarFoco ? H.aplicarFoco(img, s.foco) : null;
    }
  }

  /* =========================================================
   * Render general (también lo llama el panel de administración)
   * ========================================================= */
  H.render = (nuevo) => {
    if (nuevo) data = nuevo;
    aplicarSecciones();
    renderIntro();
    renderMarquee();
    renderPaneles();
    renderMomentos();
    renderServicios();
    renderSobre();
    renderCollage();
    renderTipos();
    renderAgenda();
    renderBlog();
    dibujarHilo();
    onScroll();
    if (view.classList.contains("is-open")) router();
  };

  (async () => {
    data = await H.cargar();
    await H.resolver(data);
    H.data = data;
    H.render();
    datosListos = true;
    router();
    setTimeout(() => document.dispatchEvent(new CustomEvent("hdz:listo")), 0);
  })();
})();
