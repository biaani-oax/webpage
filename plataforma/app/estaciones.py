"""Estaciones de trabajo: ver, encender (Wake-on-LAN) y apagar las máquinas desde el panel.

La plataforma no enciende ni apaga nada por su cuenta: le pide a la API del panel de energía
de la rpi3b (biaani-infra, energia/energia.py), que es la única que manda paquetes mágicos y
apaga por SSH con comando forzado. Aquí solo se hace de intermediario, con la sesión de
administrador y el token CSRF de la plataforma. La rpi3b se alcanza por Tailscale.
"""
import logging
import re

import httpx2 as httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from . import db
from .config import CONFIG, PREFIJO
from .seguridad import requiere_admin, revisar_csrf
from .web import pagina

router = APIRouter(prefix=f"{PREFIJO}/admin/estaciones")
log = logging.getLogger("biaani.estaciones")

NOMBRE = re.compile(r"^[A-Za-z0-9._-]{1,40}$")
SIN_CACHE = {"Cache-Control": "no-store"}


async def _api(metodo: str, ruta: str, espera: float = 12) -> tuple[int, dict]:
    if not CONFIG.energia_url:
        return 503, {"error": "Falta ENERGIA_URL en el .env de la plataforma."}
    try:
        async with httpx.AsyncClient(timeout=espera) as cliente:
            r = await cliente.request(metodo, CONFIG.energia_url + ruta,
                                      headers={"X-Energia": "1", "Accept": "application/json"})
        try:
            return r.status_code, r.json()
        except ValueError:
            return 502, {"error": f"La rpi3b contestó algo que no es JSON (HTTP {r.status_code})."}
    except httpx.HTTPError as err:
        log.warning("energia %s %s: %s", metodo, ruta, err)
        return 504, {"error": "No se pudo hablar con la rpi3b (¿está encendida y en Tailscale?)."}


@router.get("")
async def estaciones(request: Request, u: dict = Depends(requiere_admin)):
    return await pagina(request, "admin/estaciones.html", usuario=u, pestana="estaciones",
                        configurada=bool(CONFIG.energia_url))


@router.get("/estado")
async def estado(u: dict = Depends(requiere_admin)):
    """Lo llama estaciones.js cada pocos segundos: estado de los equipos + último informe de cada uno."""
    codigo, est = await _api("GET", "/api/estado")
    if codigo != 200:
        return JSONResponse({"ok": False, "error": est.get("error", f"HTTP {codigo}")},
                            status_code=200, headers=SIN_CACHE)
    _, inf = await _api("GET", "/api/informe")
    return JSONResponse({"ok": True, "equipos": est.get("equipos", []), "portero": est.get("portero"),
                         "informes": inf.get("informes", {}), "actualizando": inf.get("actualizando", [])},
                        headers=SIN_CACHE)


@router.post("/{accion}/{nombre}")
async def ordenar(request: Request, accion: str, nombre: str, u: dict = Depends(requiere_admin)):
    revisar_csrf(request, request.headers.get("X-CSRF"))
    if accion not in ("encender", "apagar") or not NOMBRE.match(nombre):
        return JSONResponse({"ok": False, "mensaje": "Orden no válida."}, status_code=400)
    codigo, r = await _api("POST", f"/api/{accion}/{nombre}", espera=30)
    mensaje = r.get("mensaje") or r.get("error") or f"HTTP {codigo}"
    await db.anotar(u["correo"], f"estacion_{accion}", equipo=nombre, ok=codigo == 200, mensaje=mensaje[:200])
    log.info("ESTACION %s %s por %s → %s", accion, nombre, u["correo"], codigo)
    return JSONResponse({"ok": codigo == 200, "mensaje": mensaje}, status_code=200 if codigo == 200 else 502)
