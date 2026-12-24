#!/usr/bin/env python3
"""Pruebas de pedidos contra la tienda demo LOCAL. Crean pedidos con el teléfono 951 000 0099 y al final los borran.
Uso: python3 pruebas_pedidos.py [http://127.0.0.1:8200] [contenedor]"""
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

RAIZ = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8200"
CONTENEDOR = sys.argv[2] if len(sys.argv) > 2 else "biaani-tienda-demo"
BASE, TEL = RAIZ + "/tienda", "951 000 0099"
DATOS = Path(__file__).resolve().parent / "datos/archivos"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
fallas, claves = 0, []


def revisar(nombre, bien, detalle=""):
    global fallas
    fallas += not bien
    print(("OK  " if bien else "MAL ") + nombre + ("" if bien else f"  -> {detalle}"))


def abrir(req):
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, r.read().decode(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), e.headers


def pedir(lineas, total, archivos=(), sitio="", **cambios):
    datos = {"clave": str(uuid.uuid4()), "nombre": "Prueba <b>", "telefono": TEL, "entrega": "punto", "notas": "",
             "total": total, "lineas": lineas} | cambios
    claves.append(datos["clave"])
    b, cuerpo = uuid.uuid4().hex, b""
    for campo, valor in (("datos", json.dumps(datos)), ("sitio", sitio)):
        cuerpo += f'--{b}\r\nContent-Disposition: form-data; name="{campo}"\r\n\r\n{valor}\r\n'.encode()
    for nombre, contenido in archivos:
        cuerpo += f'--{b}\r\nContent-Disposition: form-data; name="archivos"; filename="{nombre}"\r\nContent-Type: image/png\r\n\r\n'.encode() + contenido + b"\r\n"
    cuerpo += f"--{b}--\r\n".encode()
    e, t, _ = abrir(urllib.request.Request(BASE + "/api/pedido", cuerpo, {"Content-Type": f"multipart/form-data; boundary={b}"}))
    try:
        return e, json.loads(t)
    except ValueError:
        return e, {"error": t}


def sql(q):
    return subprocess.run(["docker", "exec", "-i", CONTENEDOR, "psql", "-X", "-At", "-U", "biaani", "-d", "biaani_chatbot", "-c", q],
                          capture_output=True, text=True, check=True).stdout.strip()


PAP = {"sku": "PAP-01", "variante": "17×24 cm", "cantidad": 1, "sueltas": 1, "texto": "Feliz <i>cumple</i>"}
LLA = {"sku": "3D-01", "variante": "", "cantidad": 6, "texto": "Ana"}
try:
    clave = str(uuid.uuid4())
    e, r = pedir([PAP | {"archivo": 0}, LLA, LLA | {"texto": "Luis"}], "327.00", [("../../mi foto.png", PNG)], clave=clave)
    revisar("se crea con folio", e == 200 and re.fullmatch(r"P-\d{4}-\d{4,}", r.get("folio", "")), (e, r))
    revisar("enlace de WhatsApp con el folio", r.get("whatsapp", "").startswith("https://wa.me/52") and r["folio"] in r["whatsapp"], r)
    e2, r2 = pedir([PAP | {"archivo": 0}, LLA, LLA | {"texto": "Luis"}], "327.00", [("../../mi foto.png", PNG)], clave=clave)
    revisar("reintentar no duplica", r2 == r, r2)
    revisar("el archivo se guardó, sin salirse de su carpeta", [x.name for x in (DATOS / clave).iterdir()] == ["1.png"] and (DATOS / clave / "1.png").read_bytes() == PNG)
    e, t, cab = abrir(RAIZ + r["seguimiento"])
    revisar("seguimiento", e == 200 and r["folio"] in t and "$327" in t and "mi foto.png" in t and "../" not in t.split("Archivo recibido")[1][:40], e)
    revisar("seguimiento privado: sin nombre ni teléfono, sin caché", "9510000099" not in t and "Prueba &lt;b" not in t and "no-store" in cab["Cache-Control"])
    revisar("el texto del cliente sale escapado", "<i>cumple" not in t and "&lt;i&gt;cumple" in t)
    revisar("no se consulta con el folio", abrir(f"{BASE}/pedido/{r['folio']}")[0] == 404)
    revisar("los archivos no se sirven", all(abrir(f"{BASE}/{u}/{clave}/1.png")[0] == 404 for u in ("datos/archivos", "estatico/../../datos/archivos")))

    antes = sql("SELECT count(*) FROM negocio.pedidos")
    malos = {
        "total distinto": (409, dict(lineas=[PAP], total="1.00")),
        "teléfono corto": (422, dict(lineas=[PAP], total="27.00", telefono="951")),
        "sin nombre": (422, dict(lineas=[PAP], total="27.00", nombre=" ")),
        "entrega inventada": (422, dict(lineas=[PAP], total="27.00", entrega="dron")),
        "carrito vacío": (422, dict(lineas=[], total="0.00")),
        "menos de una docena": (400, dict(lineas=[PAP | {"cantidad": 0}], total="2.00")),
        "otro personalizado bajo el mínimo": (400, dict(lineas=[{"sku": "MDF-01", "variante": "10×15 cm · 12 piezas", "cantidad": 1}], total="45.00")),
        "archivo que no es imagen": (400, dict(lineas=[PAP | {"archivo": 0}], total="27.00", archivos=[("foto.png", b"<html><script>")])),
        "archivo de más de 15 MB": (413, dict(lineas=[PAP | {"archivo": 0}], total="27.00", archivos=[("foto.png", PNG + b"0" * (15 * 2**20))])),
        "archivo que no llegó": (400, dict(lineas=[PAP | {"archivo": 0}], total="27.00")),
        "robot": (400, dict(lineas=[PAP], total="27.00", sitio="http://x")),
    }
    for nombre, (codigo, d) in malos.items():
        e, r = pedir(**d)
        revisar(f"rechaza: {nombre}", e == codigo and isinstance(r.get("error"), str), (e, r))
    revisar("lo rechazado no deja pedidos ni archivos", sql("SELECT count(*) FROM negocio.pedidos") == antes
            and [c for c in claves if (DATOS / c).exists()] == [clave] * 2, antes)
finally:
    # Solo lo creado aquí
    lista = ",".join(f"'{c}'" for c in claves)
    sql(f"DELETE FROM negocio.pedidos WHERE clave_web IN ({lista})")
    sql("DELETE FROM negocio.clientes c WHERE telefono = '9510000099' AND NOT EXISTS (SELECT FROM negocio.pedidos p WHERE p.cliente_id = c.id)")
    for c in set(claves):
        if (DATOS / c).exists():
            for x in (DATOS / c).iterdir():
                x.unlink()
            (DATOS / c).rmdir()
print("\nTodo bien" if not fallas else f"\n{fallas} fallas")
sys.exit(bool(fallas))
