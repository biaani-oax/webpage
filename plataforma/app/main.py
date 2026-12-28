"""Plataforma Biaani: entrar con Google, panel de administración, perfil de alumno y chat web.

Arrancar (desde plataforma/):  uvicorn app.main:app --port 8100
"""
import logging
import time
from contextlib import asynccontextmanager

import asyncpg
from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.responses import PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.sessions import SessionMiddleware

from . import admin, alumno, aula, chat_web, chats, db, estaciones, tours
from .config import CONFIG, PREFIJO, RAIZ
from .seguridad import (DURACION_SESION, Encabezados, FaltaSesion, LimitePeticiones,
                        es_admin, revisar_csrf, usuario_actual)
from .asistente import router as rutas_asistente
from .web import AQUI, pagina

log = logging.getLogger("biaani.acceso")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")


@asynccontextmanager
async def vida(app: FastAPI):
    await db.conectar()
    await chats.conectar()
    log.info("chats: %s", "datos de EJEMPLO (sin DATABASE_URL)" if chats.modo_ejemplo()
             else "base del chatbot configurada")
    if not CONFIG.chat_web_listo:
        log.warning("chat flotante apagado (falta BOT_WEB_TOKEN)")
    yield
    await chats.cerrar()
    await db.cerrar()


app = FastAPI(lifespan=vida, docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(rutas_asistente)

# El orden importa: la última que se agrega es la primera que corre.
app.add_middleware(
    SessionMiddleware,
    secret_key=CONFIG.secreto_sesion,
    session_cookie="biaani_sesion",
    max_age=DURACION_SESION,
    same_site="lax",              # lax: la cookie viaja al volver de Google, pero no en POST de otros sitios
    https_only=CONFIG.https,
    path=PREFIJO,
)
app.add_middleware(LimitePeticiones)
app.add_middleware(Encabezados)
app.add_middleware(chat_web.CorsChat)       # el más externo: también en respuestas 429/403

oauth = OAuth()
if CONFIG.google_listo:
    oauth.register(
        name="google",
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_id=CONFIG.google_client_id,
        client_secret=CONFIG.google_client_secret,
        client_kwargs={"scope": "openid email profile"},
    )


@app.exception_handler(FaltaSesion)
async def _sin_sesion(request: Request, exc: FaltaSesion):
    return RedirectResponse(f"{PREFIJO}/entrar", status_code=303)


@app.exception_handler(StarletteHTTPException)
async def _error(request: Request, exc: StarletteHTTPException):
    if not request.url.path.startswith(PREFIJO) or request.url.path.startswith(
            (f"{PREFIJO}/chat-web", f"{PREFIJO}/asistente")):
        return PlainTextResponse(str(exc.detail), status_code=exc.status_code)
    return await pagina(request, "error.html", status_code=exc.status_code,
                        codigo=exc.status_code, mensaje=exc.detail)


async def _sin_base(request: Request, exc: Exception):
    """Postgres no contesta (casi siempre: la máquina del bot está apagada). Solo falla esa pantalla."""
    log.warning("base de datos sin conexión en %s: %s", request.url.path, exc.__class__.__name__)
    if request.url.path.startswith(f"{PREFIJO}/chat-web"):
        return PlainTextResponse("No disponible.", status_code=503)
    return await pagina(request, "error.html", status_code=503, codigo=503,
                        mensaje="La base de datos no contesta. Si la máquina del bot está apagada, "
                                "los chats y sus ajustes vuelven cuando la prendas.")


for _e in (OSError, asyncpg.PostgresConnectionError, asyncpg.CannotConnectNowError, asyncpg.InterfaceError):
    app.add_exception_handler(_e, _sin_base)


# ---------- Entrar y salir ----------

def _inicio_de(u: dict) -> str:
    return f"{PREFIJO}/admin" if u["rol"] == "admin" else f"{PREFIJO}/alumno"


@app.get(PREFIJO)
@app.get(f"{PREFIJO}/")
async def inicio(request: Request):
    u = await usuario_actual(request)
    return RedirectResponse(_inicio_de(u) if u else f"{PREFIJO}/entrar", status_code=303)


MENSAJES_ENTRAR = {
    "bloqueado": "Tu acceso está suspendido. Si crees que es un error, escríbele a Biaani.",
    "google": "No se pudo completar el acceso con Google. Inténtalo de nuevo.",
    "correo": "Tu correo de Google no está verificado.",
}


@app.get(f"{PREFIJO}/entrar")
async def entrar(request: Request, error: str | None = None):
    u = await usuario_actual(request)
    if u:
        return RedirectResponse(_inicio_de(u), status_code=303)
    return await pagina(request, "entrar.html", error=MENSAJES_ENTRAR.get(error))


@app.get(f"{PREFIJO}/auth/google")
async def auth_google(request: Request):
    if not CONFIG.google_listo:
        raise HTTPException(503, "El acceso con Google aún no está configurado (falta GOOGLE_CLIENT_ID).")
    return await oauth.google.authorize_redirect(
        request, f"{CONFIG.base_url}{PREFIJO}/auth/callback", prompt="select_account")


async def _abrir_sesion(request: Request, correo: str, nombre: str, via: str) -> RedirectResponse:
    correo = correo.lower()
    ip = request.client.host if request.client else "?"
    admin_ = es_admin(correo)
    nuevo = "activo" if admin_ else await db.ajuste("nuevos_alumnos", "pendiente")
    fila = await db.registrar_entrada(correo, nombre, nuevo)
    regreso = aula.regreso_pendiente(request)    # venía de Moodle: hay que devolverlo ahí
    request.session.clear()                      # sesión nueva: evita reusar una anterior
    if fila["estado"] == "bloqueado" and not admin_:
        log.info("RECHAZADO (bloqueado) correo=%s ip=%s via=%s", correo, ip, via)
        return RedirectResponse(f"{PREFIJO}/entrar?error=bloqueado", status_code=303)
    request.session["usuario"] = {"id": fila["id"], "correo": correo, "desde": int(time.time())}
    log.info("ENTRÓ correo=%s rol=%s estado=%s ip=%s via=%s", correo,
             "admin" if admin_ else "alumno", fila["estado"], ip, via)
    if regreso:
        return RedirectResponse(regreso, status_code=303)
    destino = f"{PREFIJO}/admin" if admin_ else f"{PREFIJO}/alumno"
    if not admin_ and not fila["nombre"]:
        destino = f"{PREFIJO}/alumno/perfil"     # primera vez: que llene su perfil
    return RedirectResponse(destino, status_code=303)


@app.get(f"{PREFIJO}/auth/callback")
async def auth_callback(request: Request):
    if not CONFIG.google_listo:
        raise HTTPException(404)
    try:
        token = await oauth.google.authorize_access_token(request)   # revisa state y nonce
    except OAuthError as e:
        log.info("error OAuth: %s", e.error)
        return RedirectResponse(f"{PREFIJO}/entrar?error=google", status_code=303)
    info = token.get("userinfo") or {}
    correo = (info.get("email") or "").lower()
    if not correo or info.get("email_verified") is not True:
        return RedirectResponse(f"{PREFIJO}/entrar?error=correo", status_code=303)
    return await _abrir_sesion(request, correo, info.get("name") or correo, "google")


@app.post(f"{PREFIJO}/entrar-prueba")
async def entrar_prueba(request: Request, como: str = Form(...), csrf: str = Form("")):
    """Solo con ENTORNO=desarrollo y directo en tu compu (no a través de Caddy)."""
    if not CONFIG.desarrollo or "x-forwarded-for" in request.headers:
        raise HTTPException(404)
    revisar_csrf(request, csrf)
    if como == "admin":
        correo = next(iter(sorted(CONFIG.admins)), None)
        if not correo:
            raise HTTPException(400, "Pon tu correo en ADMIN_EMAILS para probar el modo administrador.")
        return await _abrir_sesion(request, correo, "Admin (prueba)", "prueba")
    return await _abrir_sesion(request, "alumno.prueba@example.com", "Alumno de prueba", "prueba")


@app.post(f"{PREFIJO}/salir")
async def salir(request: Request, csrf: str = Form("")):
    revisar_csrf(request, csrf)
    u = await usuario_actual(request)
    if u:
        log.info("SALIÓ correo=%s", u["correo"])
    request.session.clear()
    return RedirectResponse(f"{PREFIJO}/entrar", status_code=303)


app.include_router(admin.router)
app.include_router(estaciones.router)
app.include_router(tours.router)
app.include_router(alumno.router)
app.include_router(aula.router)
app.include_router(chat_web.router)
app.mount(f"{PREFIJO}/estatico", StaticFiles(directory=AQUI / "estatico"), name="estatico")

# En tu compu puedes ver también la página de inicio (sitio/) con SERVIR_SITIO=1.
# En el servidor eso lo hace Caddy y esta opción va apagada.
if CONFIG.servir_sitio and (RAIZ.parent / "sitio").is_dir():
    app.mount("/", StaticFiles(directory=RAIZ.parent / "sitio", html=True), name="sitio")
