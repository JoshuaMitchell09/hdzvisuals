/*
 * HDZVisuals — Panel de administración
 * Abrilo con el enlace "Administrar" del pie de página o con #admin en la dirección.
 * ---------------------------------------------------------------
 * - Con Supabase configurado (assets/js/config.js): se entra con correo y contraseña.
 * - Sin Supabase (modo local): se entra con este PIN. Cambialo aquí.
 */
const ADMIN_PIN = "hdz2026";

(() => {
  const H = window.HDZ;
  const root = document.getElementById("admin");
  const $ = (s, el = root) => el.querySelector(s);
  const $$ = (s, el = root) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const COLORES = ["#f04a72", "#fdd06a", "#0ad69c", "#128db8", "#8b5cf6"];
  const UPLOAD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>';

  let data = null;
  let sel = { tipo: "dashboard" }; // {tipo:"dashboard"|"blog"|"agenda"|"conta"|"intro"|"secciones"|"cat"|"artista", …}

  /* ---------- Toast ---------- */
  const toast = document.createElement("div");
  toast.className = "toast";
  document.body.appendChild(toast);
  let tt;
  const avisar = (msg) => { toast.textContent = msg; toast.classList.add("is-on"); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove("is-on"), 2600); };

  /* ---------- Abrir / cerrar ---------- */
  function abrir() {
    data = H.data;
    if (!data) return document.addEventListener("hdz:listo", abrir, { once: true });
    root.classList.add("is-open");
    root.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (H.modo === "supabase") {
      root.innerHTML = '<div class="adm alogin"><p>Conectando…</p></div>';
      H.auth.usuario().then((u) => { usuario = u; u ? pintar() : loginSupabase(); }).catch((e) => loginSupabase(e.message));
      return;
    }
    sessionStorage.getItem("hdz-admin") === "ok" ? pintar() : login();
  }
  let usuario = null;
  function loginSupabase(msg = "") {
    root.innerHTML = `
      <div class="adm alogin">
        <img src="assets/img/logo-icono.png" alt="" />
        <h2>Administrar portafolio</h2>
        <p>Iniciá sesión con tu cuenta de administrador.</p>
        <form id="loginForm">
          <input type="email" id="email" placeholder="Correo" autocomplete="username" required />
          <input type="password" id="pass" placeholder="Contraseña" autocomplete="current-password" required />
          <p class="err" id="err">${esc(msg)}</p>
          <button class="abtn abtn--pink" type="submit" id="entrar">Entrar</button>
          <button class="abtn" type="button" id="cancel">Cancelar</button>
        </form>
      </div>`;
    $("#loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("#entrar").disabled = true;
      $("#err").textContent = "";
      try {
        await H.auth.entrar($("#email").value.trim(), $("#pass").value);
        usuario = await H.auth.usuario();
        pintar();
      } catch (err) {
        $("#err").textContent = err.message;
        $("#entrar").disabled = false;
      }
    });
    $("#cancel").addEventListener("click", cerrar);
    setTimeout(() => $("#email") && $("#email").focus(), 50);
  }
  function cerrar() {
    root.classList.remove("is-open");
    root.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (location.hash === "#admin") history.replaceState(null, "", location.pathname + location.search);
  }
  function revisarHash() { if (location.hash === "#admin") abrir(); }
  window.addEventListener("hashchange", revisarHash);
  document.addEventListener("hdz:listo", revisarHash);
  // Acceso oculto: tocar 5 veces seguidas el logo del pie de página
  (() => {
    const logo = document.getElementById("footerLogo");
    if (!logo) return;
    let toques = [];
    logo.addEventListener("click", () => {
      const ahora = Date.now();
      toques = toques.filter((t) => ahora - t < 3000).concat(ahora);
      if (toques.length >= 5) { toques = []; location.hash = "#admin"; revisarHash(); }
    });
  })();
  if (H.data) setTimeout(revisarHash, 0);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("is-open")) cerrar();
  });

  function login() {
    root.innerHTML = `
      <div class="adm alogin">
        <img src="assets/img/logo-icono.png" alt="" />
        <h2>Administrar portafolio</h2>
        <p>Ingresá tu código para entrar a tu perfil y administrar la página.</p>
        <form id="loginForm">
          <input type="password" id="pin" placeholder="Código" autocomplete="current-password" inputmode="text" autofocus />
          <p class="err" id="err"></p>
          <button class="abtn abtn--pink" type="submit">Entrar</button>
          <button class="abtn" type="button" id="cancel">Cancelar</button>
        </form>
      </div>`;
    $("#loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if ($("#pin").value === ADMIN_PIN) { sessionStorage.setItem("hdz-admin", "ok"); try { localStorage.setItem("hdz-no-medir", "1"); } catch (e) { /* */ } pintar(); }
      else { $("#err").textContent = "Código incorrecto"; $("#pin").select(); }
    });
    $("#cancel").addEventListener("click", cerrar);
    setTimeout(() => $("#pin") && $("#pin").focus(), 50);
  }

  /* ---------- Guardar ---------- */
  async function guardar(msg) {
    try {
      await H.guardar(data);
      // Blog, agenda y secciones se publican en línea para todos los visitantes
      let pub = "local";
      if (H.publicoRemoto) {
        try { pub = await H.publicar(data); }
        catch (e) { console.error(e); pub = "error"; alert("Se guardó en este navegador, pero no se pudo publicar para todos:\n\n" + e.message); }
      }
      H.data = data;
      H.render(data);
      if (pub === "sinSesion") avisar("Guardado en este navegador · iniciá sesión para publicarlo");
      else if (pub === "ok") avisar(msg ? `${msg} · en línea para todos` : "Publicado: ya lo ve cualquier persona");
      else if (msg) avisar(msg);
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar. Puede que el navegador no tenga espacio disponible.\n\n" + e.message);
    }
    pintar();
  }

  /* ---------- Helpers ---------- */
  const cat = (id) => data.categorias.find((c) => c.id === id);
  const enUso = (id) => H.todasLasRefs(data).some((r) => r.id === id);
  async function soltarRef(ref) {
    if (ref && !enUso(ref.id)) await H.borrarArchivo(ref);
  }
  function miniatura(ref) {
    const url = H.url(ref);
    if (!url) return '<span>Sin portada</span>';
    return ref.tipo === "video" ? `<video src="${url}" muted loop playsinline preload="metadata"></video>` : `<img src="${url}" alt="" loading="lazy" />`;
  }
  function idUnico(base, lista) {
    let id = H.slug(base), n = 2;
    while (lista.some((x) => x.id === id)) id = `${H.slug(base)}-${n++}`;
    return id;
  }
  // Procesa archivos con progreso
  async function subir(files, prog, opts = {}) {
    const out = [];
    const lista = Array.from(files).filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (!lista.length) { avisar("Elegí fotos o videos"); return out; }
    for (let i = 0; i < lista.length; i++) {
      if (prog) prog.textContent = `Procesando ${i + 1} de ${lista.length}…`;
      if (H.modo !== "supabase" && lista[i].type.startsWith("video/") && lista[i].size > 150e6) {
        alert(`"${lista[i].name}" pesa más de 150 MB. Comprimilo antes de subirlo para que la página cargue bien.`);
        continue;
      }
      try { out.push(await H.agregarArchivo(lista[i], opts)); } catch (e) { console.error(e); alert(`No se pudo agregar "${lista[i].name}": ${e.message}`); }
    }
    if (prog) prog.textContent = "";
    return out;
  }
  function zonaDrop(el, onFiles) {
    const input = el.querySelector("input");
    input.addEventListener("change", () => { onFiles(input.files); input.value = ""; });
    el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("is-over"); });
    el.addEventListener("dragleave", () => el.classList.remove("is-over"));
    el.addEventListener("drop", (e) => { e.preventDefault(); el.classList.remove("is-over"); onFiles(e.dataTransfer.files); });
  }
  const drop = (txt, multiple = true, accept = "image/*,video/*", sm = false) => `
    <div class="drop${sm ? " drop--sm" : ""}">${sm ? "" : UPLOAD_ICON}
      <strong>${txt}</strong><span>${sm ? "" : "Arrastralas aquí o hacé clic para elegir · JPG, PNG, MP4, MOV"}</span>
      <input type="file" accept="${accept}" ${multiple ? "multiple" : ""} />
    </div><div class="progress"></div>`;

  // Rejilla de miniaturas con estrella (portada) y borrar
  function thumbs(cont, refs, portada, { onCover, onDelete }) {
    cont.innerHTML = refs.map((r, i) => `
      <div class="thumb">
        ${miniatura(r)}
        ${r.tipo === "video" ? '<span class="thumb__tag">VIDEO</span>' : ""}
        ${portada && portada.id === r.id ? '<span class="thumb__tag thumb__tag--cover">PORTADA</span>' : ""}
        <div class="thumb__tools">
          <button data-cover="${i}" title="Usar como portada" class="${portada && portada.id === r.id ? "is-on" : ""}">★</button>
          <button data-del="${i}" title="Quitar">✕</button>
        </div>
      </div>`).join("");
    $$("[data-cover]", cont).forEach((b) => b.addEventListener("click", () => onCover(refs[+b.dataset.cover])));
    $$("[data-del]", cont).forEach((b) => b.addEventListener("click", () => onDelete(refs[+b.dataset.del], +b.dataset.del)));
  }

  /* ---------- Contexto para las pantallas de Gestión (admin-gestion.js) ---------- */
  const ctx = () => ({
    data, $, $$, esc, avisar, guardar, subir, zonaDrop, drop, thumbs, miniatura, soltarRef, idUnico, cerrar,
    ir: (s) => { sel = s; pintar(); root.querySelector("#content")?.scrollTo(0, 0); },
    sel: (s) => { sel = s; },
  });

  /* ---------- Íconos del menú lateral ---------- */
  const NAVI = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    blog: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    conta: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>',
    facturas: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    intro: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
    secciones: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    sobre: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
    candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  };
  const navi = (k) => `<svg class="adm__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAVI[k]}</svg>`;

  /* ---------- Pintar panel ---------- */
  function pintar() {
    data = H.data;
    if (sel.tipo === "cat" && !cat(sel.id)) sel = { tipo: "intro" };
    if (sel.tipo === "artista" && !(cat(sel.cat)?.artistas || []).some((a) => a.id === sel.id)) sel = { tipo: "cat", id: sel.cat };
    const sb = H.modo === "supabase";
    const origen = H.publicoRemoto
      ? (H.portSoloLocal ? "" : "Todo lo que guardás se publica <b>en línea</b> y lo ve cualquier persona.")
      : sb
      ? (H.errorRemoto ? `<b style="color:#ff7b93">Sin conexión con Supabase:</b> ${esc(H.errorRemoto)}` : `Conectado a <b>Supabase</b>${usuario ? " como <b>" + esc(usuario.email) + "</b>" : ""}. Los cambios se publican al instante.`)
      : { local: "Hay cambios guardados <b>en este navegador</b>.", publicado: "Mostrando el portafolio <b>publicado</b>.", nuevo: "Portafolio <b>vacío</b>: empezá a subir fotos." }[H.origen];
    root.innerHTML = `
      <div class="adm">
        <aside class="adm__side">
          <div class="adm__brand"><img src="assets/img/logo-icono.png" alt="" /><div>HDZVisuals<small>ADMINISTRACIÓN · v${esc(window.HDZ_VERSION || "")}</small></div></div>
          <nav class="adm__nav">
            <p class="adm__group">Gestión</p>
            ${[["dashboard", "Dashboard", ""], ["blog", "Blog", (data.blog || []).length], ["agenda", "Agenda", (data.eventos || []).filter((e) => e.fecha >= new Date().toISOString().slice(0, 10)).length], ["conta", "Contabilidad", "lock"], ["facturas", "Facturas", "lock"], ["stats", "Estadísticas", ""]]
              .map(([k, t, n]) => `<button class="adm__item ${sel.tipo === k ? "is-on" : ""}" data-pag="${k}">${navi(k)}${t}${n !== "" && n !== "lock" ? ` <em>${n}</em>` : ""}</button>`).join("")}
            <p class="adm__group">Inicio</p>
            <button class="adm__item ${sel.tipo === "intro" ? "is-on" : ""}" data-go="intro">${navi("intro")}Videos de intro <em>${(data.intros || []).length || (data.intro ? 1 : 0)}</em></button>
            <button class="adm__item ${sel.tipo === "sobre" ? "is-on" : ""}" data-sobre>${navi("sobre")}Sobre mí</button>
            <button class="adm__item ${sel.tipo === "secciones" ? "is-on" : ""}" data-sec>${navi("secciones")}Secciones del sitio</button>
            <p class="adm__group">Categorías</p>
            ${data.categorias.map((c, i) => `
              <button class="adm__item ${(sel.id === c.id && sel.tipo === "cat") || sel.cat === c.id ? "is-on" : ""}" data-cat="${esc(c.id)}">
                <span class="sw" style="background:${COLORES[i % COLORES.length]}"></span>${esc(c.nombre)}
                <em>${c.tipo === "artistas" ? (c.artistas || []).length + " art." : c.tipo === "deportes" ? (c.artistas || []).length + " part." : (c.fotos || []).length}</em>
              </button>`).join("")}
            <button class="adm__add" id="addCat">＋ Nueva categoría</button>
          </nav>
          <div class="adm__foot">
            <p class="adm__status">${origen}</p>
            ${H.publicoRemoto ? `
            ${H.portSoloLocal ? `<p class="adm__status"><b style="color:#fdd06a">${H.portSoloLocal} ${H.portSoloLocal === 1 ? "archivo está" : "archivos están"} solo en este navegador.</b> Nadie más ${H.portSoloLocal === 1 ? "lo" : "los"} ve todavía.</p>
            <button class="abtn abtn--pink" id="publicarPort">⬆ Publicar para todos</button>` : ""}
            <button class="abtn abtn--sm" id="salirLocal">Cerrar sesión</button>` : sb ? `
            <button class="abtn abtn--sm" id="migrar" hidden>⬆ Subir lo guardado en este navegador</button>
            <button class="abtn abtn--sm" id="respaldo">⬇ Descargar respaldo</button>
            <button class="abtn abtn--sm abtn--danger" id="salir">Cerrar sesión</button>` : `
            <button class="abtn abtn--pink" id="exportar">⬇ Descargar para publicar</button>
            <button class="abtn abtn--sm" id="ayuda">¿Cómo publico?</button>
            ${H.origen === "local" ? '<button class="abtn abtn--sm abtn--danger" id="descartar">Descartar cambios locales</button>' : ""}
            <button class="abtn abtn--sm" id="salirLocal">Cerrar sesión</button>`}
          </div>
        </aside>
        <section class="adm__main">
          <div class="adm__top"><div id="crumbs"></div><button class="adm__x" id="cerrarAdm" aria-label="Cerrar">&times;</button></div>
          <div class="adm__content" id="content"></div>
        </section>
      </div>`;
    $("#cerrarAdm").addEventListener("click", cerrar);
    $$("[data-go]").forEach((b) => b.addEventListener("click", () => { sel = { tipo: "intro" }; pintar(); }));
    $$("[data-sec]").forEach((b) => b.addEventListener("click", () => { sel = { tipo: "secciones" }; pintar(); }));
    $$("[data-sobre]").forEach((b) => b.addEventListener("click", () => { sel = { tipo: "sobre" }; pintar(); }));
    $$("[data-pag]").forEach((b) => b.addEventListener("click", () => { sel = { tipo: b.dataset.pag }; pintar(); }));
    $$("[data-cat]").forEach((b) => b.addEventListener("click", () => { sel = { tipo: "cat", id: b.dataset.cat }; pintar(); }));
    $("#addCat").addEventListener("click", nuevaCategoria);
    $("#exportar")?.addEventListener("click", exportar);
    $("#ayuda")?.addEventListener("click", ayuda);
    $("#descartar")?.addEventListener("click", descartar);
    $("#salirLocal")?.addEventListener("click", async () => {
      sessionStorage.removeItem("hdz-admin");
      if (H.remotoPrivado) { try { await H.auth.salir(); } catch (e) { /* sin conexión */ } H.resetPrivado && H.resetPrivado(); }
      cerrar(); avisar("Sesión cerrada");
    });
    $("#respaldo")?.addEventListener("click", respaldo);
    $("#publicarPort")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (!(await H.auth.usuario().catch(() => null))) {
        sel = { tipo: "cat", id: (data.categorias[0] || {}).id }; pintar();
        return avisar("Iniciá sesión con tu correo de Supabase y volvé a tocar «Publicar para todos»");
      }
      b.disabled = true;
      const total = H.portSoloLocal;
      H.alSubir = (k) => { b.textContent = `Subiendo ${Math.min(k, total)} de ${total}…`; };
      await guardar("Publicado: ya lo ve cualquier persona");
      H.alSubir = null;
    });
    $("#salir")?.addEventListener("click", async () => { await H.auth.salir(); usuario = null; cerrar(); avisar("Sesión cerrada"); });
    if (sb) H.localGuardado().then((l) => { if (l && $("#migrar")) { $("#migrar").hidden = false; $("#migrar").onclick = () => migrar(l); } });
    const pag = (H.adminPaginas || {})[sel.tipo];
    if (pag) pag(ctx(), sel);
    else if (sel.tipo === "secciones") pSecciones();
    else if (sel.tipo === "sobre") pSobre();
    else if (sel.tipo === "intro") pIntro();
    else if (sel.tipo === "cat") pCategoria(cat(sel.id));
    else if (cat(sel.cat).tipo === "deportes") pPartido(cat(sel.cat), cat(sel.cat).artistas.find((a) => a.id === sel.id));
    else pArtista(cat(sel.cat), cat(sel.cat).artistas.find((a) => a.id === sel.id));
    $$("video", root).forEach((v) => { v.addEventListener("mouseenter", () => v.play().catch(() => {})); v.addEventListener("mouseleave", () => v.pause()); });
  }

  /* ---------- Secciones del sitio ---------- */
  async function pSecciones() {
    if (H.publicoRemoto && H._gestion && !(await H._gestion.sesionPrivada())) {
      $("#crumbs").innerHTML = `<p class="adm__crumbs">Configuración</p><h2>Secciones del sitio</h2>`;
      return H._gestion.loginPrivado($("#content"), () => { sel = { tipo: "secciones" }; pintar(); });
    }
    const actual = H.secciones(data);
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Configuración</p><h2>Secciones del sitio</h2>`;
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Qué partes de la página se muestran</h3>
        <p class="help">El inicio y el portafolio siempre están visibles. Apagá o prendé el resto cuando quieras.</p>
        <div class="toggles">
          ${H.SECCIONES.map(([k, nombre]) => `
            <label class="toggle">
              <input type="checkbox" data-k="${k}" ${actual[k] ? "checked" : ""} />
              <span class="toggle__sw"></span>
              <span class="toggle__txt">${esc(nombre)}<small>${actual[k] ? "Visible" : "Oculta"}</small></span>
            </label>`).join("")}
        </div>
        ${H.modo === "supabase" ? "" : '<p class="help" style="margin:1rem 0 0">Sin Supabase, el cambio se ve al instante en este navegador. Para que lo vean todos, usá «Descargar para publicar».</p>'}
      </div>
      <div class="adm__card">
        <h3>¿Cómo vuelvo a entrar a este panel?</h3>
        <p class="help" style="margin:0">Tocá el botón <b>Perfil</b> del menú (arriba a la derecha) e ingresá tu código. También funciona tocar <b>5 veces el logo del pie de página</b> o agregar <b>#admin</b> a la dirección.</p>
      </div>`;
    $$("[data-k]").forEach((c) => c.addEventListener("change", () => {
      data.secciones = H.secciones(data);
      data.secciones[c.dataset.k] = c.checked;
      guardar(c.checked ? "Sección visible" : "Sección oculta");
    }));
  }

  /* ---------- Sobre mí ---------- */
  async function pSobre() {
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Inicio</p><h2>Sobre mí</h2>`;
    if (H.publicoRemoto && H._gestion && !(await H._gestion.sesionPrivada())) {
      return H._gestion.loginPrivado($("#content"), () => { sel = { tipo: "sobre" }; pintar(); });
    }
    // valores actuales: lo guardado o, si no hay, lo que muestra la página
    const txt = (id) => { const el = document.getElementById(id); return el ? el.innerHTML.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").trim() : ""; };
    const parrafos = () => [...document.querySelectorAll("#sobreTexto p")].map((p) => p.textContent.replace(/\s+/g, " ").trim()).join("\n\n");
    const s = data.sobre || {};
    const v = {
      etiqueta: s.etiqueta || txt("sobreEtiqueta"), titulo: s.titulo || txt("sobreTitulo"), texto: s.texto || parrafos(),
      badge: s.badge || txt("sobreBadge"), badgeTxt: s.badgeTxt || txt("sobreBadgeTxt"), badgeOculto: s.badgeOculto === true,
    };
    let foto = s.foto || null;
    const fotoActual = () => (foto && H.url(foto)) || document.getElementById("sobreFoto")?.getAttribute("src") || "assets/img/perfil.jpg";
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Texto de la sección</h3>
        <p class="help">Lo que escribas aquí reemplaza el texto de «Sobre mí» en la página${H.publicoRemoto ? " y lo ve cualquier visitante al guardar" : ""}.</p>
        <div class="adm__fields">
          <label style="grid-column:1/-1">Etiqueta pequeña (arriba del título)<input type="text" id="sEtiqueta" maxlength="40" value="${esc(v.etiqueta)}" /></label>
          <label style="grid-column:1/-1">Título · usá Enter para partirlo en dos líneas<textarea id="sTitulo" rows="2" maxlength="120">${esc(v.titulo)}</textarea></label>
          <label style="grid-column:1/-1">Texto · dejá una línea en blanco entre párrafos<textarea id="sTexto" rows="9">${esc(v.texto)}</textarea></label>
        </div>
      </div>
      <div class="adm__card">
        <h3>Foto</h3>
        <div class="sobre-foto">
          <img id="sFotoPrev" src="${esc(fotoActual())}" alt="" />
          <div>
            <p class="help">Vertical (4:5) se ve mejor. Si no subís una, queda la foto actual.</p>
            ${drop("Cambiar foto", false, "image/*", true)}
            ${foto ? '<button class="abtn abtn--sm" id="sFotoQuitar" style="margin-top:.6rem">Volver a la foto original</button>' : ""}
          </div>
        </div>
      </div>
      <div class="adm__card">
        <h3>Etiqueta rosada sobre la foto</h3>
        <div class="adm__fields">
          <label style="grid-column:1/-1">Texto grande<input type="text" id="sBadge" maxlength="6" value="${esc(v.badge)}" /></label>
          <label style="grid-column:1/-1">Texto pequeño · Enter para dos líneas<textarea id="sBadgeTxt" rows="2" maxlength="60">${esc(v.badgeTxt)}</textarea></label>
          <label class="check" style="grid-column:1/-1"><input type="checkbox" id="sBadgeVer" ${v.badgeOculto ? "" : "checked"} /> Mostrar la etiqueta</label>
        </div>
      </div>
      <div class="adm__row" style="margin-top:1rem">
        <button class="abtn abtn--pink" id="sGuardar">Guardar cambios</button>
        ${data.sobre ? '<button class="abtn abtn--sm abtn--danger" id="sReset">Volver al texto original</button>' : ""}
        <a class="abtn abtn--sm" href="#sobre-mi" id="sVer">Ver en la página</a>
      </div>`;
    zonaDrop($(".drop"), async (files) => {
      const refs = await subir(files, $(".progress"), { remoto: true });
      if (!refs.length) return;
      foto = refs[0];
      await H.resolver({ categorias: [], sobre: { foto } });
      $("#sFotoPrev").src = fotoActual();
      avisar("Foto lista · tocá «Guardar cambios»");
    });
    $("#sFotoQuitar")?.addEventListener("click", () => { foto = null; $("#sFotoPrev").src = "assets/img/perfil.jpg"; $("#sFotoQuitar").remove(); avisar("Se usará la foto original al guardar"); });
    $("#sGuardar").addEventListener("click", async (e) => {
      e.target.disabled = true;
      data.sobre = {
        etiqueta: $("#sEtiqueta").value.trim(), titulo: $("#sTitulo").value.trim(), texto: $("#sTexto").value.trim(),
        badge: $("#sBadge").value.trim(), badgeTxt: $("#sBadgeTxt").value.trim(), badgeOculto: !$("#sBadgeVer").checked,
        foto: foto || null,
      };
      await guardar("«Sobre mí» actualizado");
      sel = { tipo: "sobre" }; pintar();
    });
    $("#sReset")?.addEventListener("click", async () => {
      if (!confirm("¿Volver al texto y la foto originales de «Sobre mí»?")) return;
      data.sobre = null;
      await guardar("«Sobre mí» volvió al original");
      sel = { tipo: "sobre" }; pintar();
    });
    $("#sVer").addEventListener("click", (e) => { e.preventDefault(); cerrar(); setTimeout(() => document.getElementById("sobre-mi")?.scrollIntoView({ behavior: "smooth" }), 300); });
  }

  /* ---------- Intro ---------- */
  async function pIntro() {
    if (H.publicoRemoto && !(await conSesion($("#content"), () => pintar()))) { $("#crumbs").innerHTML = `<p class="adm__crumbs">Inicio</p><h2>Videos de intro</h2>`; return; }
    // compatibilidad: un solo intro viejo pasa a la lista
    if (data.intro && !(data.intros || []).length) { data.intros = [data.intro]; data.intro = null; }
    data.intros = data.intros || [];
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Inicio</p><h2>Videos de intro</h2>`;
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Lo que se ve dentro del visor circular al entrar a la página <span class="adm__crumbs">${data.intros.length} clips</span></h3>
        <p class="help">Subí uno o varios videos: van rotando cada 6 segundos con un efecto de enfoque sobre el artista. Mejor si el artista está al centro y cada video pesa menos de 20 MB. Si no subís nada, se usa la portada de la primera categoría.</p>
        ${drop("Subí tus videos de intro")}
        <div class="thumbs" id="thumbs"></div>
      </div>`;
    zonaDrop($(".drop"), async (files) => {
      const refs = await subir(files, $(".progress"));
      if (!refs.length) return;
      data.intros = data.intros.concat(refs);
      guardar(`${refs.length} clip(s) agregados al intro`);
    });
    thumbs($("#thumbs"), data.intros, null, {
      onCover: (r) => {
        // ★ en el intro = mover ese clip al primer lugar
        data.intros = [r, ...data.intros.filter((x) => x !== r)];
        guardar("Ese clip ahora va primero");
      },
      onDelete: async (r, i) => {
        data.intros.splice(i, 1);
        await soltarRef(r);
        guardar("Clip quitado");
      },
    });
  }

  /* ---------- Categoría ---------- */
  async function pCategoria(c) {
    const idx = data.categorias.indexOf(c);
    if (H.publicoRemoto && !(await conSesion($("#content"), () => pintar()))) { $("#crumbs").innerHTML = `<p class="adm__crumbs">Categoría</p><h2>${esc(c.nombre)}</h2>`; return; }
    const vacia = H.conRamas(c) ? !(c.artistas || []).length : !(c.fotos || []).length;
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Categoría ${idx + 1} de ${data.categorias.length}</p><h2>${esc(c.nombre)}</h2>`;
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Datos de la categoría
          <span class="adm__row">
            <button class="abtn abtn--sm" id="subir" ${idx === 0 ? "disabled" : ""} title="Mover antes">↑</button>
            <button class="abtn abtn--sm" id="bajar" ${idx === data.categorias.length - 1 ? "disabled" : ""} title="Mover después">↓</button>
            <button class="abtn abtn--sm abtn--danger" id="borrarCat">Eliminar categoría</button>
          </span>
        </h3>
        <div class="adm__fields">
          <label>Nombre<input type="text" id="cNombre" value="${esc(c.nombre)}" /></label>
          <label>Tipo
            <select id="cTipo" ${vacia ? "" : "disabled"}>
              <option value="general" ${c.tipo === "general" ? "selected" : ""}>General (solo fotos y videos)</option>
              <option value="artistas" ${c.tipo === "artistas" ? "selected" : ""}>Por artistas (nombre + portada + galería)</option>
              <option value="deportes" ${c.tipo === "deportes" ? "selected" : ""}>Deportes (división → torneo → partido)</option>
            </select>
          </label>
        </div>
        <label style="margin-top:.8rem">Descripción<textarea id="cDesc" rows="2">${esc(c.descripcion || "")}</textarea></label>
        ${vacia ? "" : '<p class="help" style="margin:.6rem 0 0">El tipo solo se puede cambiar cuando la categoría está vacía.</p>'}
        <div class="adm__row" style="margin-top:.9rem"><button class="abtn abtn--pink abtn--sm" id="guardarCat">Guardar cambios</button></div>
      </div>
      <div id="catBody"></div>`;
    $("#guardarCat").addEventListener("click", () => {
      const nombre = $("#cNombre").value.trim();
      if (!nombre) return avisar("El nombre no puede quedar vacío");
      c.nombre = nombre;
      c.descripcion = $("#cDesc").value.trim();
      const tipo = $("#cTipo").value;
      if (vacia && tipo !== c.tipo) {
        c.tipo = tipo;
        if (tipo === "artistas" || tipo === "deportes") { c.artistas = []; delete c.fotos; if (tipo === "deportes") c.divisiones = [...H.DIVISIONES]; } else { c.fotos = []; delete c.artistas; delete c.divisiones; }
      }
      guardar("Categoría guardada");
    });
    $("#subir").addEventListener("click", () => mover(idx, -1));
    $("#bajar").addEventListener("click", () => mover(idx, 1));
    $("#borrarCat").addEventListener("click", () => borrarCategoria(c));

    const body = $("#catBody");
    if (c.tipo === "deportes") {
      cuerpoDeportes(c, body);
    } else if (c.tipo === "artistas") {
      body.innerHTML = `
        <div class="adm__card">
          <h3>Artistas <span class="adm__crumbs">${(c.artistas || []).length} en total</span></h3>
          <p class="help">Cada artista tiene su nombre, una portada (foto o video) y su galería.</p>
          <div class="alist" id="alist"></div>
        </div>`;
      const al = $("#alist");
      al.innerHTML = (c.artistas || []).map((a) => `
        <button class="acard" data-art="${esc(a.id)}">${miniatura(a.portada || (a.fotos || [])[0])}
          <span>${esc(a.nombre)}<small>${(a.fotos || []).length} archivos${a.lugar ? " · " + esc(a.lugar) : ""}</small></span></button>`).join("") +
        `<button class="acard acard--new" id="nuevoArt">＋ Añadir artista</button>`;
      $$("[data-art]", al).forEach((b) => b.addEventListener("click", () => { sel = { tipo: "artista", cat: c.id, id: b.dataset.art }; pintar(); }));
      $("#nuevoArt").addEventListener("click", () => nuevoArtista(c));
    } else {
      body.innerHTML = `
        <div class="adm__card">
          <h3>Fotos y videos <span class="adm__crumbs">${(c.fotos || []).length} archivos</span></h3>
          ${drop("Subí fotos o videos a " + esc(c.nombre))}
          <div class="thumbs" id="thumbs"></div>
        </div>`;
      zonaDrop($(".drop", body), async (files) => {
        const refs = await subir(files, $(".progress", body));
        if (!refs.length) return;
        c.fotos = (c.fotos || []).concat(refs);
        guardar(`${refs.length} archivo(s) agregados`);
      });
      thumbs($("#thumbs"), c.fotos || [], c.portada, {
        onCover: (r) => { c.portada = c.portada && c.portada.id === r.id ? null : { ...r }; guardar("Portada actualizada"); },
        onDelete: async (r, i) => {
          c.fotos.splice(i, 1);
          if (c.portada && c.portada.id === r.id) c.portada = null;
          await soltarRef(r);
          guardar("Archivo quitado");
        },
      });
    }
  }
  function mover(i, d) {
    const [c] = data.categorias.splice(i, 1);
    data.categorias.splice(i + d, 0, c);
    guardar("Orden actualizado");
  }
  async function nuevaCategoria() {
    const nombre = prompt("Nombre de la nueva categoría (ej: Bodas, Producto, Moda):");
    if (!nombre || !nombre.trim()) return;
    const porArtistas = confirm("¿Organizar esta categoría por artistas?\n\nAceptar = por artistas (nombre + portada + galería)\nCancelar = general (solo fotos y videos)");
    const c = { id: idUnico(nombre, data.categorias), nombre: nombre.trim(), tipo: porArtistas ? "artistas" : "general", descripcion: "", portada: null };
    porArtistas ? (c.artistas = []) : (c.fotos = []);
    data.categorias.push(c);
    sel = { tipo: "cat", id: c.id };
    guardar("Categoría creada");
  }
  async function borrarCategoria(c) {
    const n = c.tipo === "artistas" ? (c.artistas || []).length + " artistas" : (c.fotos || []).length + " archivos";
    if (!confirm(`¿Eliminar la categoría "${c.nombre}" y su contenido (${n})?\nEsto no se puede deshacer.`)) return;
    data.categorias = data.categorias.filter((x) => x !== c);
    const refs = [c.portada, ...(c.fotos || []), ...(c.artistas || []).flatMap((a) => [a.portada, ...(a.fotos || [])])].filter(Boolean);
    for (const r of refs) await soltarRef(r);
    sel = { tipo: "intro" };
    guardar("Categoría eliminada");
  }

  /* ---------- Deportes: división → torneo → partido ---------- */
  const TORNEOS = ["Apertura", "Clausura"];
  const JORNADAS = [...Array.from({ length: 22 }, (_, i) => `Jornada ${i + 1}`), "Cuartos de final · ida", "Cuartos de final · vuelta", "Semifinal · ida", "Semifinal · vuelta", "Final · ida", "Final · vuelta", "Gran final", "Supercopa", "Amistoso"];
  const EQUIPOS = ["Saprissa", "Alajuelense", "Herediano", "Cartaginés", "San Carlos", "Puntarenas", "Pérez Zeledón", "Sporting", "Liberia", "Guanacasteca", "Santos de Guápiles", "Municipal Grecia", "Dimas Escazú", "Moravia"];
  const ordenJornada = (j) => { const n = parseInt(String(j).replace(/\D+/g, " ").trim(), 10); const k = JORNADAS.indexOf(j); return /^Jornada/.test(j) && n ? n : k >= 0 ? 100 + k : 200; };
  const claveTorneo = (a) => `${a.torneo || "Torneo"} ${a.anio || ""}`.trim();
  const ordenTorneo = (k) => { const [t, y] = [k.split(" ")[0], +k.split(" ").pop() || 0]; return -(y * 10 + (t === "Apertura" ? 2 : t === "Clausura" ? 1 : 0)); };
  H.deporte = { TORNEOS, JORNADAS, ordenJornada, claveTorneo, ordenTorneo };
  const nombrePartido = (a) => [a.local, a.visitante].filter(Boolean).join(" vs ") || "Partido";
  const divisionesDe = (c) => { const d = [...(c.divisiones || [])]; (c.artistas || []).forEach((a) => a.division && !d.includes(a.division) && d.push(a.division)); return d.length ? d : [...H.DIVISIONES]; };
  // Para que lo vean todos, Deportes se edita con la sesión de administrador
  async function conSesion(body, volver) {
    if (!H.publicoRemoto || !H._gestion) return true;
    if (await H._gestion.sesionPrivada()) return true;
    H._gestion.loginPrivado(body, volver);
    return false;
  }
  async function cuerpoDeportes(c, body) {
    if (!(await conSesion(body, () => pintar()))) return;
    const divs = divisionesDe(c);
    const partidos = c.artistas || [];
    body.innerHTML = `
      <div class="adm__card">
        <h3>Divisiones <span class="adm__crumbs">${divs.length}</span></h3>
        <p class="help">Son las ramas de Deportes, como los artistas en Conciertos. Adentro de cada una van los torneos y los partidos.</p>
        <div class="dep-divs">${divs.map((d) => {
          const n = partidos.filter((a) => a.division === d).length;
          return `<span class="dep-div">${esc(d)} <em>${n}</em>${n ? "" : `<button data-qdiv="${esc(d)}" title="Quitar división">✕</button>`}</span>`;
        }).join("")}</div>
        <div class="adm__row" style="margin-top:.8rem"><input type="text" id="nuevaDiv" placeholder="Ej: Liga de Ascenso, Selección, Sub-20" style="flex:1;min-width:200px" /><button class="abtn abtn--sm" id="addDiv">＋ Añadir división</button></div>
      </div>
      <div class="adm__card">
        <h3>Partidos <span class="adm__crumbs">${partidos.length} en total</span></h3>
        <p class="help">Cada partido tiene su división, torneo, jornada, los equipos, una portada y su galería.${H.publicoRemoto ? " Lo que guardes aquí lo ve cualquier visitante." : ""}</p>
        <div class="adm__row" style="margin-bottom:.4rem"><button class="abtn abtn--pink" id="nuevoPartido">＋ Añadir partido</button></div>
        <div id="depLista"></div>
      </div>`;
    const lista = $("#depLista", body);
    lista.innerHTML = divs.map((d) => {
      const ps = partidos.filter((a) => a.division === d);
      if (!ps.length) return "";
      const torneos = [...new Set(ps.map(claveTorneo))].sort((x, y) => ordenTorneo(x) - ordenTorneo(y));
      return `<section class="dep-grupo"><h4>${esc(d)}</h4>${torneos.map((t) => `
        <p class="dep-torneo">${esc(t)} <span>${ps.filter((a) => claveTorneo(a) === t).length} partidos</span></p>
        <div class="alist">${ps.filter((a) => claveTorneo(a) === t).sort((x, y) => ordenJornada(x.jornada) - ordenJornada(y.jornada)).map((a) => `
          <button class="acard" data-art="${esc(a.id)}">${miniatura(a.portada || (a.fotos || [])[0])}
            <span>${esc(nombrePartido(a))}<small>${esc(a.jornada || "")} · ${(a.fotos || []).length} archivos</small></span></button>`).join("")}</div>`).join("")}</section>`;
    }).join("") || '<p class="help" style="margin:.6rem 0 0">Todavía no hay partidos. Tocá «＋ Añadir partido».</p>';
    $$("[data-art]", lista).forEach((b) => b.addEventListener("click", () => { sel = { tipo: "artista", cat: c.id, id: b.dataset.art }; pintar(); }));
    $("#nuevoPartido", body).addEventListener("click", () => formPartido(c));
    $("#addDiv", body).addEventListener("click", () => {
      const v = $("#nuevaDiv", body).value.trim();
      if (!v) return avisar("Escribí el nombre de la división");
      if (divs.some((d) => d.toLowerCase() === v.toLowerCase())) return avisar("Esa división ya existe");
      c.divisiones = [...divs, v];
      guardar("División añadida");
    });
    $$("[data-qdiv]", body).forEach((b) => b.addEventListener("click", () => {
      c.divisiones = divs.filter((d) => d !== b.dataset.qdiv);
      guardar("División quitada");
    }));
  }
  // Campos del partido (para crear y para editar)
  function camposPartido(c, a = {}) {
    const ult = JSON.parse(localStorage.getItem("hdz-ult-partido") || "{}");
    const v = (k, def = "") => esc(a[k] ?? ult[k] ?? def);
    const equipos = [...new Set([...EQUIPOS, ...(c.artistas || []).flatMap((x) => [x.local, x.visitante]).filter(Boolean)])];
    const anio = new Date().getFullYear();
    return `
      <datalist id="dlEquipos">${equipos.map((e) => `<option value="${esc(e)}">`).join("")}</datalist>
      <datalist id="dlJornadas">${JORNADAS.map((j) => `<option value="${esc(j)}">`).join("")}</datalist>
      <div class="adm__fields">
        <label>División<select id="pDiv">${divisionesDe(c).map((d) => `<option ${d === (a.division ?? ult.division) ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></label>
        <label>Torneo<select id="pTorneo">${TORNEOS.map((t) => `<option ${t === (a.torneo ?? ult.torneo) ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>Año<input type="number" id="pAnio" min="2000" max="2100" value="${v("anio", anio)}" /></label>
        <label>Jornada<input type="text" id="pJornada" list="dlJornadas" value="${esc(a.jornada || "")}" placeholder="Ej: Jornada 1" /></label>
        <label>Equipo local *<input type="text" id="pLocal" list="dlEquipos" value="${esc(a.local || "")}" placeholder="Ej: Saprissa" /></label>
        <label>Rival (visitante) *<input type="text" id="pVisita" list="dlEquipos" value="${esc(a.visitante || "")}" placeholder="Ej: Alajuelense" /></label>
        <label>Fecha (opcional)<input type="date" id="pFecha" value="${esc(a.fecha || "")}" /></label>
        <label>Estadio (opcional)<input type="text" id="pLugar" value="${esc(a.lugar || "")}" placeholder="Ej: Estadio Ricardo Saprissa" /></label>
      </div>`;
  }
  function leerPartido() {
    const r = {
      division: $("#pDiv").value, torneo: $("#pTorneo").value, anio: $("#pAnio").value.trim(),
      jornada: $("#pJornada").value.trim(), local: $("#pLocal").value.trim(), visitante: $("#pVisita").value.trim(),
      fecha: $("#pFecha").value, lugar: $("#pLugar").value.trim(),
    };
    if (!r.local || !r.visitante) { avisar("Escribí los dos equipos"); return null; }
    localStorage.setItem("hdz-ult-partido", JSON.stringify({ division: r.division, torneo: r.torneo, anio: r.anio }));
    return { ...r, nombre: nombrePartido(r) };
  }
  function formPartido(c) {
    $("#catBody").insertAdjacentHTML("afterbegin", `
      <div class="adm__card" id="formArt">
        <h3>Nuevo partido</h3>
        ${camposPartido(c)}
        <p class="help" style="margin:.9rem 0 .5rem">Portada (foto o video) — opcional, se puede agregar después:</p>
        ${drop("Elegir portada", false, "image/*,video/*", true)}
        <div class="adm__row"><button class="abtn abtn--pink" id="crearArt">Crear partido</button><button class="abtn" id="cancelArt">Cancelar</button></div>
      </div>`);
    let portada = null;
    const form = $("#formArt");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    zonaDrop($(".drop", form), async (files) => {
      const [ref] = await subir([files[0]], $(".progress", form), { remoto: true });
      if (!ref) return;
      if (portada) await H.borrarArchivo(portada);
      portada = ref;
      $(".drop strong", form).textContent = "✓ " + (ref.nombre || "Portada lista");
    });
    $("#pLocal").focus();
    $("#cancelArt").addEventListener("click", async () => { if (portada) await H.borrarArchivo(portada); pintar(); });
    $("#crearArt").addEventListener("click", () => {
      const datos = leerPartido();
      if (!datos) return;
      const base = `${datos.local}-${datos.visitante}-${datos.torneo}-${datos.anio}-${datos.jornada || ""}`;
      const a = { id: idUnico(base, c.artistas || []), ...datos, portada, fotos: [] };
      c.artistas = (c.artistas || []).concat(a);
      sel = { tipo: "artista", cat: c.id, id: a.id };
      guardar("Partido creado");
    });
  }
  async function pPartido(c, a) {
    $("#crumbs").innerHTML = `<p class="adm__crumbs"><button id="volver">${esc(c.nombre)}</button> / ${esc(a.division || "Partido")}</p><h2>${esc(nombrePartido(a))}</h2>`;
    $("#volver").addEventListener("click", () => { sel = { tipo: "cat", id: c.id }; pintar(); });
    if (!(await conSesion($("#content"), () => pintar()))) return;
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Datos del partido
          <span class="adm__row"><button class="abtn abtn--sm abtn--danger" id="borrarArt">Eliminar partido</button></span>
        </h3>
        ${camposPartido(c, a)}
        <div class="adm__row" style="margin-top:.9rem"><button class="abtn abtn--pink abtn--sm" id="guardarArt">Guardar cambios</button></div>
      </div>
      ${bloqueMedios(a, "del partido")}`;
    $("#guardarArt").addEventListener("click", () => {
      const datos = leerPartido();
      if (!datos) return;
      Object.assign(a, datos);
      guardar("Partido guardado");
    });
    $("#borrarArt").addEventListener("click", async () => {
      if (!confirm(`¿Eliminar el partido "${nombrePartido(a)}" y sus ${(a.fotos || []).length} archivos?`)) return;
      c.artistas.splice(c.artistas.indexOf(a), 1);
      for (const r of [a.portada, ...(a.fotos || [])].filter(Boolean)) await soltarRef(r);
      sel = { tipo: "cat", id: c.id };
      guardar("Partido eliminado");
    });
    conectarMedios(a, { remoto: true });
  }
  // Portada + galería (compartido por artistas y partidos)
  function bloqueMedios(a, de) {
    return `
      <div class="adm__card">
        <h3>Portada (foto o video)</h3>
        <p class="help">Es lo que se ve en la tarjeta y arriba de la galería. También podés marcar cualquier foto de la galería con ★.</p>
        <div class="cover">
          <div class="cover__img">${miniatura(a.portada)}</div>
          <div style="flex:1;min-width:220px" id="dropPortada">${drop(a.portada ? "Reemplazar portada" : "Subir portada", false, "image/*,video/*", true)}
            ${a.portada ? '<button class="abtn abtn--sm abtn--danger" id="quitarPortada">Quitar portada</button>' : ""}</div>
        </div>
      </div>
      <div class="adm__card">
        <h3>Galería <span class="adm__crumbs">${(a.fotos || []).length} archivos</span></h3>
        <div id="dropFotos">${drop("Subí las fotos y videos " + de)}</div>
        <div class="thumbs" id="thumbs"></div>
      </div>`;
  }
  function conectarMedios(a, opts = {}) {
    zonaDrop($("#dropPortada .drop"), async (files) => {
      const [ref] = await subir([files[0]], $("#dropPortada .progress"), opts);
      if (!ref) return;
      const viejo = a.portada;
      a.portada = ref;
      await soltarRef(viejo);
      guardar("Portada actualizada");
    });
    $("#quitarPortada")?.addEventListener("click", async () => {
      const viejo = a.portada;
      a.portada = null;
      await soltarRef(viejo);
      guardar("Portada quitada");
    });
    zonaDrop($("#dropFotos .drop"), async (files) => {
      const refs = await subir(files, $("#dropFotos .progress"), opts);
      if (!refs.length) return;
      a.fotos = (a.fotos || []).concat(refs);
      guardar(`${refs.length} archivo(s) agregados`);
    });
    thumbs($("#thumbs"), a.fotos || [], a.portada, {
      onCover: async (r) => {
        const viejo = a.portada;
        a.portada = viejo && viejo.id === r.id ? null : { ...r };
        await soltarRef(viejo);
        guardar("Portada actualizada");
      },
      onDelete: async (r, k) => {
        a.fotos.splice(k, 1);
        if (a.portada && a.portada.id === r.id) a.portada = null;
        await soltarRef(r);
        guardar("Archivo quitado");
      },
    });
  }

  /* ---------- Artista ---------- */
  function nuevoArtista(c) {
    $("#catBody").insertAdjacentHTML("afterbegin", `
      <div class="adm__card" id="formArt">
        <h3>Nuevo artista</h3>
        <div class="adm__fields">
          <label>Nombre del artista o banda *<input type="text" id="aNombre" placeholder="Ej: Nombre del artista" /></label>
          <label>Lugar<input type="text" id="aLugar" placeholder="Ej: Estadio Nacional" /></label>
          <label>Fecha<input type="text" id="aFecha" placeholder="Ej: Marzo 2026" /></label>
        </div>
        <p class="help" style="margin:.9rem 0 .5rem">Portada (foto o video) — opcional, se puede agregar después:</p>
        ${drop("Elegir portada", false, "image/*,video/*", true)}
        <div class="adm__row"><button class="abtn abtn--pink" id="crearArt">Crear artista</button><button class="abtn" id="cancelArt">Cancelar</button></div>
      </div>`);
    let portada = null;
    const form = $("#formArt");
    zonaDrop($(".drop", form), async (files) => {
      const [ref] = await subir([files[0]], $(".progress", form));
      if (!ref) return;
      if (portada) await H.borrarArchivo(portada);
      portada = ref;
      $(".drop strong", form).textContent = "✓ " + (ref.nombre || "Portada lista");
    });
    $("#aNombre").focus();
    $("#cancelArt").addEventListener("click", async () => { if (portada) await H.borrarArchivo(portada); pintar(); });
    $("#crearArt").addEventListener("click", () => {
      const nombre = $("#aNombre").value.trim();
      if (!nombre) return avisar("Escribí el nombre del artista");
      const a = { id: idUnico(nombre, c.artistas || []), nombre, lugar: $("#aLugar").value.trim(), fecha: $("#aFecha").value.trim(), portada, fotos: [] };
      c.artistas = (c.artistas || []).concat(a);
      sel = { tipo: "artista", cat: c.id, id: a.id };
      guardar("Artista creado");
    });
  }
  async function pArtista(c, a) {
    const i = c.artistas.indexOf(a);
    if (H.publicoRemoto && !(await conSesion($("#content"), () => pintar()))) { $("#crumbs").innerHTML = `<p class="adm__crumbs">${esc(c.nombre)}</p><h2>${esc(a.nombre)}</h2>`; return; }
    $("#crumbs").innerHTML = `<p class="adm__crumbs"><button id="volver">${esc(c.nombre)}</button> / Artista</p><h2>${esc(a.nombre)}</h2>`;
    $("#volver").addEventListener("click", () => { sel = { tipo: "cat", id: c.id }; pintar(); });
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Datos del artista
          <span class="adm__row">
            <button class="abtn abtn--sm" id="aSubir" ${i === 0 ? "disabled" : ""}>↑</button>
            <button class="abtn abtn--sm" id="aBajar" ${i === c.artistas.length - 1 ? "disabled" : ""}>↓</button>
            <button class="abtn abtn--sm abtn--danger" id="borrarArt">Eliminar artista</button>
          </span>
        </h3>
        <div class="adm__fields">
          <label>Nombre<input type="text" id="aNombre" value="${esc(a.nombre)}" /></label>
          <label>Lugar<input type="text" id="aLugar" value="${esc(a.lugar || "")}" /></label>
          <label>Fecha<input type="text" id="aFecha" value="${esc(a.fecha || "")}" /></label>
        </div>
        <div class="adm__row" style="margin-top:.9rem"><button class="abtn abtn--pink abtn--sm" id="guardarArt">Guardar cambios</button></div>
      </div>
      <div class="adm__card">
        <h3>Portada (foto o video)</h3>
        <p class="help">Es lo que se ve al pasar el mouse por su nombre y arriba de su galería. También podés marcar cualquier foto de la galería con ★.</p>
        <div class="cover">
          <div class="cover__img">${miniatura(a.portada)}</div>
          <div style="flex:1;min-width:220px" id="dropPortada">${drop(a.portada ? "Reemplazar portada" : "Subir portada", false, "image/*,video/*", true)}
            ${a.portada ? '<button class="abtn abtn--sm abtn--danger" id="quitarPortada">Quitar portada</button>' : ""}</div>
        </div>
      </div>
      <div class="adm__card">
        <h3>Galería <span class="adm__crumbs">${(a.fotos || []).length} archivos</span></h3>
        <div id="dropFotos">${drop("Subí las fotos y videos de " + esc(a.nombre))}</div>
        <div class="thumbs" id="thumbs"></div>
      </div>`;
    $("#guardarArt").addEventListener("click", () => {
      const nombre = $("#aNombre").value.trim();
      if (!nombre) return avisar("El nombre no puede quedar vacío");
      Object.assign(a, { nombre, lugar: $("#aLugar").value.trim(), fecha: $("#aFecha").value.trim() });
      guardar("Artista guardado");
    });
    const moverA = (d) => { c.artistas.splice(i, 1); c.artistas.splice(i + d, 0, a); guardar("Orden actualizado"); };
    $("#aSubir").addEventListener("click", () => moverA(-1));
    $("#aBajar").addEventListener("click", () => moverA(1));
    $("#borrarArt").addEventListener("click", async () => {
      if (!confirm(`¿Eliminar a "${a.nombre}" y sus ${(a.fotos || []).length} archivos?`)) return;
      c.artistas.splice(i, 1);
      for (const r of [a.portada, ...(a.fotos || [])].filter(Boolean)) await soltarRef(r);
      sel = { tipo: "cat", id: c.id };
      guardar("Artista eliminado");
    });
    zonaDrop($("#dropPortada .drop"), async (files) => {
      const [ref] = await subir([files[0]], $("#dropPortada .progress"));
      if (!ref) return;
      const viejo = a.portada;
      a.portada = ref;
      await soltarRef(viejo);
      guardar("Portada actualizada");
    });
    $("#quitarPortada")?.addEventListener("click", async () => {
      const viejo = a.portada;
      a.portada = null;
      await soltarRef(viejo);
      guardar("Portada quitada");
    });
    zonaDrop($("#dropFotos .drop"), async (files) => {
      const refs = await subir(files, $("#dropFotos .progress"));
      if (!refs.length) return;
      a.fotos = (a.fotos || []).concat(refs);
      guardar(`${refs.length} archivo(s) agregados`);
    });
    thumbs($("#thumbs"), a.fotos || [], a.portada, {
      onCover: async (r) => {
        const viejo = a.portada;
        a.portada = viejo && viejo.id === r.id ? null : { ...r };
        await soltarRef(viejo);
        guardar("Portada actualizada");
      },
      onDelete: async (r, k) => {
        a.fotos.splice(k, 1);
        if (a.portada && a.portada.id === r.id) a.portada = null;
        await soltarRef(r);
        guardar("Archivo quitado");
      },
    });
  }

  /* ---------- Publicar ---------- */
  async function exportar() {
    const b = $("#exportar");
    b.disabled = true;
    b.textContent = "Preparando…";
    try {
      const zip = await H.exportar(data);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(zip);
      a.download = `hdzvisuals-portafolio-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      avisar("Zip descargado");
      ayuda();
    } catch (e) {
      console.error(e);
      alert("No se pudo generar el zip: " + e.message);
    }
    b.disabled = false;
    b.textContent = "⬇ Descargar para publicar";
  }
  function ayuda() {
    alert(
      "Cómo publicar tus cambios para que todos los vean:\n\n" +
      "1. Tocá «Descargar para publicar». Se baja un .zip.\n" +
      "2. Descomprimilo DENTRO de la carpeta del sitio web (reemplazá los archivos si te pregunta). Trae:\n" +
      "     • assets/portafolio.js\n" +
      "     • assets/media/ (tus fotos y videos nuevos)\n" +
      "3. Subí esos archivos a tu hosting (GitHub, Netlify, etc.).\n\n" +
      "Mientras tanto, todo lo que subas queda guardado en este navegador y lo ves aquí mismo."
    );
  }
  function respaldo() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(H.respaldo(data));
    a.download = `hdzvisuals-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  // Sube a Supabase lo que se había guardado en este navegador (modo local)
  async function migrar(local) {
    if (!confirm("¿Subir a Supabase las fotos, artistas y categorías guardados en este navegador?\n\nReemplaza el contenido actual de Supabase.")) return;
    const b = $("#migrar");
    b.disabled = true;
    const copia = JSON.parse(JSON.stringify(local));
    const refs = H.todasLasRefs(copia).filter((r) => !r.src);
    const nuevos = new Map();
    let n = 0;
    try {
      for (const r of refs) {
        if (!nuevos.has(r.id)) {
          b.textContent = `Subiendo ${++n}…`;
          const blob = await H.blobLocal(r.id);
          if (!blob) continue;
          nuevos.set(r.id, await H.agregarArchivo(new File([blob], `${r.id}.${r.ext || H.extDe(blob)}`, { type: blob.type })));
        }
        const nr = nuevos.get(r.id);
        if (nr) Object.assign(r, { id: nr.id, src: nr.src, ruta: nr.ruta, ext: nr.ext });
      }
      data = copia;
      await guardar("Listo: todo quedó en Supabase");
    } catch (e) {
      alert("Se detuvo la subida: " + e.message);
      b.disabled = false;
      b.textContent = "⬆ Subir lo guardado en este navegador";
    }
  }
  async function descartar() {
    if (!confirm("¿Borrar los cambios guardados en este navegador y volver a lo publicado?\n\nDescargá primero el zip si querés conservarlos.")) return;
    await H.descartarLocal();
    sessionStorage.removeItem("hdz-admin");
    location.hash = "";
    location.reload();
  }

  // Pedir al navegador que no borre los datos guardados
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
