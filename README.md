# HDZVisuals — Portafolio

Sitio web de portafolio para **HDZVisuals**, fotografía de conciertos y eventos en Costa Rica.
Es una página estática (HTML + CSS + JS), sin dependencias: se puede abrir directo o publicar en GitHub Pages, Netlify o Vercel.

## Agregar las fotos

1. Copiá las fotos a `assets/conciertos/` (opcional: subcarpetas `conciertos/`, `festivales/`, `backstage/`, `eventos/` para los filtros).
2. Corré:
   ```bash
   python3 generar-galeria.py --reducir
   ```
   Esto reduce las fotos a 2000 px (para que la página cargue rápido) y genera `assets/js/fotos.js`.
3. Abrí `assets/js/fotos.js` y ajustá títulos (`titulo`), lugares (`lugar`) y cuál foto va de fondo en el inicio (`portada: true`).

## Personalizar

- **Foto de perfil:** guardala como `assets/img/perfil.jpg` (mientras no exista se muestra el logo).
- **Instagram, WhatsApp y correo:** en `index.html`, sección `#contacto`.
- **Número de WhatsApp del formulario:** constante `WHATSAPP` en `assets/js/main.js` (formato `506XXXXXXXX`).
- **Cifras de "Sobre mí"** (shows, artistas, provincias): atributos `data-count` en `index.html`.
- **Colores de marca:** variables al inicio de `assets/css/styles.css`.

## Ver localmente

```bash
python3 -m http.server 8000
```
y abrir http://localhost:8000
