/*
 * HDZVisuals — almacenamiento del portafolio
 * ---------------------------------------------------------------
 * - Los datos (categorías, artistas, fotos) se guardan en el navegador
 *   con IndexedDB: no se usa ningún servicio externo.
 * - Lo publicado vive en assets/portafolio.js (+ assets/media/ y assets/portafolio/).
 * - Si en este navegador hay cambios guardados, esos tienen prioridad.
 */
window.HDZ = window.HDZ || {};
(() => {
  const H = window.HDZ;

  /* ---------- IndexedDB ---------- */
  const DB = "hdzvisuals", VER = 1;
  let dbp;
  const db = () =>
    dbp ||
    (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("estado");
        r.result.createObjectStore("media");
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  async function op(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && "result" in req ? req.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  const idb = {
    get: (s, k) => op(s, "readonly", (o) => o.get(k)),
    put: (s, k, v) => op(s, "readwrite", (o) => o.put(v, k)),
    del: (s, k) => op(s, "readwrite", (o) => o.delete(k)),
    clear: (s) => op(s, "readwrite", (o) => o.clear()),
  };

  /* ---------- Utilidades ---------- */
  H.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  H.slug = (s) =>
    (s || "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || H.uid();
  const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
    "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
  H.extDe = (blob, nombre = "") => EXT[blob.type] || (nombre.split(".").pop() || "bin").toLowerCase();

  H.DEFAULT = () => ({
    version: 1,
    intro: null,
    intros: [],
    blog: [],
    eventos: [],
    categorias: [
      { id: "conciertos", nombre: "Conciertos", tipo: "artistas", descripcion: "Artistas nacionales e internacionales desde el foso.", portada: null, artistas: [] },
      { id: "deportes", nombre: "Deportes", tipo: "general", descripcion: "Velocidad, esfuerzo y emoción en cada jugada.", portada: null, fotos: [] },
      { id: "retratos", nombre: "Retratos", tipo: "general", descripcion: "Sesiones personales, de artistas y de marca.", portada: null, fotos: [] },
      { id: "actividades", nombre: "Actividades", tipo: "general", descripcion: "Eventos, lanzamientos, ferias y celebraciones.", portada: null, fotos: [] },
    ],
  });

  /* ---------- Supabase ---------- */
  const CFG = window.HDZ_CONFIG || {};
  const BUCKET = CFG.BUCKET || "portafolio";
  const hayRemoto = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  // Contabilidad y facturas en línea si hay Supabase configurado
  H.remotoPrivado = hayRemoto;
  // Portafolio en Supabase solo si NO está en modo «solo privado»
  H.modo = hayRemoto && !CFG.SUPABASE_SOLO_PRIVADO ? "supabase" : "local";
  // Blog, agenda y secciones: públicos para todos los visitantes (tabla «sitio» en Supabase),
  // mientras el portafolio y la galería siguen saliendo de lo publicado en el sitio.
  H.publicoRemoto = hayRemoto && !!CFG.SUPABASE_SOLO_PRIVADO;
  const CLAVES_PUBLICAS = ["blog", "eventos", "secciones", "sobre"];
  // Categorías con ramas: «artistas» (conciertos) y «deportes» (división → torneo → partido)
  H.conRamas = (c) => !!c && (c.tipo === "artistas" || c.tipo === "deportes");
  H.DIVISIONES = ["Primera División Masculina", "Primera División Femenina"];
  // Lectura liviana (sin cargar la librería de Supabase) para cualquier visitante
  async function leerPublico() {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 3500);
    try {
      const r = await fetch(`${CFG.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/sitio?id=eq.1&select=data`, { headers: { apikey: CFG.SUPABASE_ANON_KEY }, signal: ctl.signal });
      if (!r.ok) return null;
      const filas = await r.json();
      return (filas && filas[0] && filas[0].data) || null;
    } catch (e) { return null; } finally { clearTimeout(t); }
  }
  let sbp;
  H.sb = () =>
    sbp ||
    (sbp = new Promise((res, rej) => {
      const crear = () => res(window.supabase.createClient(CFG.SUPABASE_URL.replace(/\/$/, ""), CFG.SUPABASE_ANON_KEY));
      if (window.supabase) return crear();
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
      sc.onload = crear;
      sc.onerror = () => rej(new Error("No se pudo cargar la librería de Supabase"));
      document.head.appendChild(sc);
    }));
  H.auth = {
    async usuario() {
      const sb = await H.sb();
      const { data } = await sb.auth.getSession();
      return data.session ? data.session.user : null;
    },
    async entrar(email, password) {
      const sb = await H.sb();
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos" : error.message);
      const { data: ok, error: e2 } = await sb.rpc("es_admin");
      if (e2) throw new Error("No se pudo verificar el permiso: " + e2.message);
      if (!ok) { await sb.auth.signOut(); throw new Error("Este correo no está autorizado como administrador"); }
    },
    async salir() { const sb = await H.sb(); await sb.auth.signOut(); },
  };

  /* ---------- Cargar / guardar ---------- */
  H.origen = "nuevo";
  H.cargar = async () => {
    if (H.modo === "supabase") {
      try {
        const sb = await H.sb();
        const { data, error } = await sb.from("sitio").select("data").eq("id", 1).maybeSingle();
        if (error) throw error;
        if (data && data.data) { H.origen = "supabase"; return data.data; }
        H.origen = "supabase";
        return window.PORTAFOLIO ? JSON.parse(JSON.stringify(window.PORTAFOLIO)) : H.DEFAULT();
      } catch (e) {
        console.error("Supabase no respondió, uso lo publicado", e);
        H.errorRemoto = e.message || String(e);
      }
    }
    let local = null;
    try { local = await idb.get("estado", "portafolio"); } catch (e) { console.warn("IndexedDB no disponible", e); }
    let base;
    if (local) { H.origen = "local"; base = JSON.parse(JSON.stringify(local)); }
    else if (window.PORTAFOLIO) { H.origen = "publicado"; base = JSON.parse(JSON.stringify(window.PORTAFOLIO)); }
    else { H.origen = "nuevo"; base = H.DEFAULT(); }
    if (H.publicoRemoto) {
      const pub = await leerPublico();
      H.publicoEnLinea = !!pub;
      // ¿Hay publicaciones guardadas solo en este navegador que todavía no están en línea?
      const enLinea = new Set(((pub && pub.blog) || []).map((b) => b.id));
      H.blogSoloLocal = ((local && local.blog) || []).filter((b) => !enLinea.has(b.id)).length;
      if (pub) {
        for (const k of CLAVES_PUBLICAS) if (pub[k] !== undefined) base[k] = pub[k];
        // Portafolio: lo publicado en línea manda (si todavía no hay, lo del sitio + Deportes en línea)
        const repo = window.PORTAFOLIO ? JSON.parse(JSON.stringify(window.PORTAFOLIO)) : H.DEFAULT();
        if (Array.isArray(pub.categorias)) base.categorias = pub.categorias;
        else {
          base.categorias = repo.categorias || [];
          for (const pc of pub.deportes || []) {
            if (!pc || !pc.id) continue;
            const i = base.categorias.findIndex((c) => c.id === pc.id);
            if (i >= 0) base.categorias[i] = pc; else base.categorias.push(pc);
          }
        }
        base.intros = Array.isArray(pub.intros) ? pub.intros : repo.intros || [];
        if (Array.isArray(pub.intros)) base.intro = null;
        // conservar en este navegador lo que todavía no se publicó
        if (H.blogSoloLocal) base.blog = [...(pub.blog || []), ...local.blog.filter((b) => !enLinea.has(b.id))];
      } else if (local) {
        // sin conexión con lo publicado: el portafolio del sitio + lo de este navegador
        const repo = window.PORTAFOLIO ? JSON.parse(JSON.stringify(window.PORTAFOLIO)) : H.DEFAULT();
        base.categorias = repo.categorias || []; base.intros = repo.intros || [];
      }
      // fotos y videos subidos solo en este navegador: se suman para poder publicarlos
      H.portSoloLocal = local ? mezclarPendientes(base, local) : 0;
    }
    return base;
  };
  // Una referencia está «pendiente» si vive solo en este navegador (sin dirección pública)
  const pendiente = (r) => r && !r.src;
  // Suma a «base» las categorías, artistas/partidos, fotos e intros que solo existen en «local». Devuelve cuántos archivos.
  function mezclarPendientes(base, local) {
    let n = 0;
    const ids = (l) => new Set((l || []).map((r) => r && r.id));
    base.categorias = base.categorias || [];
    for (const lc of local.categorias || []) {
      let c = base.categorias.find((x) => x.id === lc.id);
      const tienePend = [lc.portada, ...(lc.fotos || []), ...(lc.artistas || []).flatMap((a) => [a.portada, ...(a.fotos || [])])].some(pendiente);
      if (!c) { if (!tienePend) continue; c = { ...lc, fotos: lc.fotos ? [] : undefined, artistas: lc.artistas ? [] : undefined }; base.categorias.push(c); }
      if (pendiente(lc.portada)) { c.portada = lc.portada; if (!(lc.fotos || []).some((f) => f.id === lc.portada.id)) n++; }
      if (lc.fotos) {
        c.fotos = c.fotos || [];
        const ya = ids(c.fotos);
        for (const f of lc.fotos) if (pendiente(f) && !ya.has(f.id)) { c.fotos.push(f); n++; }
      }
      for (const la of lc.artistas || []) {
        const pend = [la.portada, ...(la.fotos || [])].filter(pendiente);
        if (!pend.length) continue;
        c.artistas = c.artistas || [];
        let a = c.artistas.find((x) => x.id === la.id);
        if (!a) { a = { ...la, portada: null, fotos: [] }; c.artistas.push(a); }
        if (pendiente(la.portada)) { a.portada = la.portada; if (!(la.fotos || []).some((f) => f.id === la.portada.id)) n++; }
        const ya = ids(a.fotos);
        for (const f of la.fotos || []) if (pendiente(f) && !ya.has(f.id)) { a.fotos.push(f); n++; }
      }
    }
    const yaI = ids(base.intros);
    for (const v of [local.intro, ...(local.intros || [])]) if (pendiente(v) && !yaI.has(v.id)) { base.intros = [...(base.intros || []), v]; n++; }
    return n;
  }
  H.leerPublico = leerPublico;
  // Publica blog, agenda y secciones para todos (requiere sesión de administrador).
  // Sube antes a Supabase las fotos del blog que estuvieran guardadas solo en este navegador.
  H.publicar = async (data) => {
    if (!H.publicoRemoto) return "local";
    let u = null;
    try { u = await H.auth.usuario(); } catch (e) { u = null; }
    if (!u) return "sinSesion";
    let subidas = 0;
    // foto de «Sobre mí» guardada solo en este navegador
    if (data.sobre && data.sobre.foto && !data.sobre.foto.src) {
      const f = data.sobre.foto, blob = await idb.get("media", f.id);
      if (blob) { const r = await subirRemoto(blob, f.nombre || `${f.id}.${f.ext || H.extDe(blob)}`, f.tipo, f.id); Object.assign(f, { src: r.src, ruta: r.ruta, ext: r.ext }); subidas++; }
    }
    // fotos y videos del portafolio (y portadas copiadas) guardados solo en este navegador
    const hechas = new Map();
    for (const ref of H.todasLasRefs(data)) {
      if (!ref || ref.src) continue;
      if (hechas.has(ref.id)) { Object.assign(ref, hechas.get(ref.id)); continue; }
      const blob = await idb.get("media", ref.id);
      if (!blob) continue;
      if (H.alSubir) H.alSubir(subidas + 1);
      const r = await subirRemoto(blob, ref.nombre || `${ref.id}.${ref.ext || H.extDe(blob)}`, ref.tipo, ref.id);
      const dir = { src: r.src, ruta: r.ruta, ext: r.ext, mini: r.mini, rutaMini: r.rutaMini };
      hechas.set(ref.id, dir);
      Object.assign(ref, dir);
      subidas++;
    }
    for (const b of data.blog || []) {
      for (const ref of [b.portada, ...(b.fotos || [])].filter(Boolean)) {
        if (ref.src) continue;
        const blob = await idb.get("media", ref.id);
        if (!blob) continue;
        const r = await subirRemoto(blob, ref.nombre || `${ref.id}.${ref.ext || H.extDe(blob)}`, ref.tipo, ref.id);
        Object.assign(ref, { src: r.src, ruta: r.ruta, ext: r.ext });
        subidas++;
      }
      // la portada puede ser copia de una foto de la galería: sincronizar su dirección
      if (b.portada && !b.portada.src) { const f = (b.fotos || []).find((x) => x.id === b.portada.id && x.src); if (f) Object.assign(b.portada, { src: f.src, ruta: f.ruta }); }
    }
    if (subidas) await idb.put("estado", "portafolio", data);
    const sb = await H.sb();
    const pub = { v: 2 };
    for (const k of CLAVES_PUBLICAS) if (data[k] !== undefined) pub[k] = data[k];
    // todo el portafolio (categorías, artistas, partidos e intros) en línea
    pub.categorias = data.categorias || [];
    pub.intros = (data.intros && data.intros.length) ? data.intros : (data.intro ? [data.intro] : []);
    const { error } = await sb.from("sitio").upsert({ id: 1, data: pub, updated_at: new Date().toISOString() });
    if (error) throw new Error(/row-level security/i.test(error.message) ? "Tu cuenta no tiene permiso para publicar. Volvé a iniciar sesión." : error.message);
    H.publicoEnLinea = true;
    H.blogSoloLocal = 0;
    H.portSoloLocal = 0;
    return "ok";
  };
  H.guardar = async (data) => {
    if (H.modo === "supabase") {
      const sb = await H.sb();
      const { error } = await sb.from("sitio").upsert({ id: 1, data, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message.includes("row-level security") ? "Tu sesión no tiene permiso para guardar. Volvé a iniciar sesión." : error.message);
      H.origen = "supabase";
      return;
    }
    await idb.put("estado", "portafolio", data);
    H.origen = "local";
  };
  H.descartarLocal = async () => {
    await idb.del("estado", "portafolio"); // la contabilidad se conserva
    await idb.clear("media");
  };

  /* ---------- Archivos (fotos / videos) ---------- */
  const urls = new Map();
  H.url = (ref) => (!ref ? "" : ref.src || urls.get(ref.id) || "");
  H.todasLasRefs = (data) => {
    const refs = [];
    const add = (r) => r && refs.push(r);
    add(data.intro);
    (data.intros || []).forEach(add);
    for (const b of data.blog || []) { add(b.portada); (b.fotos || []).forEach(add); }
    if (data.sobre) add(data.sobre.foto);
    for (const c of data.categorias) {
      add(c.portada);
      (c.fotos || []).forEach(add);
      for (const a of c.artistas || []) { add(a.portada); (a.fotos || []).forEach(add); }
    }
    return refs;
  };
  H.resolver = async (data) => {
    for (const r of H.todasLasRefs(data)) {
      if (r.src || urls.has(r.id)) continue;
      try {
        const blob = await idb.get("media", r.id);
        if (blob) urls.set(r.id, URL.createObjectURL(blob));
      } catch (e) { /* ignore */ }
    }
  };
  // Optimiza imágenes grandes antes de guardarlas
  async function optimizar(file, max = 2200) {
    if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { return file; }
    const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (escala === 1 && file.size < 2.5e6) { bmp.close && bmp.close(); return file; }
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    const tipo = file.type === "image/png" ? "image/webp" : "image/jpeg";
    const out = await new Promise((r) => c.toBlob(r, tipo, 0.88));
    return out && out.size < file.size ? out : file;
  }
  // Versión chica (webp) para las rejillas: carga rápido en el celular
  async function reducir(blob, max = 900) {
    if (!String(blob.type).startsWith("image/") || blob.type === "image/gif") return null;
    let bmp;
    try { bmp = await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch { return null; }
    const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * escala); c.height = Math.round(bmp.height * escala);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    return new Promise((r) => c.toBlob(r, "image/webp", 0.8));
  }
  // Sube un archivo a Supabase Storage (visible para todos) y devuelve su dirección pública
  async function subirRemoto(blob, nombre, tipo, id = H.uid()) {
    if (blob.size > 50 * 1024 * 1024) throw new Error("pesa más de 50 MB (límite de Supabase gratis). Comprimilo antes de subirlo.");
    const sb = await H.sb();
    const ext = H.extDe(blob, nombre);
    const ruta = `media/${id}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(ruta, blob, { contentType: blob.type || undefined, cacheControl: "31536000", upsert: true });
    if (error) throw new Error(error.message);
    const { data } = sb.storage.from(BUCKET).getPublicUrl(ruta);
    const out = { id, tipo: tipo || (String(blob.type).startsWith("video/") ? "video" : "img"), ext, src: data.publicUrl, ruta, nombre };
    // miniatura (si falla, se usa la foto completa)
    try {
      const chica = await reducir(blob);
      if (chica && chica.size < blob.size) {
        const rutaMini = `media/${id}-mini.webp`;
        const r2 = await sb.storage.from(BUCKET).upload(rutaMini, chica, { contentType: "image/webp", cacheControl: "31536000", upsert: true });
        if (!r2.error) Object.assign(out, { mini: sb.storage.from(BUCKET).getPublicUrl(rutaMini).data.publicUrl, rutaMini });
      }
    } catch (e) { console.warn("miniatura", e); }
    return out;
  }
  // Guarda un archivo y devuelve su referencia {id, tipo, ext}
  // opts.remoto: subirlo a Supabase para que lo vean todos (fotos del blog)
  H.agregarArchivo = async (file, opts = {}) => {
    const blob = await optimizar(file);
    const id = H.uid();
    if (H.modo === "supabase" || (H.publicoRemoto && opts.remoto !== false)) {
      return subirRemoto(blob, file.name, file.type.startsWith("video/") ? "video" : "img", id);
    }
    await idb.put("media", id, blob);
    urls.set(id, URL.createObjectURL(blob));
    return { id, tipo: file.type.startsWith("video/") ? "video" : "img", ext: H.extDe(blob, file.name), nombre: file.name };
  };
  H.borrarArchivo = async (ref) => {
    if (ref && ref.ruta && hayRemoto) {
      try { const sb = await H.sb(); await sb.storage.from(BUCKET).remove([ref.ruta, ref.rutaMini].filter(Boolean)); } catch (e) { console.warn(e); }
      return;
    }
    if (!ref || ref.src) return;
    try { await idb.del("media", ref.id); } catch { /* ignore */ }
    const u = urls.get(ref.id);
    if (u) URL.revokeObjectURL(u);
    urls.delete(ref.id);
  };

  /* ---------- ¿Supabase ya está configurado para los datos privados? ----------
   * Si las tablas todavía no existen (falta correr supabase/setup.sql), Contabilidad
   * y Facturas siguen funcionando en este navegador, como antes. Cuando las tablas
   * aparecen, pasan solas a guardarse en línea y se ofrece subir lo guardado aquí.
   * Si Supabase no responde (caído o pausado) NO se cambia a local: se muestra el
   * error, para no dividir los datos entre el navegador y la nube. */
  H.privadoPendiente = false;
  let verif = null;
  H.verificarRemoto = () => {
    if (!hayRemoto) return Promise.resolve(false);
    if (verif) return verif;
    verif = (async () => {
      try {
        const sb = await H.sb();
        const { error } = await sb.from("contabilidad").select("id").limit(1);
        const falta = error && (error.code === "PGRST205" || error.code === "42P01" || /could not find the table|does not exist/i.test(error.message || ""));
        if (falta) { H.remotoPrivado = false; H.privadoPendiente = true; return false; }
        H.remotoPrivado = true; H.privadoPendiente = false;
        return true;
      } catch (e) {
        H.remotoPrivado = true; // sin conexión: se mostrará el error, sin guardar
        return true;
      } finally {
        setTimeout(() => (verif = null), 60000); // volver a comprobar cada minuto
      }
    })();
    return verif;
  };

  /* ---------- Contabilidad (PRIVADA: nunca se publica) ---------- */
  // Modo local: se guarda solo en este navegador (IndexedDB, clave aparte).
  // Modo Supabase: tabla «contabilidad» que solo el administrador puede leer.
  H.conta = {
    cargarLocal: async () => { try { return await idb.get("estado", "contabilidad"); } catch { return null; } },
    async cargar() {
      if (H.remotoPrivado) {
        const sb = await H.sb();
        const { data, error } = await sb.from("contabilidad").select("data").eq("id", 1).maybeSingle();
        if (error) throw new Error(error.message);
        return (data && data.data) || { movimientos: [] };
      }
      return (await idb.get("estado", "contabilidad")) || { movimientos: [] };
    },
    async guardar(c) {
      if (H.remotoPrivado) {
        const sb = await H.sb();
        const { error } = await sb.from("contabilidad").upsert({ id: 1, data: c, updated_at: new Date().toISOString() });
        if (error) throw new Error(error.message);
        return;
      }
      await idb.put("estado", "contabilidad", c);
    },
  };

  /* ---------- Facturas y cotizaciones (PRIVADO: nunca se publica) ---------- */
  H.facturasDB = {
    cargarLocal: async () => { try { return await idb.get("estado", "facturas"); } catch { return null; } },
    async cargar() {
      if (H.remotoPrivado) {
        const sb = await H.sb();
        const { data, error } = await sb.from("facturas").select("data").eq("id", 1).maybeSingle();
        if (error) throw new Error(error.message);
        return (data && data.data) || null;
      }
      return (await idb.get("estado", "facturas")) || null;
    },
    async guardar(f) {
      if (H.remotoPrivado) {
        const sb = await H.sb();
        const { error } = await sb.from("facturas").upsert({ id: 1, data: f, updated_at: new Date().toISOString() });
        if (error) throw new Error(error.message);
        return;
      }
      await idb.put("estado", "facturas", f);
    },
  };

  /* ---------- Exportar como ZIP (sin librerías) ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (u8) => {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  async function crearZip(archivos) {
    const enc = new TextEncoder();
    const partes = [], central = [];
    let offset = 0;
    for (const f of archivos) {
      const nombre = enc.encode(f.nombre);
      const datos = new Uint8Array(await f.blob.arrayBuffer());
      const crc = crc32(datos);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x5921, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, datos.length, true); lh.setUint32(22, datos.length, true);
      lh.setUint16(26, nombre.length, true); lh.setUint16(28, 0, true);
      partes.push(lh.buffer, nombre, datos);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x5921, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, datos.length, true); ch.setUint32(24, datos.length, true);
      ch.setUint16(28, nombre.length, true); ch.setUint32(42, offset, true);
      central.push(ch.buffer, nombre);
      offset += 30 + nombre.length + datos.length;
    }
    const tamCentral = central.reduce((s, p) => s + (p.byteLength ?? p.length), 0);
    const fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
    fin.setUint32(12, tamCentral, true); fin.setUint32(16, offset, true);
    return new Blob([...partes, ...central, fin.buffer], { type: "application/zip" });
  }
  // Respaldo (solo datos) para el modo Supabase
  H.respaldo = (data) => new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  // Datos guardados en este navegador (para pasarlos a Supabase)
  H.localGuardado = async () => { try { return await idb.get("estado", "portafolio"); } catch { return null; } };
  H.blobLocal = async (id) => { try { return await idb.get("media", id); } catch { return null; } };

  // Genera el zip para publicar: assets/portafolio.js + assets/media/*
  H.exportar = async (data) => {
    const copia = JSON.parse(JSON.stringify(data));
    const archivos = [];
    for (const r of H.todasLasRefs(copia)) {
      if (r.src) continue;
      const blob = await idb.get("media", r.id);
      if (!blob) continue;
      const nombre = `assets/media/${r.id}.${r.ext || H.extDe(blob)}`;
      if (!archivos.some((a) => a.nombre === nombre)) archivos.push({ nombre, blob });
      r.src = nombre;
      delete r.nombre;
    }
    const js = "/* Portafolio publicado — generado desde el panel de administración de HDZVisuals */\n" +
      "window.PORTAFOLIO = " + JSON.stringify(copia, null, 2) + ";\n";
    archivos.unshift({ nombre: "assets/portafolio.js", blob: new Blob([js], { type: "text/javascript" }) });
    return crearZip(archivos);
  };
})();
