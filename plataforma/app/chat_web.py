"""Chat flotante de la página: un canal más del bot ("web"), igual que WhatsApp y Telegram.

Navegador ──► /plataforma/chat-web/enviar ──► bot (127.0.0.1:8000/web/mensaje, con llave)
Cada visitante se reconoce con un identificador al azar (no por IP: en una escuela o una casa
muchas personas comparten IP y verían la conversación de otro):
  - misma dirección que la plataforma  → cookie httponly (como siempre);
  - página en otra dirección (ej. :3000, SITIO_ORIGENES) → el navegador lo guarda en localStorage
    de la página y lo manda en el encabezado X-Biaani-Visitante. No usamos cookies de terceros
    porque Safari y Chrome las bloquean. CORS solo se abre para esas direcciones y solo en /chat-web.

Las conversaciones web sin mensajes en 30 días las borra el bot (WEB_RETENCION_DIAS).

Pedidos: si la persona quiere pedir algo, el bot contesta con "continuar" (botones a WhatsApp y
Telegram con una referencia WEB-XXXXXX). Al llegar esa referencia por WhatsApp/Telegram, el bot
copia la conversación web a ese número (ver app/continuar.py en biaani-oax/chatbot).
"""
import asyncio
import logging
import re
import secrets

import httpx2 as httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from starlette.types import ASGIApp, Receive, Scope, Send

from . import chats, espera
from .config import CONFIG, PREFIJO

router = APIRouter(prefix=f"{PREFIJO}/chat-web")
log = logging.getLogger("biaani.chatweb")

COOKIE = "biaani_visitante"
DURACION = 30 * 24 * 3600             # 30 días desde el último mensaje (el bot borra las conversaciones
                                      # web sin actividad en WEB_RETENCION_DIAS = 30)
MAX_TEXTO = 1000
_FORMATO = re.compile(r"^[A-Za-z0-9_-]{24,64}$")
_REF = re.compile(r"^WEB-[A-Z0-9]{6}$")
_DESTINOS = {"whatsapp": "https://wa.me/", "telegram": "https://t.me/"}


def limpiar_continuar(c) -> dict | None:
    """Los botones que manda el bot, solo si apuntan a WhatsApp/Telegram (nunca otra dirección)."""
    if not isinstance(c, dict) or not _REF.match(str(c.get("ref", ""))):
        return None
    datos = {"ref": c["ref"]}
    for canal, inicio in _DESTINOS.items():
        url = c.get(canal)
        if isinstance(url, str) and url.startswith(inicio) and len(url) < 500:
            datos[canal] = url
    return datos


def _origen_externo(request: Request) -> str | None:
    """El Origin si es una de las páginas permitidas en otra dirección (SITIO_ORIGENES)."""
    o = (request.headers.get("origin") or "").rstrip("/").lower()
    return o if o in CONFIG.sitio_origenes else None


def _visitante(request: Request) -> tuple[str, bool]:
    v = request.cookies.get(COOKIE, "")
    if _origen_externo(request):
        v = request.headers.get("x-biaani-visitante", "")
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
    if origen and origen.rstrip("/") != CONFIG.base_url and not _origen_externo(request):
        raise HTTPException(403, "Origen no permitido.")
    if request.headers.get("x-biaani-chat") != "1":
        raise HTTPException(403, "Petición no válida.")


@router.get("/estado")
async def estado(request: Request):
    """Para que la burbuja sepa si mostrarse y cargue la conversación anterior."""
    if not CONFIG.chat_web_listo:
        return JSONResponse({"activo": False, "motivo": "falta BOT_WEB_TOKEN en plataforma/.env"})
    visitante, nuevo = _visitante(request)
    try:
        historial = [] if nuevo else await asyncio.wait_for(chats.historial_web(visitante), 3)
    except Exception as e:                    # sin historial la burbuja sigue sirviendo: que no desaparezca
        log.warning("no pude leer la conversación anterior: %s", e.__class__.__name__)
        historial = []
    datos = {"activo": True, "historial": historial, "espera": espera.publico(await espera.ajustes())}
    if _origen_externo(request):
        datos["visitante"] = visitante        # la página lo guarda en su localStorage
    return _con_cookie(JSONResponse(datos), visitante, nuevo)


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
        # 90 s: Cloudflare corta a los 100, y así alcanza a llegar nuestro aviso
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=3.0)) as cli:
            r = await cli.post(f"{CONFIG.bot_url}/web/mensaje",
                               headers={"X-Biaani-Token": CONFIG.bot_token},
                               json={"visitante": visitante, "texto": texto})
        r.raise_for_status()
        datos = r.json()
        respuesta = datos.get("respuesta")
        continuar = limpiar_continuar(datos.get("continuar"))
    except Exception as e:
        log.warning("bot no respondió: %s", e.__class__.__name__)
        # 503 y no 502: Cloudflare cambia los 502 por su propia página (sin CORS) y la burbuja diría «Sin conexión»
        return _con_cookie(JSONResponse({"respuesta": None, "error": "El asistente no está disponible ahora. "
                                         "Escríbenos por WhatsApp y te contestamos."}, status_code=503),
                           visitante, nuevo)
    # respuesta None = piloto automático apagado: el mensaje quedó guardado y lo contesta una persona
    cuerpo = {"respuesta": respuesta}
    if continuar:
        cuerpo["continuar"] = continuar       # la burbuja lo muestra como botones
    return _con_cookie(JSONResponse(cuerpo), visitante, nuevo, renovar=True)


class CorsChat:
    """CORS solo para /plataforma/chat-web y /plataforma/asistente, solo para SITIO_ORIGENES y sin cookies.

    Va como el middleware más externo para que también lleven el encabezado
    las respuestas de error (429 del límite de mensajes, 403, 503).
    """
    RUTAS = (f"{PREFIJO}/chat-web/", f"{PREFIJO}/asistente/")
    PERMITIDOS = "Content-Type, X-Biaani-Chat, X-Biaani-Visitante"

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http" or not scope["path"].startswith(self.RUTAS) or not CONFIG.sitio_origenes:
            return await self.app(scope, receive, send)
        origen = ""
        for k, v in scope["headers"]:
            if k == b"origin":
                origen = v.decode("latin-1").rstrip("/").lower()
        if origen not in CONFIG.sitio_origenes:
            return await self.app(scope, receive, send)

        extra = [(b"access-control-allow-origin", origen.encode()), (b"vary", b"Origin")]
        if scope["method"] == "OPTIONS":          # pregunta previa del navegador
            resp = Response(status_code=204, headers={
                "Access-Control-Allow-Origin": origen, "Vary": "Origin",
                "Access-Control-Allow-Methods": "GET, POST",
                "Access-Control-Allow-Headers": self.PERMITIDOS,
                "Access-Control-Max-Age": "600"})
            return await resp(scope, receive, send)

        async def con_cors(msg):
            if msg["type"] == "http.response.start":
                msg["headers"] = list(msg.get("headers", [])) + extra
            await send(msg)
        await self.app(scope, receive, con_cors)
