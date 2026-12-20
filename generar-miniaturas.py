#!/usr/bin/env python3
"""
Crea versiones livianas (WebP) de las fotos publicadas y las agrega a assets/portafolio.js
como campo "mini". La página usa la miniatura en galerías, polaroids, collage y paneles,
y la foto original solo cuando se abre en grande.

Uso:
    python3 generar-miniaturas.py

- No modifica las fotos originales ni ningún otro dato de portafolio.js.
- Se puede correr cuantas veces se quiera: solo crea las miniaturas que falten.
- Necesita Pillow:  pip install pillow
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
PORTAFOLIO = RAIZ / "assets" / "portafolio.js"
CARPETA_MINI = RAIZ / "assets" / "mini"
LADO = 900        # lado mayor de la miniatura (px): nítida en pantallas retina en la galería
CALIDAD = 78
IMG = {".jpg", ".jpeg", ".png", ".webp"}


def miniatura(src_rel: str):
    from PIL import Image, ImageOps
    origen = RAIZ / src_rel
    if not origen.exists() or origen.suffix.lower() not in IMG:
        return None
    destino = CARPETA_MINI / Path(src_rel).relative_to("assets").with_suffix(".webp")
    if not destino.exists() or destino.stat().st_mtime < origen.stat().st_mtime:
        destino.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(origen) as im:
            im = ImageOps.exif_transpose(im)
            im.thumbnail((LADO, LADO), Image.LANCZOS)
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGB")
            im.save(destino, "WEBP", quality=CALIDAD, method=6)
    return destino.relative_to(RAIZ).as_posix()


def recorrer(nodo, contador):
    if isinstance(nodo, dict):
        if nodo.get("tipo") == "img" and nodo.get("src", "").startswith("assets/"):
            m = miniatura(nodo["src"])
            if m:
                if nodo.get("mini") != m:
                    contador["nuevas"] += 1
                nodo["mini"] = m
                contador["total"] += 1
        for v in nodo.values():
            recorrer(v, contador)
    elif isinstance(nodo, list):
        for v in nodo:
            recorrer(v, contador)


def main():
    try:
        import PIL  # noqa: F401
    except ImportError:
        sys.exit("Falta Pillow: pip install pillow")
    if not PORTAFOLIO.exists():
        sys.exit(f"No existe {PORTAFOLIO}")
    txt = PORTAFOLIO.read_text(encoding="utf-8")
    ini, fin = txt.index("{"), txt.rindex("}") + 1
    data = json.loads(txt[ini:fin])
    contador = {"total": 0, "nuevas": 0}
    recorrer(data, contador)
    PORTAFOLIO.write_text(txt[:ini] + json.dumps(data, ensure_ascii=False, indent=2) + txt[fin:], encoding="utf-8")
    peso_mini = sum(f.stat().st_size for f in CARPETA_MINI.rglob("*.webp")) if CARPETA_MINI.exists() else 0
    print(f"Listo: {contador['total']} fotos con miniatura ({contador['nuevas']} nuevas) · miniaturas: {peso_mini / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
