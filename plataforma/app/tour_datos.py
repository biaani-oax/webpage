"""Datos del tour del maker space: revisar, limpiar y cargar.

No depende de la configuración ni de la base, así que lo usan igual la plataforma
(app/tour_maker.py) y el script de la terminal (plataforma/tour.py).

El tour es un JSON con esta forma (el de ejemplo está en app/tour/maker.json):

    sitio     títulos de la página y enlace a la tienda
    plano     tamaño del dibujo (ancho x alto)
    espacio   el rectángulo del salón dentro del dibujo
    maquinas  lista en el orden del recorrido; cada una con su ficha y su lugar (x, y, w, h)
"""
import copy
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

DEFINIR = "-definir-"
EJEMPLO = Path(__file__).parent / "tour" / "maker.json"

# Dibujos que trae el tour. «propio» = el SVG que subas desde el panel.
TIPOS = {
    "laser": "Cortadora láser",
    "cnc": "Router CNC",
    "impresora3d": "Impresora 3D",
    "cricut": "Cricut / plóter de corte",
    "ia": "Estaciones de computadora",
    "sublimacion": "Sublimación",
    "pantalla": "Pantalla y pintarrón",
    "robotica": "Robótica",
    "electronica": "Electrónica",
    "mesa": "Mesa con sillas",
    "otro": "Rectángulo simple",
}
ETIQUETAS = ("abajo", "arriba", "izq", "der", "abajo-der", "abajo-izq")
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")

MAX_MAQUINAS = 40
MAX_LISTA = 20
MAX_SVG = 200_000            # bytes por dibujo propio
MAX_TOTAL = 3_000_000        # todo el tour

TEXTOS = {"nombre": 80, "resumen": 200, "que_hace": 1200, "modelo": 160}
LISTAS = {"como_funciona": 400, "productos": 120, "materiales": 80, "herramientas": 80, "rotulos": 30}


class ErrorTour(ValueError):
    """Mensaje para mostrar tal cual en el panel o en la terminal."""


def ejemplo() -> dict:
    return json.loads(EJEMPLO.read_text(encoding="utf-8"))


def _texto(v, largo: int, campo: str) -> str:
    if v is None:
        return ""
    if not isinstance(v, (str, int, float)):
        raise ErrorTour(f"«{campo}» debe ser texto.")
    v = str(v).strip()
    if len(v) > largo:
        raise ErrorTour(f"«{campo}» es muy largo (máximo {largo} letras).")
    return v


def _lista(v, largo: int, campo: str) -> list[str]:
    if v in (None, ""):
        return []
    if isinstance(v, str):
        v = v.splitlines()
    if not isinstance(v, list):
        raise ErrorTour(f"«{campo}» debe ser una lista.")
    salida = [_texto(x, largo, campo) for x in v]
    salida = [x for x in salida if x]
    if len(salida) > MAX_LISTA:
        raise ErrorTour(f"«{campo}» tiene demasiados renglones (máximo {MAX_LISTA}).")
    return salida


def _numero(v, minimo: float, maximo: float, campo: str) -> int:
    try:
        n = round(float(v))
    except (TypeError, ValueError):
        raise ErrorTour(f"«{campo}» debe ser un número.") from None
    if not minimo <= n <= maximo:
        raise ErrorTour(f"«{campo}» debe estar entre {minimo:g} y {maximo:g}.")
    return n


def _enlace(v, campo: str, permitir_vacio=True) -> str:
    """Solo http(s), rutas del mismo sitio (/...) o -definir-. Nada de javascript: ni data:."""
    v = _texto(v, 500, campo)
    if not v:
        if permitir_vacio:
            return ""
        raise ErrorTour(f"Falta «{campo}».")
    if v == DEFINIR or re.match(r"^https?://[^\s<>\"']+$", v) or re.match(r"^/(?!/)[^\s<>\"']*$", v):
        return v
    raise ErrorTour(f"«{campo}» debe ser un enlace que empiece con https:// (o {DEFINIR}).")


# ---------- dibujos propios (SVG) ----------

SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG_NS)
ET.register_namespace("xlink", XLINK_NS)

