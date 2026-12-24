#!/usr/bin/env python3
"""Estilo compartido: trae el kit de marca y revisa que nadie escriba colores o fuentes a mano.

  python3 sync/estilos.py revisar              # sin dependencias ni kit; lo corre GitHub en cada PR
  python3 sync/estilos.py traer [ruta/kit-marca]   # copia tokens, logos e íconos del kit (repo privado biaani)

El kit se busca en ../biaani/kit-marca (repo clonado al lado) o en la ruta que des.
tokens.css = kit-marca/marca/tokens.css + sync/web.css. Se genera: no se edita a mano.
Excepción justificada: escribe «estilo-fijo: razón» en un comentario de la misma línea.
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
WEB = RAIZ / "sync" / "web.css"
REGISTRO = RAIZ / "sync" / "kit.json"
TOKENS = [RAIZ / "sitio/css/tokens.css", RAIZ / "plataforma/app/estatico/tokens.css"]
IMAGENES = [RAIZ / "sitio/img", RAIZ / "plataforma/app/estatico/img"]
CARPETAS = ["sitio", "plataforma/app"]
EXTENSIONES = {".css", ".html", ".js", ".py"}

COLOR = re.compile(r"(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgb|hsl)a?\(", re.I)
# Fuera del CSS, «#118» en un domicilio no es un color: solo cuenta tras comillas, dos puntos, etc.
COLOR_FUERA_DE_CSS = re.compile(r"(?:[\"':(,]|\bsolid|\bdashed)\s*(#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b)|\b((?:rgb|hsl)a?\()", re.I)
FUENTE = re.compile(r"\bfont(?:-family)?\s*:[^;}]*[\"'](?:[A-Z][\w ]+)[\"']")
FUENTE_CARA = re.compile(r"@font-face\s*\{[^}]*\}")
TEMA = re.compile(r'<meta name="theme-color" content="([^"]+)"')


def huella(texto: str) -> str:
    return hashlib.sha256(texto.encode()).hexdigest()


def corto(ruta: Path) -> str:
    return str(ruta.relative_to(RAIZ))


def valor(css: str, nombre: str) -> str:
    """Valor en modo claro de una variable de tokens.css, siguiendo un var()."""
    m = re.search(rf"--{nombre}:\s*([^;]+);", css)
    if not m:
        sys.exit(f"tokens.css no define --{nombre}")
    otro = re.fullmatch(r"var\(--([\w-]+)\)", m[1].strip())
    return valor(css, otro[1]) if otro else m[1].strip()


def revisar() -> int:
    fallas = []
    tokens = TOKENS[0].read_text(encoding="utf-8")
    generado = json.loads(REGISTRO.read_text(encoding="utf-8"))["tokens_sha256"]
    for ruta in TOKENS:
        if huella(ruta.read_text(encoding="utf-8")) != generado:
            fallas.append(f"{corto(ruta)}: editado a mano o viejo. Cambia el kit y corre: python3 sync/estilos.py traer")
    if WEB.read_text(encoding="utf-8") not in tokens:
        fallas.append("sync/web.css cambió y falta correr: python3 sync/estilos.py traer")
    fondo = valor(tokens, "fondo").lower()

    for carpeta in CARPETAS:
        for ruta in sorted((RAIZ / carpeta).rglob("*")):
            if ruta.suffix not in EXTENSIONES or ruta in TOKENS or ruta.name == "config.js" or ".venv" in ruta.parts:
                continue
            texto = ruta.read_text(encoding="utf-8")
            # Las @font-face declaran la fuente; se vacían conservando los renglones.
            texto = FUENTE_CARA.sub(lambda m: "\n" * m[0].count("\n"), texto)
            for n, linea in enumerate(texto.splitlines(), 1):
                if "estilo-fijo:" in linea:
                    continue
                tema = TEMA.search(linea)
                if tema:   # el navegador no entiende var() aquí: se compara con el token
                    if tema[1].lower() != fondo:
                        fallas.append(f"{corto(ruta)}:{n}: theme-color debe ser {fondo} (--fondo)")
                    continue
                if "mask" in linea:   # en una máscara el color no se ve, solo su opacidad
                    continue
                sin_enlaces = re.sub(r'(?:href|src)="[^"]*"|url\([^)]*\)', "", linea)
                patron = COLOR if ruta.suffix == ".css" else COLOR_FUERA_DE_CSS
                for m in patron.finditer(sin_enlaces):
                    fallas.append(f"{corto(ruta)}:{n}: color fijo «{m[m.lastindex or 0]}». Usa una variable de tokens.css")
                if FUENTE.search(linea):
                    fallas.append(f"{corto(ruta)}:{n}: tipografía fija. Usa var(--fuente-titulos | texto | datos)")

    if fallas:
        print("\n".join(fallas))
        print(f"\n{len(fallas)} por corregir. Reglas: sync/estilos.md")
        return 1
    print("Todo en orden: colores y tipografías salen de tokens.css")
    return 0


def traer(kit: Path) -> int:
    origen = kit / "marca" / "tokens.css"
    if not origen.is_file():
        sys.exit(f"No encuentro {origen}. Clona biaani-oax/biaani junto a webpage o da la ruta de kit-marca.")
    aviso = ("/* GENERADO por sync/estilos.py: no lo edites aquí.\n"
             "   Fuente: biaani-oax/biaani → kit-marca/marca/tokens.css, más webpage/sync/web.css */\n")
    tokens = aviso + origen.read_text(encoding="utf-8").rstrip() + "\n" + WEB.read_text(encoding="utf-8")
    for ruta in TOKENS:
        if ruta.read_text(encoding="utf-8") != tokens:
            ruta.write_text(tokens, encoding="utf-8")
            print("actualizado", corto(ruta))

    # Solo se refrescan las imágenes que ya usa la web. En iconos/svg/, no svg-oscuro/, para no mezclarlos.
    disponibles = {}
    for carpeta in ("logo", "patrones", "iconos/svg"):
        for svg in (kit / carpeta).rglob("*.svg"):
            disponibles[svg.name] = svg
    for carpeta in IMAGENES:
        for ruta in sorted(carpeta.rglob("*.svg")):
            fuente = disponibles.get(ruta.name)
            if fuente is None:
                print("aviso: no viene del kit", corto(ruta))
            elif fuente.read_bytes() != ruta.read_bytes():
                ruta.write_bytes(fuente.read_bytes())
                print("actualizado", corto(ruta))

    commit = subprocess.run(["git", "-C", str(kit), "log", "-1", "--format=%h %cs", "--", "."],
                            capture_output=True, text=True).stdout.strip()
    REGISTRO.write_text(json.dumps({"kit": commit or "sin git", "tokens_sha256": huella(tokens)}, indent=2) + "\n",
                        encoding="utf-8")
    print("kit:", commit or "sin git")
    return revisar()


if __name__ == "__main__":
    orden = sys.argv[1] if len(sys.argv) > 1 else ""
    if orden == "revisar":
        sys.exit(revisar())
    if orden == "traer":
        sys.exit(traer(Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else RAIZ.parent / "biaani" / "kit-marca"))
    sys.exit(__doc__)
