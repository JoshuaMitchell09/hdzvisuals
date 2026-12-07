#!/usr/bin/env python3
"""
Genera assets/js/fotos.js a partir de las fotos en assets/conciertos/.

Uso:
    python3 generar-galeria.py            # solo arma la lista
    python3 generar-galeria.py --reducir  # además reduce las fotos a 2000px (necesita Pillow)

Organización (opcional): podés usar subcarpetas para las categorías:
    assets/conciertos/conciertos/...
    assets/conciertos/festivales/...
    assets/conciertos/backstage/...
    assets/conciertos/eventos/...
Las fotos sueltas en assets/conciertos/ quedan como "conciertos".

El título se toma del nombre del archivo: "Banda-Ejemplo_02.jpg" -> "Banda Ejemplo".
Después podés editar fotos.js a mano para poner títulos y lugares exactos.
"""
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
CARPETA = RAIZ / "assets" / "conciertos"
SALIDA = RAIZ / "assets" / "js" / "fotos.js"
EXT = {".jpg", ".jpeg", ".png", ".webp", ".avif"}
CATEGORIAS = {"conciertos", "festivales", "backstage", "eventos"}
LADO_MAX = 2000


def titulo_desde(nombre: str) -> str:
    base = re.sub(r"[_\-]+", " ", Path(nombre).stem)
    base = re.sub(r"\s*\d+$", "", base).strip()
    return base.title() if base else ""


def reducir(ruta: Path) -> None:
    try:
        from PIL import Image, ImageOps
    except ImportError:
        print("  (Pillow no está instalado: pip install pillow)  — se omite la reducción")
        return
    with Image.open(ruta) as im:
        im = ImageOps.exif_transpose(im)
        if max(im.size) <= LADO_MAX:
            return
        im.thumbnail((LADO_MAX, LADO_MAX), Image.LANCZOS)
        if ruta.suffix.lower() in {".jpg", ".jpeg"}:
            im.convert("RGB").save(ruta, quality=85, optimize=True, progressive=True)
        else:
            im.save(ruta, optimize=True)
        print(f"  reducida: {ruta.relative_to(CARPETA)}")


def main() -> None:
    hacer_reduccion = "--reducir" in sys.argv
    archivos = sorted(p for p in CARPETA.rglob("*") if p.suffix.lower() in EXT)
    fotos = []
    for i, p in enumerate(archivos):
        if hacer_reduccion:
            reducir(p)
        rel = p.relative_to(CARPETA).as_posix()
        carpeta = p.parent.name.lower() if p.parent != CARPETA else "conciertos"
        fotos.append({
            "archivo": rel,
            "titulo": titulo_desde(p.name),
            "lugar": "",
            "categoria": carpeta if carpeta in CATEGORIAS else "conciertos",
            **({"portada": True} if i == 0 else {}),
        })

    lineas = ",\n".join("  " + json.dumps(f, ensure_ascii=False) for f in fotos)
    SALIDA.write_text(
        "/* Generado por generar-galeria.py — podés editar títulos, lugares y categorías. */\n"
        f"window.FOTOS = [\n{lineas}\n];\n",
        encoding="utf-8",
    )
    print(f"Listo: {len(fotos)} fotos en {SALIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