ETIQUETAS_SVG = {
    "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan",
    "defs", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "use",
    "symbol", "title", "desc", "style",
}
ATRIBUTOS_SVG = {
    "id", "class", "style", "transform", "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry",
    "width", "height", "points", "viewBox", "preserveAspectRatio", "fill", "fill-opacity", "fill-rule",
    "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray",
    "stroke-dashoffset", "stroke-miterlimit", "opacity", "clip-path", "clip-rule", "mask", "offset",
    "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod", "fx", "fy",
    "patternUnits", "patternContentUnits", "patternTransform", "font-family", "font-size", "font-weight",
    "font-style", "text-anchor", "dominant-baseline", "letter-spacing", "dx", "dy", "href", "version",
    "display", "visibility", "vector-effect", "paint-order", "maskUnits", "maskContentUnits", "clipPathUnits",
}
PELIGRO_CSS = re.compile(r"@import|expression\s*\(|javascript:|url\(\s*['\"]?(?!#)", re.I)


def _local(nombre: str) -> tuple[str, str]:
    if nombre.startswith("{"):
        ns, _, local = nombre[1:].partition("}")
        return ns, local
    return "", nombre


def limpiar_svg(texto: str) -> str:
    """Deja solo dibujo: sin scripts, sin eventos, sin enlaces ni archivos externos.

    El tour muestra el SVG como imagen (en una imagen el navegador nunca corre código),
    y además aquí se quita todo lo que no sea forma, color o texto.
    """
    if not isinstance(texto, str) or not texto.strip():
        raise ErrorTour("El archivo SVG está vacío.")
    if len(texto.encode("utf-8")) > MAX_SVG:
        raise ErrorTour(f"El SVG pesa más de {MAX_SVG // 1000} KB. Simplifícalo o expórtalo sin imágenes incrustadas.")
    if re.search(r"<!DOCTYPE|<!ENTITY", texto, re.I):
        raise ErrorTour("El SVG trae una declaración DOCTYPE; vuelve a exportarlo como «SVG simple».")
    try:
        raiz = ET.fromstring(texto.strip().lstrip("\ufeff"))
    except ET.ParseError as err:
        raise ErrorTour(f"No es un SVG válido ({err}).") from None
    ns, local = _local(raiz.tag)
    if local != "svg" or ns not in ("", SVG_NS):
        raise ErrorTour("El archivo no es un SVG.")

    def limpiar(el):
        for hijo in list(el):
            ns, local = _local(hijo.tag) if isinstance(hijo.tag, str) else ("x", "")
            if ns not in ("", SVG_NS) or local not in ETIQUETAS_SVG:
                el.remove(hijo)
                continue
            if local == "style" and PELIGRO_CSS.search(hijo.text or ""):
                el.remove(hijo)
                continue
            limpiar(hijo)
        for nombre in list(el.attrib):
            ns, local = _local(nombre)
            valor = el.attrib[nombre]
            bueno = (ns == "" and local in ATRIBUTOS_SVG) or (ns == XLINK_NS and local == "href")
            if local == "href" and not valor.strip().startswith("#"):
                bueno = False
            if bueno and PELIGRO_CSS.search(valor):
                bueno = False
            if not bueno:
                del el.attrib[nombre]
            elif ns == XLINK_NS:            # xlink:href → href (lo entiende cualquier navegador actual)
                del el.attrib[nombre]
                el.set("href", valor)

    limpiar(raiz)
    raiz.tag = f"{{{SVG_NS}}}svg"
    if "viewBox" not in raiz.attrib:
        w, h = (re.match(r"[\d.]+", raiz.get(k, "")) for k in ("width", "height"))
        if not (w and h):
            raise ErrorTour("Al SVG le falta viewBox (el tamaño del dibujo). Exporta con «tamaño del lienzo».")
        raiz.set("viewBox", f"0 0 {w[0]} {h[0]}")
    raiz.attrib.pop("width", None)
    raiz.attrib.pop("height", None)
    return ET.tostring(raiz, encoding="unicode")


# ---------- revisar el tour completo ----------

