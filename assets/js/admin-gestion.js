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
  // ¿Hay sesión para leer los datos privados en línea? (si no hay Supabase, siempre sí)
  async function sesionPrivada() {
    await H.verificarRemoto();
    if (!H.remotoPrivado) return true;
    try { return !!(await H.auth.usuario()); } catch { return false; }
  }
  async function cargarConta() {
    if (!conta) {
      if (!(await sesionPrivada())) return { movimientos: [], sinSesion: true };
      let c;
      try { c = (await H.conta.cargar()) || { movimientos: [] }; }
      catch (e) { console.error(e); return { movimientos: [], error: e.message }; } // no se guarda en caché: evita pisar los datos en línea
      c.movimientos = c.movimientos || [];
      // Primera vez en línea: ofrecer subir lo que había en este navegador
      if (H.remotoPrivado && !c.movimientos.length) {
        const local = await H.conta.cargarLocal();
        const n = local?.movimientos?.length || 0;
        if (n && confirm(`Encontré ${n} ${n === 1 ? "registro" : "registros"} de contabilidad guardados en este navegador.\n\n¿Subirlos a tu cuenta en línea para verlos desde cualquier dispositivo?`)) {
          c.movimientos = local.movimientos;
          try { await H.conta.guardar({ movimientos: c.movimientos }); } catch (e) { alert("No se pudieron subir: " + e.message); }
        }
      }
      conta = c;
    }
    return conta;
  }
  // Formulario de inicio de sesión para Contabilidad y Facturas (Supabase)
  function loginPrivado(cont, onOk, motivo = "") {
    const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[x]));
    cont.innerHTML = `
      <div class="adm__card lp">
        <div class="lp__ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></div>
        <h3>Tus finanzas están guardadas en línea</h3>
        <p class="help">Iniciá sesión con tu correo y contraseña de Supabase para ver tu contabilidad y tus facturas desde cualquier dispositivo. Solo se pide una vez por dispositivo.</p>
        <form class="lp__form">
          <input type="email" class="lpEmail" placeholder="Correo" autocomplete="username" required />
          <input type="password" class="lpPass" placeholder="Contraseña" autocomplete="current-password" required />
          <p class="err lpErr">${esc(motivo)}</p>
          <button class="abtn abtn--pink" type="submit">Iniciar sesión</button>
        </form>
      </div>`;
    const f = cont.querySelector(".lp__form");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = f.querySelector("button");
      btn.disabled = true;
      f.querySelector(".lpErr").textContent = "";
      try {
        await H.auth.entrar(f.querySelector(".lpEmail").value.trim(), f.querySelector(".lpPass").value);
        resetPrivado();
        onOk();
      } catch (err) {
        const msg = /fetch|network|Failed/i.test(err.message) ? "No se pudo conectar con Supabase. Revisá que el proyecto esté activo." : err.message;
        f.querySelector(".lpErr").textContent = msg;
        btn.disabled = false;
      }
    });
    setTimeout(() => f.querySelector(".lpEmail")?.focus(), 50);
  }
  function resetPrivado() { conta = null; H._facturasReset && H._facturasReset(); }
  H.resetPrivado = resetPrivado;
  function errorPrivado(cont, ctx, tipo, msg) {
    cont.innerHTML = `<div class="adm__card adm__card--warn"><b>No se pudo conectar con tus datos en línea.</b><br>${String(msg).replace(/</g, "&lt;")}<br><br>
      Si es la primera vez en varios días, entrá a supabase.com y tocá <b>Restore project</b>: el plan gratis pausa los proyectos sin uso.
      <div class="adm__row" style="margin-top:.8rem"><button class="abtn abtn--sm" id="reintentar">Reintentar</button></div></div>`;
    cont.querySelector("#reintentar").addEventListener("click", () => { resetPrivado(); ctx.ir({ tipo }); });
  }
  async function guardarConta(ctx, msg) {
    if (!conta) { alert("Tus datos de contabilidad no están cargados; no se guardó nada."); return; }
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
  function barras(cont, datos, { vacio = "Todavía no hay ingresos registrados.", alto = 230, fmt = null, tipHtml = null, cada = 1 } = {}) {
    const W = 640, Hh = alto, L = 64, R = 12, T = 22, B = 28;
    const max = Math.max(...datos.map((d) => d.valor), 0);
    if (!max) { cont.innerHTML = `<p class="chart__empty">${vacio}</p>`; return; }
    const paso = (() => { const bruto = max / 4, e = Math.pow(10, Math.floor(Math.log10(bruto))); const f = bruto / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; })();
    const top = Math.ceil(max / paso) * paso;
    const y = (v) => T + (Hh - T - B) * (1 - v / top);
    const banda = (W - L - R) / datos.length, ancho = Math.min(46, banda * 0.62);
    const corto = fmt || ((v) => v >= 1e6 ? `₡${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M` : v >= 1e3 ? `₡${Math.round(v / 1e3)}k` : `₡${v}`);
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += paso) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="chart__grid"/><text x="${L - 8}" y="${y(v) + 4}" class="chart__ax" text-anchor="end">${corto(v)}</text>`;
    const ultimoConDato = datos.map((d) => d.valor > 0).lastIndexOf(true);
    const marcas = datos.map((d, i) => {
      const cx = L + banda * i + banda / 2, x = cx - ancho / 2, yy = y(d.valor), h = Math.max(0, Hh - B - yy), r = Math.min(4, h);
      const barra = d.valor > 0 ? `<path class="chart__bar" d="M${x},${Hh - B} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + ancho - r} Q${x + ancho},${yy} ${x + ancho},${yy + r} V${Hh - B} Z"/>` : "";
      const etiqueta = i === ultimoConDato ? `<text x="${cx}" y="${yy - 7}" class="chart__val" text-anchor="middle">${corto(d.valor)}</text>` : "";
      return `<g class="chart__col" data-i="${i}">${barra}${etiqueta}${i % cada === 0 || i === datos.length - 1 ? `<text x="${cx}" y="${Hh - 8}" class="chart__ax" text-anchor="middle">${d.label}</text>` : ""}<rect x="${L + banda * i}" y="${T}" width="${banda}" height="${Hh - T - B}" fill="transparent"/></g>`;
    }).join("");
    cont.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Ingresos por mes">${g}<line x1="${L}" x2="${W - R}" y1="${Hh - B}" y2="${Hh - B}" class="chart__base"/>${marcas}</svg><div class="chart__tip" hidden></div></div>`;
    const tip = cont.querySelector(".chart__tip"), svg = cont.querySelector("svg");
    cont.querySelectorAll(".chart__col").forEach((c) => {
      c.addEventListener("mouseenter", () => {
        const d = datos[+c.dataset.i];
        svg.classList.add("is-hover"); c.classList.add("is-on");
        tip.innerHTML = tipHtml ? tipHtml(d) : `<b>${d.label} ${d.clave.slice(0, 4)}</b><span>Ingresos: ${dinero(d.valor)}</span><span>Ganancia neta: ${dinero(d.neto)}</span><span>${d.n} ${d.n === 1 ? "registro" : "registros"}</span>`;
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
  const ICO = {
    money: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2c2.1.7 3.5 2.8 3.5 5.8"/>',
  };
  const ico = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
  const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  let rangoDash = 6;

  // Barras horizontales (una serie): ingresos por tipo de trabajo
  function barrasH(cont, filas, { fmt = dinero, vacio = "Todavía no hay ingresos este año." } = {}) {
    const max = Math.max(...filas.map((f) => f.valor), 0);
    if (!max) { cont.innerHTML = `<p class="chart__empty">${vacio}</p>`; return; }
    cont.innerHTML = `<ul class="hbars">${filas.map((f) => `
      <li><span class="hbars__lbl">${f.label}</span>
        <span class="hbars__track"><span class="hbars__fill" style="width:${Math.max(3, (f.valor / max) * 100)}%"></span></span>
        <span class="hbars__val">${fmt(f.valor)}</span></li>`).join("")}</ul>`;
  }

  /* ---------- Visitas (Supabase) ---------- */
  async function cargarVisitas(dias) {
    if (!H.remotoPrivado || !(await sesionPrivada())) return { sinSesion: true, filas: [] };
    try {
      const sb = await H.sb();
      const desde = new Date(Date.now() - dias * 864e5).toISOString();
      const { data, error } = await sb.from("visitas").select("creado,pagina,referente,dispositivo,visitante").gte("creado", desde).order("creado", { ascending: false }).limit(20000);
      if (error) return { error: error.message, falta: error.code === "PGRST205" || /could not find the table/i.test(error.message || ""), filas: [] };
      return { filas: data || [] };
    } catch (e) { return { error: e.message, filas: [] }; }
  }
  const resumenVisitas = (filas) => {
    const inicio = filas.filter((f) => f.pagina === "inicio");
    return {
      visitas: inicio.length,
      unicos: new Set(inicio.map((f) => f.visitante).filter(Boolean)).size,
      paginas: filas.filter((f) => !f.pagina.startsWith("evento:")).length,
      whatsapp: filas.filter((f) => f.pagina === "evento:whatsapp").length,
      cotizaciones: filas.filter((f) => f.pagina === "evento:cotizacion").length,
    };
  };

  async function dashboard(ctx) {
    const { $, esc, data } = ctx;
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Panel</p><h2>Dashboard</h2>`;
    $("#content").innerHTML = `<div class="dsh-skel"><span></span><span></span><span></span><span></span></div>`;
    const c = await cargarConta();
    const sinFin = !!(c.sinSesion || c.error);
    let fdocs = [];
    if (!sinFin) { try { fdocs = ((await H.facturasDB.cargar()) || {}).docs || []; } catch (e) { /* sin facturas */ } }
    const din = (v) => (sinFin ? "—" : dinero(v));

    const ahora = new Date(), hoy = hoyISO();
    const claveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const kMes = claveMes(ahora), kPrev = claveMes(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1));
    const delMes = (k) => totales(c.movimientos.filter((m) => (m.fecha || "").slice(0, 7) === k));
    const tMes = delMes(kMes), tPrev = delMes(kPrev);
    const netoMes = tMes.ingresos - tMes.gastos, netoPrev = tPrev.ingresos - tPrev.gastos;
    const delta = (a, b) => {
      if (!b) return a ? `<span class="dlt dlt--up">${ico("trend")} Primer mes con ingresos</span>` : `<span class="dlt">Sin movimientos todavía</span>`;
      const pct = Math.round(((a - b) / Math.abs(b)) * 100);
      return `<span class="dlt ${pct >= 0 ? "dlt--up" : "dlt--down"}">${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)} % <em>vs. ${MESES_LARGOS[(ahora.getMonth() + 11) % 12]}</em></span>`;
    };
    const anio = totales(c.movimientos.filter((m) => enPeriodo(m, "anio")));
    const pend = c.movimientos.filter((m) => m.estado === "pendiente");
    const porCobrar = pend.reduce((s, m) => s + num(m.ingreso), 0);
    const factSinPagar = fdocs.filter((d) => d.tipo === "factura" && d.estado === "enviada");
    const factVencidas = factSinPagar.filter((d) => d.fechaVence && d.fechaVence < hoy);
    const prox = (data.eventos || []).filter((e) => e.fecha >= hoy).sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || "")));
    const e0 = prox[0];
    const diasA = (iso) => Math.round((new Date(iso + "T12:00:00") - new Date(hoy + "T12:00:00")) / 864e5);
    const cuenta = (n) => (n === 0 ? "Hoy" : n === 1 ? "Mañana" : `En ${n} días`);
    const posts = data.blog || [];
    const publicados = posts.filter((b) => b.publicado).length;
    const fotos = H.todasLasRefs(data).length;
    const artistas = data.categorias.reduce((s, x) => s + (x.artistas || []).length, 0);
    const saludo = ahora.getHours() < 12 ? "Buenos días" : ahora.getHours() < 19 ? "Buenas tardes" : "Buenas noches";
    const fechaHoy = ahora.toLocaleDateString("es-CR", { weekday: "long", day: "numeric", month: "long" });
    const porTipo = Object.entries(c.movimientos.filter((m) => enPeriodo(m, "anio")).reduce((acc, m) => { acc[m.categoria || "otro"] = (acc[m.categoria || "otro"] || 0) + num(m.ingreso); return acc; }, {}))
      .map(([k, v]) => ({ label: { concierto: "Conciertos", futbol: "Fútbol", deporte: "Deportes", retrato: "Retratos", actividad: "Actividades" }[k] || "Otros", valor: v })).sort((a, b) => b.valor - a.valor).slice(0, 5);
    const recientes = fdocs.slice().sort((a, b) => (b.fechaEmision || "").localeCompare(a.fechaEmision || "")).slice(0, 4);
    const estadoDoc = (d) => {
      if (d.tipo === "cotizacion") return ["Cotización", ""];
      if (d.estado === "pagada") return ["Pagada", "chip--ok"];
      if (d.estado === "anulada") return ["Anulada", ""];
      if (d.estado === "borrador") return ["Borrador", ""];
      return d.fechaVence && d.fechaVence < hoy ? ["Vencida", "chip--warn"] : ["Sin pagar", "chip--warn"];
    };
    const totalDoc = (d) => (H.totalFactura ? H.totalFactura(d).total : 0);
    const fmtDoc = (d) => (d.moneda === "USD" ? new Intl.NumberFormat("es-CR", { style: "currency", currency: "USD" }).format(totalDoc(d)) : dinero(totalDoc(d)));
    const datosMes = porMes(c.movimientos, { n: rangoDash });
    const vis = sinFin ? null : await cargarVisitas(30);
    const rv = vis && !vis.error && !vis.sinSesion ? resumenVisitas(vis.filas) : null;
    const totalRango = datosMes.reduce((s, d) => s + d.valor, 0);

    $("#content").innerHTML = `
      <section class="dsh">
        ${sinFin ? `<div class="dsh__aviso"><span>${c.error ? "No se pudo conectar con tus finanzas en línea." : "Tus finanzas están guardadas en línea: iniciá sesión para verlas en el dashboard."}</span><button class="abtn abtn--sm abtn--pink" data-ir="conta">${c.error ? "Ver detalle" : "Iniciar sesión"}</button></div>` : ""}
        <header class="dsh__hero">
          <div>
            <p class="dsh__fecha">${esc(fechaHoy)}</p>
            <h1 class="dsh__saludo">${saludo}</h1>
            <p class="dsh__resumen">${prox.length ? `Tenés <b>${prox.length} ${prox.length === 1 ? "evento" : "eventos"}</b> en agenda` : "No tenés eventos en agenda"}${factSinPagar.length ? ` y <b>${factSinPagar.length} ${factSinPagar.length === 1 ? "factura" : "facturas"} sin pagar</b>` : ""}.</p>
          </div>
          <div class="dsh__cta">
            <button class="abtn" data-nuevo="conta">${ico("money")} Registrar ingreso</button>
            <button class="abtn abtn--pink" data-nuevo="facturas">${ico("receipt")} Nueva factura</button>
          </div>
        </header>

        <div class="dsh__kpis">
          <article class="kp">
            <span class="kp__ico">${ico("money")}</span>
            <p class="kp__lbl">Ganancia neta · ${MESES_LARGOS[ahora.getMonth()]}</p>
            <p class="kp__val">${din(netoMes)}</p>
            <p class="kp__sub">${sinFin ? "Iniciá sesión para verla" : delta(netoMes, netoPrev)}</p>
          </article>
          <article class="kp">
            <span class="kp__ico">${ico("trend")}</span>
            <p class="kp__lbl">Ingresos ${ahora.getFullYear()}</p>
            <p class="kp__val">${din(anio.ingresos)}</p>
            <p class="kp__sub">${anio.eventos} ${anio.eventos === 1 ? "trabajo" : "trabajos"} · neto ${dinero(anio.ingresos - anio.gastos)}</p>
          </article>
          <article class="kp ${porCobrar ? "kp--alerta" : ""}">
            <span class="kp__ico">${ico("clock")}</span>
            <p class="kp__lbl">Por cobrar</p>
            <p class="kp__val">${din(porCobrar)}</p>
            <p class="kp__sub">${pend.length ? `${pend.length} ${pend.length === 1 ? "pago pendiente" : "pagos pendientes"}` : "Todo al día"}${factVencidas.length ? ` · <b class="txt-warn">${factVencidas.length} ${factVencidas.length === 1 ? "vencida" : "vencidas"}</b>` : ""}</p>
          </article>
          ${rv ? `<article class="kp kp--link" data-ir="stats">
            <span class="kp__ico">${ico("eye")}</span>
            <p class="kp__lbl">Visitas · 30 días</p>
            <p class="kp__val">${rv.visitas.toLocaleString("es-CR")}</p>
            <p class="kp__sub">${rv.unicos.toLocaleString("es-CR")} ${rv.unicos === 1 ? "persona" : "personas"} · ${rv.whatsapp} ${rv.whatsapp === 1 ? "clic" : "clics"} a WhatsApp</p>
          </article>` : `<article class="kp">
            <span class="kp__ico">${ico("image")}</span>
            <p class="kp__lbl">Portafolio</p>
            <p class="kp__val">${fotos}</p>
            <p class="kp__sub">fotos y videos · ${artistas} artistas · ${publicados} ${publicados === 1 ? "crónica" : "crónicas"}</p>
          </article>`}
        </div>

        <div class="dsh__grid">
          <article class="dc dc--chart">
            <header class="dc__head">
              <div><h3>Ingresos por mes</h3><p class="dc__meta">${sinFin ? "Iniciá sesión para ver tus ingresos" : `${dinero(totalRango)} en los últimos ${rangoDash} meses · promedio ${dinero(totalRango / rangoDash)}`}</p></div>
              <div class="seg">${[6, 12].map((n) => `<button class="${rangoDash === n ? "is-on" : ""}" data-rango="${n}">${n} meses</button>`).join("")}</div>
            </header>
            <div id="chartDash"></div>
          </article>

          <article class="dc dc--event">
            <header class="dc__head"><div><h3>Próximo evento</h3></div><button class="lnk" data-ir="agenda">Agenda ${ico("arrow")}</button></header>
            ${e0 ? `
              <div class="nxt">
                <div class="nxt__date"><b>${+e0.fecha.slice(8, 10)}</b><span>${MESES_LARGOS[+e0.fecha.slice(5, 7) - 1].slice(0, 3)}</span></div>
                <div class="nxt__info">
                  <span class="nxt__count">${cuenta(diasA(e0.fecha))}</span>
                  <h4>${esc(e0.nombre)}</h4>
                  <p>${ico("pin")} ${esc([e0.lugar, e0.ciudad].filter(Boolean).join(", ") || "Lugar por definir")}${e0.hora ? ` · ${esc(e0.hora)}` : ""}</p>
                </div>
              </div>
              ${prox.length > 1 ? `<ul class="tl">${prox.slice(1, 3).map((e) => `
                <li><span class="tl__dot"></span><span class="tl__when">${fechaCorta(e.fecha)}</span><span class="tl__what">${esc(e.nombre)}<small>${esc(TIPOS_EV[e.tipo] || "")}${e.lugar ? " · " + esc(e.lugar) : ""}</small></span></li>`).join("")}</ul>` : ""}
              <button class="abtn abtn--sm abtn--full" data-cobro-dash="${esc(e0.id)}">${ico("money")} Registrar cobro de este evento</button>`
            : `<div class="dc__empty">${ico("cal")}<p>No hay eventos próximos.</p><button class="abtn abtn--sm" data-nuevo="agenda">${ico("plus")} Agregar evento</button></div>`}
          </article>

          <article class="dc">
            <header class="dc__head"><div><h3>Facturas recientes</h3><p class="dc__meta">${factSinPagar.length ? `${factSinPagar.length} sin pagar` : "Todo cobrado"}</p></div><button class="lnk" data-ir="facturas">Ver todas ${ico("arrow")}</button></header>
            ${recientes.length ? `<ul class="rows">${recientes.map((d) => { const [t, cl] = estadoDoc(d); return `
              <li class="rows__it rows__it--2" data-doc-dash="${esc(d.id)}">
                <span class="rows__who"><b class="rows__num">${esc(d.numero)}</b> ${esc(d.cliente?.nombre || "—")}<small>${fechaCorta(d.fechaEmision)}</small></span>
                <span class="rows__r"><span class="rows__amt">${fmtDoc(d)}</span><span class="chip ${cl}">${t}</span></span>
              </li>`; }).join("")}</ul>`
            : `<div class="dc__empty">${ico("receipt")}<p>Todavía no hiciste facturas.</p><button class="abtn abtn--sm" data-nuevo="facturas">${ico("plus")} Crear la primera</button></div>`}
          </article>

          <article class="dc">
            <header class="dc__head"><div><h3>Ingresos por tipo de trabajo</h3><p class="dc__meta">${ahora.getFullYear()}</p></div><button class="lnk" data-ir="conta">Contabilidad ${ico("arrow")}</button></header>
            <div id="porTipo"></div>
          </article>

          <article class="dc">
            <header class="dc__head"><div><h3>Blog</h3><p class="dc__meta">${publicados} ${publicados === 1 ? "publicada" : "publicadas"} · ${posts.length - publicados} ${posts.length - publicados === 1 ? "borrador" : "borradores"}</p></div><button class="lnk" data-ir="blog">Blog ${ico("arrow")}</button></header>
            ${posts.length ? `<ul class="rows">${posts.slice().sort((a, b) => (b.creado || "").localeCompare(a.creado || "")).slice(0, 3).map((b) => `
              <li class="rows__it" data-post-dash="${esc(b.id)}">
                <span class="rows__thumb">${ctx.miniatura(b.portada || (b.fotos || [])[0])}</span>
                <span class="rows__who">${esc(b.titulo || "Sin título")}<small>${esc(TIPOS_POST[b.tipo] || "")} · ${fechaCorta(b.fecha)}</small></span>
                <span class="chip ${b.publicado ? "chip--ok" : ""}">${b.publicado ? "Publicada" : "Borrador"}</span>
              </li>`).join("")}</ul>`
            : `<div class="dc__empty">${ico("pen")}<p>Contá la historia de tu último show.</p><button class="abtn abtn--sm" data-nuevo="blog">${ico("plus")} Escribir crónica</button></div>`}
          </article>

          <article class="dc">
            <header class="dc__head"><div><h3>Accesos rápidos</h3></div></header>
            <div class="qa">
              <button data-nuevo="blog">${ico("pen")}<span>Nueva crónica</span></button>
              <button data-nuevo="agenda">${ico("cal")}<span>Nuevo evento</span></button>
              <button data-nuevo="facturas">${ico("receipt")}<span>Nueva factura</span></button>
              <button data-nuevo="conta">${ico("money")}<span>Registrar ingreso</span></button>
              <button data-cat="conciertos">${ico("mic")}<span>Fotos de conciertos</span></button>
              <button data-ir="intro">${ico("image")}<span>Videos de intro</span></button>
            </div>
          </article>
        </div>
      </section>`;

    barras($("#chartDash"), datosMes, { alto: 300, vacio: sinFin ? "Tus ingresos aparecen aquí al iniciar sesión." : "Todavía no hay ingresos registrados." });
    barrasH($("#porTipo"), porTipo);
    const on = (sel, fn) => $("#content").querySelectorAll(sel).forEach((b) => b.addEventListener("click", () => fn(b)));
    on("[data-rango]", (b) => { rangoDash = +b.dataset.rango; ctx.ir({ tipo: "dashboard" }); });
    on("[data-ir]", (b) => ctx.ir({ tipo: b.dataset.ir }));
    on("[data-nuevo]", (b) => (b.dataset.nuevo === "blog" ? nuevoPost(ctx) : ctx.ir({ tipo: b.dataset.nuevo, nuevo: true })));
    on("#content [data-cat]", (b) => ctx.ir({ tipo: "cat", id: b.dataset.cat }));
    on("[data-doc-dash]", (b) => ctx.ir({ tipo: "facturas", id: b.dataset.docDash }));
    on("[data-post-dash]", (b) => ctx.ir({ tipo: "blog", id: b.dataset.postDash }));
    on("[data-cobro-dash]", (b) => { const e = prox.find((x) => x.id === b.dataset.cobroDash); ctx.ir({ tipo: "conta", prefill: { fecha: e.fecha, concepto: e.nombre, eventoId: e.id, categoria: e.tipo } }); });
  }

  /* =========================================================
   * ESTADÍSTICAS DE VISITAS
   * ========================================================= */
  let periodoStats = 30;
  const ORIGENES = [[/instagram/, "Instagram"], [/facebook|fb\.com/, "Facebook"], [/google\./, "Google"], [/tiktok/, "TikTok"], [/whatsapp|wa\.me/, "WhatsApp"], [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X / Twitter"], [/youtube|youtu\.be/, "YouTube"], [/bing\.|duckduckgo|yahoo/, "Otros buscadores"]];
  const origen = (r) => { if (!r) return "Directo o apps"; const o = ORIGENES.find(([re]) => re.test(r)); return o ? o[1] : r; };
  async function estadisticas(ctx) {
    const { $, esc, data } = ctx;
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Privado · sin cookies</p><h2>Estadísticas</h2>`;
    $("#content").innerHTML = `<div class="dsh-skel"><span></span><span></span><span></span><span></span></div>`;
    if (!H.remotoPrivado) {
      $("#content").innerHTML = `<div class="adm__card adm__card--warn">${H.privadoPendiente ? "Supabase todavía no tiene las tablas necesarias: corré <b>supabase/setup.sql</b>." : "Las estadísticas necesitan Supabase configurado en <b>assets/js/config.js</b>."}</div>`;
      return;
    }
    const v = await cargarVisitas(90);
    if (v.sinSesion) return loginPrivado($("#content"), () => ctx.ir({ tipo: "stats" }));
    if (v.falta) {
      $("#content").innerHTML = `<div class="adm__card adm__card--warn"><b>Falta un paso en Supabase.</b><br>Para empezar a medir visitas, corré la <b>sección 7</b> de <b>supabase/setup.sql</b> («Estadísticas de visitas») en el SQL Editor. Desde ese momento se empiezan a contar.</div>`;
      return;
    }
    if (v.error) return errorPrivado($("#content"), ctx, "stats", v.error);
    const desde = Date.now() - periodoStats * 864e5;
    const filas = v.filas.filter((f) => new Date(f.creado).getTime() >= desde);
    const r = resumenVisitas(filas);
    // visitas por día
    const dias = [];
    for (let i = periodoStats - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5);
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      dias.push(d.toISOString().slice(0, 10));
    }
    const diaLocal = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
    const porDia = {};
    filas.filter((f) => f.pagina === "inicio").forEach((f) => { const k = diaLocal(f.creado); porDia[k] = (porDia[k] || 0) + 1; });
    const serie = dias.map((k) => ({ clave: k, label: `${+k.slice(8)}/${+k.slice(5, 7)}`, valor: porDia[k] || 0 }));
    // lo más visto (artistas, categorías y crónicas)
    const nombreDe = (pag) => {
      const [t, a, b2] = pag.split("/");
      if (t === "blog") { const post = (data.blog || []).find((x) => x.id === a); return post ? `Crónica: ${post.titulo}` : null; }
      const cat = data.categorias.find((x) => x.id === a);
      if (!cat) return null;
      if (b2) { const art = (cat.artistas || []).find((x) => x.id === b2); return art ? art.nombre : null; }
      return cat.nombre;
    };
    const cuenta = (arr) => Object.entries(arr.reduce((acc, k) => { if (k) acc[k] = (acc[k] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]);
    const masVisto = cuenta(filas.filter((f) => f.pagina.startsWith("c/") || f.pagina.startsWith("blog/")).map((f) => nombreDe(f.pagina))).slice(0, 7);
    const origenes = cuenta(filas.filter((f) => f.pagina === "inicio").map((f) => origen(f.referente))).slice(0, 6);
    const disp = cuenta(filas.filter((f) => f.pagina === "inicio").map((f) => ({ movil: "Celular", compu: "Computadora", tablet: "Tablet" }[f.dispositivo] || "Otro")));
    const totalDisp = disp.reduce((s2, [, n]) => s2 + n, 0) || 1;
    const nf = (n) => Number(n).toLocaleString("es-CR");
    const conv = r.visitas ? Math.round(((r.whatsapp + r.cotizaciones) / r.visitas) * 1000) / 10 : 0;
    $("#content").innerHTML = `
      <section class="dsh">
        <div class="adm__row periodos">
          ${[[7, "7 días"], [30, "30 días"], [90, "90 días"]].map(([n, t]) => `<button class="filter ${periodoStats === n ? "is-active" : ""}" data-per="${n}">${t}</button>`).join("")}
        </div>
        <div class="dsh__kpis">
          <article class="kp"><span class="kp__ico">${ico("eye")}</span><p class="kp__lbl">Visitas</p><p class="kp__val">${nf(r.visitas)}</p><p class="kp__sub">${nf(r.paginas)} páginas vistas</p></article>
          <article class="kp"><span class="kp__ico">${ico("users")}</span><p class="kp__lbl">Personas</p><p class="kp__val">${nf(r.unicos)}</p><p class="kp__sub">visitantes distintos</p></article>
          <article class="kp"><span class="kp__ico">${ico("chat")}</span><p class="kp__lbl">Clics a WhatsApp</p><p class="kp__val">${nf(r.whatsapp)}</p><p class="kp__sub">${nf(r.cotizaciones)} ${r.cotizaciones === 1 ? "pedido" : "pedidos"} de cotización</p></article>
          <article class="kp"><span class="kp__ico">${ico("trend")}</span><p class="kp__lbl">Contacto por visita</p><p class="kp__val">${String(conv).replace(".", ",")} %</p><p class="kp__sub">visitas que terminan en WhatsApp o cotización</p></article>
        </div>
        <article class="dc dc--full">
          <header class="dc__head"><div><h3>Visitas por día</h3><p class="dc__meta">Últimos ${periodoStats} días · cada visita es una persona que abrió la página</p></div></header>
          <div id="chartVis"></div>
        </article>
        <div class="dsh__grid dsh__grid--3">
          <article class="dc"><header class="dc__head"><div><h3>Lo más visto</h3><p class="dc__meta">Artistas, categorías y crónicas</p></div></header><div id="vMas"></div></article>
          <article class="dc"><header class="dc__head"><div><h3>De dónde llegan</h3><p class="dc__meta">Enlace desde el que entraron</p></div></header><div id="vOrigen"></div></article>
          <article class="dc"><header class="dc__head"><div><h3>Dispositivos</h3><p class="dc__meta">Cómo ven tu página</p></div></header><div id="vDisp"></div></article>
        </div>
        <p class="help" style="text-align:center">Sin cookies ni datos personales. No se cuentan tus propias visitas desde los dispositivos donde entrás al panel.</p>
      </section>`;
    barras($("#chartVis"), serie, {
      alto: 240, cada: periodoStats <= 7 ? 1 : periodoStats <= 30 ? 5 : 15,
      fmt: (n) => nf(Math.round(n)), vacio: "Todavía no hay visitas registradas en este período.",
      tipHtml: (d) => `<b>${esc(fechaCorta(d.clave))}</b><span>${nf(d.valor)} ${d.valor === 1 ? "visita" : "visitas"}</span>`,
    });
    const filasH = (arr) => arr.map(([label, valor]) => ({ label: esc(label), valor }));
    barrasH($("#vMas"), filasH(masVisto), { fmt: nf, vacio: "Todavía nadie abrió un artista o una crónica." });
    barrasH($("#vOrigen"), filasH(origenes), { fmt: nf, vacio: "Sin datos todavía." });
    barrasH($("#vDisp"), disp.map(([l, n]) => ({ label: l, valor: n })), { fmt: (n) => `${Math.round((n / totalDisp) * 100)} %`, vacio: "Sin datos todavía." });
    $("#content").querySelectorAll("[data-per]").forEach((b) => b.addEventListener("click", () => { periodoStats = +b.dataset.per; ctx.ir({ tipo: "stats" }); }));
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
  async function blog(ctx, sel) {
    const { $, esc, data } = ctx;
    if (H.publicoRemoto && !(await sesionPrivada())) {
      $("#crumbs").innerHTML = `<p class="adm__crumbs">Contenido</p><h2>Blog</h2>`;
      return loginPrivado($("#content"), () => ctx.ir(sel));
    }
    data.blog = data.blog || [];
    const post = sel.id && data.blog.find((b) => b.id === sel.id);
    if (post) return editorPost(ctx, post);
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Contenido</p><h2>Blog</h2>`;
    // Estado real: qué crónicas ve hoy cualquier visitante (consulta en línea en este momento)
    let estadoEnLinea = null;
    if (H.publicoRemoto) {
      $("#content").innerHTML = `<p class="adm__crumbs">Revisando qué está en línea…</p>`;
      const pub = await H.leerPublico();
      const ids = new Set(((pub && pub.blog) || []).filter((x) => x.publicado).map((x) => x.id));
      const pendientes = data.blog.filter((x) => x.publicado && !ids.has(x.id));
      estadoEnLinea = { ids, pendientes, ok: pub !== null || true };
    }
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Publicaciones <button class="abtn abtn--pink abtn--sm" id="nuevoPost">＋ Nueva publicación</button></h3>
        <p class="help">Crónicas de conciertos y partidos con fotos. Los borradores no se ven en la página.</p>
        ${estadoEnLinea ? (estadoEnLinea.pendientes.length
          ? `<div class="adm__card adm__card--warn" style="margin:.6rem 0 1rem"><b>${estadoEnLinea.pendientes.length} ${estadoEnLinea.pendientes.length === 1 ? "crónica publicada todavía no está en línea" : "crónicas publicadas todavía no están en línea"}</b>: los visitantes no ${estadoEnLinea.pendientes.length === 1 ? "la" : "las"} ven. <button class="abtn abtn--sm abtn--pink" id="publicarAhora">Publicar para todos</button></div>`
          : `<p class="priv priv--ok" style="margin:.4rem 0 1rem"><b>✓ En línea</b><span>${estadoEnLinea.ids.size} ${estadoEnLinea.ids.size === 1 ? "crónica visible" : "crónicas visibles"} para cualquier visitante</span></p>`) : ""}
        ${data.blog.length ? `<div class="plist">${data.blog.map((b) => `
          <button class="prow" data-p="${esc(b.id)}">
            <span class="prow__img">${ctx.miniatura(b.portada || (b.fotos || [])[0])}</span>
            <span class="prow__txt"><b>${esc(b.titulo || "Sin título")}</b><small>${esc(TIPOS_POST[b.tipo] || "")} · ${fechaCorta(b.fecha)} · ${(b.fotos || []).length} fotos</small></span>
            ${b.destacado ? '<span class="chip chip--star">★ Destacada</span>' : ""}
            ${estadoEnLinea && b.publicado ? (estadoEnLinea.ids.has(b.id) ? '<span class="chip chip--ok">En línea</span>' : '<span class="chip chip--warn">Solo en este navegador</span>') : `<span class="chip ${b.publicado ? "chip--ok" : ""}">${b.publicado ? "Publicado" : "Borrador"}</span>`}
          </button>`).join("")}</div>` : '<div class="adm__empty">Todavía no hay publicaciones. Creá la primera: por ejemplo, la crónica del último concierto.</div>'}
      </div>`;
    $("#nuevoPost").addEventListener("click", () => nuevoPost(ctx));
    $("#publicarAhora")?.addEventListener("click", async (e) => { e.target.disabled = true; e.target.textContent = "Publicando…"; await ctx.guardar(); ctx.ir({ tipo: "blog" }); });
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
        ${b.portada || (b.fotos || [])[0] ? `
        <div class="foco" id="foco">
          <p class="foco__t">Recorte de la portada</p>
          <p class="help">Tocá o arrastrá sobre la foto el punto que siempre tiene que verse (por ejemplo, la cara del artista). Con el zoom la acercás. Abajo ves cómo queda en cada formato.</p>
          <div class="foco__grid">
            <div class="foco__img" id="focoImg"><span class="foco__pt" id="focoPt"></span></div>
            <div class="foco__side">
              <label>Zoom <span id="focoZv"></span><input type="range" id="focoZoom" min="1" max="2.5" step="0.05" /></label>
              <div class="foco__prevs">
                <figure class="fp fp--ancha"><div class="fp__box"></div><figcaption>Portada del blog</figcaption></figure>
                <figure class="fp fp--poster"><div class="fp__box"></div><figcaption>Póster</figcaption></figure>
                <figure class="fp fp--cel"><div class="fp__box"></div><figcaption>Crónica en celular</figcaption></figure>
              </div>
              <div class="adm__row">
                <button class="abtn abtn--pink abtn--sm" id="focoGuardar">Guardar recorte</button>
                <button class="abtn abtn--sm" id="focoReset">Restablecer</button>
              </div>
            </div>
          </div>
        </div>` : ""}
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
      const [ref] = await ctx.subir([files[0]], $("#dropPortadaP .progress"), { remoto: true });
      if (!ref) return;
      const viejo = b.portada; b.portada = ref; b.portadaFoco = null; await ctx.soltarRef(viejo);
      ctx.guardar("Portada actualizada");
    });
    $("#quitarPortadaP")?.addEventListener("click", async () => { leer(); const v = b.portada; b.portada = null; b.portadaFoco = null; await ctx.soltarRef(v); ctx.guardar("Portada quitada"); });
    // ---- Recorte de la portada (punto de foco + zoom; la foto original no se modifica) ----
    const focoBox = $("#focoImg");
    if (focoBox) {
      const ref = b.portada || b.fotos[0];
      const url = H.url(ref);
      const crear = () => {
        if (ref.tipo === "video") { const v = document.createElement("video"); v.src = url; v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.play().catch(() => {}); return v; }
        const i = new Image(); i.src = url; i.alt = ""; i.draggable = false; return i;
      };
      focoBox.prepend(crear());
      const cajas = [...$("#content").querySelectorAll(".fp__box")];
      const prevs = cajas.map((c) => { const el = crear(); c.appendChild(el); return el; });
      let f = { ...(b.portadaFoco || { x: 50, y: 22, z: 1 }) };
      const pintarFoco = () => {
        $("#focoPt").style.left = f.x + "%";
        $("#focoPt").style.top = f.y + "%";
        $("#focoZoom").value = f.z;
        $("#focoZv").textContent = `${Math.round(f.z * 100)} %`;
        prevs.forEach((el) => H.aplicarFoco(el, f));
      };
      const mover = (e) => {
        const r = focoBox.getBoundingClientRect();
        f.x = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
        f.y = Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)));
        pintarFoco();
      };
      let arrastrando = false;
      focoBox.addEventListener("pointerdown", (e) => { arrastrando = true; focoBox.setPointerCapture(e.pointerId); mover(e); });
      focoBox.addEventListener("pointermove", (e) => { if (arrastrando) mover(e); });
      focoBox.addEventListener("pointerup", () => (arrastrando = false));
      focoBox.addEventListener("pointercancel", () => (arrastrando = false));
      $("#focoZoom").addEventListener("input", (e) => { f.z = +e.target.value; pintarFoco(); });
      $("#focoReset").addEventListener("click", () => { f = { x: 50, y: 22, z: 1 }; pintarFoco(); });
      $("#focoGuardar").addEventListener("click", () => { leer(); b.portadaFoco = { ...f }; ctx.guardar("Recorte de la portada guardado"); });
      pintarFoco();
    }
    ctx.zonaDrop($("#dropFotosP .drop"), async (files) => {
      leer();
      const refs = await ctx.subir(files, $("#dropFotosP .progress"), { remoto: true });
      if (!refs.length) return;
      b.fotos = (b.fotos || []).concat(refs);
      ctx.guardar(`${refs.length} archivo(s) agregados`);
    });
    ctx.thumbs($("#thumbsP"), b.fotos || [], b.portada, {
      onCover: async (r) => { leer(); const v = b.portada; b.portada = v && v.id === r.id ? null : { ...r }; b.portadaFoco = null; await ctx.soltarRef(v); ctx.guardar("Portada actualizada"); },
      onDelete: async (r, k) => { leer(); b.fotos.splice(k, 1); if (b.portada && b.portada.id === r.id) b.portada = null; await ctx.soltarRef(r); ctx.guardar("Archivo quitado"); },
    });
  }

  /* =========================================================
   * AGENDA
   * ========================================================= */
  async function agenda(ctx, sel) {
    const { $, esc, data } = ctx;
    if (H.publicoRemoto && !(await sesionPrivada())) {
      $("#crumbs").innerHTML = `<p class="adm__crumbs">Contenido</p><h2>Agenda de eventos</h2>`;
      return loginPrivado($("#content"), () => ctx.ir(sel));
    }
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
    if (c.sinSesion) return loginPrivado($("#content"), () => ctx.ir({ tipo: "conta", prefill: sel.prefill }));
    if (c.error) return errorPrivado($("#content"), ctx, "conta", c.error);
    const editando = sel.id && c.movimientos.find((m) => m.id === sel.id);
    const m0 = editando || { fecha: hoyISO(), concepto: "", eventoId: "", cliente: "", categoria: "concierto", ingreso: "", gasto: "", estado: "pagado", metodo: "SINPE Móvil", nota: "", ...(sel.prefill || {}) };
    const anios = [...new Set(c.movimientos.map((m) => (m.fecha || "").slice(0, 4)).filter(Boolean))].sort().reverse();
    const lista = c.movimientos.filter((m) => enPeriodo(m, periodo)).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
    const t = totales(lista);
    const nombrePeriodo = { mes: "este mes", anio: "este año", todo: "todo el historial" }[periodo] || periodo;
    const anioGrafico = /^\d{4}$/.test(periodo) ? periodo : periodo === "anio" ? String(new Date().getFullYear()) : null;
    $("#content").innerHTML = `
      ${c.error ? `<div class="adm__card adm__card--warn">No se pudo cargar la contabilidad: ${esc(c.error)}</div>` : ""}
      ${H.privadoPendiente ? '<div class="adm__card adm__card--warn">Supabase todavía no tiene las tablas de contabilidad (falta correr <b>supabase/setup.sql</b>). Mientras tanto todo se guarda <b>en este navegador</b>; cuando las tablas existan, te voy a ofrecer subirlo.</div>' : ""}
      <p class="priv"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><b>Privado</b><span>${H.remotoPrivado ? "Sincronizado en todos tus dispositivos" : "Guardado en este navegador · descargá un respaldo de vez en cuando"}</span></p>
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
  H._gestion = { sesionPrivada, loginPrivado, errorPrivado, cargarConta, guardarConta, dinero, fechaCorta, hoyISO, num, descargar, TIPOS_EV, METODOS };

  H.adminPaginas = { dashboard, blog, agenda, conta: contabilidad, stats: estadisticas };
})();
