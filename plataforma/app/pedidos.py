"""Pedidos: la plataforma NO guarda pedidos. La fuente de verdad es una hoja de Google Sheets.

Esta pestaña es solo una "ventana" (wrapper) a esa hoja: lee las filas, agrega, edita y borra
usando la API de Google Sheets v4. Lo que edites en la hoja directamente aparece aquí al recargar,
y lo que hagas aquí se ve en la hoja al instante.

┌─────────────────────────────── DÓNDE SE CONECTA LA HOJA ───────────────────────────────┐
│ 1. PEDIDOS_HOJA en plataforma/.env  →  el enlace (o solo el ID) de tu hoja de Google.  │
│    Ejemplo (NO funciona, es de muestra):                                               │
│      PEDIDOS_HOJA=https://docs.google.com/spreadsheets/d/ID_DE_TU_HOJA_AQUI/edit       │
│    Lo pone ./instalar.sh --pedidos-hoja URL                                            │
│ 2. PEDIDOS_PESTANA  →  nombre de la pestaña dentro de la hoja (por defecto "Pedidos").  │
│ 3. GOOGLE_CUENTA_SERVICIO  →  ruta al .json de la cuenta de servicio de Google Cloud.   │
│    Lo copia ./instalar.sh --cuenta-servicio /ruta/llave.json a plataforma/datos/.      │
│    Comparte la hoja con el correo de esa cuenta (…@….iam.gserviceaccount.com) como      │
│    Editor. Guía completa: docs/pedidos-google-sheets.md                                │
└────────────────────────────────────────────────────────────────────────────────────────┘

Mientras falte algo de eso, la pestaña funciona en MODO EJEMPLO: unos pedidos de muestra en memoria
(se pierden al reiniciar) para que puedas ver y probar la pantalla.

Cómo está organizada la hoja:
  - La fila 1 son los encabezados. Las columnas las decides tú en la hoja: el formulario de la
    plataforma se arma solo con esos encabezados (agrega una columna en la hoja y aparece aquí).
  - La primera columna debe ser "Folio": un identificador único por pedido. La plataforma lo pone
    sola al registrar (P-251211-3F9A) y lo usa para editar y borrar la fila correcta aunque alguien
    haya movido o borrado filas en la hoja mientras tanto.
"""
import asyncio
import base64
import json
import logging
import os
import re
import secrets
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

import httpx2 as httpx
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

from .config import CONFIG, RAIZ
from .web import ZONA

log = logging.getLogger("biaani.pedidos")

API = "https://sheets.googleapis.com/v4/spreadsheets"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ALCANCE = "https://www.googleapis.com/auth/spreadsheets"     # leer y escribir hojas (solo las compartidas con la cuenta)

# Columnas con las que se crea la hoja si está vacía (y las del modo ejemplo).
# Puedes cambiarlas, quitarlas o agregar más directamente en la hoja; solo deja "Folio" primero.
COLUMNAS_INICIALES = ["Folio", "Fecha", "Cliente", "Teléfono", "Producto", "Cantidad", "Total",
                      "Estado", "Notas"]
ESTADOS_SUGERIDOS = ["Nuevo", "Confirmado", "En producción", "Listo", "Entregado", "Cancelado"]
MAX_COLUMNAS = 26          # A..Z
MAX_TEXTO = 1000


class ErrorHoja(Exception):
    """Algo falló al hablar con Google Sheets. El mensaje se muestra tal cual a la administradora."""


# ---------- configuración ----------

def id_de_hoja(valor: str) -> str:
    """Acepta el enlace completo de la hoja o solo su ID."""
    valor = (valor or "").strip()
    m = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", valor)
    if m:
        return m.group(1)
    return valor if re.fullmatch(r"[A-Za-z0-9_-]{20,}", valor) else ""


@dataclass(frozen=True)
class Ajustes:
    hoja_id: str
    pestana: str
    llave: Path | None

    @property
    def enlace(self) -> str:
        return f"https://docs.google.com/spreadsheets/d/{self.hoja_id}/edit" if self.hoja_id else ""


