/*
 * HDZVisuals — Facturas proforma y cotizaciones (PRIVADO).
 * Genera documentos de cobro con la marca, listos para PDF/imprimir y WhatsApp.
 * No reemplaza la factura electrónica de Hacienda: hay un campo para anotar su número.
 */
(() => {
  const H = window.HDZ;
  const G = () => H._gestion;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TIPOS = { factura: "Factura", cotizacion: "Cotización" };
  const ESTADOS = { borrador: "Borrador", enviada: "Emitida · sin pagar", pagada: "Pagada", anulada: "Anulada" };
  const ESTADOS_COT = { borrador: "Borrador", enviada: "Enviada", aceptada: "Aceptada", rechazada: "Rechazada" };
  const MONEDAS = { CRC: { simbolo: "₡", fmt: new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC", maximumFractionDigits: 0 }) },
    USD: { simbolo: "$", fmt: new Intl.NumberFormat("es-CR", { style: "currency", currency: "USD", minimumFractionDigits: 2 }) } };
  const plata = (n, m = "CRC") => (MONEDAS[m] || MONEDAS.CRC).fmt.format(+n || 0);
  const SERVICIOS = ["Cobertura fotográfica de concierto", "Cobertura de partido de fútbol", "Sesión de retratos", "Cobertura de evento / actividad",
    "Edición de fotografías (por foto)", "Video / reel para redes", "Entrega exprés (24 h)", "Transporte / viáticos"];

  /* ---------- Datos ---------- */
  let fd = null;
  const BASE = () => ({
    emisor: { nombreComercial: "HDZVisuals", nombre: "", cedula: "", telefono: "7200 7928", correo: "", direccion: "Costa Rica",
      sinpe: "6041 2361", iban: "", banco: "", titulo: "Factura proforma",
      notaPie: "¡Gracias por confiar en HDZVisuals!",
      notaLegal: "Documento de cobro. No sustituye el comprobante electrónico emitido ante el Ministerio de Hacienda." },
    siguiente: { factura: 1, cotizacion: 1 },
    clientes: [],
    docs: [],
  });
  H._facturasReset = () => { fd = null; };
  async function cargar() {
    if (!fd) {
      await H.verificarRemoto();
      if (H.remotoPrivado) {
        let ok = false;
        try { ok = !!(await H.auth.usuario()); } catch { ok = false; }
        if (!ok) return { sinSesion: true, docs: [] };
      }
      let r;
      try { r = await H.facturasDB.cargar(); } catch (e) { console.error(e); return { error: e.message, docs: [] }; } // sin caché: no pisar lo que hay en línea
      // Primera vez en línea: ofrecer subir lo guardado en este navegador
      if (H.remotoPrivado && !(r && (r.docs || []).length)) {
        const local = await H.facturasDB.cargarLocal();
        const n = local?.docs?.length || 0;
        if (n && confirm(`Encontré ${n} ${n === 1 ? "factura/cotización" : "facturas y cotizaciones"} guardadas en este navegador.\n\n¿Subirlas a tu cuenta en línea?`)) {
          r = local;
          try { await H.facturasDB.guardar(local); } catch (e) { alert("No se pudieron subir: " + e.message); }
        }
      }
      fd = r || BASE();
      const b = BASE();
      fd.emisor = { ...b.emisor, ...(fd.emisor || {}) };
      if (fd.emisor.telefono === "6041 2361") fd.emisor.telefono = "7200 7928"; // teléfono viejo → nuevo (dic 2026)
      fd.siguiente = { ...b.siguiente, ...(fd.siguiente || {}) };
      fd.clientes = fd.clientes || [];
      fd.docs = fd.docs || [];
    }
    return fd;
  }
  async function guardar(ctx, msg) {
    if (!fd) { alert("Tus facturas no están cargadas; no se guardó nada."); return; }
    try { const { error, ...limpio } = fd; await H.facturasDB.guardar(limpio); if (msg) ctx.avisar(msg); }
    catch (e) { alert("No se pudieron guardar las facturas: " + e.message); }
  }
  const total = (d) => {
    const sub = (d.lineas || []).reduce((s, l) => s + (+l.cant || 0) * (+l.precio || 0), 0);
    const desc = sub * (+d.descuento || 0) / 100;
    const base = sub - desc;
    const iva = base * (+d.iva || 0) / 100;
    return { sub, desc, base, iva, total: base + iva };
  };
  H.totalFactura = total;
  const numero = (tipo, n) => `${tipo === "factura" ? "F" : "C"}-${String(n).padStart(4, "0")}`;
  const sumarDias = (iso, dias) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };
  const telWa = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.length === 8 ? "506" + d : d; };

  // Registra / actualiza la factura en Contabilidad
  async function sincronizarConta(d) {
    if (d.tipo !== "factura") return;
    const c = await G().cargarConta();
    let mov = c.movimientos.find((m) => m.facturaId === d.id);
    if (d.estado === "enviada" || d.estado === "pagada") {
      const t = total(d);
      const reg = {
        fecha: d.estado === "pagada" ? (d.pagadaEl || d.fechaEmision) : d.fechaEmision,
        concepto: `Factura ${d.numero}${d.eventoNombre ? " · " + d.eventoNombre : (d.lineas[0]?.desc ? " · " + d.lineas[0].desc : "")}`,
        cliente: d.cliente?.nombre || "", categoria: d.categoria || "otro",
        ingreso: d.moneda === "USD" ? Math.round(t.total * (+d.tipoCambio || 0)) : Math.round(t.total),
        estado: d.estado === "pagada" ? "pagado" : "pendiente", metodo: d.metodoPago || "SINPE Móvil",
        nota: d.moneda === "USD" ? `Cobrado en USD ${t.total.toFixed(2)} (TC ${d.tipoCambio || "?"})` : "", facturaId: d.id, eventoId: d.eventoId || "",
      };
      if (mov) Object.assign(mov, { ...reg, gasto: mov.gasto || 0 });
      else c.movimientos.push({ id: H.uid(), gasto: 0, ...reg });
    } else if (mov) {
      c.movimientos = c.movimientos.filter((m) => m !== mov);
    }
    await G().guardarConta({ avisar() {} });
  }
  function recordarCliente(cli) {
    if (!cli || !cli.nombre) return;
    const i = fd.clientes.findIndex((x) => x.nombre.toLowerCase() === cli.nombre.toLowerCase());
    if (i >= 0) fd.clientes[i] = { ...fd.clientes[i], ...Object.fromEntries(Object.entries(cli).filter(([, v]) => v)) };
    else fd.clientes.push({ ...cli });
  }

  /* ---------- Documento para imprimir / PDF ---------- */
  function htmlDocumento(d) {
    const e = fd.emisor, t = total(d), m = d.moneda || "CRC";
    const url = (f) => new URL(f, location.href).href;
    const esFactura = d.tipo === "factura";
    const etiqueta = esFactura ? (e.titulo || "Factura proforma") : "Cotización";
    const grande = esFactura ? "Factura" : "Cotización";
    const filas = (d.lineas || []).filter((l) => l.desc || +l.precio).map((l, i) => `
      <tr><td class="n">${String(i + 1).padStart(2, "0")}</td><td class="d">${esc(l.desc)}${l.detalle ? `<small>${esc(l.detalle)}</small>` : ""}</td><td class="r">${esc(l.cant)}</td><td class="r">${plata(l.precio, m)}</td><td class="r">${plata((+l.cant || 0) * (+l.precio || 0), m)}</td></tr>`).join("");
    const pago = [e.sinpe && `SINPE Móvil <b>${esc(e.sinpe)}</b>${e.nombre ? ` · ${esc(e.nombre)}` : ""}`, e.iban && `IBAN <b>${esc(e.iban)}</b>${e.banco ? ` · ${esc(e.banco)}` : ""}`].filter(Boolean);
    const emisor = [e.nombre, e.cedula && `Céd. ${e.cedula}`, e.telefono && `Tel. ${e.telefono}`, e.correo].filter(Boolean).map(esc).join(" · ");
    const cli = d.cliente || {};
    return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(etiqueta)} ${esc(d.numero)} · ${esc(cli.nombre || "")}</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800;900&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; }
  body { font-family: Poppins, Arial, sans-serif; color: #15161c; font-size: 11.5px; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .mono { font-family: "Space Mono", ui-monospace, monospace; }
  .hoja { width: 210mm; min-height: 297mm; margin: 0 auto; display: flex; flex-direction: column; position: relative; overflow: hidden; }
  .grad { height: 4px; background: linear-gradient(100deg, #fdd06a, #f04a72 40%, #128db8 75%, #0ad69c); }
  /* Encabezado oscuro */
  .top { background: #07080d; color: #fff; padding: 13mm 14mm 11mm; display: flex; justify-content: space-between; align-items: center; gap: 20px; }
  .marca { display: flex; align-items: center; gap: 16px; }
  .marca img { width: 74px; height: auto; }
  .marca b { display: block; font-size: 25px; font-weight: 800; letter-spacing: -.01em; line-height: 1.05; }
  .marca b span { font-weight: 400; }
  .marca small { display: block; margin-top: 5px; font-family: "Space Mono", monospace; font-size: 8px; letter-spacing: .22em; color: #9aa0b4; }
  .marca .em { display: block; margin-top: 7px; font-size: 9px; color: #c9cddb; }
  .tit { text-align: right; }
  .tit .lbl { font-family: "Space Mono", monospace; font-size: 8.5px; letter-spacing: .3em; text-transform: uppercase; color: #9aa0b4; }
  .tit h1 { font-size: 46px; font-weight: 800; text-transform: uppercase; letter-spacing: -.02em; line-height: 1; margin-top: 2px; }
  .tit .num { font-family: "Space Mono", monospace; font-size: 13px; font-weight: 700; letter-spacing: .12em; color: #f04a72; margin-top: 4px; }
  .tit .estado { display: inline-block; margin-top: 6px; padding: 2px 10px; border-radius: 99px; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .14em; }
  .tit .estado.pagada { background: #0ad69c; color: #07080d; }
  .tit .estado.anulada { background: #f04a72; color: #fff; }
  /* Cuerpo con marca de agua */
  .cuerpo { flex: 1; position: relative; padding: 11mm 14mm 10mm; }
  .agua { position: absolute; left: 50%; top: 52%; width: 118mm; transform: translate(-50%, -50%); opacity: .7; pointer-events: none; z-index: 0; }
  .cuerpo > *:not(.agua) { position: relative; z-index: 1; }
  .k { font-family: "Space Mono", monospace; font-size: 8px; letter-spacing: .24em; text-transform: uppercase; color: #8a8fa0; margin-bottom: 4px; }
  .partes { display: grid; grid-template-columns: 1.5fr 1fr 1fr; gap: 10px 22px; margin-bottom: 9mm; }
  .partes .cli b { font-size: 13px; font-weight: 700; text-transform: uppercase; display: block; margin-bottom: 1px; }
  .partes .cli p { color: #444a5a; }
  .partes .v { font-size: 13px; font-weight: 500; }
  .partes .v + .k { margin-top: 10px; }
  table { width: 100%; border-collapse: separate; border-spacing: 0; }
  thead th { background: #07080d; color: #fff; font-family: "Space Mono", monospace; font-size: 8px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; padding: 9px 12px; text-align: left; }
  thead th:first-child { border-radius: 7px 0 0 7px; width: 48px; }
  thead th:last-child { border-radius: 0 7px 7px 0; }
  td { padding: 12px 12px; border-bottom: 1px solid #e3e4ea; vertical-align: top; background: rgba(255,255,255,.55); }
  td.n { font-family: "Space Mono", monospace; font-weight: 700; color: #f04a72; font-size: 12px; }
  td.d { font-weight: 500; font-size: 12px; }
  td.d small { display: block; margin-top: 2px; font-family: "Space Mono", monospace; font-size: 8px; letter-spacing: .16em; text-transform: uppercase; color: #8a8fa0; font-weight: 400; }
  .r { text-align: right; white-space: nowrap; }
  .bajo { display: grid; grid-template-columns: 1fr 78mm; gap: 12mm; margin-top: 8mm; align-items: start; }
  .nota { border-left: 3px solid #f04a72; padding: 2px 0 2px 12px; margin-bottom: 14px; }
  .nota p { color: #444a5a; }
  .tot div { display: flex; justify-content: space-between; padding: 8px 2px; border-bottom: 1px solid #e3e4ea; font-size: 12px; }
  .tot .g { margin-top: 10px; border: 0; background: #07080d; color: #fff; border-radius: 9px; padding: 14px 16px; align-items: baseline; }
  .tot .g span:first-child { font-size: 17px; font-weight: 800; text-transform: uppercase; letter-spacing: .02em; }
  .tot .g span:last-child { font-size: 22px; font-weight: 800; background: linear-gradient(100deg, #fdd06a, #f04a72 55%); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .gracias { margin-top: 12mm; font-size: 22px; font-weight: 800; text-transform: uppercase; letter-spacing: -.01em; }
  .gracias span { color: #f04a72; }
  /* Pie oscuro */
  .pie { background: #07080d; color: #fff; padding: 8mm 14mm 7mm; }
  .pie .fila { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .pie b { font-size: 14px; font-weight: 800; letter-spacing: .02em; text-transform: uppercase; }
  .pie .c { font-family: "Space Mono", monospace; font-size: 9.5px; color: #c9cddb; }
  .pie .legal { margin-top: 5mm; font-size: 7.5px; color: #6f7487; }
  .pagada-sello { position: absolute; top: 74%; left: 50%; transform: translate(-50%, -50%) rotate(-10deg); border: 6px solid rgba(10,170,120,.55); color: rgba(10,170,120,.6); border-radius: 16px; padding: 6px 30px 2px; font-size: 78px; font-weight: 900; letter-spacing: .08em; line-height: 1.1; text-align: center; pointer-events: none; z-index: 2; }
  .pagada-sello small { font-size: 15px; letter-spacing: .3em; font-weight: 700; line-height: 2.2; }
  .anulada-sello { position: absolute; top: 45%; left: 0; right: 0; text-align: center; font-size: 96px; font-weight: 900; color: rgba(240,74,114,.16); transform: rotate(-18deg); pointer-events: none; z-index: 2; }
  @media screen { body { background: #e9eaef; padding: 20px 0; } .hoja { box-shadow: 0 10px 40px rgba(0,0,0,.15); } }
</style></head><body>
<div class="hoja">
  ${d.estado === "anulada" ? '<div class="anulada-sello">ANULADA</div>' : ""}
  ${d.tipo === "factura" && d.estado === "pagada" ? `<div class="pagada-sello">PAGADA<br><small>${esc(G().fechaCorta(d.pagadaEl || G().hoyISO()).toUpperCase())}</small></div>` : ""}
  <header class="top">
    <div class="marca"><img src="${url("assets/img/logo-icono.png")}" alt=""><div><b>HDZ<span>Visuals</span></b><small>NARRANDO HISTORIAS A TRAVÉS DEL LENTE</small>${emisor ? `<span class="em">${emisor}</span>` : ""}</div></div>
    <div class="tit"><p class="lbl">${esc(etiqueta)}</p><h1>${esc(grande)}</h1><p class="num">${esc(d.numero)}</p>
      ${esFactura && d.estado === "pagada" ? '<span class="estado pagada">Pagada</span>' : d.estado === "anulada" ? '<span class="estado anulada">Anulada</span>' : ""}</div>
  </header>
  <div class="grad"></div>
  <main class="cuerpo">
    <img class="agua" src="${url("assets/img/marca-agua.png")}" alt="">
    <section class="partes">
      <div class="cli"><p class="k">${esFactura ? "Facturar a" : "Cotización para"}</p><b>${esc(cli.nombre || "—")}</b><p>${[cli.cedula && `Céd. ${esc(cli.cedula)}`, cli.telefono && esc(cli.telefono), cli.correo && esc(cli.correo), cli.direccion && esc(cli.direccion)].filter(Boolean).join("<br>")}</p></div>
      <div><p class="k">Emitida</p><p class="v">${G().fechaCorta(d.fechaEmision)}</p><p class="k">Moneda</p><p class="v">${m === "USD" ? "Dólares ($)" : "Colones (₡)"}</p></div>
      <div>${esFactura ? "" : `<p class="k">Válida hasta</p><p class="v">${G().fechaCorta(d.fechaVence)}</p>`}${d.eventoNombre ? `<p class="k">Evento</p><p class="v">${esc(d.eventoNombre)}</p>` : ""}${d.haciendaClave ? `<p class="k">Comprobante Hacienda</p><p class="v" style="font-size:10px;word-break:break-all">${esc(d.haciendaClave)}</p>` : ""}</div>
    </section>
    <table><thead><tr><th>#</th><th>Descripción</th><th class="r">Cant.</th><th class="r">Precio</th><th class="r">Total</th></tr></thead><tbody>${filas || '<tr><td></td><td colspan="4">—</td></tr>'}</tbody></table>
    <section class="bajo">
      <div>
        ${d.notas ? `<div class="nota"><p class="k">Notas</p><p>${esc(d.notas).replace(/\n/g, "<br>")}</p></div>` : ""}
        ${pago.length && esFactura && d.estado !== "pagada" && d.estado !== "anulada" ? `<div class="nota"><p class="k">Cómo pagar</p><p>${pago.join("<br>")}</p></div>` : ""}
      </div>
      <div class="tot">
        <div><span>Subtotal</span><span>${plata(t.sub, m)}</span></div>
        ${+d.descuento ? `<div><span>Descuento ${esc(d.descuento)}%</span><span>− ${plata(t.desc, m)}</span></div>` : ""}
        <div><span>IVA ${esc(+d.iva || 0)}%</span><span>${plata(t.iva, m)}</span></div>
        <div class="g"><span>Total</span><span>${plata(t.total, m)}</span></div>
      </div>
    </section>
    ${e.notaPie ? `<p class="gracias">${esc(e.notaPie).replace(/HDZVisuals/, "<span>HDZVisuals</span>")}</p>` : ""}
  </main>
  <div class="grad"></div>
  <footer class="pie">
    <div class="fila"><b>Narrando historias a través del lente</b><span class="c">${[e.telefono && `WhatsApp ${esc(e.telefono)}`, e.correo && esc(e.correo)].filter(Boolean).join(" · ")}</span></div>
    ${e.notaLegal && esFactura && !d.haciendaClave ? `<p class="legal">${esc(e.notaLegal)}</p>` : ""}
  </footer>
</div></body></html>`;
  }
  // Imprime / guarda como PDF usando un iframe oculto (sin ventanas emergentes)
  function imprimir(d) {
    const fr = document.createElement("iframe");
    fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(fr);
    const doc = fr.contentDocument;
    doc.open(); doc.write(htmlDocumento(d)); doc.close();
    const listo = () => setTimeout(() => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); }, 350);
    if (doc.readyState === "complete") listo(); else fr.onload = listo;
  }
  // «La Adelita» → completo; «Juan Pérez Mora» → «Juan»
  const saludo = (n) => { const p = String(n).trim().split(/\s+/); return p[0].length <= 3 || p.length <= 2 && /^[A-ZÁÉÍÓÚÑ]{2,}$/.test(p[0]) ? p.slice(0, 3).join(" ") : p[0]; };
  // Mensajes al cliente según el estado: pendiente, pagada (cancelada) o anulada
  const limpiar = (l) => l.filter((x, i, a) => x !== null && !(x === "" && a[i - 1] === "")).join("\n").trim();
  // Estado para el mensaje: "cotizacion" | "pendiente" | "pagada" | "anulada"
  function situacion(d) {
    if (d.tipo !== "factura") return "cotizacion";
    if (d.estado === "pagada" || d.estado === "anulada") return d.estado;
    return "pendiente";
  }
  H.situacionFactura = situacion;
  function partes(d) {
    const e = fd.emisor, t = total(d), m = d.moneda || "CRC";
    const detalle = (vineta) => (d.lineas || []).filter((l) => l.desc).map((l) => `${vineta} ${l.desc}${+l.cant > 1 ? ` x${l.cant}` : ""}: ${plata((+l.cant || 0) * (+l.precio || 0), m)}`);
    const pago = (titulo) => (e.sinpe || e.iban ? [titulo, e.sinpe ? `SINPE Móvil: ${e.sinpe}${e.nombre ? " (" + e.nombre + ")" : ""}` : null, e.iban ? `IBAN: ${e.iban}${e.banco ? " · " + e.banco : ""}` : null] : []);
    return {
      e, sit: situacion(d), detalle, pago,
      hola: d.cliente?.nombre ? " " + saludo(d.cliente.nombre) : "",
      evento: d.eventoNombre ? ` por ${d.eventoNombre}` : "",
      vence: G().fechaCorta(d.fechaVence),
      pagadaEl: G().fechaCorta(d.pagadaEl || G().hoyISO()),
      total: plata(t.total, m),
      titulo: d.tipo === "factura" ? (e.titulo || "Factura") : "Cotización",
    };
  }
  function mensajeWa(d, enlace) {
    const { e, sit, detalle, pago, hola, evento, vence, pagadaEl, total: tot, titulo } = partes(d);
    const pdf = (txt) => (enlace ? ["", `📄 ${txt}:`, enlace] : ["", "Te adjunto el PDF."]);
    if (sit === "pagada") return limpiar([
      `¡Hola${hola}! ✅ Confirmamos que recibimos tu pago de la factura ${d.numero}${evento}. ¡Muchas gracias!`,
      "",
      `*Monto pagado: ${tot}*`,
      `Fecha de pago: ${pagadaEl}${d.metodoPago ? ` · ${d.metodoPago}` : ""}`,
      "",
      "Te comparto la factura cancelada como comprobante.",
      ...pdf("Tu factura cancelada (PDF)"),
      "",
      "Fue un gusto trabajar con vos. ¡Aquí estoy para el próximo proyecto! 📸",
    ]);
    if (sit === "anulada") return limpiar([
      `¡Hola${hola}! Te informo que la factura ${d.numero}${evento} quedó *anulada* y no tenés que pagarla.`,
      "",
      "Si tenés alguna duda, escribime por aquí. ¡Gracias! 📸",
    ]);
    if (sit === "cotizacion") return limpiar([
      `¡Hola${hola}! Te comparto la cotización ${d.numero} de HDZVisuals${evento}:`,
      "",
      ...detalle("•"),
      "",
      `*Total: ${tot}*`,
      `Válida hasta: ${vence}`,
      "",
      "Si te parece bien, confirmame y reservamos la fecha. 🙌",
      ...pdf("Ver y descargar la cotización en PDF"),
      "",
      "¡Gracias! 📸",
    ]);
    return limpiar([
      `¡Hola${hola}! Te comparto la ${titulo.toLowerCase()} ${d.numero} de HDZVisuals${evento}.`,
      "",
      ...detalle("•"),
      "",
      `*Total a pagar: ${tot}*`,
      "",
      ...pago("*Datos de pago:*"),
      "",
      "Cuando realices el pago, por favor enviame el comprobante. ¡Gracias por tu confianza! 📸",
      ...pdf("Tu factura en PDF"),
    ]);
  }

  // Correo: asunto y texto (sin el formato de WhatsApp)
  function mensajeCorreo(d) {
    const { e, sit, detalle, pago, hola, evento, vence, pagadaEl, total: tot, titulo } = partes(d);
    const firma = ["", "¡Gracias por confiar en HDZVisuals!", e.nombre || "HDZVisuals", e.telefono ? `WhatsApp ${e.telefono}` : null];
    const r = (asunto, cuerpo) => ({ asunto, cuerpo: limpiar(cuerpo) });
    if (sit === "pagada") return r(`Comprobante de pago — Factura ${d.numero} · HDZVisuals`, [
      `Hola${hola},`, "",
      `Confirmamos que recibimos tu pago de la factura ${d.numero}${evento}. ¡Muchas gracias!`, "",
      `Monto pagado: ${tot}`,
      `Fecha de pago: ${pagadaEl}${d.metodoPago ? ` · ${d.metodoPago}` : ""}`, "",
      "Te adjunto la factura cancelada como comprobante para tus registros.", "",
      "Fue un gusto trabajar con vos. ¡Aquí estoy para el próximo proyecto!",
      ...firma,
    ]);
    if (sit === "anulada") return r(`Factura anulada — ${d.numero} · HDZVisuals`, [
      `Hola${hola},`, "",
      `Te informo que la factura ${d.numero}${evento} quedó anulada y no tenés que pagarla.`, "",
      "Si tenés alguna duda, respondé este correo.",
      ...firma,
    ]);
    if (sit === "cotizacion") return r(`Cotización ${d.numero} · HDZVisuals`, [
      `Hola${hola},`, "",
      `Te adjunto la cotización ${d.numero} de HDZVisuals${evento}.`, "",
      ...detalle("-"), "",
      `Total: ${tot}`,
      `Válida hasta: ${vence}`, "",
      "Si estás de acuerdo, respondé este correo y reservamos la fecha.",
      ...firma,
    ]);
    return r(`${titulo} ${d.numero} · HDZVisuals`, [
      `Hola${hola},`, "",
      `Te adjunto la ${titulo.toLowerCase()} ${d.numero} de HDZVisuals${evento}.`, "",
      ...detalle("-"), "",
      `Total a pagar: ${tot}`, "",
      ...pago("Datos de pago:"), "",
      "Cuando realices el pago, por favor respondé este correo con el comprobante.",
      ...firma,
    ]);
  }

  /* ---------- PDF como archivo (para adjuntarlo) ---------- */
  const cargarJS = (src) => new Promise((ok, mal) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const sc = document.createElement("script"); sc.src = src; sc.onload = ok; sc.onerror = () => mal(new Error("No se pudo cargar " + src.split("/")[4]));
    document.head.appendChild(sc);
  });
  async function generarPDF(d) {
    await cargarJS("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js");
    await cargarJS("https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js");
    const fr = document.createElement("iframe");
    fr.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden;";
    document.body.appendChild(fr);
    try {
      const doc = fr.contentDocument;
      doc.open();
      // html2canvas no dibuja texto con degradado: en el PDF el total va en rosado
      doc.write(htmlDocumento(d).replace("</style>", ".tot .g span:last-child{background:none!important;color:#f04a72!important;-webkit-text-fill-color:#f04a72}.tit h1{line-height:1.15!important}.tit .num{margin-top:10px!important}.marca b{line-height:1.25!important}.marca small{margin-top:7px!important}thead th{box-shadow:1px 0 0 #07080d,-1px 0 0 #07080d}@media screen{body{background:#fff!important;padding:0!important}.hoja{box-shadow:none!important}}</style>"));
      doc.close();
      await new Promise((ok) => (doc.readyState === "complete" ? ok() : (fr.onload = ok)));
      try { await doc.fonts.ready; } catch (e) { /* sin fuentes web */ }
      await Promise.all([...doc.images].map((i) => (i.complete ? 0 : new Promise((ok) => { i.onload = i.onerror = ok; }))));
      await new Promise((ok) => setTimeout(ok, 150));
      const hoja = doc.querySelector(".hoja");
      const canvas = await window.html2canvas(hoja, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: 794 });
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
      const W = 210, H = 297, alto = (canvas.height * W) / canvas.width;
      const img = canvas.toDataURL("image/jpeg", 0.92);
      for (let y = 0, pag = 0; y < alto - 0.5; y += H, pag++) {
        if (pag) pdf.addPage();
        pdf.addImage(img, "JPEG", 0, -y, W, alto);
      }
      const salida = pdf.output("blob");
      salida.imagen = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
      return salida;
    } finally { fr.remove(); }
  }
  const nombrePDF = (d) => `${d.tipo === "factura" ? "Factura" : "Cotizacion"} ${d.numero} HDZVisuals${d.cliente?.nombre ? " - " + d.cliente.nombre : ""}.pdf`.replace(/[\\/:*?"<>|]/g, "");
  const descargarBlob = (blob, nombre) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000); };
  const copiar = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };

  const aBase64 = (blob) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => mal(r.error); r.readAsDataURL(blob); });
  // Envío automático por la función «enviar-factura» de Supabase (Gmail del negocio)
  async function enviarAuto({ para, asunto, texto, blob, nombre }) {
    const sb = await H.sb();
    const { data, error } = await sb.functions.invoke("enviar-factura", { body: { para, asunto, texto, nombre, pdf: await aBase64(blob), responderA: fd.emisor.correo || "" } });
    if (error) {
      let det = null;
      try { det = await error.context.json(); } catch (e) { /* sin detalle */ }
      const st = error.context && error.context.status;
      const sinFuncion = st === 404 || /Failed to send a request|not found/i.test(error.message || "") && !det;
      throw Object.assign(new Error(det?.error || (sinFuncion ? "El envío automático todavía no está configurado en Supabase." : error.message)), { sinConfigurar: sinFuncion || !!det?.sinConfigurar });
    }
    if (!data || !data.ok) throw new Error((data && data.error) || "No se pudo enviar");
    return data;
  }

  // Enlace privado: la imagen de la factura se sube CIFRADA; la llave va solo en el enlace (#),
  // así nadie que no tenga el enlace puede verla aunque el archivo esté en un depósito público.
  const b64url = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const deB64url = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((t.length + 3) % 4)), (c) => c.charCodeAt(0));
  async function publicarEnlace(d, imagen) {
    if (!H.remotoPrivado || !imagen || !window.crypto?.subtle) return null;
    d.enlace = d.enlace && d.enlace.id && d.enlace.llave ? d.enlace : { id: b64url(crypto.getRandomValues(new Uint8Array(16))), llave: b64url(crypto.getRandomValues(new Uint8Array(16))) };
    const llave = await crypto.subtle.importKey("raw", deB64url(d.enlace.llave), "AES-GCM", false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, llave, await imagen.arrayBuffer()));
    const datos = new Uint8Array(iv.length + cifrado.length); datos.set(iv); datos.set(cifrado, iv.length);
    const sb = await H.sb();
    const { error } = await sb.storage.from("portafolio").upload(`facturas/${d.enlace.id}.jpg`, new Blob([datos], { type: "image/jpeg" }), { contentType: "image/jpeg", cacheControl: "60", upsert: true });
    if (error) throw new Error(error.message);
    const local = /^(localhost|127\.|0\.0\.0\.0)/.test(location.hostname);
    return new URL(`${local ? "factura.html" : "factura"}#${d.enlace.id}.${d.enlace.llave}`, location.href.split("#")[0].replace(/[^/]*$/, "")).href;
  }

  // Ventana de envío: primero se arma el PDF, luego un toque comparte (el navegador lo exige)
  async function enviar(ctx, d, canal) {
    const correo = (d.cliente?.correo || "").trim();
    if (canal === "correo" && !correo) return ctx.avisar("Falta el correo del cliente: escribilo en «Correo» y volvé a intentar");
    const ov = document.createElement("div");
    ov.className = "fenv";
    ov.innerHTML = `<div class="fenv__box" role="dialog" aria-modal="true"><button class="fenv__x" aria-label="Cerrar">&times;</button>
      <h3>${canal === "wa" ? "💬 Enviar por WhatsApp" : "✉ Enviar por correo"}</h3><div class="fenv__body"><p class="help">Preparando el PDF de ${esc(d.numero)}…</p></div></div>`;
    document.body.appendChild(ov);
    const cerrarOv = () => { ov.querySelectorAll('a[href^="blob:"]').forEach((a) => URL.revokeObjectURL(a.href)); ov.remove(); };
    ov.querySelector(".fenv__x").onclick = cerrarOv;
    ov.addEventListener("click", (e) => { if (e.target === ov) cerrarOv(); });
    const body = ov.querySelector(".fenv__body");
    let blob;
    try { blob = await generarPDF(d); }
    catch (e) { console.error(e); body.innerHTML = `<p class="help">No se pudo armar el PDF (${esc(e.message)}). Usá «Ver / guardar PDF» y adjuntalo a mano.</p>`; return; }
    const file = new File([blob], nombrePDF(d), { type: "application/pdf" });
    const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const tel = telWa(d.cliente?.telefono);
    let enlace = null;
    if (canal === "wa" && H.remotoPrivado) {
      body.innerHTML = `<p class="help">Creando el enlace de la factura…</p>`;
      try { enlace = await publicarEnlace(d, blob.imagen); if (enlace) await guardar(ctx); }
      catch (e) { console.error(e); enlace = null; }
    }
    const texto = canal === "wa" ? mensajeWa(d, enlace) : mensajeCorreo(d).cuerpo;
    const { asunto } = mensajeCorreo(d);
    const abrirWa = () => window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    const mailto = `mailto:${encodeURIComponent(correo)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;
    const kb = Math.max(1, Math.round(blob.size / 1024));
    body.innerHTML = `
      <div class="fenv__pdf"><span>PDF</span><div><b>${esc(file.name)}</b><small>${kb} KB · listo para adjuntar</small></div></div>
      ${canal === "correo" ? `<p class="help">Para: <b>${esc(correo)}</b><br>Asunto: ${esc(asunto)}</p>` : `<p class="help">${tel ? `Para: <b>${esc(d.cliente.telefono)}</b>` : "No hay teléfono del cliente: vas a elegir el chat en WhatsApp."}</p>`}
      ${puedeCompartir ? `
        <button class="abtn abtn--pink" id="fCompartir">${canal === "wa" ? "Compartir el PDF por WhatsApp" : "Compartir el PDF por correo"}</button>
        <p class="help">Se abre el menú de compartir: elegí <b>${canal === "wa" ? "WhatsApp" : "Gmail o Correo"}</b>${canal === "wa" ? " y el chat del cliente" : ` y escribí <b>${esc(correo)}</b> como destinatario`}. El mensaje queda copiado por si la app no lo pega: mantené presionado y «Pegar».</p>
        <div class="adm__row"><button class="abtn abtn--sm" id="fAbrir">${canal === "wa" ? "Solo abrir el chat con el mensaje" : "Abrir correo con destinatario y mensaje"}</button><button class="abtn abtn--sm" id="fBajar">⬇ Descargar PDF</button></div>`
      : `
        <button class="abtn abtn--pink" id="fAbrir">${canal === "wa" ? "Descargar PDF y abrir WhatsApp" : "Descargar PDF y abrir el correo"}</button>
        <p class="help">Se descarga el PDF y se abre ${canal === "wa" ? "WhatsApp con el mensaje listo" : "tu correo con el destinatario, el asunto y el mensaje listos"}. <b>Arrastrá el PDF descargado</b> ${canal === "wa" ? "al chat" : "al correo"} (o usá el clip 📎) y enviá.</p>
        <div class="adm__row"><button class="abtn abtn--sm" id="fBajar">⬇ Solo descargar PDF</button></div>`}`;
    if (canal === "wa" && enlace) {
      body.innerHTML = `
        <div class="fenv__pdf"><span>🔗</span><div><b>Enlace de la ${d.tipo === "factura" ? "factura" : "cotización"} listo</b><small>El cliente la abre y descarga el PDF desde el enlace</small></div></div>
        <p class="help">${tel ? `Para: <b>${esc(d.cliente.telefono)}</b>` : "No hay teléfono del cliente: vas a elegir el chat en WhatsApp."}</p>
        <label class="fenv__msg">Mensaje<textarea id="fTexto" rows="9">${esc(texto)}</textarea></label>
        <button class="abtn abtn--pink" id="fWa">💬 Abrir WhatsApp con el mensaje</button>
        <div class="adm__row"><button class="abtn abtn--sm" id="fCopiar">Copiar enlace</button><a class="abtn abtn--sm" href="${esc(enlace)}" target="_blank" rel="noopener">Ver cómo lo ve el cliente</a><button class="abtn abtn--sm" id="fBajar">⬇ Descargar PDF</button></div>`;
      body.querySelector("#fWa").addEventListener("click", () => {
        window.open(`https://wa.me/${tel}?text=${encodeURIComponent(body.querySelector("#fTexto").value)}`, "_blank", "noopener");
        (d.envios = d.envios || []).push({ fecha: new Date().toISOString(), canal: "whatsapp", para: d.cliente?.telefono || "" });
        guardar(ctx); cerrarOv();
      });
      body.querySelector("#fCopiar").addEventListener("click", async () => ctx.avisar((await copiar(enlace)) ? "Enlace copiado" : enlace));
      body.querySelector("#fBajar").addEventListener("click", () => descargarBlob(blob, file.name));
      return;
    }
    if (canal === "correo" && H.remotoPrivado) {
      const manual = body.innerHTML;
      const box = ov.querySelector(".fenv__box");
      const pagada = d.tipo === "factura" && d.estado === "pagada";
      const sit = situacion(d);
      const estadoTxt = { pendiente: "Pendiente de pago", pagada: "Pagada", anulada: "Anulada", cotizacion: ESTADOS_COT[d.estado] || "Cotización" }[sit];
      const remitente = fd.emisor.correo || "Gmail del negocio";
      const verUrl = URL.createObjectURL(blob);
      box.classList.add("fenv__box--mail");
      box.querySelector("h3").outerHTML = `
        <header class="fm__head">
          <span class="fm__ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6 8.5-6"/></svg></span>
          <div><h3>Enviar por correo</h3><p>${esc(d.tipo === "factura" ? "Factura" : "Cotización")} ${esc(d.numero)} · ${esc(d.cliente?.nombre || "")}</p></div>
          <span class="fm__chip ${pagada ? "is-ok" : sit === "anulada" ? "is-gris" : ""}">${esc(estadoTxt || "")}</span>
        </header>`;
      body.innerHTML = `
        <div class="fm__campos">
          <div class="fm__fila"><span class="fm__k">De</span><span class="fm__v">HDZVisuals <small>&lt;${esc(remitente)}&gt;</small></span></div>
          <div class="fm__fila"><span class="fm__k">Para</span><span class="fm__v"><span class="fm__dest">${esc(d.cliente?.nombre ? d.cliente.nombre + " · " : "")}${esc(correo)}</span></span></div>
          <label class="fm__fila"><span class="fm__k">Asunto</span><input class="fm__in" id="fAsunto" value="${esc(asunto)}" maxlength="200" /></label>
        </div>
        <textarea class="fm__msg" id="fTexto" rows="11" aria-label="Mensaje">${esc(texto)}</textarea>
        <div class="fm__adj">
          <span class="fm__pdf">PDF</span>
          <div class="fm__adjtxt"><b>${esc(file.name)}</b><small>${kb} KB · adjunto</small></div>
          <a class="fm__ver" href="${verUrl}" target="_blank" rel="noopener">Ver</a>
        </div>
        <p class="fm__estado" id="fEstado" hidden></p>
        <footer class="fm__pie">
          <button class="fm__alt" id="fManual" type="button">Enviar desde mi correo</button>
          <div class="fm__acc">
            <button class="abtn" id="fCancelar" type="button">Cancelar</button>
            <button class="abtn abtn--pink" id="fAuto" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg><span>Enviar</span></button>
          </div>
        </footer>`;
      body.classList.add("fm");
      body.querySelector("#fCancelar").addEventListener("click", cerrarOv);
      body.querySelector("#fManual").addEventListener("click", () => {
        box.classList.remove("fenv__box--mail"); body.classList.remove("fm");
        box.querySelector(".fm__head").outerHTML = "<h3>✉ Enviar desde tu correo</h3>";
        body.innerHTML = manual; conectarManual();
      });
      body.querySelector("#fAuto").addEventListener("click", async (ev) => {
        const btn = ev.currentTarget, est = body.querySelector("#fEstado");
        const asuntoFinal = body.querySelector("#fAsunto").value.trim() || asunto;
        btn.disabled = true; btn.classList.add("is-cargando"); btn.querySelector("span").textContent = "Enviando…";
        est.hidden = true;
        try {
          await enviarAuto({ para: correo, asunto: asuntoFinal, texto: body.querySelector("#fTexto").value, blob, nombre: file.name });
          const ahora = new Date();
          (d.envios = d.envios || []).push({ fecha: ahora.toISOString(), canal: "correo", para: correo });
          await guardar(ctx);
          box.querySelector(".fm__head").remove();
          body.innerHTML = `
            <div class="fm__ok">
              <span class="fm__okico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
              <h3>Correo enviado</h3>
              <p>La ${esc(d.tipo === "factura" ? "factura" : "cotización")} <b>${esc(d.numero)}</b> se envió a <b>${esc(correo)}</b> con el PDF adjunto.</p>
              <small>${ahora.toLocaleString("es-CR", { dateStyle: "medium", timeStyle: "short" })} · también queda en tus Enviados de Gmail</small>
              <button class="abtn abtn--pink" id="fListo" type="button">Listo</button>
            </div>`;
          body.querySelector("#fListo").addEventListener("click", cerrarOv);
          ctx.avisar(`Enviado a ${correo} ✓`);
        } catch (e) {
          console.error(e);
          btn.disabled = false; btn.classList.remove("is-cargando"); btn.querySelector("span").textContent = "Reintentar";
          est.hidden = false;
          est.innerHTML = `<b>No se envió.</b> ${esc(e.message)}${e.sinConfigurar ? " Podés usar «Enviar desde mi correo»." : ""}`;
        }
      });
      return;
    }
    conectarManual();
    function conectarManual() {
    body.querySelector("#fBajar")?.addEventListener("click", () => descargarBlob(blob, file.name));
    body.querySelector("#fCompartir")?.addEventListener("click", async () => {
      await copiar(canal === "correo" ? correo : texto);
      try {
        await navigator.share(canal === "wa" ? { files: [file], text: texto } : { files: [file], title: asunto, text: texto });
        ctx.avisar("¡Listo! PDF compartido"); cerrarOv();
      } catch (e) { if (e.name !== "AbortError") ctx.avisar("No se pudo compartir: " + e.message); }
    });
    body.querySelector("#fAbrir")?.addEventListener("click", async () => {
      if (!puedeCompartir) descargarBlob(blob, file.name);
      if (canal === "wa") abrirWa(); else location.href = mailto;
      if (!puedeCompartir) ctx.avisar("PDF descargado: adjuntalo y enviá");
    });
    }
  }

  /* =========================================================
   * Pantallas
   * ========================================================= */
  let filtro = "todas";
  async function pagina(ctx, sel) {
    const { $ } = ctx;
    $("#crumbs").innerHTML = `<p class="adm__crumbs">Privado · no se publica</p><h2>Facturas</h2>`;
    $("#content").innerHTML = `<p class="adm__crumbs">Cargando…</p>`;
    const r = await cargar();
    if (r.sinSesion) return G().loginPrivado($("#content"), () => ctx.ir(sel));
    if (r.error) return G().errorPrivado($("#content"), ctx, "facturas", r.error);
    if (sel.nuevo) return nuevoDoc(ctx, sel.nuevoTipo || "factura", sel.prefill);
    if (sel.config) return config(ctx);
    const d = sel.id && fd.docs.find((x) => x.id === sel.id);
    if (d) return editor(ctx, d);
    lista(ctx);
  }

  function lista(ctx) {
    const { $ } = ctx;
    const docs = fd.docs.slice().sort((a, b) => (b.fechaEmision || "").localeCompare(a.fechaEmision || "") || b.numero.localeCompare(a.numero));
    const ver = docs.filter((d) => filtro === "todas" || (filtro === "cotizaciones" ? d.tipo === "cotizacion" : d.tipo === "factura" && d.estado === filtro));
    const pend = docs.filter((d) => d.tipo === "factura" && d.estado === "enviada");
    const pagadasMes = docs.filter((d) => d.tipo === "factura" && d.estado === "pagada" && (d.pagadaEl || "").slice(0, 7) === G().hoyISO().slice(0, 7));
    const sumar = (arr) => arr.reduce((s, d) => s + (d.moneda === "USD" ? total(d).total * (+d.tipoCambio || 0) : total(d).total), 0);
    const faltaEmisor = !fd.emisor.nombre || !fd.emisor.cedula;
    $("#content").innerHTML = `
      ${fd.error ? `<div class="adm__card adm__card--warn">No se pudieron cargar las facturas: ${esc(fd.error)}</div>` : ""}
      ${H.privadoPendiente ? '<div class="adm__card adm__card--warn">Supabase todavía no tiene las tablas de facturas (falta correr <b>supabase/setup.sql</b>). Mientras tanto se guardan <b>en este navegador</b>; cuando las tablas existan, te voy a ofrecer subirlas.</div>' : ""}
      <p class="priv"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><b>Privado</b><span>${H.remotoPrivado ? "Sincronizado en todos tus dispositivos" : "Guardado en este navegador"}</span></p>
      ${faltaEmisor ? `<div class="adm__card adm__card--warn">Completá tus datos (nombre y cédula) para que salgan en las facturas. <button class="abtn abtn--sm" id="irConfig">Completar datos →</button></div>` : ""}
      <div class="kpis">
        <div class="kpi ${pend.length ? "kpi--alerta" : ""}"><small>Sin pagar</small><b>${G().dinero(sumar(pend))}</b><span>${pend.length} ${pend.length === 1 ? "factura emitida" : "facturas emitidas"}</span></div>
        <div class="kpi"><small>Cobrado este mes</small><b>${G().dinero(sumar(pagadasMes))}</b><span>${pagadasMes.length} ${pagadasMes.length === 1 ? "factura pagada" : "facturas pagadas"}</span></div>
        <div class="kpi"><small>Cotizaciones abiertas</small><b>${docs.filter((d) => d.tipo === "cotizacion" && ["borrador", "enviada"].includes(d.estado)).length}</b><span>Borrador o enviadas</span></div>
      </div>
      <div class="adm__card">
        <h3>Documentos
          <span class="adm__row">
            <button class="abtn abtn--pink abtn--sm" id="nuevaF">＋ Nueva factura</button>
            <button class="abtn abtn--sm" id="nuevaC">＋ Nueva cotización</button>
            <button class="abtn abtn--sm" id="cfg">⚙ Mis datos</button>
          </span>
        </h3>
        <p class="help">Facturas proforma y cotizaciones con tu marca. Si emitís la factura electrónica en Hacienda, podés anotar su número dentro de cada factura.</p>
        <div class="adm__row periodos">
          ${[["todas", "Todas"], ["enviada", "Sin pagar"], ["pagada", "Pagadas"], ["borrador", "Borradores"], ["anulada", "Anuladas"], ["cotizaciones", "Cotizaciones"]]
            .map(([k, v]) => `<button class="filter ${filtro === k ? "is-active" : ""}" data-fil="${k}">${v}</button>`).join("")}
        </div>
        ${ver.length ? `<div class="tabla"><table>
          <thead><tr><th>N.º</th><th>Cliente</th><th>Emitida</th><th>Válida hasta</th><th class="r">Total</th><th>Estado</th></tr></thead>
          <tbody>${ver.map((d) => {
            const est = d.tipo === "factura" ? ESTADOS[d.estado] : ESTADOS_COT[d.estado];
            const cls = d.estado === "pagada" || d.estado === "aceptada" ? "chip--ok" : d.tipo === "factura" && d.estado === "enviada" ? "chip--warn" : "";
            return `<tr class="fila-link" data-doc="${esc(d.id)}">
              <td><b>${esc(d.numero)}</b><small>${TIPOS[d.tipo]}</small></td>
              <td>${esc(d.cliente?.nombre || "—")}<small>${esc(d.eventoNombre || d.lineas?.[0]?.desc || "")}</small></td>
              <td>${G().fechaCorta(d.fechaEmision)}</td><td>${d.tipo === "factura" ? '<span class="adm__crumbs">—</span>' : G().fechaCorta(d.fechaVence)}</td>
              <td class="r"><b>${plata(total(d).total, d.moneda)}</b></td>
              <td><span class="chip ${cls}">${esc(est || d.estado)}</span></td></tr>`;
          }).join("")}</tbody></table></div>` : '<div class="adm__empty">No hay documentos aquí todavía.</div>'}
      </div>`;
    $("#irConfig")?.addEventListener("click", () => ctx.ir({ tipo: "facturas", config: true }));
    $("#cfg").addEventListener("click", () => ctx.ir({ tipo: "facturas", config: true }));
    $("#nuevaF").addEventListener("click", () => ctx.ir({ tipo: "facturas", nuevo: true, nuevoTipo: "factura" }));
    $("#nuevaC").addEventListener("click", () => ctx.ir({ tipo: "facturas", nuevo: true, nuevoTipo: "cotizacion" }));
    $("#content").querySelectorAll("[data-fil]").forEach((b) => b.addEventListener("click", () => { filtro = b.dataset.fil; lista(ctx); }));
    $("#content").querySelectorAll("[data-doc]").forEach((r) => r.addEventListener("click", () => ctx.ir({ tipo: "facturas", id: r.dataset.doc })));
  }

  async function nuevoDoc(ctx, tipo, prefill = {}) {
    const hoy = G().hoyISO();
    const d = {
      id: H.uid(), tipo, numero: numero(tipo, fd.siguiente[tipo]), fechaEmision: hoy, fechaVence: sumarDias(hoy, tipo === "factura" ? 8 : 15),
      cliente: { nombre: "", cedula: "", telefono: "", correo: "", direccion: "" }, eventoId: "", eventoNombre: "", categoria: "concierto",
      lineas: [{ desc: SERVICIOS[0], cant: 1, precio: 0 }], descuento: 0, iva: 0, moneda: "CRC", tipoCambio: "", notas: "",
      estado: "borrador", metodoPago: "SINPE Móvil", pagadaEl: "", haciendaClave: "", creado: new Date().toISOString(), ...prefill,
    };
    fd.siguiente[tipo] += 1;
    fd.docs.push(d);
    await guardar(ctx);
    ctx.ir({ tipo: "facturas", id: d.id });
  }

  function editor(ctx, d) {
    const { $ } = ctx;
    const esF = d.tipo === "factura";
    const estados = esF ? ESTADOS : ESTADOS_COT;
    const bloqueada = esF && (d.estado === "pagada" || d.estado === "anulada");
    const eventos = (ctx.data.eventos || []).slice().sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
    $("#crumbs").innerHTML = `<p class="adm__crumbs"><button id="volverF">Facturas</button> / ${TIPOS[d.tipo]}</p><h2>${esc(d.numero)}${d.cliente?.nombre ? " · " + esc(d.cliente.nombre) : ""}</h2>`;
    $("#volverF").addEventListener("click", () => ctx.ir({ tipo: "facturas" }));
    const fila = (l, i) => `
      <tr data-i="${i}">
        <td><input type="text" class="lDesc" value="${esc(l.desc)}" list="servicios" placeholder="Descripción del servicio" ${bloqueada ? "disabled" : ""}/></td>
        <td><input type="text" inputmode="decimal" class="lCant r" value="${esc(l.cant)}" ${bloqueada ? "disabled" : ""}/></td>
        <td><input type="text" inputmode="decimal" class="lPrecio r" value="${esc(l.precio)}" ${bloqueada ? "disabled" : ""}/></td>
        <td class="r lImp">${plata((+l.cant || 0) * (+l.precio || 0), d.moneda)}</td>
        <td>${bloqueada ? "" : `<button class="abtn abtn--sm abtn--danger lDel" title="Quitar línea">✕</button>`}</td>
      </tr>`;
    $("#content").innerHTML = `
      ${bloqueada ? `<div class="adm__card adm__card--priv">Esta factura está <b>${esc(ESTADOS[d.estado].toLowerCase())}</b>, así que ya no se puede editar el detalle. ${d.estado === "pagada" ? "Si hubo un error, anulala y hacé una nueva." : ""}</div>` : ""}
      <div class="adm__card">
        <h3>Acciones
          <span class="chip ${d.estado === "pagada" || d.estado === "aceptada" ? "chip--ok" : ""}">${esc(estados[d.estado] || d.estado)}</span>
        </h3>
        <div class="adm__row">
          <button class="abtn abtn--pink" id="pdf">🖨 Ver / guardar PDF</button>
          <button class="abtn" id="wa">💬 Enviar por WhatsApp</button>
          <button class="abtn" id="mail">✉ Enviar por correo</button>
          ${esF && d.estado === "borrador" ? '<button class="abtn" id="emitir">✓ Emitir factura</button>' : ""}
          ${esF && d.estado === "enviada" ? '<button class="abtn" id="pagar">₡ Marcar como pagada</button>' : ""}
          ${!esF && d.estado !== "aceptada" ? '<button class="abtn" id="convertir">→ Convertir en factura</button>' : ""}
          <button class="abtn" id="duplicar">⧉ Duplicar</button>
          ${esF && d.estado !== "anulada" && d.estado !== "borrador" ? '<button class="abtn abtn--danger" id="anular">Anular</button>' : ""}
          ${d.estado === "borrador" ? '<button class="abtn abtn--danger" id="borrarDoc">Eliminar borrador</button>' : ""}
        </div>
        ${esF ? `<p class="help" style="margin:.8rem 0 0">Al <b>emitir</b> se registra en Contabilidad como pendiente; al <b>marcar pagada</b> pasa a pagado.</p>` : ""}
      </div>

      <div class="adm__card">
        <h3>Cliente</h3>
        <div class="adm__fields">
          <label>Nombre o empresa *<input type="text" id="cNombre" value="${esc(d.cliente?.nombre)}" list="clientesList" ${bloqueada ? "disabled" : ""}/>
            <datalist id="clientesList">${fd.clientes.map((c) => `<option value="${esc(c.nombre)}">`).join("")}</datalist></label>
          <label>Cédula física o jurídica<input type="text" id="cCedula" value="${esc(d.cliente?.cedula)}" ${bloqueada ? "disabled" : ""}/></label>
          <label>Teléfono / WhatsApp<input type="text" id="cTel" value="${esc(d.cliente?.telefono)}" placeholder="Ej: 8888 8888" ${bloqueada ? "disabled" : ""}/></label>
          <label>Correo<input type="text" id="cCorreo" value="${esc(d.cliente?.correo)}" ${bloqueada ? "disabled" : ""}/></label>
          <label style="grid-column:1/-1">Dirección<input type="text" id="cDir" value="${esc(d.cliente?.direccion)}" ${bloqueada ? "disabled" : ""}/></label>
        </div>
      </div>

      <div class="adm__card">
        <h3>Detalle</h3>
        <div class="adm__fields">
          <label>Fecha de emisión<input type="date" id="fEmision" value="${esc(d.fechaEmision)}" ${bloqueada ? "disabled" : ""}/></label>
          ${esF ? "" : `<label>Válida hasta<input type="date" id="fVence" value="${esc(d.fechaVence)}" ${bloqueada ? "disabled" : ""}/></label>`}
          <label>Evento (opcional)<select id="fEvento" ${bloqueada ? "disabled" : ""}><option value="">— Ninguno —</option>${eventos.map((e) => `<option value="${esc(e.id)}" ${d.eventoId === e.id ? "selected" : ""}>${esc(e.nombre)} · ${G().fechaCorta(e.fecha)}</option>`).join("")}</select></label>
          <label>Tipo de trabajo<select id="fCat" ${bloqueada ? "disabled" : ""}>${Object.entries(G().TIPOS_EV).map(([k, v]) => `<option value="${k}" ${d.categoria === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
          <label>Moneda<select id="fMoneda" ${bloqueada ? "disabled" : ""}><option value="CRC" ${d.moneda === "CRC" ? "selected" : ""}>Colones (₡)</option><option value="USD" ${d.moneda === "USD" ? "selected" : ""}>Dólares ($)</option></select></label>
          <label id="tcWrap" ${d.moneda === "USD" ? "" : "hidden"}>Tipo de cambio (₡ por $)<input type="text" inputmode="decimal" id="fTC" value="${esc(d.tipoCambio)}" placeholder="Ej: 505" ${bloqueada ? "disabled" : ""}/></label>
        </div>
        <datalist id="servicios">${SERVICIOS.map((s) => `<option value="${esc(s)}">`).join("")}</datalist>
        <div class="tabla" style="margin-top:1rem"><table class="lineas">
          <thead><tr><th>Descripción</th><th class="r" style="width:80px">Cant.</th><th class="r" style="width:140px">Precio unit.</th><th class="r" style="width:130px">Importe</th><th style="width:44px"></th></tr></thead>
          <tbody id="lineas">${(d.lineas || []).map(fila).join("")}</tbody>
        </table></div>
        ${bloqueada ? "" : '<button class="abtn abtn--sm" id="addLinea" style="margin-top:.6rem">＋ Agregar línea</button>'}
        <div class="ftot">
          <div class="adm__fields ftot__opts">
            <label>Descuento (%)<input type="text" inputmode="decimal" id="fDesc" value="${esc(d.descuento)}" ${bloqueada ? "disabled" : ""}/></label>
            <label>IVA<select id="fIva" ${bloqueada ? "disabled" : ""}>${[0, 1, 2, 4, 13].map((v) => `<option value="${v}" ${+d.iva === v ? "selected" : ""}>${v === 0 ? "Sin IVA" : v + " %"}</option>`).join("")}</select></label>
          </div>
          <div class="ftot__nums" id="totales"></div>
        </div>
        <label style="margin-top:1rem">Notas para el cliente (opcional)<textarea id="fNotas" rows="2" placeholder="Ej: Incluye 60 fotos editadas en alta resolución, entrega en 72 h." ${bloqueada ? "disabled" : ""}>${esc(d.notas)}</textarea></label>
        ${esF ? `<div class="adm__fields" style="margin-top:.8rem">
          <label>Método de pago<select id="fMetodo">${G().METODOS.map((x) => `<option ${d.metodoPago === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
          <label>N.º de comprobante de Hacienda (si lo emitiste)<input type="text" id="fHacienda" value="${esc(d.haciendaClave)}" placeholder="Consecutivo o clave de 50 dígitos" /></label>
        </div>` : ""}
        <div class="adm__row" style="margin-top:1rem"><button class="abtn abtn--pink" id="guardarDoc">Guardar</button></div>
      </div>`;

    const tbody = $("#lineas");
    // Montos: en colones el punto es separador de miles (85.000); en dólares es decimal (12.50)
    const decimal = (v) => { const x = parseFloat(String(v ?? "").replace(/[^\d.,-]/g, "").replace(/,/g, ".")); return isFinite(x) ? x : 0; };
    const monto = (v) => ($("#fMoneda").value === "USD" ? (() => { const x = parseFloat(String(v ?? "").replace(/[^\d.-]/g, "")); return isFinite(x) ? x : 0; })() : G().num(v));
    const n = decimal;
    const leer = () => {
      if (bloqueada) {
        if (esF) { d.metodoPago = $("#fMetodo").value; d.haciendaClave = $("#fHacienda").value.trim(); }
        return;
      }
      d.cliente = { nombre: $("#cNombre").value.trim(), cedula: $("#cCedula").value.trim(), telefono: $("#cTel").value.trim(), correo: $("#cCorreo").value.trim(), direccion: $("#cDir").value.trim() };
      d.fechaEmision = $("#fEmision").value; if ($("#fVence")) d.fechaVence = $("#fVence").value;
      d.eventoId = $("#fEvento").value;
      d.eventoNombre = d.eventoId ? (eventos.find((e) => e.id === d.eventoId) || {}).nombre || "" : "";
      d.categoria = $("#fCat").value; d.moneda = $("#fMoneda").value; d.tipoCambio = n($("#fTC").value) || "";
      d.lineas = [...tbody.querySelectorAll("tr")].map((tr) => ({ desc: tr.querySelector(".lDesc").value.trim(), cant: n(tr.querySelector(".lCant").value), precio: monto(tr.querySelector(".lPrecio").value) }));
      d.descuento = n($("#fDesc").value); d.iva = +$("#fIva").value; d.notas = $("#fNotas").value.trim();
      if (esF) { d.metodoPago = $("#fMetodo").value; d.haciendaClave = $("#fHacienda").value.trim(); }
    };
    const pintarTotales = () => {
      if (!bloqueada) leer();
      const t = total(d), m = d.moneda;
      tbody.querySelectorAll("tr").forEach((tr, i) => { const l = d.lineas[i]; if (l) tr.querySelector(".lImp").textContent = plata((+l.cant || 0) * (+l.precio || 0), m); });
      $("#totales").innerHTML = `<div><span>Subtotal</span><span>${plata(t.sub, m)}</span></div>
        ${t.desc ? `<div><span>Descuento</span><span>− ${plata(t.desc, m)}</span></div>` : ""}
        ${t.iva ? `<div><span>IVA ${d.iva}%</span><span>${plata(t.iva, m)}</span></div>` : ""}
        <div class="g"><span>Total</span><span>${plata(t.total, m)}</span></div>
        ${m === "USD" && +d.tipoCambio ? `<div><span>Equivale a</span><span>${G().dinero(t.total * d.tipoCambio)}</span></div>` : ""}`;
    };
    pintarTotales();
    $("#content").addEventListener("input", (e) => { if (e.target.closest("#lineas") || ["fDesc", "fTC"].includes(e.target.id)) pintarTotales(); });
    $("#fIva").addEventListener("change", pintarTotales);
    $("#fMoneda").addEventListener("change", () => { $("#tcWrap").hidden = $("#fMoneda").value !== "USD"; pintarTotales(); });
    $("#cNombre")?.addEventListener("change", () => {
      const c = fd.clientes.find((x) => x.nombre.toLowerCase() === $("#cNombre").value.trim().toLowerCase());
      if (!c) return;
      [["cCedula", "cedula"], ["cTel", "telefono"], ["cCorreo", "correo"], ["cDir", "direccion"]].forEach(([id, k]) => { if (!$("#" + id).value && c[k]) $("#" + id).value = c[k]; });
    });
    $("#addLinea")?.addEventListener("click", () => { leer(); d.lineas.push({ desc: "", cant: 1, precio: 0 }); tbody.insertAdjacentHTML("beforeend", fila(d.lineas.at(-1), d.lineas.length - 1)); tbody.querySelector("tr:last-child .lDesc").focus(); });
    tbody.addEventListener("click", (e) => {
      const b = e.target.closest(".lDel");
      if (!b) return;
      if (tbody.querySelectorAll("tr").length === 1) return ctx.avisar("Tiene que quedar al menos una línea");
      b.closest("tr").remove();
      pintarTotales();
    });

    const persistir = async (msg) => { leer(); recordarCliente(d.cliente); await guardar(ctx, msg); };
    $("#guardarDoc").addEventListener("click", async () => { await persistir("Guardado"); await sincronizarConta(d); ctx.ir({ tipo: "facturas", id: d.id }); });
    $("#pdf").addEventListener("click", async () => { await persistir(); imprimir(d); });
    $("#wa").addEventListener("click", async () => { await persistir(); enviar(ctx, d, "wa"); });
    $("#mail").addEventListener("click", async () => { await persistir(); enviar(ctx, d, "correo"); });
    $("#emitir")?.addEventListener("click", async () => {
      leer();
      if (!d.cliente.nombre) return ctx.avisar("Falta el nombre del cliente");
      if (!(total(d).total > 0)) return ctx.avisar("El total tiene que ser mayor a cero");
      d.estado = "enviada";
      await persistir("Factura emitida · registrada como pendiente en Contabilidad");
      await sincronizarConta(d);
      ctx.ir({ tipo: "facturas", id: d.id });
    });
    $("#pagar")?.addEventListener("click", async () => {
      leer();
      d.estado = "pagada"; d.pagadaEl = G().hoyISO();
      await persistir("¡Pagada! Actualizada en Contabilidad");
      await sincronizarConta(d);
      ctx.ir({ tipo: "facturas", id: d.id });
    });
    $("#anular")?.addEventListener("click", async () => {
      if (!confirm(`¿Anular la factura ${d.numero}? Se quita de Contabilidad y el número no se reutiliza.`)) return;
      d.estado = "anulada";
      await guardar(ctx, "Factura anulada");
      await sincronizarConta(d);
      ctx.ir({ tipo: "facturas", id: d.id });
    });
    $("#borrarDoc")?.addEventListener("click", async () => {
      if (!confirm(`¿Eliminar el borrador ${d.numero}?`)) return;
      fd.docs = fd.docs.filter((x) => x !== d);
      await guardar(ctx, "Borrador eliminado");
      await sincronizarConta({ ...d, estado: "borrador" });
      ctx.ir({ tipo: "facturas" });
    });
    $("#duplicar").addEventListener("click", async () => {
      leer();
      const { id, numero: _n, estado, pagadaEl, haciendaClave, creado, ...resto } = JSON.parse(JSON.stringify(d));
      await nuevoDoc(ctx, d.tipo, { ...resto, fechaEmision: G().hoyISO(), fechaVence: sumarDias(G().hoyISO(), d.tipo === "factura" ? 8 : 15) });
      ctx.avisar("Copia creada como borrador");
    });
    $("#convertir")?.addEventListener("click", async () => {
      leer();
      d.estado = "aceptada";
      await guardar(ctx);
      const { id, numero: _n, tipo, estado, creado, ...resto } = JSON.parse(JSON.stringify(d));
      await nuevoDoc(ctx, "factura", { ...resto, fechaEmision: G().hoyISO(), fechaVence: sumarDias(G().hoyISO(), 8), notas: (d.notas ? d.notas + "\n" : "") + `Según cotización ${d.numero}.` });
      ctx.avisar("Factura creada a partir de la cotización");
    });
  }

  function config(ctx) {
    const { $ } = ctx;
    const e = fd.emisor;
    $("#crumbs").innerHTML = `<p class="adm__crumbs"><button id="volverF">Facturas</button> / Configuración</p><h2>Mis datos para facturar</h2>`;
    $("#volverF").addEventListener("click", () => ctx.ir({ tipo: "facturas" }));
    const campo = (id, label, val, ph = "", full = false) => `<label ${full ? 'style="grid-column:1/-1"' : ""}>${label}<input type="text" id="${id}" value="${esc(val)}" placeholder="${esc(ph)}" /></label>`;
    $("#content").innerHTML = `
      <div class="adm__card">
        <h3>Quién emite</h3>
        <p class="help">Estos datos salen arriba en cada factura y cotización.</p>
        <div class="adm__fields">
          ${campo("eComercial", "Nombre comercial", e.nombreComercial, "HDZVisuals")}
          ${campo("eNombre", "Nombre completo / razón social", e.nombre, "Ej: Joshua …")}
          ${campo("eCedula", "Cédula", e.cedula, "Ej: 1-2345-6789")}
          ${campo("eTel", "Teléfono", e.telefono)}
          ${campo("eCorreo", "Correo", e.correo)}
          ${campo("eDir", "Dirección", e.direccion, "Ej: San José, Costa Rica")}
        </div>
      </div>
      <div class="adm__card">
        <h3>Cómo te pagan</h3>
        <div class="adm__fields">
          ${campo("eSinpe", "SINPE Móvil", e.sinpe)}
          ${campo("eIban", "Cuenta IBAN", e.iban, "CR00 0000 0000 0000 0000 00")}
          ${campo("eBanco", "Banco", e.banco, "Ej: BAC, BN, BCR")}
        </div>
      </div>
      <div class="adm__card">
        <h3>Textos del documento</h3>
        <div class="adm__fields">
          ${campo("eTitulo", "Título de las facturas", e.titulo, "Factura proforma")}
          ${campo("ePie", "Mensaje al pie", e.notaPie, "", true)}
          ${campo("eLegal", "Nota legal (se oculta si anotás el comprobante de Hacienda)", e.notaLegal, "", true)}
        </div>
        <p class="help" style="margin:.8rem 0 0">Próximos números: factura <b>${numero("factura", fd.siguiente.factura)}</b> · cotización <b>${numero("cotizacion", fd.siguiente.cotizacion)}</b></p>
        <div class="adm__row" style="margin-top:1rem"><button class="abtn abtn--pink" id="guardarCfg">Guardar datos</button></div>
      </div>
      <div class="adm__card">
        <h3>Respaldo</h3>
        <div class="adm__row">
          <button class="abtn" id="respF">⬇ Descargar respaldo de facturas</button>
          <label class="abtn" style="display:inline-flex;cursor:pointer">⬆ Restaurar<input type="file" id="restF" accept="application/json,.json" hidden /></label>
        </div>
      </div>`;
    $("#guardarCfg").addEventListener("click", async () => {
      const v = (id) => $("#" + id).value.trim();
      Object.assign(fd.emisor, { nombreComercial: v("eComercial") || "HDZVisuals", nombre: v("eNombre"), cedula: v("eCedula"), telefono: v("eTel"), correo: v("eCorreo"),
        direccion: v("eDir"), sinpe: v("eSinpe"), iban: v("eIban"), banco: v("eBanco"), titulo: v("eTitulo") || "Factura proforma", notaPie: v("ePie"), notaLegal: v("eLegal") });
      await guardar(ctx, "Datos guardados");
      ctx.ir({ tipo: "facturas" });
    });
    $("#respF").addEventListener("click", () => {
      const { error, ...limpio } = fd;
      G().descargar(new Blob([JSON.stringify({ tipo: "hdzvisuals-facturas", fecha: new Date().toISOString(), ...limpio }, null, 2)], { type: "application/json" }), `hdzvisuals-facturas-respaldo-${G().hoyISO()}.json`);
    });
    $("#restF").addEventListener("change", async (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (j.tipo !== "hdzvisuals-facturas" || !Array.isArray(j.docs)) throw new Error("El archivo no es un respaldo de facturas");
        if (!confirm(`¿Reemplazar tus facturas actuales (${fd.docs.length}) por el respaldo (${j.docs.length})?`)) return;
        const { tipo, fecha, ...datos } = j;
        fd = { ...BASE(), ...datos };
        await guardar(ctx, "Respaldo restaurado");
        ctx.ir({ tipo: "facturas" });
      } catch (err) { alert("No se pudo restaurar: " + err.message); }
    });
  }

  H.adminPaginas = H.adminPaginas || {};
  H.adminPaginas.facturas = pagina;
  // Para pruebas / vista previa
  H._facturas = { htmlDocumento: (d) => htmlDocumento(d), cargar, generarPDF: (d) => generarPDF(d), mensajeCorreo: (d) => mensajeCorreo(d), mensajeWa: (d, l) => mensajeWa(d, l) };
})();
