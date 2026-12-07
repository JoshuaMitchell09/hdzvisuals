(() => {
  const CARPETA = "assets/conciertos/";
  const fotos = (window.FOTOS || []).filter((f) => f && f.archivo);
  const hayFotos = fotos.length > 0;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const urlFoto = (f) => CARPETA + encodeURI(f.archivo);

  /* =========================================================
   * Ilustraciones de escenario (se usan mientras no haya fotos)
   * ========================================================= */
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
  // Devuelve la imagen n: foto real si existe, si no, ilustración
  const imagen = (n, w, h) => (hayFotos ? urlFoto(fotos[n % fotos.length]) : escenario(n + 1, w, h));

  /* =========================================================
   * Pantalla de carga
   * ========================================================= */
  const loader = $("#loader");
  const loaderCount = $("#loaderCount");
  const loaderMsg = $("#loaderMsg");
  const mensajes = ["Prueba de sonido…", "Encendiendo luces…", "Afinando guitarras…", "¡Showtime!"];
  const MIN = reduce ? 200 : 2000;
  const t0 = performance.now();
  let cargado = false;
  window.addEventListener("load", () => (cargado = true));
  setTimeout(() => (cargado = true), 4000);
  (function tickLoader(t) {
    const p = clamp((t - t0) / MIN, 0, cargado ? 1 : 0.92);
    loaderCount.textContent = Math.round(p * 100);
    loaderMsg.textContent = mensajes[Math.min(mensajes.length - 1, Math.floor(p * mensajes.length))];
    if (p < 1) return requestAnimationFrame(tickLoader);
    setTimeout(listo, 250);
  })(t0);
  function listo() {
    loader.classList.add("is-done");
    document.body.classList.remove("is-loading");
    document.body.classList.add("is-ready");
    setTimeout(() => loader.remove(), 1400);
    iniciarTypewriter();
  }

  /* =========================================================
   * Nav
   * ========================================================= */
  const nav = $("#nav");
  const toggle = $("#navToggle");
  const links = $("#navLinks");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", open);
  });
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      links.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
    })
  );

  /* =========================================================
   * Hero: tarjetas 3D que vuelan hacia la cámara
   * ========================================================= */
  const heroCards = $("#heroCards");
  const space = $("#heroSpace");
  const NUM = window.innerWidth < 700 ? 9 : 15;
  const ZMIN = -2600, ZMAX = 700;
  const tarjetas = [];
  function posicion(c) {
    const W = window.innerWidth, Hh = window.innerHeight;
    let x, y, tries = 0;
    do {
      x = (Math.random() * 2 - 1) * W * 0.62;
      y = (Math.random() * 2 - 1) * Hh * 0.5;
      tries++;
    } while (Math.abs(x) < W * 0.2 && Math.abs(y) < Hh * 0.28 && tries < 20);
    c.x = x; c.y = y;
    c.rz = (Math.random() - 0.5) * 18;
    c.ry = -Math.sign(x) * (10 + Math.random() * 18);
  }
  for (let i = 0; i < NUM; i++) {
    const el = document.createElement("div");
    el.className = "fcard";
    const img = new Image();
    img.src = imagen(i, 300, 400);
    img.alt = "";
    el.appendChild(img);
    space.appendChild(el);
    const c = { el, z: ZMIN + ((ZMAX - ZMIN) * i) / NUM, speed: 2.2 + Math.random() * 1.4 };
    posicion(c);
    tarjetas.push(c);
  }
  let mx = 0, my = 0, smx = 0, smy = 0, heroVisible = true;
  window.addEventListener("pointermove", (e) => {
    mx = e.clientX / window.innerWidth - 0.5;
    my = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });
  new IntersectionObserver(([e]) => (heroVisible = e.isIntersecting)).observe(heroCards);
  function animarHero() {
    if (heroVisible) {
      smx += (mx - smx) * 0.05;
      smy += (my - smy) * 0.05;
      space.style.transform = `rotateY(${smx * 14}deg) rotateX(${-smy * 10}deg)`;
      for (const c of tarjetas) {
        if (!reduce) c.z += c.speed;
        if (c.z > ZMAX) { c.z = ZMIN; posicion(c); }
        const fadeIn = clamp((c.z - ZMIN) / 600, 0, 1);
        const fadeOut = clamp((ZMAX - c.z) / 500, 0, 1);
        // Atenuar las tarjetas que pasan detrás del texto central
        const k = 900 / Math.max(120, 900 - c.z);
        const px = Math.abs(c.x * k) / (window.innerWidth * 0.36);
        const py = Math.abs(c.y * k) / (window.innerHeight * 0.36);
        const centro = clamp(Math.max(px, py) * 1.6 - 0.6, 0.12, 1);
        c.el.style.opacity = (Math.min(fadeIn, fadeOut) * 0.95 * centro).toFixed(3);
        c.el.style.transform = `translate(-50%,-50%) translate3d(${c.x}px,${c.y}px,${c.z}px) rotateZ(${c.rz}deg) rotateY(${c.ry}deg)`;
      }
    }
    requestAnimationFrame(animarHero);
  }
  requestAnimationFrame(animarHero);

  /* Texto que se escribe solo */
  const typed = $("#typed");
  const frases = ["congelada en un frame.", "contada desde el foso.", "a todo volumen.", "convertida en recuerdo."];
  function iniciarTypewriter() {
    if (reduce) return;
    let f = 0, i = frases[0].length, borrando = true;
    const paso = () => {
      const txt = frases[f];
      typed.textContent = txt.slice(0, i);
      let espera = borrando ? 35 : 70;
      if (borrando) {
        if (--i < 0) { borrando = false; f = (f + 1) % frases.length; i = 0; espera = 350; }
      } else if (++i > frases[f].length) {
        borrando = true; i = frases[f].length; espera = 2200;
      }
      setTimeout(paso, espera);
    };
    setTimeout(paso, 2600);
  }

  /* Ecualizador */
  const eq = $("#eq");
  const barras = window.innerWidth < 700 ? 36 : 72;
  for (let i = 0; i < barras; i++) {
    const s = document.createElement("span");
    s.style.setProperty("--d", (0.35 + Math.random() * 0.7).toFixed(2) + "s");
    s.style.setProperty("--dl", (-Math.random()).toFixed(2) + "s");
    s.style.setProperty("--h", (0.25 + Math.random() * 0.75).toFixed(2));
    eq.appendChild(s);
  }

  /* =========================================================
   * Manifiesto: palabras que se encienden con el scroll
   * ========================================================= */
  const manifesto = $("#manifesto");
  const mText = $("#manifestoText");
  const destacar = ["música", "imagen.", "explota", "para", "siempre."];
  mText.innerHTML = mText.textContent.trim().split(/\s+/)
    .map((w) => `<span class="w${destacar.includes(w) ? " hl" : ""}">${w}</span>`).join(" ");
  const palabras = $$("#manifestoText .w");

  /* =========================================================
   * Rollo de película: scroll vertical -> movimiento horizontal
   * ========================================================= */
  const film = $("#destacados");
  const track = $("#filmTrack");
  const filmProgress = $("#filmProgress");
  const destacados = hayFotos ? fotos.slice(0, 10) : Array.from({ length: 8 }, (_, i) => ({ demo: i }));
  destacados.forEach((f, i) => {
    const fr = document.createElement("figure");
    fr.className = "frame";
    fr.dataset.cursor = "";
    const src = f.demo !== undefined ? escenario(i + 20, 720, 480) : urlFoto(f);
    const titulo = f.demo !== undefined ? "Nombre del artista" : f.titulo || "";
    const lugar = f.demo !== undefined ? "Venue · San José" : f.lugar || "";
    fr.innerHTML = `<span class="frame__num">${String(i + 1).padStart(2, "0")}A</span><img loading="lazy" alt="" /><figcaption class="frame__cap"><strong></strong><span></span></figcaption>`;
    fr.querySelector("img").src = src;
    fr.querySelector("img").alt = [titulo, lugar].filter(Boolean).join(" — ");
    fr.querySelector("strong").textContent = titulo;
    fr.querySelector("span:last-child").textContent = lugar;
    fr.addEventListener("click", () => abrirLb([{ src, titulo, lugar }], 0));
    track.appendChild(fr);
  });
  ["HDZ 400", "HDZ 400", "HDZ 400"].forEach((t, i) => {
    const l = document.createElement("span");
    l.className = "film__label";
    l.style.left = `${15 + i * 33}%`;
    l.textContent = `${t}  ▸  ${i * 12 + 6}`;
    $(".film__strip").appendChild(l);
  });

  /* Bucle de scroll (manifiesto + película + nav) */
  let ultimoScroll = window.scrollY, velScroll = 0;
  function onScroll() {
    const y = window.scrollY, vh = window.innerHeight;
    nav.classList.toggle("is-scrolled", y > 40);
    velScroll = y - ultimoScroll;
    ultimoScroll = y;

    if (!reduce) {
      // manifiesto
      const mr = manifesto.getBoundingClientRect();
      const mp = clamp(-mr.top / (mr.height - vh), 0, 1);
      const enc = Math.floor(mp * 1.15 * palabras.length);
      palabras.forEach((w, i) => w.classList.toggle("on", i < enc));
      // película
      const fr = film.getBoundingClientRect();
      const fp = clamp(-fr.top / (fr.height - vh), 0, 1);
      const max = track.scrollWidth - window.innerWidth + 40;
      track.style.transform = `translateX(${-fp * Math.max(0, max)}px)`;
      filmProgress.style.width = fp * 100 + "%";
    }
  }
  window.addEventListener("scroll", () => requestAnimationFrame(onScroll), { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  /* =========================================================
   * Galería + filtros
   * ========================================================= */
  const gallery = $("#gallery");
  const empty = $("#galleryEmpty");
  const ratios = [[600, 800], [800, 600], [600, 900], [700, 700], [640, 800], [900, 600]];
  const cats = ["conciertos", "festivales", "backstage", "eventos"];
  const items = hayFotos
    ? fotos.map((f) => ({ src: urlFoto(f), titulo: f.titulo || "", lugar: f.lugar || "", categoria: f.categoria }))
    : Array.from({ length: 12 }, (_, i) => {
        const [w, h] = ratios[i % ratios.length];
        return { src: escenario(i + 40, w, h), titulo: "Tu foto aquí", lugar: "assets/conciertos/", categoria: cats[i % 4], demo: true };
      });

  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
    }),
    { rootMargin: "0px 0px -8% 0px" }
  );

  items.forEach((f, i) => {
    const el = document.createElement("figure");
    el.className = "gallery__item";
    el.dataset.cat = (f.categoria || "conciertos").toLowerCase();
    el.dataset.index = i;
    el.dataset.cursor = "";
    el.style.transitionDelay = (i % 3) * 0.08 + "s";
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.src = f.src;
    img.alt = [f.titulo, f.lugar].filter(Boolean).join(" — ") || "Fotografía de concierto";
    el.appendChild(img);
    if (f.demo) {
      const b = document.createElement("span");
      b.className = "gallery__badge";
      b.textContent = "Ejemplo";
      el.appendChild(b);
    }
    if (f.titulo || f.lugar) {
      const meta = document.createElement("figcaption");
      meta.className = "gallery__meta";
      meta.innerHTML = "<strong></strong><span></span>";
      meta.querySelector("strong").textContent = f.titulo;
      meta.querySelector("span").textContent = f.lugar;
      el.appendChild(meta);
    }
    el.addEventListener("click", () => abrirLb(items, i, visibles));
    gallery.appendChild(el);
    io.observe(el);
  });

  let visibles = items.map((_, i) => i);
  $$(".filter").forEach((btn) =>
    btn.addEventListener("click", () => {
      $$(".filter").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const cat = btn.dataset.filter;
      visibles = [];
      gallery.querySelectorAll(".gallery__item").forEach((el) => {
        const show = cat === "todas" || el.dataset.cat === cat;
        el.style.display = show ? "" : "none";
        if (show) visibles.push(+el.dataset.index);
      });
      empty.hidden = visibles.length > 0;
    })
  );

  /* =========================================================
   * Lightbox con flash de cámara
   * ========================================================= */
  const lb = $("#lightbox");
  const lbImg = $("#lbImg");
  const lbCap = $("#lbCaption");
  const flash = $("#flash");
  let lista = [], orden = [], actual = 0;

  function disparoFlash() {
    if (reduce) return;
    flash.classList.remove("is-on");
    void flash.offsetWidth;
    flash.classList.add("is-on");
  }
  function mostrar(i) {
    const f = lista[i];
    actual = i;
    lbImg.src = f.src;
    lbImg.alt = f.titulo || "";
    lbCap.textContent = [f.titulo, f.lugar].filter(Boolean).join(" · ");
  }
  function abrirLb(l, i, ord) {
    lista = l;
    orden = ord ? ord.slice() : l.map((_, k) => k);
    disparoFlash();
    mostrar(i);
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    $("#lbPrev").hidden = $("#lbNext").hidden = orden.length < 2;
  }
  function cerrarLb() {
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }
  function paso(d) {
    if (orden.length < 2) return;
    const pos = orden.indexOf(actual);
    mostrar(orden[(pos + d + orden.length) % orden.length]);
  }
  $("#lbClose").addEventListener("click", cerrarLb);
  $("#lbPrev").addEventListener("click", (e) => { e.stopPropagation(); paso(-1); });
  $("#lbNext").addEventListener("click", (e) => { e.stopPropagation(); paso(1); });
  lb.addEventListener("click", (e) => { if (e.target === lb) cerrarLb(); });
  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("is-open")) return;
    if (e.key === "Escape") cerrarLb();
    if (e.key === "ArrowLeft") paso(-1);
    if (e.key === "ArrowRight") paso(1);
  });
  let touchX = null;
  lb.addEventListener("touchstart", (e) => (touchX = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) paso(dx < 0 ? 1 : -1);
    touchX = null;
  });

  /* =========================================================
   * Servicios: fotos colgando de un hilo (se mecen)
   * ========================================================= */
  const lineEl = $("#line");
  const lineInner = $("#lineInner");
  const linePath = $("#linePath");
  const colgadas = $$(".hang").map((el, i) => {
    const ph = el.querySelector(".hang__photo");
    const img = new Image();
    img.alt = "";
    img.src = hayFotos ? urlFoto(fotos[(i * 3 + 1) % fotos.length]) : escenario(+ph.dataset.seed, 600, 450);
    ph.appendChild(img);
    return { el, a: 0, v: 0, fase: Math.random() * 6, vel: 0.6 + Math.random() * 0.5 };
  });
  function dibujarHilo() {
    const W = lineInner.scrollWidth;
    const pts = colgadas.map(({ el }) => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop - 12 }));
    if (!pts.length) return;
    let d = `M0,${pts[0].y - 30} Q${pts[0].x / 2},${pts[0].y + 10} ${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      d += ` Q${(a.x + b.x) / 2},${Math.max(a.y, b.y) + 45} ${b.x},${b.y}`;
    }
    const last = pts[pts.length - 1];
    d += ` Q${(last.x + W) / 2},${last.y + 10} ${W},${last.y - 30}`;
    linePath.setAttribute("d", d);
  }
  window.addEventListener("resize", dibujarHilo);
  window.addEventListener("load", dibujarHilo);
  dibujarHilo();
  colgadas.forEach((c) => {
    let lastX = null;
    c.el.addEventListener("pointermove", (e) => {
      if (lastX !== null) c.v += clamp(e.clientX - lastX, -30, 30) * 0.08;
      lastX = e.clientX;
    });
    c.el.addEventListener("pointerleave", () => (lastX = null));
    c.el.addEventListener("click", () => (c.v += (Math.random() < 0.5 ? -1 : 1) * 3));
  });
  let lineaVisible = false, scrollLateral = lineEl.scrollLeft;
  new IntersectionObserver(([e]) => (lineaVisible = e.isIntersecting)).observe(lineEl);
  function animarHilo(t) {
    if (lineaVisible && !reduce) {
      const lat = lineEl.scrollLeft - scrollLateral;
      scrollLateral = lineEl.scrollLeft;
      for (const c of colgadas) {
        c.v += clamp(velScroll, -60, 60) * 0.012 + lat * 0.03;
        c.v += -c.a * 0.025;
        c.v *= 0.94;
        c.a = clamp(c.a + c.v, -28, 28);
        const idle = Math.sin(t * 0.001 * c.vel + c.fase) * 1.6;
        c.el.style.transform = `rotate(${(c.a + idle).toFixed(2)}deg)`;
      }
      velScroll *= 0.85;
    }
    requestAnimationFrame(animarHilo);
  }
  requestAnimationFrame(animarHilo);

  /* =========================================================
   * Contacto: collage de fondo que se mueve
   * ========================================================= */
  const collageTrack = $("#collageTrack");
  const nCollage = 24;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < nCollage; i++) {
      const img = new Image();
      img.loading = "lazy";
      img.alt = "";
      img.src = imagen(i + 60, 300, 400);
      collageTrack.appendChild(img);
    }
  }

  /* =========================================================
   * Cursor visor sobre fotos
   * ========================================================= */
  const cursor = $("#cursor");
  if (window.matchMedia("(pointer: fine)").matches) {
    let cx = -200, cy = -200, tx = -200, ty = -200;
    window.addEventListener("pointermove", (e) => {
      tx = e.clientX; ty = e.clientY;
      cursor.classList.toggle("is-on", !!e.target.closest("[data-cursor]"));
    }, { passive: true });
    (function mover() {
      cx += (tx - cx) * 0.2;
      cy += (ty - cy) * 0.2;
      cursor.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      requestAnimationFrame(mover);
    })();
  }

  /* =========================================================
   * Entradas al hacer scroll + contadores
   * ========================================================= */
  $$(".section__head, .about__media, .about__text, .contact__box, .contact__pill, .film__head").forEach((el) => {
    el.classList.add("reveal");
    io.observe(el);
  });
  const countIo = new IntersectionObserver((entries) =>
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const end = +el.dataset.count;
      const s = performance.now();
      const tick = (t) => {
        const p = Math.min((t - s) / 1400, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      countIo.unobserve(el);
    })
  );
  $$("[data-count]").forEach((el) => countIo.observe(el));

  /* =========================================================
   * Formulario -> WhatsApp
   * ========================================================= */
  const WHATSAPP = "50600000000"; // TODO: tu número con código de país (506)
  $("#contactForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const msg =
      `¡Hola HDZVisuals! 👋\n\n` +
      `*Nombre:* ${d.get("nombre")}\n` +
      `*Tipo:* ${d.get("tipo")}\n` +
      (d.get("fecha") ? `*Fecha:* ${d.get("fecha")}\n` : "") +
      (d.get("lugar") ? `*Lugar:* ${d.get("lugar")}\n` : "") +
      (d.get("mensaje") ? `\n${d.get("mensaje")}` : "");
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  });

  $("#year").textContent = new Date().getFullYear();
})();
