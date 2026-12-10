/*
 * HDZVisuals — Panel de administración: Dashboard, Blog, Agenda y Contabilidad.
 * Se engancha al panel principal (admin.js) mediante HDZ.adminPaginas.
 * La CONTABILIDAD es privada: nunca se guarda en el portafolio público ni en el zip.
 */
(() => {
  const H = window.HDZ;
  const crc = new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC", maximumFractionDigits: 0 });
  const dinero = (n) => crc.format(Math.round(+n || 0));
  const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const fechaCorta = (iso) => { if (!iso) return "—"; const [y, m, d] = iso.split("-"); return `${+d} ${MESES[+m - 1]} ${y}`; };
  const TIPOS_EV = { concierto: "Concierto", futbol: "Fútbol", deporte: "Otro deporte", retrato: "Sesión / retrato", actividad: "Actividad / evento", otro: "Otro" };
  const TIPOS_POST = { concierto: "Concierto", futbol: "Fútbol", otro: "Otro" };
  const METODOS = ["SINPE Móvil", "Transferencia", "Efectivo", "Tarjeta", "Otro"];
  const num = (v) => { const n = parseFloat(String(v ?? "").replace(/[^\d.,-]/g, "").replace(/\./g, "").replace(",", ".")); return isFinite(n) ? n : 0; };

  /* ---------- Contabilidad: carga y guardado (privado) ---------- */
  let conta = null;
  async function cargarConta() {
    if (!conta) {
      try { conta = await H.conta.cargar(); } catch (e) { console.error(e); conta = { movimientos: [], error: e.message }; }
      conta.movimientos = conta.movimientos || [];
    }
    return conta;
  }
  async function guardarConta(ctx, msg) {
    try { await H.conta.guardar({ movimientos: conta.movimientos }); if (msg) ctx.avisar(msg); }
    catch (e) { alert("No se pudo guardar la contabilidad: " + e.message); }
  }
  const neto = (m) => num(m.ingreso) - num(m.gasto);
  const enPeriodo = (m, p) => {
    if (!m.fecha) return p === "todo";
    const hoy = hoyISO();
    if (p === "mes") return m.fecha.slice(0, 7) === hoy.slice(0, 7);
    if (p === "anio") return m.fecha.slice(0, 4) === hoy.slice(0, 4);
    if (/^\d{4}$/.test(p)) return m.fecha.slice(0, 4) === p;
    return true;
  };
  function totales(lista) {
    return lista.reduce((t, m) => {
      t.ingresos += num(m.ingreso); t.gastos += num(m.gasto);
      if (m.estado === "pendiente") t.porCobrar += num(m.ingreso);
      t.eventos += 1;
      return t;
    }, { ingresos: 0, gastos: 0, porCobrar: 0, eventos: 0 });
  }
  // Ingresos por mes de los últimos n meses (terminando en el mes actual) o de un año dado
  function porMes(lista, { n = 6, anio = null } = {}) {
    const hoy = new Date();
    const claves = [];
    if (anio) for (let m = 1; m <= 12; m++) claves.push(`${anio}-${String(m).padStart(2, "0")}`);
    else for (let i = n - 1; i >= 0; i--) { const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1); claves.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }
    return claves.map((k) => {
      const del = lista.filter((m) => (m.fecha || "").slice(0, 7) === k);
      return { clave: k, label: MESES[+k.slice(5) - 1], valor: del.reduce((s, m) => s + num(m.ingreso), 0), n: del.length, neto: del.reduce((s, m) => s + neto(m), 0) };
    });
  }

  /* ---------- Gráfico de barras (una serie, sin leyenda, tooltip al pasar) ---------- */
  function barras(cont, datos, { vacio = "Todavía no hay ingresos registrados." } = {}) {
    const W = 640, Hh = 230, L = 64, R = 12, T = 22, B = 28;
    const max = Math.max(...datos.map((d) => d.valor), 0);
    if (!max) { cont.innerHTML = `<p class="chart__empty">${vacio}</p>`; return; }
    const paso = (() => { const bruto = max / 4, e = Math.pow(10, Math.floor(Math.log10(bruto))); const f = bruto / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; })();
    const top = Math.ceil(max / paso) * paso;
    const y = (v) => T + (Hh - T - B) * (1 - v / top);
    const banda = (W - L - R) / datos.length, ancho = Math.min(46, banda * 0.62);
    const corto = (v) => v >= 1e6 ? `₡${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M` : v >= 1e3 ? `₡${Math.round(v / 1e3)}k` : `₡${v}`;
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += paso) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="chart__grid"/><text x="${L - 8}" y="${y(v) + 4}" class="chart__ax" text-anchor="end">${corto(v)}</text>`;
    const ultimoConDato = datos.map((d) => d.valor > 0).lastIndexOf(true);
    const marcas = datos.map((d, i) => {
      const cx = L + banda * i + banda / 2, x = cx - ancho / 2, yy = y(d.valor), h = Math.max(0, Hh - B - yy), r = Math.min(4, h);
      const barra = d.valor > 0 ? `<path class="chart__bar" d="M${x},${Hh - B} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + ancho - r} Q${x + ancho},${yy} ${x + ancho},${yy + r} V${Hh - B} Z"/>` : "";
      const etiqueta = i === ultimoConDato ? `<text x="${cx}" y="${yy - 7}" class="chart__val" text-anchor="middle">${corto(d.valor)}</text>` : "";
      return `<g class="chart__col" data-i="${i}">${barra}${etiqueta}<text x="${cx}" y="${Hh - 8}" class="chart__ax" text-anchor="middle">${d.label}</text><rect x="${L + banda * i}" y="${T}" width="${banda}" height="${Hh - T - B}" fill="transparent"/></g>`;
    }).join("");
    cont.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Ingresos por mes">${g}<line x1="${L}" x2="${W - R}" y1="${Hh - B}" y2="${Hh - B}" class="chart__base"/>${marcas}</svg><div class="chart__tip" hidden></div></div>`;
    const tip = cont.querySelector(".chart__tip"), svg = cont.querySelector("svg");
    cont.querySelectorAll(".chart__col").forEach((c) => {
      c.addEventListener("mouseenter", () => {
        const d = datos[+c.dataset.i];
        svg.classList.add("is-hover"); c.classList.add("is-on");
        tip.innerHTML = `<b>${d.label} ${d.clave.slice(0, 4)}</b><span>Ingresos: ${dinero(d.valor)}</span><span>Ganancia neta: ${dinero(d.neto)}</span><span>${d.n} ${d.n === 1 ? "registro" : "registros"}</span>`;
        tip.hidden = false;
        const bx = c.getBoundingClientRect(), cx = cont.getBoundingClientRect();
        tip.style.left = Math.min(cx.width - 170, Math.max(0, bx.left - cx.left + bx.width / 2 - 85)) + "px";
      });
      c.addEventListener("mouseleave", () => { svg.classList.remove("is-hover"); c.classList.remove("is-on"); tip.hidden = true; });
    });
  }

  /* =========================================================
   * DASHBOARD
   * ========================================================= */
  async function dashboard(ctx) {
    const { $, esc, data } = ctx;
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Panel</p><h2>Dashboard</h2>`;
    $("#content").innerHTML = `<p class="adm__crumbs">Cargando…</p>`;
    const c = await cargarConta();
    const mes = totales(c.movimientos.filter((m) => enPeriodo(m, "mes")));
    const anio = totales(c.movimientos.filter((m) => enPeriodo(m, "anio")));
    const pend = totales(c.movimientos.filter((m) => m.estado === "pendiente"));
    const prox = (data.eventos || []).filter((e) => e.fecha >= hoyISO()).sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || "")));
    let factPend = { n: 0, total: 0 };
    try {
      const fd = await H.facturasDB.cargar();
      (fd?.docs || []).filter((d) => d.tipo === "factura" && d.estado === "enviada").forEach((d) => { factPend.n++; factPend.total += (H.totalFactura ? H.totalFactura(d).total : 0); });
    } catch (e) { /* sin facturas todavía */ }
    const posts = data.blog || [];
    const fotos = H.todasLasRefs(data).length;
    const artistas = data.categorias.reduce((s, x) => s + (x.artistas || []).length, 0);
    $("#content").innerHTML = `
      <div class="kpis">
        <div class="kpi"><small>Ganancia neta · este mes</small><b>${dinero(mes.ingresos - mes.gastos)}</b><span>${mes.eventos} ${mes.eventos === 1 ? "evento" : "eventos"} · ingresos ${dinero(mes.ingresos)}</span></div>
        <div class="kpi"><small>Ingresos · ${new Date().getFullYear()}</small><b>${dinero(anio.ingresos)}</b><span>Gastos ${dinero(anio.gastos)}</span></div>
        <div class="kpi ${pend.porCobrar ? "kpi--alerta" : ""}"><small>Por cobrar</small><b>${dinero(pend.porCobrar)}</b><span>${pend.eventos} ${pend.eventos === 1 ? "pago pendiente" : "pagos pendientes"}</span></div>
        <div class="kpi ${factPend.n ? "kpi--alerta" : ""}"><small>Facturas sin pagar</small><b>${dinero(factPend.total)}</b><span>${factPend.n} ${factPend.n === 1 ? "factura emitida" : "facturas emitidas"}</span></div>
        <div class="kpi"><small>Próximo evento</small><b class="kpi__txt">${prox[0] ? esc(prox[0].nombre) : "—"}</b><span>${prox[0] ? fechaCorta(prox[0].fecha) + (prox[0].hora ? " · " + esc(prox[0].hora) : "") : "Agregá uno en Agenda"}</span></div>
      </div>
      <div class="adm__card"><h3>Ingresos por mes · últimos 6 meses <button class="abtn abtn--sm" data-ir="conta">Ver contabilidad →</button></h3><div id="chartDash"></div></div>
      <div class="dash2">
        <div class="adm__card"><h3>Próximos eventos <button class="abtn abtn--sm" data-ir="agenda">Agenda →</button></h3>
          ${prox.length ? `<ul class="mini">${prox.slice(0, 4).map((e) => `<li><b>${fechaCorta(e.fecha)}</b><span>${esc(e.nombre)}<small>${esc([e.lugar, e.hora].filter(Boolean).join(" · "))}</small></span></li>`).join("")}</ul>` : '<p class="help">No hay eventos próximos.</p>'}
        </div>
        <div class="adm__card"><h3>Blog <button class="abtn abtn--sm" data-ir="blog">Blog →</button></h3>
          ${posts.length ? `<ul class="mini">${posts.slice().sort((a, b) => (b.creado || "").localeCompare(a.creado || "")).slice(0, 4).map((b) => `<li><b>${b.publicado ? "Publicado" : "Borrador"}</b><span>${esc(b.titulo || "Sin título")}<small>${esc(TIPOS_POST[b.tipo] || "")} · ${fechaCorta(b.fecha)}</small></span></li>`).join("")}</ul>` : '<p class="help">Todavía no hay publicaciones.</p>'}
        </div>
      </div>
      <div class="adm__card"><h3>Accesos rápidos</h3>
        <div class="adm__row">
          <button class="abtn abtn--pink" data-nuevo="blog">＋ Nueva publicación</button>
          <button class="abtn" data-nuevo="agenda">＋ Nuevo evento</button>
          <button class="abtn" data-nuevo="conta">＋ Registrar ingreso</button>
          <button class="abtn" data-nuevo="facturas">＋ Nueva factura</button>
          <button class="abtn" data-cat="conciertos">＋ Fotos de conciertos</button>
        </div>
        <p class="help" style="margin:.9rem 0 0">Contenido: ${artistas} artistas · ${fotos} fotos y videos · ${posts.filter((b) => b.publicado).length} publicaciones · ${(data.eventos || []).length} eventos en agenda.</p>
      </div>`;
    barras($("#chartDash"), porMes(c.movimientos, { n: 6 }));
    $("#content").querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => ctx.ir({ tipo: b.dataset.ir })));
    $("#content").querySelectorAll("[data-nuevo]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.nuevo === "blog") return nuevoPost(ctx);
      ctx.ir({ tipo: b.dataset.nuevo, nuevo: true });
    }));
    $("#content").querySelectorAll("#content [data-cat]").forEach((b) => b.addEventListener("click", () => ctx.ir({ tipo: "cat", id: b.dataset.cat })));
  }

  /* =========================================================
   * BLOG
   * ========================================================= */
  function nuevoPost(ctx) {
    const data = ctx.data;
    data.blog = data.blog || [];
    const p = { id: ctx.idUnico("publicacion-" + hoyISO(), data.blog), titulo: "", tipo: "concierto", fecha: hoyISO(), lugar: "", artista: "", gira: "", teloneros: "",
      local: "", visitante: "", marcador: "", competicion: "", productora: "", resumen: "", contenido: "", etiquetas: [], portada: null, fotos: [], destacado: false, publicado: false, creado: new Date().toISOString() };
    data.blog.unshift(p);
    ctx.sel({ tipo: "blog", id: p.id });
    ctx.guardar("Borrador creado");
  }
  function blog(ctx, sel) {
    const { $, esc, data } = ctx;
    data.blog = data.blog || [];
    const post = sel.id && data.blog.find((b) => b.id === sel.id);
    if (post) return editorPost(ctx, post);
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Contenido</p><h2>Blog</h2>`;
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Publicaciones <button class="abtn abtn--pink abtn--sm" id="nuevoPost">＋ Nueva publicación</button></h3>
        <p class="help">Crónicas de conciertos y partidos con fotos. Los borradores no se ven en la página.</p>
        ${data.blog.length ? `<div class="plist">${data.blog.map((b) => `
          <button class="prow" data-p="${esc(b.id)}">
            <span class="prow__img">${ctx.miniatura(b.portada || (b.fotos || [])[0])}</span>
            <span class="prow__txt"><b>${esc(b.titulo || "Sin título")}</b><small>${esc(TIPOS_POST[b.tipo] || "")} · ${fechaCorta(b.fecha)} · ${(b.fotos || []).length} fotos</small></span>
            ${b.destacado ? '<span class="chip chip--star">★ Destacada</span>' : ""}
            <span class="chip ${b.publicado ? "chip--ok" : ""}">${b.publicado ? "Publicado" : "Borrador"}</span>
          </button>`).join("")}</div>` : '<div class="adm__empty">Todavía no hay publicaciones. Creá la primera: por ejemplo, la crónica del último concierto.</div>'}
      </div>`;
    $("#nuevoPost").addEventListener("click", () => nuevoPost(ctx));
    $("#content").querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => ctx.ir({ tipo: "blog", id: b.dataset.p })));
  }
  function editorPost(ctx, b) {
    const { $, esc, data } = ctx;
    $("#crumbs").innerHTML = `<p class="adm__crumbs"><button id="volverBlog">Blog</button> / ${b.publicado ? "Publicado" : "Borrador"}</p><h2>${esc(b.titulo || "Nueva publicación")}</h2>`;
    $("#volverBlog").addEventListener("click", () => ctx.ir({ tipo: "blog" }));
    const f = (k) => esc(b[k] || "");
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Información
          <span class="adm__row">
            ${b.publicado ? '<button class="abtn abtn--sm" id="verPost">Ver en la página ↗</button>' : ""}
            <button class="abtn abtn--sm abtn--danger" id="borrarPost">Eliminar</button>
          </span>
        </h3>
        <div class="adm__fields">
          <label style="grid-column:1/-1">Título *<input type="text" id="pTitulo" value="${f("titulo")}" placeholder="Ej: Bunbury hizo vibrar el Estadio Nacional" /></label>
          <label>Tipo
            <select id="pTipo">${Object.entries(TIPOS_POST).map(([k, v]) => `<option value="${k}" ${b.tipo === k ? "selected" : ""}>${v}</option>`).join("")}</select>
          </label>
          <label>Fecha del evento<input type="date" id="pFecha" value="${f("fecha")}" /></label>
          <label>Lugar<input type="text" id="pLugar" value="${f("lugar")}" placeholder="Ej: Estadio Nacional, San José" /></label>
          <label data-solo="concierto">Artista o banda<input type="text" id="pArtista" value="${f("artista")}" /></label>
          <label data-solo="concierto">Gira / tour<input type="text" id="pGira" value="${f("gira")}" /></label>
          <label data-solo="concierto">Teloneros<input type="text" id="pTeloneros" value="${f("teloneros")}" /></label>
          <label data-solo="futbol">Equipo local<input type="text" id="pLocal" value="${f("local")}" placeholder="Ej: Saprissa" /></label>
          <label data-solo="futbol">Equipo visitante<input type="text" id="pVisitante" value="${f("visitante")}" placeholder="Ej: Alajuelense" /></label>
          <label data-solo="futbol">Marcador final<input type="text" id="pMarcador" value="${f("marcador")}" placeholder="Ej: 2 - 1" /></label>
          <label data-solo="futbol">Competición<input type="text" id="pCompeticion" value="${f("competicion")}" placeholder="Ej: Liga Promerica · Clausura" /></label>
          <label data-solo="otro">Protagonista<input type="text" id="pProtagonista" value="${f("protagonista")}" /></label>
          <label>Productora / organiza<input type="text" id="pProductora" value="${f("productora")}" /></label>
        </div>
        <label style="margin-top:.8rem">Descripción corta (se ve en la tarjeta)<textarea id="pResumen" rows="2" maxlength="280">${f("resumen")}</textarea></label>
        <label style="margin-top:.8rem">Crónica completa (dejá una línea en blanco entre párrafos)<textarea id="pContenido" rows="9">${f("contenido")}</textarea></label>
        <label style="margin-top:.8rem">Etiquetas (separadas por coma)<input type="text" id="pEtiquetas" value="${esc((b.etiquetas || []).join(", "))}" placeholder="Ej: rock, estadio nacional, 2026" /></label>
        <div class="adm__row" style="margin-top:1rem;gap:1.2rem">
          <label class="check"><input type="checkbox" id="pDestacado" ${b.destacado ? "checked" : ""} /> Destacar (sale grande y primero)</label>
          <label class="check"><input type="checkbox" id="pPublicado" ${b.publicado ? "checked" : ""} /> Publicado (visible en la página)</label>
        </div>
        <div class="adm__row" style="margin-top:1rem"><button class="abtn abtn--pink" id="guardarPost">Guardar</button></div>
      </div>
      <div class="adm__card">
        <h3>Portada (foto o video)</h3>
        <div class="cover">
          <div class="cover__img" style="aspect-ratio:16/10;width:220px">${ctx.miniatura(b.portada)}</div>
          <div style="flex:1;min-width:220px" id="dropPortadaP">${ctx.drop(b.portada ? "Reemplazar portada" : "Subir portada", false, "image/*,video/*", true)}
            ${b.portada ? '<button class="abtn abtn--sm abtn--danger" id="quitarPortadaP">Quitar portada</button>' : ""}</div>
        </div>
      </div>
      <div class="adm__card">
        <h3>Fotos de la crónica <span class="adm__crumbs">${(b.fotos || []).length} archivos</span></h3>
        <div id="dropFotosP">${ctx.drop("Subí las fotos y videos de esta publicación")}</div>
        <div class="thumbs" id="thumbsP"></div>
      </div>`;
    const mostrarCampos = () => {
      const t = $("#pTipo").value;
      $("#content").querySelectorAll("[data-solo]").forEach((el) => (el.hidden = el.dataset.solo !== t));
    };
    $("#pTipo").addEventListener("change", mostrarCampos);
    mostrarCampos();
    const leer = () => {
      const v = (id) => $("#" + id).value.trim();
      Object.assign(b, {
        titulo: v("pTitulo"), tipo: $("#pTipo").value, fecha: $("#pFecha").value, lugar: v("pLugar"),
        artista: v("pArtista"), gira: v("pGira"), teloneros: v("pTeloneros"),
        local: v("pLocal"), visitante: v("pVisitante"), marcador: v("pMarcador"), competicion: v("pCompeticion"),
        protagonista: v("pProtagonista"), productora: v("pProductora"),
        resumen: v("pResumen"), contenido: $("#pContenido").value.trim(),
        etiquetas: v("pEtiquetas").split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean),
        destacado: $("#pDestacado").checked, publicado: $("#pPublicado").checked,
      });
    };
    $("#guardarPost").addEventListener("click", () => {
      leer();
      if (!b.titulo) return ctx.avisar("Escribí un título");
      if (b.publicado && !b.portada && !(b.fotos || []).length) ctx.avisar("Tip: agregá una portada para que la tarjeta se vea mejor");
      ctx.guardar(b.publicado ? "Publicación guardada y visible" : "Borrador guardado");
    });
    $("#verPost")?.addEventListener("click", () => { ctx.cerrar(); location.hash = `#/blog/${encodeURIComponent(b.id)}`; });
    $("#borrarPost").addEventListener("click", async () => {
      if (!confirm(`¿Eliminar "${b.titulo || "esta publicación"}" y sus ${(b.fotos || []).length} fotos?`)) return;
      data.blog = data.blog.filter((x) => x !== b);
      for (const r of [b.portada, ...(b.fotos || [])].filter(Boolean)) await ctx.soltarRef(r);
      ctx.sel({ tipo: "blog" });
      ctx.guardar("Publicación eliminada");
    });
    ctx.zonaDrop($("#dropPortadaP .drop"), async (files) => {
      leer();
      const [ref] = await ctx.subir([files[0]], $("#dropPortadaP .progress"));
      if (!ref) return;
      const viejo = b.portada; b.portada = ref; await ctx.soltarRef(viejo);
      ctx.guardar("Portada actualizada");
    });
    $("#quitarPortadaP")?.addEventListener("click", async () => { leer(); const v = b.portada; b.portada = null; await ctx.soltarRef(v); ctx.guardar("Portada quitada"); });
    ctx.zonaDrop($("#dropFotosP .drop"), async (files) => {
      leer();
      const refs = await ctx.subir(files, $("#dropFotosP .progress"));
      if (!refs.length) return;
      b.fotos = (b.fotos || []).concat(refs);
      ctx.guardar(`${refs.length} archivo(s) agregados`);
    });
    ctx.thumbs($("#thumbsP"), b.fotos || [], b.portada, {
      onCover: async (r) => { leer(); const v = b.portada; b.portada = v && v.id === r.id ? null : { ...r }; await ctx.soltarRef(v); ctx.guardar("Portada actualizada"); },
      onDelete: async (r, k) => { leer(); b.fotos.splice(k, 1); if (b.portada && b.portada.id === r.id) b.portada = null; await ctx.soltarRef(r); ctx.guardar("Archivo quitado"); },
    });
  }

  /* =========================================================
   * AGENDA
   * ========================================================= */
  function agenda(ctx, sel) {
    const { $, esc, data } = ctx;
    data.eventos = data.eventos || [];
    const editando = sel.id && data.eventos.find((e) => e.id === sel.id);
    const e = editando || { nombre: "", tipo: "concierto", fecha: "", hora: "", lugar: "", ciudad: "", enlace: "", nota: "", publico: true };
    const hoy = hoyISO();
    const orden = (a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || ""));
    const prox = data.eventos.filter((x) => x.fecha >= hoy).sort(orden);
    const pasados = data.eventos.filter((x) => !x.fecha || x.fecha < hoy).sort(orden).reverse();
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Contenido</p><h2>Agenda de eventos</h2>`;
    const fila = (x) => `
      <div class="erow">
        <span class="erow__date">${fechaCorta(x.fecha)}${x.hora ? `<small>${esc(x.hora)}</small>` : ""}</span>
        <span class="erow__txt"><b>${esc(x.nombre)}</b><small>${esc(TIPOS_EV[x.tipo] || "")} · ${esc([x.lugar, x.ciudad].filter(Boolean).join(", ") || "Sin lugar")}</small></span>
        ${x.publico === false ? '<span class="chip">Privado</span>' : '<span class="chip chip--ok">En la página</span>'}
        <span class="adm__row">
          <button class="abtn abtn--sm" data-cobro="${esc(x.id)}" title="Registrar el cobro en Contabilidad">₡ Cobro</button>
          <button class="abtn abtn--sm" data-edit="${esc(x.id)}">Editar</button>
          <button class="abtn abtn--sm abtn--danger" data-del="${esc(x.id)}">✕</button>
        </span>
      </div>`;
    $("#content").innerHTML = `
      <div class="adm__card" id="formEv">
        <h3>${editando ? "Editar evento" : "Nuevo evento"}</h3>
        <p class="help">Los eventos marcados «Mostrar en la página» aparecen en la sección Agenda. Cuando pasa la fecha, desaparecen solos.</p>
        <div class="adm__fields">
          <label style="grid-column:1/-1">Nombre del evento *<input type="text" id="eNombre" value="${esc(e.nombre)}" placeholder="Ej: Ozuna en el Estadio Nacional" /></label>
          <label>Tipo<select id="eTipo">${Object.entries(TIPOS_EV).map(([k, v]) => `<option value="${k}" ${e.tipo === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label>Fecha *<input type="date" id="eFecha" value="${esc(e.fecha)}" /></label>
          <label>Hora<input type="time" id="eHora" value="${esc(e.hora)}" /></label>
          <label>Lugar<input type="text" id="eLugar" value="${esc(e.lugar)}" placeholder="Ej: Estadio Nacional" /></label>
          <label>Ciudad<input type="text" id="eCiudad" value="${esc(e.ciudad)}" placeholder="Ej: San José" /></label>
          <label>Enlace de entradas (opcional)<input type="url" id="eEnlace" value="${esc(e.enlace)}" placeholder="https://…" /></label>
        </div>
        <label style="margin-top:.8rem">Nota (opcional, se ve en la página)<input type="text" id="eNota" value="${esc(e.nota)}" placeholder="Ej: Cobertura oficial para la productora" /></label>
        <label class="check" style="margin-top:.9rem"><input type="checkbox" id="ePublico" ${e.publico !== false ? "checked" : ""} /> Mostrar en la página</label>
        <div class="adm__row" style="margin-top:1rem">
          <button class="abtn abtn--pink" id="guardarEv">${editando ? "Guardar cambios" : "Agregar a la agenda"}</button>
          ${editando ? '<button class="abtn" id="cancelEv">Cancelar</button>' : ""}
        </div>
      </div>
      <div class="adm__card"><h3>Próximos <span class="adm__crumbs">${prox.length}</span></h3>${prox.length ? prox.map(fila).join("") : '<p class="help">No hay eventos próximos.</p>'}</div>
      ${pasados.length ? `<div class="adm__card"><h3>Pasados <span class="adm__crumbs">${pasados.length}</span></h3>${pasados.map(fila).join("")}</div>` : ""}`;
    if (sel.nuevo) setTimeout(() => $("#eNombre").focus(), 50);
    $("#guardarEv").addEventListener("click", () => {
      const v = (id) => $("#" + id).value.trim();
      if (!v("eNombre") || !v("eFecha")) return ctx.avisar("Poné al menos el nombre y la fecha");
      const enlace = v("eEnlace");
      if (enlace && !/^https?:\/\//i.test(enlace)) return ctx.avisar("El enlace debe empezar con https://");
      const nuevo = { nombre: v("eNombre"), tipo: $("#eTipo").value, fecha: v("eFecha"), hora: v("eHora"), lugar: v("eLugar"), ciudad: v("eCiudad"), enlace, nota: v("eNota"), publico: $("#ePublico").checked };
      if (editando) Object.assign(editando, nuevo);
      else data.eventos.push({ id: ctx.idUnico(nuevo.nombre + "-" + nuevo.fecha, data.eventos), ...nuevo });
      ctx.sel({ tipo: "agenda" });
      ctx.guardar(editando ? "Evento actualizado" : "Evento agregado a la agenda");
    });
    $("#cancelEv")?.addEventListener("click", () => ctx.ir({ tipo: "agenda" }));
    $("#content").querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => ctx.ir({ tipo: "agenda", id: b.dataset.edit })));
    $("#content").querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      const x = data.eventos.find((y) => y.id === b.dataset.del);
      if (!x || !confirm(`¿Quitar "${x.nombre}" de la agenda?`)) return;
      data.eventos = data.eventos.filter((y) => y !== x);
      ctx.sel({ tipo: "agenda" });
      ctx.guardar("Evento quitado");
    }));
    $("#content").querySelectorAll("[data-cobro]").forEach((b) => b.addEventListener("click", () => {
      const x = data.eventos.find((y) => y.id === b.dataset.cobro);
      ctx.ir({ tipo: "conta", prefill: { fecha: x.fecha, concepto: x.nombre, eventoId: x.id, categoria: x.tipo } });
    }));
  }

  /* =========================================================
   * CONTABILIDAD (privada)
   * ========================================================= */
  let periodo = "mes";
  async function contabilidad(ctx, sel) {
    const { $, esc } = ctx;
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Privado · no se publica</p><h2>Contabilidad</h2>`;
    $("#content").innerHTML = `<p class="adm__crumbs">Cargando…</p>`;
    const c = await cargarConta();
    const editando = sel.id && c.movimientos.find((m) => m.id === sel.id);
    const m0 = editando || { fecha: hoyISO(), concepto: "", eventoId: "", cliente: "", categoria: "concierto", ingreso: "", gasto: "", estado: "pagado", metodo: "SINPE Móvil", nota: "", ...(sel.prefill || {}) };
    const anios = [...new Set(c.movimientos.map((m) => (m.fecha || "").slice(0, 4)).filter(Boolean))].sort().reverse();
    const lista = c.movimientos.filter((m) => enPeriodo(m, periodo)).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
    const t = totales(lista);
    const nombrePeriodo = { mes: "este mes", anio: "este año", todo: "todo el historial" }[periodo] || periodo;
    const anioGrafico = /^\d{4}$/.test(periodo) ? periodo : periodo === "anio" ? String(new Date().getFullYear()) : null;
    $("#content").innerHTML = `
      ${c.error ? `<div class="adm__card adm__card--warn">No se pudo cargar la contabilidad: ${esc(c.error)}</div>` : ""}
      <div class="adm__card adm__card--priv">🔒 Esta sección es <b>privada</b>: no aparece en la página ni en el zip para publicar. ${H.modo === "supabase" ? "Se guarda en Supabase, en una tabla que solo vos podés leer." : "Se guarda <b>solo en este navegador</b>: descargá un respaldo de vez en cuando (abajo)."}</div>
      <div class="adm__row periodos">
        ${[["mes", "Este mes"], ["anio", "Este año"], ["todo", "Todo"], ...anios.filter((a) => a !== String(new Date().getFullYear())).map((a) => [a, a])].map(([k, v]) => `<button class="filter ${periodo === k ? "is-active" : ""}" data-per="${k}">${v}</button>`).join("")}
      </div>
      <div class="kpis">
        <div class="kpi"><small>Ingresos · ${esc(nombrePeriodo)}</small><b>${dinero(t.ingresos)}</b><span>${t.eventos} ${t.eventos === 1 ? "registro" : "registros"}</span></div>
        <div class="kpi"><small>Gastos</small><b>${dinero(t.gastos)}</b><span>Transporte, equipo, etc.</span></div>
        <div class="kpi"><small>Ganancia neta</small><b>${dinero(t.ingresos - t.gastos)}</b><span>Ingresos − gastos</span></div>
        <div class="kpi ${t.porCobrar ? "kpi--alerta" : ""}"><small>Por cobrar</small><b>${dinero(t.porCobrar)}</b><span>Pagos pendientes del período</span></div>
      </div>
      <div class="adm__card"><h3>Ingresos por mes · ${anioGrafico ? anioGrafico : "últimos 12 meses"}</h3><div id="chartConta"></div></div>
      <div class="adm__card" id="formMov">
        <h3>${editando ? "Editar registro" : "Registrar ingreso de un evento"}</h3>
        <div class="adm__fields">
          <label>Fecha<input type="date" id="mFecha" value="${esc(m0.fecha)}" /></label>
          <label style="grid-column:span 2">Evento / concepto *<input type="text" id="mConcepto" value="${esc(m0.concepto)}" list="mEventos" placeholder="Ej: Cobertura concierto Bunbury" />
            <datalist id="mEventos">${(ctx.data.eventos || []).map((e) => `<option value="${esc(e.nombre)}">`).join("")}</datalist></label>
          <label>Cliente<input type="text" id="mCliente" value="${esc(m0.cliente)}" placeholder="Ej: Productora, banda, medio" /></label>
          <label>Tipo<select id="mCategoria">${Object.entries(TIPOS_EV).map(([k, v]) => `<option value="${k}" ${m0.categoria === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label>Monto cobrado (₡)<input type="text" inputmode="decimal" id="mIngreso" value="${esc(m0.ingreso)}" placeholder="Ej: 85000" /></label>
          <label>Gastos (₡)<input type="text" inputmode="decimal" id="mGasto" value="${esc(m0.gasto)}" placeholder="Ej: 12000" /></label>
          <label>Estado del pago<select id="mEstado"><option value="pagado" ${m0.estado === "pagado" ? "selected" : ""}>Pagado</option><option value="pendiente" ${m0.estado === "pendiente" ? "selected" : ""}>Pendiente</option></select></label>
          <label>Método<select id="mMetodo">${METODOS.map((x) => `<option ${m0.metodo === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        </div>
        <label style="margin-top:.8rem">Nota<input type="text" id="mNota" value="${esc(m0.nota)}" placeholder="Ej: Incluye 40 fotos editadas, entrega en 48 h" /></label>
        <div class="adm__row" style="margin-top:1rem">
          <button class="abtn abtn--pink" id="guardarMov">${editando ? "Guardar cambios" : "Registrar"}</button>
          ${editando || sel.prefill ? '<button class="abtn" id="cancelMov">Cancelar</button>' : ""}
        </div>
      </div>
      <div class="adm__card">
        <h3>Registros · ${esc(nombrePeriodo)} <span class="adm__row"><button class="abtn abtn--sm" id="csv">⬇ Exportar Excel (CSV)</button></span></h3>
        ${lista.length ? `<div class="tabla"><table>
          <thead><tr><th>Fecha</th><th>Evento</th><th>Cliente</th><th class="r">Cobrado</th><th class="r">Gastos</th><th class="r">Neto</th><th>Estado</th><th></th></tr></thead>
          <tbody>${lista.map((m) => `<tr>
            <td>${fechaCorta(m.fecha)}</td>
            <td><b>${esc(m.concepto)}</b><small>${esc(TIPOS_EV[m.categoria] || "")}${m.metodo ? " · " + esc(m.metodo) : ""}${m.nota ? " · " + esc(m.nota) : ""}</small></td>
            <td>${esc(m.cliente || "—")}</td>
            <td class="r">${dinero(m.ingreso)}</td><td class="r">${dinero(m.gasto)}</td><td class="r"><b>${dinero(neto(m))}</b></td>
            <td>${m.estado === "pendiente" ? `<button class="chip chip--warn" data-pagar="${esc(m.id)}" title="Marcar como pagado">Pendiente</button>` : '<span class="chip chip--ok">Pagado</span>'}</td>
            <td class="acc"><button class="abtn abtn--sm" data-medit="${esc(m.id)}">Editar</button><button class="abtn abtn--sm abtn--danger" data-mdel="${esc(m.id)}">✕</button></td>
          </tr>`).join("")}</tbody>
          <tfoot><tr><td colspan="3">Total (${lista.length})</td><td class="r">${dinero(t.ingresos)}</td><td class="r">${dinero(t.gastos)}</td><td class="r"><b>${dinero(t.ingresos - t.gastos)}</b></td><td colspan="2"></td></tr></tfoot>
        </table></div>` : '<div class="adm__empty">No hay registros en este período.</div>'}
      </div>
      <div class="adm__card">
        <h3>Respaldo</h3>
        <p class="help">Guardá una copia de toda tu contabilidad en un archivo, o restaurala desde uno.</p>
        <div class="adm__row">
          <button class="abtn" id="respConta">⬇ Descargar respaldo</button>
          <label class="abtn" style="display:inline-flex;cursor:pointer">⬆ Restaurar respaldo<input type="file" id="restConta" accept="application/json,.json" hidden /></label>
        </div>
      </div>`;
    barras($("#chartConta"), anioGrafico ? porMes(c.movimientos, { anio: anioGrafico }) : porMes(c.movimientos, { n: 12 }));
    const $$c = (s) => $("#content").querySelectorAll(s);
    $$c("[data-per]").forEach((b) => b.addEventListener("click", () => { periodo = b.dataset.per; ctx.ir({ tipo: "conta" }); }));
    $("#guardarMov").addEventListener("click", async () => {
      const v = (id) => $("#" + id).value.trim();
      if (!v("mConcepto")) return ctx.avisar("Escribí el evento o concepto");
      const reg = { fecha: v("mFecha"), concepto: v("mConcepto"), cliente: v("mCliente"), categoria: $("#mCategoria").value,
        ingreso: num(v("mIngreso")), gasto: num(v("mGasto")), estado: $("#mEstado").value, metodo: $("#mMetodo").value, nota: v("mNota"),
        eventoId: m0.eventoId || ((ctx.data.eventos || []).find((e) => e.nombre === v("mConcepto")) || {}).id || "" };
      if (editando) Object.assign(editando, reg);
      else c.movimientos.push({ id: H.uid(), ...reg });
      await guardarConta(ctx, editando ? "Registro actualizado" : `Registrado: ${dinero(reg.ingreso)}`);
      ctx.ir({ tipo: "conta" });
    });
    $("#cancelMov")?.addEventListener("click", () => ctx.ir({ tipo: "conta" }));
    $$c("[data-medit]").forEach((b) => b.addEventListener("click", () => { ctx.ir({ tipo: "conta", id: b.dataset.medit }); setTimeout(() => $("#formMov")?.scrollIntoView({ behavior: "smooth" }), 50); }));
    $$c("[data-mdel]").forEach((b) => b.addEventListener("click", async () => {
      const m = c.movimientos.find((x) => x.id === b.dataset.mdel);
      if (!m || !confirm(`¿Borrar el registro "${m.concepto}" (${dinero(m.ingreso)})?`)) return;
      c.movimientos = c.movimientos.filter((x) => x !== m);
      await guardarConta(ctx, "Registro borrado");
      ctx.ir({ tipo: "conta" });
    }));
    $$c("[data-pagar]").forEach((b) => b.addEventListener("click", async () => {
      const m = c.movimientos.find((x) => x.id === b.dataset.pagar);
      m.estado = "pagado";
      await guardarConta(ctx, "Marcado como pagado");
      ctx.ir({ tipo: "conta" });
    }));
    $("#csv")?.addEventListener("click", () => {
      const q = (x) => `"${String(x ?? "").replace(/"/g, '""')}"`;
      const filas = [["Fecha", "Evento", "Tipo", "Cliente", "Cobrado (CRC)", "Gastos (CRC)", "Neto (CRC)", "Estado", "Método", "Nota"].map(q).join(";")]
        .concat(lista.map((m) => [m.fecha, m.concepto, TIPOS_EV[m.categoria] || "", m.cliente, num(m.ingreso), num(m.gasto), neto(m), m.estado, m.metodo, m.nota].map(q).join(";")));
      descargar(new Blob(["﻿" + filas.join("\r\n")], { type: "text/csv;charset=utf-8" }), `hdzvisuals-contabilidad-${periodo}-${hoyISO()}.csv`);
    });
    $("#respConta").addEventListener("click", () => descargar(new Blob([JSON.stringify({ tipo: "hdzvisuals-contabilidad", fecha: new Date().toISOString(), movimientos: c.movimientos }, null, 2)], { type: "application/json" }), `hdzvisuals-contabilidad-respaldo-${hoyISO()}.json`));
    $("#restConta").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!Array.isArray(j.movimientos)) throw new Error("El archivo no es un respaldo de contabilidad");
        if (!confirm(`¿Reemplazar tu contabilidad actual (${c.movimientos.length} registros) por el respaldo (${j.movimientos.length} registros)?`)) return;
        c.movimientos = j.movimientos;
        await guardarConta(ctx, "Respaldo restaurado");
        ctx.ir({ tipo: "conta" });
      } catch (err) { alert("No se pudo restaurar: " + err.message); }
    });
  }
  function descargar(blob, nombre) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // Funciones compartidas con admin-facturas.js
  H._gestion = { cargarConta, guardarConta, dinero, fechaCorta, hoyISO, num, descargar, TIPOS_EV, METODOS };

  H.adminPaginas = { dashboard, blog, agenda, conta: contabilidad };
})();
