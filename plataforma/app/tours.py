"""Páginas editables desde el panel: el tour del maker space y «Conoce la academia».

Cada una tiene su página pública, sus datos en JSON y su editor (solo admin):

    tour del maker      /plataforma/tour/maker       /plataforma/admin/tour
    conoce la academia  /plataforma/academia         /plataforma/admin/academia

Lo guardado vive en la tabla `ajustes` (tour_maker, academia). Si nunca se ha guardado, o la base no
contesta, se muestra el de ejemplo (app/tour/*.json). Cada guardado deja el anterior en <clave>_previo
para poder deshacerlo, y queda en la bitácora.
"""
import json
import logging
from dataclasses import dataclass
from types import ModuleType

import asyncpg
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, Response

from . import academia_datos, db, tour_datos
from .config import PREFIJO
from .seguridad import CSP, requiere_admin, revisar_csrf
from .tour_datos import ErrorTour, limpiar_svg
from .web import pagina

log = logging.getLogger("biaani.tours")
router = APIRouter()
SIN_CACHE = {"Cache-Control": "no-store"}
# Las páginas públicas pueden mostrar videos de YouTube (sin cookies) y la página las puede incrustar.
CSP_PUBLICA = CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'") + \
    "; frame-src https://www.youtube-nocookie.com; media-src 'self' https:"


@dataclass(frozen=True)
class Pagina:
    clave: str            # en la tabla ajustes
    publica: str          # ruta pública (sin PREFIJO)
    admin: str            # ruta del editor (sin PREFIJO)
    datos: ModuleType     # módulo con ejemplo(), revisar(), pendientes()
    plantilla: str
    plantilla_admin: str
    pestana: str
    contar: str           # la lista que se cuenta en la bitácora
    archivo: str          # nombre de la copia descargada


PAGINAS = (
    Pagina("tour_maker", "/tour/maker", "/admin/tour", tour_datos, "tour_maker.html", "admin/tour.html",
           "tour", "maquinas", "tour-maker.json"),
    Pagina("academia", "/academia", "/admin/academia", academia_datos, "academia.html", "admin/academia.html",
           "academia", "bloques", "conoce-academia.json"),
)


async def _actual(p: Pagina) -> tuple[dict, bool]:
    """(datos, guardado). Si la base no contesta, el de ejemplo: la página pública nunca se cae por eso."""
    try:
        guardado = await db.ajuste(p.clave)
    except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError, AttributeError) as err:
        log.warning("%s: base sin conexión (%s), muestro el de ejemplo", p.clave, err.__class__.__name__)
        guardado = None
    if guardado:
        try:
            return p.datos.revisar(guardado), True
        except ErrorTour as err:
            log.warning("%s guardado inválido (%s), muestro el de ejemplo", p.clave, err)
    return p.datos.revisar(p.datos.ejemplo()), False


def _error(err: Exception) -> JSONResponse:
    return JSONResponse({"ok": False, "mensaje": str(err)}, status_code=400)


async def _cuerpo(request: Request) -> dict:
    revisar_csrf(request, request.headers.get("X-CSRF"))
    try:
        return await request.json()
    except (ValueError, UnicodeDecodeError):
        raise ErrorTour("Lo que llegó no es JSON.") from None


def _rutas(p: Pagina) -> None:
    previo = f"{p.clave}_previo"

    def respuesta(datos: dict, **extra) -> JSONResponse:
        return JSONResponse({"ok": True, "datos": datos, "pendientes": list(p.datos.pendientes(datos)), **extra},
                            headers=SIN_CACHE)

    @router.get(PREFIJO + p.publica, name=f"{p.clave}_publica")
    async def publica(request: Request):
        datos, _ = await _actual(p)
        resp = await pagina(request, p.plantilla, datos=datos)
        resp.headers["Content-Security-Policy"] = CSP_PUBLICA
        resp.headers["X-Frame-Options"] = "SAMEORIGIN"
        return resp

    @router.get(PREFIJO + p.publica + "/datos", name=f"{p.clave}_datos")
    async def datos_json():
        datos, _ = await _actual(p)
        return JSONResponse(datos, headers=SIN_CACHE)

    @router.get(PREFIJO + p.admin, name=f"{p.clave}_editor")
    async def editor(request: Request, u: dict = Depends(requiere_admin)):
        datos, guardado = await _actual(p)
        d = p.datos
        return await pagina(request, p.plantilla_admin, usuario=u, pestana=p.pestana, datos=datos,
                            guardado=guardado, hay_previo=bool(await db.ajuste(previo)),
                            pendientes=list(d.pendientes(datos)),
                            opciones={k: getattr(d, k) for k in ("TIPOS", "DIBUJOS", "COLORES", "ICONOS") if hasattr(d, k)})

    @router.post(PREFIJO + p.admin + "/guardar", name=f"{p.clave}_guardar")
    async def guardar(request: Request, u: dict = Depends(requiere_admin)):
        try:
            nuevo = p.datos.revisar(await _cuerpo(request))
        except ErrorTour as err:
            return _error(err)
        anterior = await db.ajuste(p.clave)
        if anterior:
            await db.guardar_ajuste(previo, anterior, u["correo"])
        await db.guardar_ajuste(p.clave, nuevo, u["correo"])
        await db.anotar(u["correo"], f"{p.clave}_guardar", **{p.contar: len(nuevo[p.contar])})
        log.info("%s guardado por %s", p.clave, u["correo"])
        return respuesta(nuevo, mensaje="Guardado. Ya se ve así en la página.")

    @router.post(PREFIJO + p.admin + "/deshacer", name=f"{p.clave}_deshacer")
    async def deshacer(request: Request, u: dict = Depends(requiere_admin)):
        revisar_csrf(request, request.headers.get("X-CSRF"))
        anterior = await db.ajuste(previo)
        if not anterior:
            return _error(ErrorTour("No hay un guardado anterior."))
        actual = await db.ajuste(p.clave)
        await db.guardar_ajuste(p.clave, anterior, u["correo"])
        if actual:
            await db.guardar_ajuste(previo, actual, u["correo"])     # deshacer otra vez = rehacer
        await db.anotar(u["correo"], f"{p.clave}_deshacer")
        return respuesta(p.datos.revisar(anterior), mensaje="Volvió el guardado anterior.")

    @router.post(PREFIJO + p.admin + "/ejemplo", name=f"{p.clave}_ejemplo")
    async def ejemplo(request: Request, u: dict = Depends(requiere_admin)):
        """No guarda: solo regresa el de ejemplo al editor, para que decidas si lo guardas."""
        revisar_csrf(request, request.headers.get("X-CSRF"))
        return respuesta(p.datos.revisar(p.datos.ejemplo()))

    @router.post(PREFIJO + p.admin + "/svg", name=f"{p.clave}_svg")
    async def svg(request: Request, u: dict = Depends(requiere_admin)):
        """Limpia un SVG subido para verlo antes de guardar."""
        try:
            cuerpo = await _cuerpo(request)
            return JSONResponse({"ok": True, "svg": limpiar_svg(cuerpo.get("svg", ""))}, headers=SIN_CACHE)
        except ErrorTour as err:
            return _error(err)

    @router.get(PREFIJO + p.admin + "/exportar", name=f"{p.clave}_exportar")
    async def exportar(u: dict = Depends(requiere_admin)):
        datos, _ = await _actual(p)
        return Response(json.dumps(datos, ensure_ascii=False, indent=2), media_type="application/json",
                        headers={"Content-Disposition": f'attachment; filename="{p.archivo}"', **SIN_CACHE})


for _p in PAGINAS:
    _rutas(_p)
