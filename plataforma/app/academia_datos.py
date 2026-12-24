"""Datos de «Conoce la academia»: revisar y limpiar (lo usan la plataforma y plataforma/tour.py).

Un rectángulo con bloques (STEAM, maker, aula, talleres, eventos…). Cada bloque tiene su lugar
(x, y, w, h), su color, un dibujo integrado o una imagen propia, y lo que muestra al abrirse:
  steam  letras con su significado y un ejemplo de Biaani
  maker  piezas de rompecabezas con cada máquina y un botón al tour del maker
  lista  tarjetas con ícono, título y texto
El de ejemplo está en app/tour/academia.json.
"""
import base64
import copy
import json
import re
from pathlib import Path
from urllib.parse import unquote

from .tour_datos import (DEFINIR, ID, MAX_TOTAL, ErrorTour, _enlace, _numero, _texto, limpiar_svg)

EJEMPLO = Path(__file__).parent / "tour" / "academia.json"

TIPOS = {"steam": "Letras STEAM", "maker": "Rompecabezas de máquinas", "lista": "Tarjetas"}
DIBUJOS = {"steam": "STEAM", "maker": "Maker space", "plataforma": "Aula en línea", "talleres": "Talleres",
           "eventos": "Eventos", "otro": "Sencillo"}
COLORES = {"azul": "Azul", "verde": "Verde", "naranja": "Naranja"}
ICONOS = ["laser", "cnc", "impresora3d", "impresora", "cricut", "sublimacion", "ia", "robot", "pantalla", "mesa",
          "libro", "grafica", "chat", "control", "estrella", "dron", "chip", "birrete", "telescopio", "calendario",
          "rompecabezas", "ubicacion", "engrane", "otro"]
MAX_BLOQUES = 16
MAX_ELEMENTOS = 24


def ejemplo() -> dict:
    return json.loads(EJEMPLO.read_text(encoding="utf-8"))


def imagen(v, campo: str) -> str:
    """'' · https://… · /ruta · o un SVG propio subido desde el panel (se guarda limpio, en base64)."""
    v = (v or "").strip() if isinstance(v, str) else ""
    if not v:
        return ""
    m = re.match(r"^data:image/svg\+xml(;base64)?(?:;charset=[\w-]+)?(;base64)?,(.*)$", v, re.S)
    if m:
        try:
            crudo = base64.b64decode(m[3]).decode("utf-8") if (m[1] or m[2]) else unquote(m[3])
        except (ValueError, UnicodeDecodeError):
            raise ErrorTour(f"«{campo}»: la imagen no se pudo leer.") from None
        try:
            limpio = limpiar_svg(crudo)
        except ErrorTour as err:
            raise ErrorTour(f"«{campo}»: {err}") from None
        return "data:image/svg+xml;base64," + base64.b64encode(limpio.encode("utf-8")).decode()
    if v.startswith("data:"):
        raise ErrorTour(f"«{campo}»: solo se aceptan imágenes SVG o un enlace https://.")
    return _enlace(v, campo)


def _uno(v, opciones, defecto):
    return v if v in opciones else defecto


def _boton(b, quien):
    if not isinstance(b, dict) or not (b.get("texto") or "").strip():
        return None
    return {"texto": _texto(b.get("texto"), 80, f"texto del botón de {quien}"),
            "enlace": _enlace(b.get("enlace"), f"enlace del botón de {quien}") or DEFINIR}


def _lista_de(v, campo):
    if v in (None, ""):
        return []
    if not isinstance(v, list):
        raise ErrorTour(f"«{campo}» debe ser una lista.")
    if len(v) > MAX_ELEMENTOS:
        raise ErrorTour(f"«{campo}» tiene demasiados elementos (máximo {MAX_ELEMENTOS}).")
    return [x for x in v if isinstance(x, dict)]