def _leer_ajustes() -> Ajustes:
    # ↓↓↓ AQUÍ entra el enlace de la hoja de pedidos (variable PEDIDOS_HOJA de plataforma/.env) ↓↓↓
    hoja = id_de_hoja(os.getenv("PEDIDOS_HOJA", ""))
    pestana = (os.getenv("PEDIDOS_PESTANA") or "Pedidos").strip()
    # ↓↓↓ AQUÍ entra la llave de la cuenta de servicio (GOOGLE_CUENTA_SERVICIO, fuera del repo) ↓↓↓
    ruta = (os.getenv("GOOGLE_CUENTA_SERVICIO") or "").strip()
    llave = Path(ruta) if ruta else RAIZ / "datos" / "cuenta-servicio.json"
    return Ajustes(hoja, pestana, llave if llave.is_file() else None)


AJUSTES = _leer_ajustes()


def modo_ejemplo() -> bool:
    return not (AJUSTES.hoja_id and AJUSTES.llave)


def que_falta() -> list[str]:
    falta = []
    if not AJUSTES.hoja_id:
        falta.append("PEDIDOS_HOJA (el enlace de la hoja)")
    if not AJUSTES.llave:
        falta.append("GOOGLE_CUENTA_SERVICIO (la llave .json de la cuenta de servicio)")
    return falta


def correo_cuenta_servicio() -> str | None:
    """El correo con el que hay que compartir la hoja (sale del .json, no es secreto)."""
    try:
        return json.loads(AJUSTES.llave.read_text())["client_email"] if AJUSTES.llave else None
    except Exception:
        return None


# ---------- acceso a Google (cuenta de servicio, sin librerías extra) ----------

def _b64(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode()


_token: dict = {"valor": None, "vence": 0.0}
_candado = asyncio.Lock()


async def _token_acceso(cli: httpx.AsyncClient) -> str:
    """Token de 1 hora firmado con la llave de la cuenta de servicio (OAuth 2.0 JWT bearer)."""
    async with _candado:
        if _token["valor"] and time.time() < _token["vence"] - 60:
            return _token["valor"]
        try:
            info = json.loads(AJUSTES.llave.read_text())
            llave = serialization.load_pem_private_key(info["private_key"].encode(), password=None)
        except Exception as e:
            raise ErrorHoja("No pude leer la llave de la cuenta de servicio (GOOGLE_CUENTA_SERVICIO). "
                            "¿Es el .json que descargaste de Google Cloud?") from e
        ahora = int(time.time())
        cabeza = _b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
        cuerpo = _b64(json.dumps({"iss": info["client_email"], "scope": ALCANCE, "aud": TOKEN_URL,
                                  "iat": ahora, "exp": ahora + 3600}).encode())
        firma = llave.sign(f"{cabeza}.{cuerpo}".encode(), padding.PKCS1v15(), hashes.SHA256())
        r = await cli.post(TOKEN_URL, data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                                            "assertion": f"{cabeza}.{cuerpo}.{_b64(firma)}"})
        if r.status_code != 200:
            log.warning("Google rechazó la cuenta de servicio: %s %s", r.status_code, r.text[:300])
            raise ErrorHoja("Google no aceptó la cuenta de servicio. Revisa que la llave siga activa "
                            "y que la API de Google Sheets esté habilitada en tu proyecto.")
        d = r.json()
        _token.update(valor=d["access_token"], vence=time.time() + int(d.get("expires_in", 3600)))
        return _token["valor"]


