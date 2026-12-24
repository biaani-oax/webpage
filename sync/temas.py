#!/usr/bin/env python3
"""Mantiene la copia de los temas de la página dentro de la plataforma.

  python3 sync/temas.py           revisa que plataforma/app/estatico/temas/iris.css tenga las mismas
                                  variables que sitio/css/tema-iris.css y sitio/css/modos.css
  python3 sync/temas.py copiar    las vuelve a copiar (después de cambiar la paleta en sitio/)

Solo se copian los bloques de variables (entre las marcas «inicio:» y «fin:» de iris.css).
"""
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "plataforma/app/estatico/temas/iris.css"
FUENTES = {
    "tema-iris.css": (RAIZ / "sitio/css/tema-iris.css", 'html[data-tema="iris"] {', "/* ---------- letra"),
    "modos.css": (RAIZ / "sitio/css/modos.css", 'html[data-tema="iris"][data-modo="violeta"]', "/* ---------- tarjetas y texto sobre color"),
}


def bloque_fuente(nombre: str) -> str:
    ruta, desde, hasta = FUENTES[nombre]
    texto = ruta.read_text(encoding="utf-8")
    return texto[texto.index(desde):texto.index(hasta)]


def main() -> int:
    copiar = sys.argv[1:] == ["copiar"]
    destino = DESTINO.read_text(encoding="utf-8")
    viejos = []
    for nombre in FUENTES:
        patron = re.compile(rf"(/\* inicio: variables de {re.escape(nombre)} \*/\n)(.*?)(/\* fin: variables de {re.escape(nombre)} \*/)", re.S)
        m = patron.search(destino)
        if not m:
            print(f"{DESTINO.name}: faltan las marcas de {nombre}")
            return 1
        nuevo = bloque_fuente(nombre)
        if m[2] != nuevo:
            viejos.append(nombre)
            destino = destino[:m.start(2)] + nuevo + destino[m.end(2):]
    if copiar:
        DESTINO.write_text(destino, encoding="utf-8")
        print("Copiado." if viejos else "Ya estaba al día.")
        return 0
    if viejos:
        print(f"La plataforma tiene viejas las variables de: {', '.join(viejos)}. Corre: python3 sync/temas.py copiar")
        return 1
    print("Temas al día: la plataforma usa la misma paleta que la página.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
