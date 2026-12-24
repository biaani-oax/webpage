"""Tour del maker space: la página pública y su editor en el panel de administración.

- /plataforma/tour/maker          tour público (lo abre «Conoce el Maker Space» en la página)
- /plataforma/tour/maker/datos    el mismo tour en JSON
- /plataforma/admin/tour          editor: fichas, dibujos SVG, mover y cambiar tamaño (solo admin)

El tour vive en la tabla `ajustes` (clave tour_maker). Si nunca se ha guardado, o la base no
contesta, se muestra el de ejemplo (app/tour/maker.json). Cada guardado deja el anterior en
tour_maker_previo para poder deshacerlo, y queda en la bitácora.
"""
import json
import logging

import asyncpg
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, Response

from . import db
from .config import PREFIJO
from .seguridad import CSP, requiere_admin, revisar_csrf
from .tour_datos import TIPOS, ErrorTour, ejemplo, limpiar_svg, pendientes, revisar
from .web import pagina

log = logging.getLogger("biaani.tour")
router = APIRouter()

CLAVE, PREVIO = "tour_maker", "tour_maker_previo"
SIN_CACHE = {"Cache-Control": "no-store"}
# El tour público puede mostrar videos de YouTube (sin cookies) y lo puede incrustar la página.
CSP_TOUR = CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'") + \
    "; frame-src https://www.youtube-nocookie.com; media-src 'self' https:"


async def _actual() -> tuple[dict, bool]:
    """(tour, guardado). Si la base no contesta, el de ejemplo: la página pública nunca se cae por eso."""
    try:
        guardado = await db.ajuste(CLAVE)
    except (OSError, asyncpg.PostgresError, asyncpg.InterfaceError, AttributeError) as err:
        log.warning("tour: base sin conexión (%s), muestro el de ejemplo", err.__class__.__name__)
        guardado = None
    if guardado:
        try:
            return revisar(guardado), True
        except ErrorTour as err:
            log.warning("tour guardado inválido (%s), muestro el de ejemplo", err)
    return revisar(ejemplo()), False


# ---------- público ----------

@router.get(f"{PREFIJO}/tour/maker")
async def tour(request: Request):
    datos, _ = await _actual()
    resp = await pagina(request, "tour_maker.html", datos=datos)
    resp.headers["Content-Security-Policy"] = CSP_TOUR
    resp.headers["X-Frame-Options"] = "SAMEORIGIN"
    return resp


@router.get(f"{PREFIJO}/tour/maker/datos")
async def tour_datos():
    datos, _ = await _actual()
    return JSONResponse(datos, headers=SIN_CACHE)


# ---------- editor (solo admin) ----------

@router.get(f"{PREFIJO}/admin/tour")
async def editor(request: Request, u: dict = Depends(requiere_admin)):
    datos, guardado = await _actual()
    hay_previo = bool(await db.ajuste(PREVIO))
    return await pagina(request, "admin/tour.html", usuario=u, pestana="tour", datos=datos,
                        guardado=guardado, hay_previo=hay_previo, tipos=TIPOS,
                        pendientes=list(pendientes(datos)))


async def _cuerpo(request: Request) -> dict:
    revisar_csrf(request, request.headers.get("X-CSRF"))
    try:
        return await request.json()
    except (ValueError, UnicodeDecodeError):
        raise ErrorTour("Lo que llegó no es JSON.") from None


def _respuesta_error(err: Exception) -> JSONResponse:
    return JSONResponse({"ok": False, "mensaje": str(err)}, status_code=400)


@router.post(f"{PREFIJO}/admin/tour/guardar")
async def guardar(request: Request, u: dict = Depends(requiere_admin)):
    try:
        nuevo = revisar(await _cuerpo(request))
    except ErrorTour as err:
        return _respuesta_error(err)
    anterior = await db.ajuste(CLAVE)
    if anterior:
        await db.guardar_ajuste(PREVIO, anterior, u["correo"])
    await db.guardar_ajuste(CLAVE, nuevo, u["correo"])
    await db.anotar(u["correo"], "tour_guardar", maquinas=len(nuevo["maquinas"]))
    log.info("TOUR guardado por %s (%d máquinas)", u["correo"], len(nuevo["maquinas"]))
    return JSONResponse({"ok": True, "mensaje": "Guardado. Ya se ve así en el tour.", "datos": nuevo,
                         "pendientes": list(pendientes(nuevo))}, headers=SIN_CACHE)


@router.post(f"{PREFIJO}/admin/tour/deshacer")
async def deshacer(request: Request, u: dict = Depends(requiere_admin)):
    revisar_csrf(request, request.headers.get("X-CSRF"))
    previo = await db.ajuste(PREVIO)
    if not previo:
        return JSONResponse({"ok": False, "mensaje": "No hay un guardado anterior."}, status_code=400)
    actual = await db.ajuste(CLAVE)
    await db.guardar_ajuste(CLAVE, previo, u["correo"])
    if actual:
        await db.guardar_ajuste(PREVIO, actual, u["correo"])   # deshacer otra vez = rehacer
    await db.anotar(u["correo"], "tour_deshacer")
    datos = revisar(previo)
    return JSONResponse({"ok": True, "mensaje": "Volvió el guardado anterior.", "datos": datos,
                         "pendientes": list(pendientes(datos))}, headers=SIN_CACHE)


@router.post(f"{PREFIJO}/admin/tour/ejemplo")
async def volver_al_ejemplo(request: Request, u: dict = Depends(requiere_admin)):
    """No guarda: solo regresa el tour de ejemplo al editor, para que decidas si lo guardas."""
    revisar_csrf(request, request.headers.get("X-CSRF"))
    datos = revisar(ejemplo())
    return JSONResponse({"ok": True, "datos": datos, "pendientes": list(pendientes(datos))}, headers=SIN_CACHE)


@router.post(f"{PREFIJO}/admin/tour/svg")
async def revisar_svg(request: Request, u: dict = Depends(requiere_admin)):
    """Limpia un SVG subido para verlo en el plano antes de guardar."""
    try:
        cuerpo = await _cuerpo(request)
        return JSONResponse({"ok": True, "svg": limpiar_svg(cuerpo.get("svg", ""))}, headers=SIN_CACHE)
    except ErrorTour as err:
        return _respuesta_error(err)


@router.get(f"{PREFIJO}/admin/tour/exportar")
async def exportar(u: dict = Depends(requiere_admin)):
    datos, _ = await _actual()
    return Response(json.dumps(datos, ensure_ascii=False, indent=2), media_type="application/json",
                    headers={"Content-Disposition": 'attachment; filename="tour-maker.json"', **SIN_CACHE})
