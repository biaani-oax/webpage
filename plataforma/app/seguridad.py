"""Seguridad básica: encabezados, límite de peticiones, CSRF y roles."""
import hmac
import secrets
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import PlainTextResponse

from .config import CONFIG, PREFIJO

DURACION_SESION = 12 * 60 * 60      # máximo 12 h desde que entraste, aunque sigas activo

CSP = "; ".join([
    "default-src 'self'",
    "img-src 'self' data:",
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
        return resp


class LimitePeticiones(BaseHTTPMiddleware):
    """Límite por IP en memoria (ventana de 60 s). Suficiente para un solo servidor.

    Las rutas de acceso (/auth, /entrar) tienen un límite más bajo.
    La IP real llega de Caddy (uvicorn --proxy-headers --forwarded-allow-ips 127.0.0.1).
    """

    def __init__(self, app, general: int = 120, acceso: int = 10):
        super().__init__(app)
        self.general, self.acceso = general, acceso
        self.golpes: dict[tuple[str, str], deque] = defaultdict(deque)
        self.ultima_limpieza = time.monotonic()

    async def dispatch(self, request: Request, call_next):
        ruta = request.url.path
        if not ruta.startswith(PREFIJO) or ruta.startswith(f"{PREFIJO}/estatico"):
            return await call_next(request)

        es_acceso = ruta.startswith((f"{PREFIJO}/auth", f"{PREFIJO}/entrar-prueba"))
        limite = self.acceso if es_acceso else self.general
        ip = request.client.host if request.client else "?"
        ahora = time.monotonic()
        cola = self.golpes[(ip, "acceso" if es_acceso else "general")]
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

def rol_de(correo: str) -> str | None:
    """'admin', 'alumno' o None (sin acceso). Se calcula en cada petición con la config actual."""
    correo = correo.lower()
    if correo in CONFIG.admins:
        return "admin"
    if CONFIG.acceso_alumnos == "todos" or correo in CONFIG.alumnos:
        return "alumno"
    return None


def usuario_actual(request: Request) -> dict | None:
    u = request.session.get("usuario")
    if not u:
        return None
    if time.time() - u.get("desde", 0) > DURACION_SESION:
        request.session.clear()
        return None
    rol = rol_de(u["correo"])
    if rol is None:
        request.session.clear()
        return None
    return {**u, "rol": rol}


class FaltaSesion(Exception):
    pass


def requiere_usuario(request: Request) -> dict:
    u = usuario_actual(request)
    if not u:
        raise FaltaSesion()
    return u


def requiere_admin(request: Request) -> dict:
    u = requiere_usuario(request)
    if u["rol"] != "admin":
        raise HTTPException(403, "Esta sección es solo para administración.")
    return u