def revisar(datos) -> dict:
    """Revisa y normaliza el tour. Devuelve una copia limpia o lanza ErrorTour."""
    if not isinstance(datos, dict):
        raise ErrorTour("El tour debe ser un objeto JSON.")
    if len(json.dumps(datos, ensure_ascii=False).encode("utf-8")) > MAX_TOTAL:
        raise ErrorTour("El tour es demasiado grande. Revisa que los SVG no traigan fotos incrustadas.")
    d = copy.deepcopy(datos)

    s = d.get("sitio") or {}
    sitio = {
        "titulo": _texto(s.get("titulo"), 120, "título") or "Recorre nuestro maker space",
        "subtitulo": _texto(s.get("subtitulo"), 400, "subtítulo"),
        "pista": _texto(s.get("pista"), 300, "pista"),
        "tienda": _enlace(s.get("tienda"), "enlace de la tienda"),
    }

    p = d.get("plano") or {}
    plano = {"ancho": _numero(p.get("ancho", 1200), 400, 4000, "ancho del plano"),
             "alto": _numero(p.get("alto", 760), 300, 4000, "alto del plano")}
    e = d.get("espacio") or {}
    espacio = {
        "x": _numero(e.get("x", 40), 0, plano["ancho"], "salón x"),
        "y": _numero(e.get("y", 40), 0, plano["alto"], "salón y"),
        "w": _numero(e.get("w", plano["ancho"] - 80), 100, plano["ancho"], "ancho del salón"),
        "h": _numero(e.get("h", plano["alto"] - 80), 100, plano["alto"], "alto del salón"),
    }

    maquinas, ids = [], set()
    lista = d.get("maquinas") or []
    if not isinstance(lista, list):
        raise ErrorTour("«maquinas» debe ser una lista.")
    if len(lista) > MAX_MAQUINAS:
        raise ErrorTour(f"Caben hasta {MAX_MAQUINAS} máquinas.")
    for i, m in enumerate(lista, 1):
        if not isinstance(m, dict):
            raise ErrorTour(f"La máquina {i} no tiene el formato correcto.")
        nombre = _texto(m.get("nombre"), TEXTOS["nombre"], f"nombre de la máquina {i}")
        if not nombre:
            raise ErrorTour(f"A la máquina {i} le falta el nombre.")
        quien = f"«{nombre}»"
        mid = _texto(m.get("id"), 40, f"id de {quien}").lower()
        if not ID.match(mid):
            raise ErrorTour(f"El id de {quien} solo lleva minúsculas, números y guiones (ej. cortadora-laser).")
        if mid in ids:
            raise ErrorTour(f"Dos máquinas tienen el id «{mid}». Cambia uno.")
        ids.add(mid)
        tipo = m.get("tipo") if m.get("tipo") in TIPOS else "otro"
        limpia = {
            "id": mid, "nombre": nombre, "tipo": tipo,
            "x": _numero(m.get("x", 0), -200, plano["ancho"], f"x de {quien}"),
            "y": _numero(m.get("y", 0), -200, plano["alto"], f"y de {quien}"),
            "w": _numero(m.get("w", 100), 20, plano["ancho"], f"ancho de {quien}"),
            "h": _numero(m.get("h", 100), 20, plano["alto"], f"alto de {quien}"),
            "etiqueta": m.get("etiqueta") if m.get("etiqueta") in ETIQUETAS else "abajo",
        }
        for campo, largo in TEXTOS.items():
            if campo != "nombre":
                limpia[campo] = _texto(m.get(campo), largo, f"{campo} de {quien}")
        for campo, largo in LISTAS.items():
            limpia[campo] = _lista(m.get(campo), largo, f"{campo} de {quien}")
        limpia["video"] = _enlace(m.get("video"), f"video de {quien}")
        limpia["poster"] = _enlace(m.get("poster"), f"portada del video de {quien}")
        if m.get("cantidad") not in (None, ""):
            limpia["cantidad"] = _numero(m["cantidad"], 1, 8, f"cantidad de {quien}")
        if m.get("sillas") not in (None, ""):
            limpia["sillas"] = _numero(m["sillas"], 0, 20, f"sillas de {quien}")
        if m.get("svg"):
            try:
                limpia["svg"] = limpiar_svg(m["svg"])
            except ErrorTour as err:
                raise ErrorTour(f"Dibujo de {quien}: {err}") from None
        maquinas.append({k: v for k, v in limpia.items() if v not in ("", [], None) or k in ("video",)})

    return {"version": 2, "sitio": sitio, "plano": plano, "espacio": espacio, "maquinas": maquinas}


def pendientes(dato, ruta: str = ""):
    """Rutas de los textos que siguen en -definir- (para la lista del panel y de la terminal)."""
    if isinstance(dato, dict):
        nombre = dato.get("nombre")
        for k, v in dato.items():
            if k == "svg":
                continue
            yield from pendientes(v, f"{nombre} › {k}" if nombre else (f"{ruta}.{k}" if ruta else k))
    elif isinstance(dato, list):
        for v in dato:
            yield from pendientes(v, ruta)
    elif isinstance(dato, str) and DEFINIR in dato:
        yield ruta
