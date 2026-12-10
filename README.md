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

## Personalizar

- **Foto de perfil:** `assets/img/perfil.jpg`.
- **Instagram, WhatsApp y correo:** `index.html`, sección `#contacto`.
- **Número de WhatsApp del formulario:** constante `WHATSAPP` en `assets/js/main.js`.
- **Cifras de "Sobre mí":** atributos `data-count` en `index.html`.
- **Colores de marca:** variables al inicio de `assets/css/styles.css`.

## Ver localmente

```bash
python3 -m http.server 8000
```
y abrir http://localhost:8000
