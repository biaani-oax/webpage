"""Textos editables: contenido/tienda.md, una sección por cada «## título».

Más adelante un script llenará la página desde un .md central en git; mientras, este es el único lugar.
"""
import re
from html import escape
from pathlib import Path

from markupsafe import Markup

ARCHIVO = Path(__file__).resolve().parent.parent / "contenido/tienda.md"
_leido: tuple[int, dict[str, str]] = (0, {})


def _secciones() -> dict[str, str]:
    global _leido
    version = ARCHIVO.stat().st_mtime_ns
    if version != _leido[0]:
        crudo = re.sub(r"<!--.*?-->", "", ARCHIVO.read_text(encoding="utf-8"), flags=re.S)
        partes = re.split(r"^##\s+(\S+)\s*$", crudo, flags=re.M)[1:]
        _leido = version, {t: c.strip() for t, c in zip(partes[::2], partes[1::2])}
    return _leido[1]


def texto(titulo: str) -> str:
    return _secciones().get(titulo, "")


def html(titulo: str) -> Markup:
    """Párrafos, listas y negritas. Todo lo demás se muestra tal cual, escapado."""
    con_negritas = lambda t: re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escape(t))
    salida = []
    for bloque in re.split(r"\n\s*\n", texto(titulo)):
        lineas = [x.strip() for x in bloque.splitlines() if x.strip()]
        if lineas and all(x.startswith("- ") for x in lineas):
            salida.append("<ul>" + "".join(f"<li>{con_negritas(x[2:])}</li>" for x in lineas) + "</ul>")
        elif lineas:
            salida.append(f"<p>{con_negritas(' '.join(lineas))}</p>")
    return Markup("".join(salida))
