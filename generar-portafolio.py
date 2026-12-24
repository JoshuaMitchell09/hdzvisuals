#!/usr/bin/env python3
"""
Arma assets/portafolio.js a partir de carpetas (útil para cargar muchas fotos de una vez).

Estructura esperada dentro de  assets/portafolio/ :

    Conciertos/                      <- categoría por artistas (tiene subcarpetas)
        Nombre del Artista/
            foto1.jpg  foto2.png  video.mp4
            portada.jpg               (opcional: se usa como portada)
    Deportes/                        <- categoría general (solo archivos)
        foto.jpg ...
    Retratos/  Actividades/  ...
    VIDEOS INTRO CONCIERTOS Y PARA PORTAFOLIO/
        cualquier-video.mp4          <- todos van rotando dentro del visor del inicio
        Nombre del Artista.mp4       <- si el nombre coincide con un artista, es su portada en video

Uso:
    python3 generar-portafolio.py            # arma la lista
    python3 generar-portafolio.py --reducir  # además reduce las fotos a 2200 px (necesita Pillow)

OJO: reemplaza assets/portafolio.js. Si ya publicaste cambios desde el panel,
haz una copia antes.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
CARPETA = RAIZ / "assets" / "portafolio"
SALIDA = RAIZ / "assets" / "portafolio.js"
IMG = {".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"}
VID = {".mp4", ".mov", ".webm", ".m4v"}
LADO_MAX = 2200
DESCRIPCIONES = {
    "conciertos": "Artistas nacionales e internacionales desde el foso.",
    "deportes": "Velocidad, esfuerzo y emoción en cada jugada.",
    "retratos": "Sesiones personales, de artistas y de marca.",
    "actividades": "Eventos, lanzamientos, ferias y celebraciones.",
}
ORDEN = ["conciertos", "deportes", "retratos", "actividades"]


def slug(s: str) -> str:
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "x"


def archivos(carpeta: Path):
    return sorted(
        (p for p in carpeta.iterdir() if p.is_file() and p.suffix.lower() in IMG | VID and not p.name.startswith(".")),
        key=lambda p: p.name.lower(),
    )


def ref(p: Path):
    rel = p.relative_to(RAIZ).as_posix()
    return {"id": slug(rel), "tipo": "video" if p.suffix.lower() in VID else "img", "ext": p.suffix.lower().lstrip("."), "src": rel}


def reducir(p: Path):
    if p.suffix.lower() not in IMG or p.suffix.lower() == ".gif":
        return
    try:
        from PIL import Image, ImageOps
    except ImportError:
        print("  (Pillow no está instalado: pip install pillow) — se omite la reducción")
        return
    with Image.open(p) as im:
        im = ImageOps.exif_transpose(im)
        if max(im.size) <= LADO_MAX:
            return
        im.thumbnail((LADO_MAX, LADO_MAX), Image.LANCZOS)
        if p.suffix.lower() in {".jpg", ".jpeg"}:
            im.convert("RGB").save(p, quality=85, optimize=True, progressive=True)
        else:
            im.save(p, optimize=True)
        print(f"  reducida: {p.relative_to(CARPETA)}")


def main():
    hacer_reduccion = "--reducir" in sys.argv
    if not CARPETA.exists():
        sys.exit(f"No existe {CARPETA}")
    carpetas = [d for d in CARPETA.iterdir() if d.is_dir() and not d.name.startswith(".")]
    intro_dirs = [d for d in carpetas if "intro" in d.name.lower()]
    cat_dirs = [d for d in carpetas if d not in intro_dirs]
    cat_dirs.sort(key=lambda d: (ORDEN.index(slug(d.name)) if slug(d.name) in ORDEN else 99, d.name.lower()))

    if hacer_reduccion:
        for p in CARPETA.rglob("*"):
            if p.is_file():
                reducir(p)

    data = {"version": 1, "intro": None, "intros": [], "categorias": []}
    artistas_por_slug = {}
    for d in cat_dirs:
        cid = slug(d.name)
        subdirs = sorted((s for s in d.iterdir() if s.is_dir() and not s.name.startswith(".")), key=lambda s: s.name.lower())
        cat = {"id": cid, "nombre": d.name.strip().title() if d.name.islower() else d.name.strip(),
               "descripcion": DESCRIPCIONES.get(cid, ""), "portada": None}
        if subdirs:
            cat["tipo"] = "artistas"
            cat["artistas"] = []
            for s in subdirs:
                fs = archivos(s)
                portada = next((f for f in fs if f.stem.lower() == "portada"), None)
                fotos = [ref(f) for f in fs if f is not portada]
                a = {"id": slug(s.name), "nombre": s.name.strip(), "lugar": "", "fecha": "",
                     "portada": ref(portada) if portada else None, "fotos": fotos}
                cat["artistas"].append(a)
                artistas_por_slug[a["id"]] = a
        else:
            cat["tipo"] = "general"
            cat["fotos"] = [ref(f) for f in archivos(d)]
        data["categorias"].append(cat)

    # Asegurar las 4 categorías base aunque todavía no tengan carpeta
    existentes = {c["id"] for c in data["categorias"]}
    for cid in ORDEN:
        if cid not in existentes:
            tipo = "artistas" if cid == "conciertos" else "general"
            c = {"id": cid, "nombre": cid.title(), "tipo": tipo, "descripcion": DESCRIPCIONES[cid], "portada": None}
            c["artistas" if tipo == "artistas" else "fotos"] = []
            data["categorias"].append(c)
    data["categorias"].sort(key=lambda c: ORDEN.index(c["id"]) if c["id"] in ORDEN else 99)

    # Videos de intro / portadas de artistas
    sueltos = []
    for d in intro_dirs:
        for f in archivos(d):
            s = slug(f.stem)
            artista = next((a for k, a in artistas_por_slug.items() if k in s or s in k), None)
            if artista and not artista["portada"]:
                artista["portada"] = ref(f)
            elif f.suffix.lower() in VID:
                data["intros"].append(ref(f))   # todos los demás videos rotan en el intro
            else:
                sueltos.append(f)

    # conservar blog, agenda y secciones si ya existían en portafolio.js
    if SALIDA.exists():
        try:
            txt = SALIDA.read_text(encoding="utf-8")
            previo = json.loads(txt[txt.index("{"):txt.rindex("}") + 1])
            for clave in ("blog", "eventos", "secciones", "sobre"):
                if previo.get(clave):
                    data[clave] = previo[clave]
            # Deportes (división → torneo → partido) se administra desde el panel: se conserva tal cual
            for pc in previo.get("categorias", []):
                if pc.get("tipo") == "deportes":
                    i = next((k for k, c in enumerate(data["categorias"]) if c["id"] == pc["id"]), None)
                    if i is None:
                        data["categorias"].append(pc)
                    elif not data["categorias"][i].get("fotos") and not data["categorias"][i].get("artistas"):
                        data["categorias"][i] = pc
            # conservar nombres, lugares y fechas de artistas escritos a mano
            viejos = {(c.get("id"), a.get("id")): a for c in previo.get("categorias", []) for a in c.get("artistas", []) or []}
            for c in data["categorias"]:
                for a in c.get("artistas", []) or []:
                    v = viejos.get((c["id"], a["id"]))
                    if v:
                        for k in ("nombre", "lugar", "fecha"):
                            if v.get(k):
                                a[k] = v[k]
        except Exception as e:
            print("  (no se pudo leer el portafolio.js anterior para conservar blog/agenda:", e, ")")

    SALIDA.write_text(
        "/* Generado por generar-portafolio.py — se puede seguir editando desde el panel «Administrar». */\n"
        "window.PORTAFOLIO = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    print(f"Listo: {SALIDA.relative_to(RAIZ)}")
    for c in data["categorias"]:
        if c["tipo"] == "deportes":
            print(f"  {c['nombre']}: {len(c.get('artistas', []))} partidos (se administran desde el panel)")
        elif c["tipo"] == "artistas":
            print(f"  {c['nombre']}: {len(c['artistas'])} artistas")
            for a in c["artistas"]:
                print(f"     - {a['nombre']}: {len(a['fotos'])} archivos{' + portada' if a['portada'] else ''}")
        else:
            print(f"  {c['nombre']}: {len(c['fotos'])} archivos")
    print(f"  Intro: {len(data['intros'])} videos")
    if sueltos:
        print("  Videos sin asignar (renombralos como el artista o agrégalos desde el panel):")
        for f in sueltos:
            print("     -", f.name)


if __name__ == "__main__":
    main()
    # miniaturas livianas para galerías y collage
    import subprocess
    subprocess.run([sys.executable, str(RAIZ / "generar-miniaturas.py")], check=False)
