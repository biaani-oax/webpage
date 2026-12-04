"""Plataforma Biaani · fase 1: acceso con Google, minisitio Moodle, vista de alumno y visor de chats.

Arrancar (desde plataforma/):  uvicorn app.main:app --port 8100
"""
import hashlib
import logging
import time
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import Depends, FastAPI, Form, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.sessions import SessionMiddleware

from . import chats
from .config import CONFIG, PREFIJO, RAIZ
from .seguridad import (DURACION_SESION, Encabezados, FaltaSesion, LimitePeticiones,
                        requiere_admin, requiere_usuario, revisar_csrf, rol_de,
                        token_csrf, usuario_actual)

log = logging.getLogger("biaani.acceso")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
AQUI = Path(__file__).parent
ZONA = ZoneInfo(CONFIG.zona_horaria)


@asynccontextmanager
async def vida(app: FastAPI):
    await chats.conectar()
    log.info("visor de chats: %s", "datos de EJEMPLO (sin DATABASE_URL)" if chats.modo_ejemplo() else "conectado a Postgres (solo lectura)")
    yield
    await chats.cerrar()


app = FastAPI(lifespan=vida, docs_url=None, redoc_url=None, openapi_url=None)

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

oauth = OAuth()
if CONFIG.google_listo:
    oauth.register(
        name="google",
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_id=CONFIG.google_client_id,
        client_secret=CONFIG.google_client_secret,
        client_kwargs={"scope": "openid email profile"},
    )

# ---------- Plantillas ----------
plantillas = Jinja2Templates(directory=AQUI / "plantillas")   # autoescape activado: el texto de los chats no puede inyectar HTML


def _local(dt: datetime | None) -> datetime | None:
    return dt.astimezone(ZONA) if dt else None


def f_hora(dt):
    d = _local(dt)
    return d.strftime("%H:%M") if d else ""


DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]


def f_dia(dt):
    d = _local(dt)
    if not d:
        return ""
    hoy = datetime.now(ZONA).date()
    dias = (hoy - d.date()).days
    if dias == 0:
        return "Hoy"
    if dias == 1:
        return "Ayer"
    if dias < 7:
        return DIAS[d.weekday()].capitalize()
    return f"{d.day} {MESES[d.month - 1]} {d.year}"


def f_cuando_corto(dt):
    """Para la lista: hora si es de hoy, si no el día."""
    d = _local(dt)
    if not d:
        return ""
    return f_hora(dt) if d.date() == datetime.now(ZONA).date() else f_dia(dt)


def f_color(texto):
    """Color de avatar estable por contacto, solo con colores de marca."""
    n = int(hashlib.sha1(str(texto).encode()).hexdigest(), 16)
    return ["azul", "verde", "naranja"][n % 3]


def f_inicial(nombre):
    nombre = (nombre or "").strip()
    return nombre[0].upper() if nombre else "#"


plantillas.env.filters.update(hora=f_hora, dia=f_dia, cuando=f_cuando_corto, color=f_color, inicial=f_inicial)
plantillas.env.globals.update(P=PREFIJO, CONFIG=CONFIG)


def pagina(request: Request, nombre: str, **ctx):
    ctx.setdefault("usuario", usuario_actual(request))
    ctx["csrf"] = token_csrf(request)
    return plantillas.TemplateResponse(request, nombre, ctx)


@app.exception_handler(FaltaSesion)
async def _sin_sesion(request: Request, exc: FaltaSesion):
    return RedirectResponse(f"{PREFIJO}/entrar", status_code=303)


@app.exception_handler(StarletteHTTPException)
async def _error(request: Request, exc: StarletteHTTPException):
    if not request.url.path.startswith(PREFIJO):
        return PlainTextResponse("No encontrado", status_code=exc.status_code)
    resp = pagina(request, "error.html", codigo=exc.status_code, mensaje=exc.detail)
    resp.status_code = exc.status_code
    return resp


# ---------- Entrar y salir ----------

def _inicio_de(rol: str) -> str:
    return f"{PREFIJO}/admin" if rol == "admin" else f"{PREFIJO}/alumno"


@app.get(PREFIJO)
@app.get(f"{PREFIJO}/")
async def inicio(request: Request):
    u = usuario_actual(request)
    return RedirectResponse(_inicio_de(u["rol"]) if u else f"{PREFIJO}/entrar", status_code=303)


