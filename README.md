# HDZVisuals — Portafolio

Sitio web de portafolio para **HDZVisuals**: fotografía de conciertos (principal), deportes, retratos y actividades en Costa Rica.
Es una página estática (HTML + CSS + JS), sin dependencias ni servicios externos.

## Agregar fotos desde la misma página (panel «Administrar»)

1. Abrí `index.html` en **Chrome** (doble clic o desde tu hosting).
2. Acceso oculto: tocá **5 veces seguidas el logo del pie de página** (o agregá `#admin` a la dirección). PIN inicial: `hdz2026`
   (cambialo en `assets/js/admin.js`, constante `ADMIN_PIN`).
3. En el panel podés:
   - **Videos de intro**: uno o varios videos que rotan dentro del visor circular al entrar (con efecto de enfoque).
   - **Conciertos**: crear cada **artista** (nombre, lugar, fecha, portada en foto o video) y subir su galería.
   - **Deportes, Retratos, Actividades**: subir fotos y videos directamente.
   - **Secciones del sitio**: prender o apagar Frase, Momentos, Sobre mí, Servicios y Contacto/Cotizar.
   - **Nueva categoría** / **Eliminar categoría**, cambiar nombre, descripción y orden.
   - Marcar la portada de cualquier categoría o artista con ★.
4. Todo se guarda en tu navegador al instante (las fotos grandes se optimizan solas).

### Publicar para que todos lo vean

1. En el panel, tocá **Descargar para publicar**. Se baja un `.zip`.
2. Descomprimilo dentro de la carpeta del sitio (trae `assets/portafolio.js` y `assets/media/`).
3. Subí esos archivos a tu hosting (GitHub Pages, Netlify, etc.).

## Cargar muchas fotos de una vez (opcional)

Si tenés las fotos en carpetas, copialas a `assets/portafolio/` así:

```
assets/portafolio/
  Conciertos/
    Nombre del Artista/     (fotos y videos; "portada.jpg" opcional)
  Deportes/
  Retratos/
  Actividades/
  VIDEOS INTRO CONCIERTOS Y PARA PORTAFOLIO/
    intro.mp4               (el que diga "intro" va al visor del inicio)
    Nombre del Artista.mp4  (si coincide con un artista, es su portada)
```

y corré:

```bash
python3 generar-portafolio.py --reducir
```

## Gestión (dentro del panel)

- **Dashboard**: ganancias del mes y del año, por cobrar, próximo evento, gráfico de ingresos y accesos rápidos.
- **Blog**: crónicas de conciertos y partidos (título, descripción, crónica, datos del evento, portada, fotos, etiquetas). Borrador o publicado.
- **Agenda**: próximos eventos; los pasados desaparecen solos de la página. Botón «₡ Cobro» para registrarlo en contabilidad.
- **Contabilidad (privada)**: ingresos, gastos, ganancia neta y pagos pendientes por evento; exportar a Excel (CSV) y respaldo.
  Nunca se publica ni entra en el zip. Sin Supabase vive solo en ese navegador: descargá un respaldo seguido.
- **Facturas (privado)**: facturas proforma y cotizaciones con tu marca, numeración automática (F-0001, C-0001), líneas de servicio,
  descuento, IVA, colones o dólares. Ver/guardar PDF, enviar por WhatsApp, convertir cotización en factura, duplicar, anular.
  Al emitir se registra en Contabilidad como pendiente y al marcarla pagada pasa a pagado. Recuerda los clientes.
  No reemplaza la factura electrónica de Hacienda: se puede anotar su número en cada factura.
- Blog, Agenda y el botón de WhatsApp vienen **apagados**: se activan en «Secciones del sitio».

## Fotos livianas (miniaturas)

La galería, las polaroids, el collage y los paneles usan versiones WebP livianas
(`assets/mini/`); la foto original solo se carga al abrirla en grande. Después de
agregar fotos publicadas, corré:

```bash
python3 generar-miniaturas.py
```

(`generar-portafolio.py` ya lo corre solo al final.)

## Personalizar

