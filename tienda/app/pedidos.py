"""Crear y seguir pedidos. Los precios y el folio los pone la base (publico.crear_pedido)."""
import json
import os
import re
import shutil
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Literal
from uuid import UUID

import asyncpg
from pydantic import BaseModel, Field, field_validator

from . import catalogo as cat

CARPETA = Path(__file__).resolve().parent.parent / "datos/archivos"       # fuera de git y nunca se sirve
MAX_ARCHIVO = 15 * 1024 * 1024
MAX_ENVIO = 90 * 1024 * 1024          # Cloudflare corta en 100 MB
ENTREGAS = {"recoger": "Recoger en el local", "domicilio": "DiDi moto (el viaje lo pagas tú)",
            "punto": "OXXO de 5 Señores, viernes 4 pm"}


class NoSePudo(Exception):
    """El mensaje se le muestra al cliente."""
    def __init__(self, mensaje: str, codigo: int = 400):
        super().__init__(mensaje)
        self.codigo = codigo


class LineaPedido(cat.Linea):
    texto: str = Field("", max_length=300)
    archivo: int | None = Field(None, ge=0, lt=50)      # número del archivo que viene en el mismo envío


class Pedido(BaseModel):
    clave: UUID
    nombre: str = Field(min_length=2, max_length=80)
    telefono: str = Field(max_length=25)
    entrega: Literal["recoger", "domicilio", "punto"]
    notas: str = Field("", max_length=500)
    total: str = Field(max_length=20)
    lineas: list[LineaPedido] = Field(min_length=1, max_length=50)

    @field_validator("nombre", "notas", mode="before")
    @classmethod
    def limpio(cls, v):
        return " ".join(v.split()) if isinstance(v, str) else v

    @field_validator("telefono")
    @classmethod
    def diez(cls, v):
        n = re.sub(r"\D", "", v)
        if not re.fullmatch(r"(52|521)?[1-9]\d{9}", n):
            raise ValueError("teléfono")
        return n[-10:]


def tipo_real(cabeza: bytes) -> tuple[str, str] | None:
    """(tipo, extensión) según el contenido; el nombre y el tipo que declara el navegador no cuentan."""
    if cabeza.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", "png"
    if cabeza.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", "jpg"
    if cabeza[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif", "gif"
    if cabeza[:4] == b"RIFF" and cabeza[8:12] == b"WEBP":
        return "image/webp", "webp"
    if cabeza[4:8] == b"ftyp" and cabeza[8:12] in (b"heic", b"heix", b"mif1", b"msf1", b"avif"):
        return "image/heic", "heic"
    if cabeza.startswith(b"%PDF-"):
        return "application/pdf", "pdf"
    if re.match(rb"(\xef\xbb\xbf)?\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)", cabeza) and b"<svg" in cabeza:
        return "image/svg+xml", "svg"
    return None


# Freno por conexión: suficiente para una persona, molesto para un robot
_intentos: dict[str, deque] = defaultdict(deque)


def frenar(quien: str, ventana: int = 600) -> None:
    maximo = int(os.getenv("TIENDA_MAX_PEDIDOS", "8"))        # envíos por conexión cada 10 minutos
    ahora = time.monotonic()
    for k in [k for k, v in _intentos.items() if not v or v[-1] < ahora - ventana]:
        del _intentos[k]
    cola = _intentos[quien]
    while cola and cola[0] < ahora - ventana:
        cola.popleft()
    if len(cola) >= maximo:
        raise NoSePudo("Van muchos pedidos seguidos. Espera unos minutos o escríbenos por WhatsApp.", 429)
    cola.append(ahora)


async def crear(p: Pedido, archivos: list) -> tuple[str, str]:
    """(folio, token). `archivos` son los UploadFile, en el orden en que los numera cada renglón."""
    cuenta = await cat.calcular([(x.sku, x.variante, x.cantidad, x.sueltas) for x in p.lineas])
    if not cuenta["completo"]:
        raise NoSePudo(cuenta["aviso"] or next((f["error"] for f in cuenta["lineas"] if f.get("error")), "Revisa tu carrito."))
    if cuenta["total"] != p.total:
        raise NoSePudo("Los precios cambiaron mientras comprabas. Revisa el total y vuelve a enviarlo.", 409)

    carpeta = CARPETA / str(p.clave)
    nueva = not carpeta.exists()
    lineas = []
    try:
        for x in p.lineas:
            fila = x.model_dump(exclude={"archivo"})
            if x.archivo is not None:
                if x.archivo >= len(archivos):
                    raise NoSePudo("Faltó un archivo. Vuelve a intentarlo.")
                a = archivos[x.archivo]
                datos = await a.read(MAX_ARCHIVO + 1)
                await a.seek(0)
                nombre = Path(a.filename or "archivo").name[:120]
                tipo = tipo_real(datos[:1024])
                if len(datos) > MAX_ARCHIVO:
                    raise NoSePudo(f"«{nombre}» pesa más de 15 MB. Quítalo y mándalo después por WhatsApp.", 413)
                if not tipo:
                    raise NoSePudo(f"«{nombre}» no es una imagen, PDF ni SVG. Quítalo y mándalo después por WhatsApp.")
                carpeta.mkdir(parents=True, exist_ok=True, mode=0o700)
                destino = carpeta / f"{len(lineas) + 1}.{tipo[1]}"
                destino.write_bytes(datos)
                fila["archivo"] = {"ruta": str(destino.relative_to(CARPETA)), "nombre": nombre, "tipo": tipo[0], "bytes": len(datos)}
            lineas.append(fila)
        datos = p.model_dump(mode="json", exclude={"lineas"}) | {"lineas": lineas}
        return await cat.crear_pedido(json.dumps(datos))
    except BaseException as e:
        # Un reintento de un pedido que sí se creó no debe borrar sus archivos
        if nueva:
            shutil.rmtree(carpeta, ignore_errors=True)
        if isinstance(e, asyncpg.RaiseError) or getattr(e, "sqlstate", "") == "P0002":
            raise NoSePudo("Algo cambió en la tienda mientras comprabas. Recarga la página y vuelve a intentarlo.", 409) from e
        raise


PASOS = [("cotizacion", "Recibido"), ("vista_previa", "Vista previa"), ("esperando_anticipo", "Aprobado"),
         ("en_produccion", "En producción"), ("listo", "Listo"), ("entregado", "Entregado")]


async def seguir(token: str) -> dict | None:
    s = await cat.seguir_pedido(token) if re.fullmatch(r"[0-9a-f]{32}", token) else None
    if not s:
        return None
    codigos = [c for c, _ in PASOS]
    aqui = codigos.index(s["estado"]) if s["estado"] in codigos else -1
    s["pasos"] = [{"nombre": n, "hecho": i < aqui, "aqui": i == aqui} for i, (c, n) in enumerate(PASOS)]
    s["entrega"] = ENTREGAS.get(s["entrega"], "Por acordar")
    return s