async def _llamar(metodo: str, ruta: str, **kw) -> dict:
    async with httpx.AsyncClient(timeout=10.0) as cli:
        try:
            token = await _token_acceso(cli)
            r = await cli.request(metodo, f"{API}/{AJUSTES.hoja_id}{ruta}",
                                  headers={"Authorization": f"Bearer {token}"}, **kw)
        except httpx.HTTPError as e:
            raise ErrorHoja("No hay conexión con Google Sheets. Inténtalo en un momento.") from e
    if r.status_code in (401, 403):
        raise ErrorHoja(f"La hoja no está compartida con {correo_cuenta_servicio() or 'la cuenta de servicio'} "
                        "como Editor (o la API de Sheets no está habilitada).")
    if r.status_code == 404:
        raise ErrorHoja("Google no encuentra la hoja: revisa PEDIDOS_HOJA en plataforma/.env.")
    if r.status_code == 400 and "Unable to parse range" in r.text:
        raise ErrorHoja(f"La hoja no tiene una pestaña llamada «{AJUSTES.pestana}» (PEDIDOS_PESTANA).")
    if r.status_code >= 400:
        log.warning("Sheets %s %s → %s %s", metodo, ruta, r.status_code, r.text[:300])
        raise ErrorHoja(f"Google Sheets respondió con un error ({r.status_code}).")
    return r.json() if r.content else {}


def _rango_simple(celda: str) -> str:
    """'Pedidos'!A2:Z2 (las comillas permiten espacios y acentos en el nombre de la pestaña)."""
    return "'" + AJUSTES.pestana.replace("'", "''") + "'!" + celda


def _rango(desde: str, hasta: str = "") -> str:
    """El mismo rango, escapado para ir en la URL."""
    return quote(_rango_simple(desde + (f":{hasta}" if hasta else "")), safe="")


def _letra(n: int) -> str:
    return chr(ord("A") + n - 1)


# ---------- modo ejemplo (en memoria) ----------

_ejemplo: list[list[str]] = [
    COLUMNAS_INICIALES,
    ["P-251201-A1B2", "2025-12-01", "Escuela Primaria Benito Juárez", "951 123 4567", "Kit de robótica", "4", "3200", "Entregado", "Factura enviada"],
    ["P-251205-C3D4", "2025-12-05", "Mariana López", "951 765 4321", "Llavero grabado en láser", "30", "1350", "En producción", "Logo en PNG por WhatsApp"],
    ["P-251209-E5F6", "2025-12-09", "Taller Guelaguetza", "", "Impresión 3D de piezas", "12", "960", "Nuevo", ""],
]


# ---------- operaciones (las que usa admin.py) ----------

@dataclass
class Tabla:
    columnas: list[str]
    filas: list[dict]          # {"n": número de fila en la hoja, "folio": str, "valores": [..]}


async def leer() -> Tabla:
    if modo_ejemplo():
        valores = [list(f) for f in _ejemplo]
    else:
        d = await _llamar("GET", f"/values/{_rango('A1', _letra(MAX_COLUMNAS))}",
                          params={"valueRenderOption": "FORMATTED_VALUE"})
        valores = d.get("values", [])
        if not valores:                       # hoja vacía: le ponemos los encabezados
            await _escribir_fila(1, COLUMNAS_INICIALES)
            valores = [COLUMNAS_INICIALES]
    columnas = [c.strip() or f"Columna {_letra(i + 1)}" for i, c in enumerate(valores[0])]
    filas = []
    for i, fila in enumerate(valores[1:], start=2):
        fila = (fila + [""] * len(columnas))[:len(columnas)]
        if any(str(v).strip() for v in fila):
            filas.append({"n": i, "folio": str(fila[0]).strip(), "valores": fila})
    return Tabla(columnas, filas)


def hoy() -> str:
    return datetime.now(ZONA).date().isoformat()


def nuevo_folio() -> str:
    return f"P-{datetime.now(ZONA):%y%m%d}-{secrets.token_hex(2).upper()}"


def limpiar(columnas: list[str], form) -> list[str]:
    """Valores del formulario en el orden de las columnas. Quita saltos raros y recorta."""
    vals = []
    for i in range(len(columnas)):
        v = str(form.get(f"c{i}") or "").replace("\r\n", "\n").strip()[:MAX_TEXTO]
        vals.append(v)
    return vals


async def _escribir_fila(n: int, valores: list[str]) -> None:
    await _llamar("PUT", f"/values/{_rango(f'A{n}', f'{_letra(len(valores))}{n}')}",
                  params={"valueInputOption": "USER_ENTERED"}, json={"values": [valores]})