def revisar(datos) -> dict:
    if not isinstance(datos, dict):
        raise ErrorTour("La página debe ser un objeto JSON.")
    if len(json.dumps(datos, ensure_ascii=False).encode("utf-8")) > MAX_TOTAL:
        raise ErrorTour("La página es demasiado grande. Revisa que las imágenes no traigan fotos incrustadas.")
    d = copy.deepcopy(datos)
    s = d.get("sitio") or {}
    sitio = {"titulo": _texto(s.get("titulo"), 120, "título") or "Conoce la academia",
             "subtitulo": _texto(s.get("subtitulo"), 400, "subtítulo"),
             "pista": _texto(s.get("pista"), 300, "pista")}
    p = d.get("plano") or {}
    plano = {"ancho": _numero(p.get("ancho", 1200), 400, 4000, "ancho del plano"),
             "alto": _numero(p.get("alto", 760), 300, 4000, "alto del plano")}
    e = d.get("espacio") or {}
    espacio = {"x": _numero(e.get("x", 40), 0, plano["ancho"], "pared x"),
               "y": _numero(e.get("y", 40), 0, plano["alto"], "pared y"),
               "w": _numero(e.get("w", plano["ancho"] - 80), 100, plano["ancho"], "ancho de la pared"),
               "h": _numero(e.get("h", plano["alto"] - 80), 100, plano["alto"], "alto de la pared")}

    bloques, ids = [], set()
    lista = d.get("bloques") or []
    if not isinstance(lista, list) or len(lista) > MAX_BLOQUES:
        raise ErrorTour(f"«bloques» debe ser una lista de hasta {MAX_BLOQUES}.")
    for i, b in enumerate(lista, 1):
        if not isinstance(b, dict):
            raise ErrorTour(f"El bloque {i} no tiene el formato correcto.")
        titulo = _texto(b.get("titulo"), 80, f"título del bloque {i}")
        if not titulo:
            raise ErrorTour(f"Al bloque {i} le falta el título.")
        q = f"«{titulo}»"
        bid = _texto(b.get("id"), 40, f"id de {q}").lower()
        if not ID.match(bid):
            raise ErrorTour(f"El id de {q} solo lleva minúsculas, números y guiones.")
        if bid in ids:
            raise ErrorTour(f"Dos bloques tienen el id «{bid}». Cambia uno.")
        ids.add(bid)
        tipo = _uno(b.get("tipo"), TIPOS, "lista")
        c = b.get("contenido") or {}
        cont = {k: _texto(c.get(k), 1200, f"{k} de {q}") for k in ("intro", "pista", "cierre", "nota")}
        if tipo == "steam":
            cont["letras"] = [{
                "letra": _texto(l.get("letra"), 2, f"letra de {q}"),
                "palabra": _texto(l.get("palabra"), 60, f"palabra de {q}"),
                "ingles": _texto(l.get("ingles"), 60, f"inglés de {q}"),
                "color": _uno(l.get("color"), COLORES, "azul"),
                "significa": _texto(l.get("significa"), 600, f"significado de {q}"),
                "en_biaani": _texto(l.get("en_biaani"), 600, f"ejemplo de {q}"),
            } for l in _lista_de(c.get("letras"), f"letras de {q}")]
        if tipo == "maker":
            piezas, pids = [], set()
            for j, pz in enumerate(_lista_de(c.get("piezas"), f"piezas de {q}"), 1):
                nombre = _texto(pz.get("nombre"), 80, f"nombre de la pieza {j} de {q}")
                pid = _texto(pz.get("id"), 40, "id") .lower() or re.sub(r"[^a-z0-9]+", "-", nombre.lower()).strip("-")
                if not ID.match(pid or "") or pid in pids:
                    pid = f"pieza-{j}"
                pids.add(pid)
                piezas.append({"id": pid, "nombre": nombre, "icono": _uno(pz.get("icono"), ICONOS, "otro"),
                               "imagen": imagen(pz.get("imagen"), f"imagen de {nombre}"),
                               "descripcion": _texto(pz.get("descripcion"), 600, f"descripción de {nombre}"),
                               "uso": _texto(pz.get("uso"), 300, f"uso de {nombre}")})
            cont["piezas"] = piezas
            if c.get("columnas") not in (None, ""):
                cont["columnas"] = _numero(c["columnas"], 1, 8, f"columnas de {q}")
        if tipo == "lista":
            cont["puntos"] = [{
                "icono": _uno(pt.get("icono"), ICONOS, "otro"),
                "imagen": imagen(pt.get("imagen"), f"imagen de una tarjeta de {q}"),
                "titulo": _texto(pt.get("titulo"), 80, f"título de una tarjeta de {q}"),
                "texto": _texto(pt.get("texto"), 600, f"texto de una tarjeta de {q}"),
            } for pt in _lista_de(c.get("puntos"), f"tarjetas de {q}")]
        boton = _boton(c.get("boton"), q)
        if boton:
            cont["boton"] = boton
        bloques.append({
            "id": bid, "titulo": titulo, "resumen": _texto(b.get("resumen"), 200, f"resumen de {q}"),
            "tipo": tipo, "dibujo": _uno(b.get("dibujo"), DIBUJOS, "otro"),
            "imagen": imagen(b.get("imagen"), f"imagen de {q}"),
            "color": _uno(b.get("color"), COLORES, "azul"),
            "x": _numero(b.get("x", 0), -200, plano["ancho"], f"x de {q}"),
            "y": _numero(b.get("y", 0), -200, plano["alto"], f"y de {q}"),
            "w": _numero(b.get("w", 300), 60, plano["ancho"], f"ancho de {q}"),
            "h": _numero(b.get("h", 200), 60, plano["alto"], f"alto de {q}"),
            "contenido": {k: v for k, v in cont.items() if v not in ("", [], None)},
        })
    return {"version": 1, "sitio": sitio, "plano": plano, "espacio": espacio, "bloques": bloques}


def pendientes(dato, ruta: str = ""):
    if isinstance(dato, dict):
        nombre = dato.get("titulo") or dato.get("nombre") or dato.get("palabra")
        for k, v in dato.items():
            if k == "imagen":
                continue
            yield from pendientes(v, f"{nombre} › {k}" if nombre else (f"{ruta}.{k}" if ruta else k))
    elif isinstance(dato, list):
        for v in dato:
            yield from pendientes(v, ruta)
    elif isinstance(dato, str) and DEFINIR in dato:
        yield ruta