- **Foto de perfil:** `assets/img/perfil.jpg`.
- **Instagram, WhatsApp y correo:** `index.html`, sección `#contacto`.
- **Número de WhatsApp:** `WHATSAPP` en `assets/js/config.js` (hoy 7200 7928 → `50672007928`).
- **Cifras de "Sobre mí":** atributos `data-count` en `index.html`.
- **Colores de marca:** variables al inicio de `assets/css/styles.css`.

## Ver localmente

```bash
python3 -m http.server 8000
```
y abrir http://localhost:8000

## Contabilidad y facturas en línea (Supabase)

`assets/js/config.js` tiene Supabase activado con `SUPABASE_SOLO_PRIVADO: true`:
- **Contabilidad y Facturas** se guardan en Supabase (tablas privadas, solo el administrador puede leerlas) y se ven desde cualquier dispositivo.
- El **portafolio y la galería** siguen usando lo publicado en el sitio (`assets/portafolio.js`).
- Al panel se entra con el código; la primera vez que se abre Contabilidad o Facturas en un dispositivo, pide el correo y la contraseña de Supabase.
- Si el proyecto de Supabase está pausado (plan gratis, tras una semana sin uso), entrá a supabase.com y tocá **Restore project**.
- Las tablas se crean con las secciones 4 y 5 de `supabase/setup.sql`.

## Estadísticas de visitas

`assets/js/visitas.js` registra en Supabase (tabla `visitas`, sección 7 de `supabase/setup.sql`)
cada visita, qué artistas o crónicas se abren, de dónde llegan, el tipo de dispositivo y los
clics a WhatsApp o pedidos de cotización. Sin cookies ni datos personales; no cuenta las visitas
desde los dispositivos donde se entró al panel, ni las pruebas locales (solo cuenta en https;
para probar localmente, agregá `?medir=1` a la dirección). Se ve en el panel → **Estadísticas**.

## Blog, agenda y secciones para todos

Con `SUPABASE_SOLO_PRIVADO: true`, lo que se guarda en **Blog**, **Agenda** y **Secciones del sitio**
se publica al instante en Supabase (tabla `sitio`, fotos en el bucket `portafolio`) y lo ve cualquier
visitante. Para editarlo hay que iniciar sesión con la cuenta de administrador. Si quedó algo guardado
solo en un navegador, el Blog muestra el botón «Publicar para todos». El portafolio y la galería siguen
saliendo de `assets/portafolio.js`.

## Envío automático de facturas por correo

El botón «✉ Enviar por correo» → «Enviar ahora» usa la Edge Function `supabase/functions/enviar-factura`,
que envía el correo con el PDF adjunto desde el Gmail del negocio (solo para cuentas de administrador).

1. En la cuenta de Google que va a enviar: activar la verificación en 2 pasos y crear una
   **contraseña de aplicación** en https://myaccount.google.com/apppasswords
2. Supabase → Edge Functions → **Secrets**: agregar `GMAIL_USER` (el correo) y `GMAIL_APP_PASSWORD` (las 16 letras).
3. Supabase → Edge Functions → **Deploy a new function → Via Editor**, nombre `enviar-factura`,
   pegar el contenido de `supabase/functions/enviar-factura/index.ts` y desplegar.

Si no está configurada, la ventana ofrece enviarlo a mano (descargar el PDF y abrir el correo).

## Deportes (división → torneo → partido)

La categoría Deportes funciona como Conciertos, pero por ramas: **divisiones** (Primera División Masculina,
Primera División Femenina, y las que se agreguen), adentro el **torneo y año** (Apertura / Clausura) y los
**partidos** (equipo local vs rival, jornada, fecha y estadio opcionales, portada y galería).
Se administra desde el panel (Categorías → Deportes) con la sesión de administrador y se publica en línea al
instante (tabla `sitio`, fotos con miniatura en el bucket). `generar-portafolio.py` la conserva tal cual.

## Portafolio en línea

Desde dic. 2026 todo el portafolio (categorías, artistas, partidos e intros) se publica en Supabase al guardar
desde el panel, igual que el blog: lo que se sube lo ve cualquier visitante. `assets/portafolio.js` queda como base
inicial; una vez publicado, manda lo que está en línea. Si un navegador tiene fotos subidas con la versión anterior
(solo en ese navegador), el panel muestra «N archivos están solo en este navegador · Publicar para todos».
