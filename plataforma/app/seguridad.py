"""Seguridad básica: encabezados, límite de peticiones, CSRF y roles."""
import hmac
import secrets
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import PlainTextResponse

from .config import CONFIG, PREFIJO

MAX_CUERPO = 8 * 1024 * 1024        # la foto más grande que se acepta es de 6 MB
RUTAS_DE_MOODLE = (f"{PREFIJO}/cuenta/token", f"{PREFIJO}/cuenta/usuario")   # piden llave propia (aula.py)
DURACION_SESION = 12 * 60 * 60      # máximo 12 h desde que entraste, aunque sigas activo

CSP = "; ".join([
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self'",
    "script-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
])


class Encabezados(BaseHTTPMiddleware):
    """Encabezados de seguridad en todas las respuestas de la plataforma."""

    async def dispatch(self, request: Request, call_next):
        resp = await call_next(request)
        h = resp.headers
        h.setdefault("Content-Security-Policy", CSP)
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("X-Frame-Options", "DENY")
        h.setdefault("Referrer-Policy", "same-origin")
        h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        if CONFIG.https:
            h.setdefault("Strict-Transport-Security", "max-age=31536000")
        # Las páginas con sesión no se guardan en caché (ni del navegador ni de proxies)
        if request.url.path.startswith(PREFIJO) and not request.url.path.startswith(f"{PREFIJO}/estatico"):
            h["Cache-Control"] = "no-store"
        elif request.url.path.endswith((".js", ".css")):
            # Que lo publicado se vea al momento: el navegador pregunta si cambió (304 si no) y
            # Cloudflare no guarda copia. Sin esto, el chat viejo dura horas después de publicar.
            h["Cache-Control"] = "no-cache"
        return resp


class LimitePeticiones(BaseHTTPMiddleware):
    """Límite por IP en memoria (ventana de 60 s). Suficiente para un solo servidor.

    Las rutas de acceso (/auth, /entrar) tienen un límite más bajo: 60 alcanza para que un salón
    entero, que sale a internet con la misma IP, entre al mismo tiempo (cada quien usa 2).
    Aquí no hay contraseñas que adivinar: el acceso lo revisa Google.
    La IP real llega de Caddy (uvicorn --proxy-headers --forwarded-allow-ips 127.0.0.1).
    """

    def __init__(self, app, general: int = 120, acceso: int = 60, chat: int = 8):
        super().__init__(app)
        self.general, self.acceso, self.chat = general, acceso, chat
        self.golpes: dict[tuple[str, str], deque] = defaultdict(deque)
        self.ultima_limpieza = time.monotonic()

    async def dispatch(self, request: Request, call_next):
        ruta = request.url.path
        if not ruta.startswith(PREFIJO) or ruta.startswith(f"{PREFIJO}/estatico"):
            return await call_next(request)
        if ruta in RUTAS_DE_MOODLE and CONFIG.aula_unica:
            return await call_next(request)     # las llama el servidor de Moodle, siempre con la misma IP

        largo = request.headers.get("content-length", "0")
        if not largo.isdigit() or int(largo) > MAX_CUERPO:
            return PlainTextResponse("El archivo es demasiado grande.", status_code=413)

        if ruta.startswith((f"{PREFIJO}/auth", f"{PREFIJO}/entrar-prueba")):
            grupo, limite = "acceso", self.acceso
        elif ruta == f"{PREFIJO}/chat-web/enviar":
            grupo, limite = "chat", self.chat           # cada mensaje despierta al LLM
        elif ruta.startswith(f"{PREFIJO}/asistente/"):
            grupo, limite = "asistente", self.general   # aparte: sus clics no gastan el límite de la plataforma
        else:
            grupo, limite = "general", self.general
        ip = request.client.host if request.client else "?"
        ahora = time.monotonic()
        cola = self.golpes[(ip, grupo)]
        while cola and ahora - cola[0] > 60:
            cola.popleft()
        if len(cola) >= limite:
            return PlainTextResponse("Demasiadas peticiones. Espera un minuto.", status_code=429,
                                     headers={"Retry-After": "60"})
        cola.append(ahora)

        if ahora - self.ultima_limpieza > 300:          # que el diccionario no crezca sin fin
            for k in [k for k, c in self.golpes.items() if not c or ahora - c[-1] > 60]:
                del self.golpes[k]
            self.ultima_limpieza = ahora
        return await call_next(request)


# ---------- CSRF ----------

def token_csrf(request: Request) -> str:
    tok = request.session.get("csrf")
    if not tok:
        tok = secrets.token_urlsafe(32)
        request.session["csrf"] = tok
    return tok


def revisar_csrf(request: Request, enviado: str | None) -> None:
    """Para cada POST: token del formulario = token de la sesión, y el Origin es el nuestro."""
    esperado = request.session.get("csrf", "")
    if not enviado or not esperado or not hmac.compare_digest(enviado, esperado):
        raise HTTPException(403, "Formulario vencido. Recarga la página e inténtalo de nuevo.")
    origen = request.headers.get("origin")
    if origen and origen.rstrip("/") != CONFIG.base_url:
        raise HTTPException(403, "Origen no permitido.")


# ---------- Roles ----------

def es_admin(correo: str) -> bool:
    return correo.lower() in CONFIG.admins


async def usuario_actual(request: Request) -> dict | None:
    """Usuario de la sesión, leído de la base en cada petición: si lo bloqueas o pausas, aplica al instante."""
    if hasattr(request.state, "usuario"):
        return request.state.usuario
    from . import db
    u = None
    s = request.session.get("usuario")
    if s and time.time() - s.get("desde", 0) <= DURACION_SESION:
        fila = await db.usuario_por_id(s["id"])
        if fila and fila["correo"] == s["correo"] and fila["estado"] != "bloqueado":
            u = dict(fila)
            u["rol"] = "admin" if es_admin(fila["correo"]) else "alumno"
            u["mostrar"] = fila["nombre"] or fila["nombre_google"] or fila["correo"]
    if s and u is None:
        request.session.clear()
    request.state.usuario = u
    return u


class FaltaSesion(Exception):
    pass


async def requiere_usuario(request: Request) -> dict:
    u = await usuario_actual(request)
    if not u:
        raise FaltaSesion()
    return u


async def requiere_admin(request: Request) -> dict:
    u = await requiere_usuario(request)
    if u["rol"] != "admin":
        raise HTTPException(403, "Esta sección es solo para administración.")
    return u
