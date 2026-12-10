"""Chat flotante de la página: un canal más del bot ("web"), igual que WhatsApp y Telegram.

Navegador ──► /plataforma/chat-web/enviar ──► bot (127.0.0.1:8000/web/mensaje, con llave)
Cada visitante se reconoce con una cookie al azar (no por IP: en una escuela o una casa
muchas personas comparten IP y verían la conversación de otro).

Las conversaciones web sin mensajes en 30 días las borra el bot (WEB_RETENCION_DIAS).
Pendiente: si la persona sigue por WhatsApp/Telegram, pasar su conversación web a ese número.
"""
import logging
import re
import secrets

import httpx2 as httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from . import chats
from .config import CONFIG, PREFIJO

router = APIRouter(prefix=f"{PREFIJO}/chat-web")
log = logging.getLogger("biaani.chatweb")

COOKIE = "biaani_visitante"
DURACION = 30 * 24 * 3600             # 30 días desde el último mensaje (el bot borra las conversaciones
                                      # web sin actividad en WEB_RETENCION_DIAS = 30)
MAX_TEXTO = 1000
_FORMATO = re.compile(r"^[A-Za-z0-9_-]{24,64}$")


def _visitante(request: Request) -> tuple[str, bool]:
    v = request.cookies.get(COOKIE, "")
    if _FORMATO.match(v):
        return v, False
    return "w-" + secrets.token_urlsafe(24), True


def _con_cookie(resp: JSONResponse, visitante: str, nuevo: bool, renovar: bool = False) -> JSONResponse:
    if nuevo or renovar:
        resp.set_cookie(COOKIE, visitante, max_age=DURACION, path=f"{PREFIJO}/chat-web",
                        httponly=True, samesite="lax", secure=CONFIG.https)
    return resp


def _revisar_origen(request: Request) -> None:
    """Solo nuestra página puede mandar mensajes: mismo Origin y encabezado propio
    (otro sitio no puede ponerlo sin permiso CORS, que no damos)."""
    origen = request.headers.get("origin")
    if origen and origen.rstrip("/") != CONFIG.base_url:
        raise HTTPException(403, "Origen no permitido.")
    if request.headers.get("x-biaani-chat") != "1":
        raise HTTPException(403, "Petición no válida.")


@router.get("/estado")
async def estado(request: Request):
    """Para que la burbuja sepa si mostrarse y cargue la conversación anterior."""
    if not CONFIG.chat_web_listo:
        return JSONResponse({"activo": False})
    visitante, nuevo = _visitante(request)
    historial = [] if nuevo else await chats.historial_web(visitante)
    return _con_cookie(JSONResponse({"activo": True, "historial": historial}), visitante, nuevo)


@router.post("/enviar")
async def enviar(request: Request):
    if not CONFIG.chat_web_listo:
        raise HTTPException(503, "El chat no está disponible.")
    _revisar_origen(request)
    try:
        cuerpo = await request.json()
    except ValueError:
        raise HTTPException(400, "Mensaje no válido.")
    texto = " ".join(str(cuerpo.get("texto", "")).split()) if isinstance(cuerpo, dict) else ""
    if not texto:
        raise HTTPException(400, "Escribe un mensaje.")
    texto = texto[:MAX_TEXTO]
    visitante, nuevo = _visitante(request)

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=3.0)) as cli:
            r = await cli.post(f"{CONFIG.bot_url}/web/mensaje",
                               headers={"X-Biaani-Token": CONFIG.bot_token},
                               json={"visitante": visitante, "texto": texto})
        r.raise_for_status()
        respuesta = r.json().get("respuesta")
    except Exception as e:
        log.warning("bot no respondió: %s", e.__class__.__name__)
        return _con_cookie(JSONResponse({"respuesta": None, "error": "El asistente no está disponible ahora. "
                                         "Escríbenos por WhatsApp y te contestamos."}, status_code=502),
                           visitante, nuevo)
    # respuesta None = piloto automático apagado: el mensaje quedó guardado y lo contesta una persona
    return _con_cookie(JSONResponse({"respuesta": respuesta}), visitante, nuevo, renovar=True)