async def _buscar(folio: str) -> tuple[Tabla, dict]:
    """Relee la hoja y ubica el pedido por folio (no por número de fila: pudo haber cambiado)."""
    t = await leer()
    for f in t.filas:
        if f["folio"] and f["folio"] == folio:
            return t, f
    raise ErrorHoja(f"No encontré el pedido {folio}: quizá lo borraron o cambiaron en la hoja. Recarga la lista.")


async def agregar(valores: list[str]) -> str:
    if not valores[0]:
        valores[0] = nuevo_folio()
    if modo_ejemplo():
        _ejemplo.append(valores)
        return valores[0]
    t = await leer()
    if any(f["folio"] == valores[0] for f in t.filas):
        raise ErrorHoja(f"Ya existe un pedido con el folio {valores[0]}.")
    await _llamar("POST", f"/values/{_rango('A1')}:append",
                  params={"valueInputOption": "USER_ENTERED", "insertDataOption": "INSERT_ROWS"},
                  json={"values": [valores]})
    return valores[0]


async def editar(folio: str, valores: list[str]) -> int:
    """Escribe SOLO las celdas que cambiaron: así no se pisan fórmulas (ej. Total = Cantidad × Precio)
    ni lo que otra persona haya cambiado en otras columnas de la hoja. Regresa cuántas cambió."""
    valores[0] = folio                         # el folio no se cambia desde aquí
    if modo_ejemplo():
        for i, f in enumerate(_ejemplo[1:], start=1):
            if f[0] == folio:
                cambios = sum(a != b for a, b in zip(f, valores))
                _ejemplo[i] = valores
                return cambios
        raise ErrorHoja(f"No encontré el pedido {folio}.")
    _, fila = await _buscar(folio)
    datos = [{"range": _rango_simple(f"{_letra(i + 1)}{fila['n']}"), "values": [[v]]}
             for i, v in enumerate(valores) if i and v != str(fila["valores"][i])]
    if datos:
        await _llamar("POST", "/values:batchUpdate",
                      json={"valueInputOption": "USER_ENTERED", "data": datos})
    return len(datos)


async def borrar(folio: str) -> None:
    if modo_ejemplo():
        for i, f in enumerate(_ejemplo[1:], start=1):
            if f[0] == folio:
                del _ejemplo[i]
                return
        raise ErrorHoja(f"No encontré el pedido {folio}.")
    _, fila = await _buscar(folio)
    meta = await _llamar("GET", "", params={"fields": "sheets.properties(sheetId,title)"})
    hoja = next((s["properties"]["sheetId"] for s in meta.get("sheets", [])
                 if s["properties"]["title"] == AJUSTES.pestana), None)
    if hoja is None:
        raise ErrorHoja(f"La hoja no tiene una pestaña llamada «{AJUSTES.pestana}».")
    await _llamar("POST", ":batchUpdate", json={"requests": [{"deleteDimension": {"range": {
        "sheetId": hoja, "dimension": "ROWS", "startIndex": fila["n"] - 1, "endIndex": fila["n"]}}}]})


# ---------- ayuda para el formulario ----------

def tipo_campo(columna: str, valor: str = "") -> str:
    """Qué control mostrar según el nombre de la columna (sin configurar nada)."""
    c = columna.lower()
    if c.startswith("fecha") or c.startswith("entrega"):
        # Calendario solo si el valor viene como 2025-12-11 (o vacío); si la hoja usa otro formato
        # (11/12/2025) se deja como texto para no perder el dato al guardar.
        return "date" if not valor or re.fullmatch(r"\d{4}-\d{2}-\d{2}", valor) else "texto"
    if "tel" in c or "whatsapp" in c or "celular" in c:
        return "tel"
    if "correo" in c or "email" in c:
        return "email"
    if any(p in c for p in ("total", "precio", "cantidad", "anticipo", "monto", "importe", "saldo")):
        return "numero"        # texto con teclado numérico: acepta "$1,350.00" tal como lo muestra la hoja
    if any(p in c for p in ("nota", "comentario", "descripción", "descripcion", "detalle")):
        return "texto-largo"
    if c in ("estado", "estatus"):
        return "estado"
    return "texto"
