(() => {
  const CARPETA = "assets/conciertos/";
  const fotos = (window.FOTOS || []).filter((f) => f && f.archivo);
  const $ = (s) => document.querySelector(s);

  /* ---------- Nav ---------- */
  const nav = $("#nav");
  const toggle = $("#navToggle");
  const links = $("#navLinks");
  const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", open);
    document.body.style.overflow = open ? "hidden" : "";
  });
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => {
      links.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
    })
  );

  /* ---------- Hero ---------- */
  const heroBg = $("#heroBg");
  const portadas = fotos.filter((f) => f.portada);
  const heroFoto = (portadas.length ? portadas : fotos)[0];
  if (heroFoto) {
    const img = new Image();
    img.onload = () => {
      heroBg.style.backgroundImage = `url("${CARPETA}${encodeURI(heroFoto.archivo)}")`;
      requestAnimationFrame(() => heroBg.classList.add("is-loaded"));
    };
    img.onerror = () => heroBg.classList.add("hero__bg--fallback");
    img.src = CARPETA + encodeURI(heroFoto.archivo);
  } else {
    heroBg.classList.add("hero__bg--fallback");
  }

  /* ---------- Galería ---------- */
  const gallery = $("#gallery");
  const empty = $("#galleryEmpty");
  const colores = ["#f04a72", "#fdd06a", "#0ad69c", "#128db8"];
  const ratios = ["3/4", "4/3", "2/3", "1/1", "4/5", "3/2"];
  const cats = ["conciertos", "festivales", "backstage", "eventos"];

  const items = fotos.length
    ? fotos
    : Array.from({ length: 12 }, (_, i) => ({
        placeholder: true,
        titulo: "Tu foto aquí",
        lugar: "assets/conciertos/",
        categoria: cats[i % cats.length],
        ar: ratios[i % ratios.length],
      }));

  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          io.unobserve(e.target);
        }
      }),
    { rootMargin: "0px 0px -8% 0px" }
  );

  items.forEach((f, i) => {
    const el = document.createElement("figure");
    el.className = "gallery__item";
    el.dataset.cat = (f.categoria || "conciertos").toLowerCase();
    el.dataset.index = i;
    if (f.placeholder) {
      el.innerHTML = `<div class="placeholder" style="--ar:${f.ar};--c1:${colores[i % 4]}55;--c2:${colores[(i + 2) % 4]}40"><small>Agregá tus fotos en<br><b>assets/conciertos/</b></small></div>`;
      el.style.cursor = "default";
    } else {
      const img = document.createElement("img");
      img.loading = "lazy";
      img.decoding = "async";
      img.src = CARPETA + encodeURI(f.archivo);
      img.alt = [f.titulo, f.lugar].filter(Boolean).join(" — ") || "Fotografía de concierto";
      el.appendChild(img);
      if (f.titulo || f.lugar) {
        const meta = document.createElement("figcaption");
        meta.className = "gallery__meta";
        meta.innerHTML = `<strong></strong><span></span>`;
        meta.querySelector("strong").textContent = f.titulo || "";
        meta.querySelector("span").textContent = f.lugar || "";
        el.appendChild(meta);
      }
      el.addEventListener("click", () => openLb(i));
    }
    gallery.appendChild(el);
    io.observe(el);
  });

  /* ---------- Filtros ---------- */
  let visibles = items.map((_, i) => i);
  document.querySelectorAll(".filter").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter").forEach((b) => b.classList.remove("is-active"));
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

  /* ---------- Lightbox ---------- */
  const lb = $("#lightbox");
  const lbImg = $("#lbImg");
  const lbCap = $("#lbCaption");
  let actual = 0;

  function show(i) {
    const f = items[i];
    actual = i;
    lbImg.src = CARPETA + encodeURI(f.archivo);
    lbImg.alt = f.titulo || "";
    lbCap.textContent = [f.titulo, f.lugar].filter(Boolean).join(" · ");
  }
  function openLb(i) {
    show(i);
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }
  function closeLb() {
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }
  function step(d) {
    const pos = visibles.indexOf(actual);
    const next = visibles[(pos + d + visibles.length) % visibles.length];
    show(next);
  }
  $("#lbClose").addEventListener("click", closeLb);
  $("#lbPrev").addEventListener("click", (e) => { e.stopPropagation(); step(-1); });
  $("#lbNext").addEventListener("click", (e) => { e.stopPropagation(); step(1); });
  lb.addEventListener("click", (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("is-open")) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  let touchX = null;
  lb.addEventListener("touchstart", (e) => (touchX = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    touchX = null;
  });

  /* ---------- Reveal + contadores ---------- */
  document.querySelectorAll(".section__head, .about__media, .about__text, .card, .contact__box").forEach((el) => {
    el.classList.add("reveal");
    io.observe(el);
  });
  const countIo = new IntersectionObserver((entries) =>
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const end = +el.dataset.count;
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min((t - t0) / 1400, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      countIo.unobserve(el);
    })
  );
  document.querySelectorAll("[data-count]").forEach((el) => countIo.observe(el));

  /* ---------- Formulario -> WhatsApp ---------- */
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
