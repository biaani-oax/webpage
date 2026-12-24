#!/usr/bin/env python3
"""Pruebas contra la tienda demo ya abierta (./desarrollo.sh).  Uso: python3 pruebas.py [http://127.0.0.1:8200]"""
import json
import re
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8200") + "/tienda"
fallas = 0


def pedir(ruta, datos=None):
    req = urllib.request.Request(BASE + ruta, json.dumps(datos).encode() if datos is not None else None,
                                 {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, r.read().decode(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), e.headers


def revisar(nombre, bien, detalle=""):
    global fallas
    fallas += not bien
    print(("OK  " if bien else "MAL ") + nombre + ("" if bien else f"  -> {detalle}"))


def carrito(*lineas):
    return json.loads(pedir("/api/carrito", {"lineas": [dict(zip(("sku", "variante", "cantidad"), x)) for x in lineas]})[1])


estado, inicio, cab = pedir("/")
slugs = re.findall(r'/producto/([a-z0-9-]+)"', inicio)
skus = set(re.findall(r"/icono/([A-Z0-9-]+)\.svg", inicio))
revisar("inicio abre", estado == 200 and "default-src 'none'" in cab["Content-Security-Policy"], estado)
revisar("28 productos, cada uno con ícono", len(slugs) == 28 == len(skus), (len(slugs), len(skus)))
revisar("todas las fichas abren", all(pedir(f"/producto/{s}")[0] == 200 for s in slugs))
revisar("todos los íconos son SVG", all(pedir(f"/icono/{s}.svg")[2]["Content-Type"] == "image/svg+xml" for s in skus))
revisar("sin CNC ni cursos", not re.search(r"\bcnc\b|\bcursos?\b", inicio, re.I))
revisar("llavero flexible y caja de MDF ya salen", {"3D-07", "MDF-03"} <= skus and "llavero-flexible-con-nombre" in slugs)
revisar("marcador de alta", "Dar de alta un producto" in inicio and pedir("/alta")[0] == 200)

for n, esperado in {1: "$50", 2: "$85", 3: "$105", 5: "$175", 6: "$180", 11: "$330", 12: "$300", 30: "$750"}.items():
    f = carrito(("3D-01", "", n))["lineas"][0]
    revisar(f"{n} llaveros = {esperado}", f.get("importe") == esperado, f)
revisar("11 llaveros sugiere 12", carrito(("3D-01", "", 11))["lineas"][0].get("consejo") == "Por $300 te llevas 12.")
revisar("renglones repetidos se suman", carrito(("3D-01", "", 1), ("3D-01", "", 1))["subtotal"] == "$85")
revisar("llaveros sin pedido mínimo", all(carrito((s, "", 1))["completo"] for s in ("3D-01", "3D-07")))
otro = ("MDF-01", "10×15 cm · 12 piezas", 1)
revisar("otros sí piden el mínimo", "$120" in (carrito(otro)["aviso"] or ""))
revisar("llavero + otro de $45 pide el mínimo", "$120" in (carrito(("3D-01", "", 1), otro)["aviso"] or ""))
revisar("mínimo de piezas", "20" in carrito(("3D-04", "", 5))["lineas"][0].get("error", ""))
revisar("mínimo combinando modelos", carrito(("NAV-01", "MDF con nombre", 3), ("NAV-01", "MDF con foto", 3))["completo"])
revisar("paquete de 6 adornos cumple el mínimo", carrito(("NAV-01", "Paquete de 6 adornos", 1))["completo"])
revisar("producto inexistente", "error" in carrito(("XX-99", "", 1))["lineas"][0])
revisar("caja con precio provisional", carrito(("MDF-03", "", 1))["subtotal"] == "$150")
for mala in (0, -1, 1.5, 10**6, "x"):
    revisar(f"cantidad {mala!r} rechazada", pedir("/api/carrito", {"lineas": [{"sku": "3D-01", "cantidad": mala}]})[0] == 422)
revisar("404 con página propia", "No encontramos" in pedir("/producto/no-existe")[1])
print("\nTodo bien" if not fallas else f"\n{fallas} fallas")
sys.exit(bool(fallas))