@app.get(f"{PREFIJO}/entrar")
async def entrar(request: Request, error: str | None = None):
    u = usuario_actual(request)
    if u:
        return RedirectResponse(_inicio_de(u["rol"]), status_code=303)
    mensajes = {
        "sin-acceso": "Tu cuenta de Google todavía no tiene acceso. Pide a Biaani que te dé de alta.",
        "google": "No se pudo completar el acceso con Google. Inténtalo de nuevo.",
        "correo": "Tu correo de Google no está verificado.",
    }
    return pagina(request, "entrar.html", error=mensajes.get(error))


@app.get(f"{PREFIJO}/auth/google")
async def auth_google(request: Request):
    if not CONFIG.google_listo:
        raise HTTPException(503, "El acceso con Google aún no está configurado (falta GOOGLE_CLIENT_ID).")
    return await oauth.google.authorize_redirect(
        request, f"{CONFIG.base_url}{PREFIJO}/auth/callback", prompt="select_account")


def _abrir_sesion(request: Request, correo: str, nombre: str, via: str) -> RedirectResponse:
    rol = rol_de(correo)
    ip = request.client.host if request.client else "?"
    if rol is None:
        log.info("RECHAZADO correo=%s ip=%s via=%s", correo, ip, via)
        request.session.clear()
        return RedirectResponse(f"{PREFIJO}/entrar?error=sin-acceso", status_code=303)
    request.session.clear()                      # sesión nueva: evita reusar una anterior
    request.session["usuario"] = {"correo": correo, "nombre": nombre, "desde": int(time.time())}
    log.info("ENTRÓ correo=%s rol=%s ip=%s via=%s", correo, rol, ip, via)
    return RedirectResponse(_inicio_de(rol), status_code=303)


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
    return _abrir_sesion(request, correo, info.get("name") or correo, "google")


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
        return _abrir_sesion(request, correo, "Admin (prueba)", "prueba")
    return _abrir_sesion(request, "alumno.prueba@example.com", "Alumno de prueba", "prueba")


@app.post(f"{PREFIJO}/salir")
async def salir(request: Request, csrf: str = Form("")):
    revisar_csrf(request, csrf)
    u = usuario_actual(request)
    if u:
        log.info("SALIÓ correo=%s", u["correo"])
    request.session.clear()
    return RedirectResponse(f"{PREFIJO}/entrar", status_code=303)


# ---------- Páginas ----------

@app.get(f"{PREFIJO}/admin")
async def panel_admin(request: Request, u: dict = Depends(requiere_admin)):
    return pagina(request, "admin.html", usuario=u, ejemplo=chats.modo_ejemplo())


@app.get(f"{PREFIJO}/alumno")
async def panel_alumno(request: Request, u: dict = Depends(requiere_usuario)):
    return pagina(request, "alumno.html", usuario=u)


@app.get(f"{PREFIJO}/moodle")
async def moodle(request: Request, u: dict = Depends(requiere_usuario)):
    return pagina(request, "moodle.html", usuario=u)


@app.get(f"{PREFIJO}/admin/chats")
@app.get(f"{PREFIJO}/admin/chats/{{conv_id}}")
async def visor_chats(request: Request, conv_id: int | None = None,
                      q: str = Query("", max_length=80), antes: int | None = Query(None, ge=1),
                      u: dict = Depends(requiere_admin)):
    lista = await chats.lista_conversaciones(q)
    actual = None
    if conv_id is not None:
        actual = await chats.conversacion(conv_id, antes)
        if actual is None:
            raise HTTPException(404, "Esa conversación no existe.")
    return pagina(request, "chats.html", usuario=u, lista=lista, actual=actual, q=q,
                  ejemplo=chats.modo_ejemplo())


app.mount(f"{PREFIJO}/estatico", StaticFiles(directory=AQUI / "estatico"), name="estatico")

# En tu compu puedes ver también la página de inicio (sitio/) con SERVIR_SITIO=1.
# En el servidor eso lo hace Caddy y esta opción va apagada.
if CONFIG.servir_sitio and (RAIZ.parent / "sitio").is_dir():
    app.mount("/", StaticFiles(directory=RAIZ.parent / "sitio", html=True), name="sitio")
