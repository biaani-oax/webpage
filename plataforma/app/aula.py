"""Entrada única: la cuenta de la plataforma sirve para entrar a Moodle.

La plataforma ya sabe quién es cada persona (Google) y si está activa. Aquí se lo dice a Moodle con
OAuth 2 (código de autorización), que Moodle ya trae de fábrica («Servicios OAuth 2»):

  tarjeta «Moodle» ─► /aula ─► Moodle /local/biaanientrar ─┐
  botón «Google» del aula ─────────────────────────────────┴► /cuenta/autorizar ─► (Google si hace falta)
        ─► Moodle recibe un código de un solo uso ─► /cuenta/token ─► /cuenta/usuario ─► entra

Solo pasan alumnos activos y administración: pausar o bloquear a alguien también le cierra esta puerta.
Moodle se configura con scripts/entrada-unica.sh (repo moodle-server).
"""
import hashlib
import hmac
import logging
import secrets
import time
from urllib.parse import urlencode, urlsplit

from fastapi import APIRouter, Depends, Form, HTTPException, Query, Request
from fastapi.responses import JSONResponse, RedirectResponse

from . import db
from .config import CONFIG, PREFIJO
from .seguridad import es_admin, requiere_usuario, usuario_actual
from .web import pagina

router = APIRouter(prefix=PREFIJO)
log = logging.getLogger("biaani.aula")

CLIENTE = "aula-moodle"            # el único cliente; el mismo nombre va en moodle-server
DURA_CODIGO, DURA_TOKEN = 60, 60   # segundos
DURA_IDA = 10 * 60                 # lo que puede tardar alguien en la pantalla de Google
DURA_DIRECTO = 2 * 60              # después de tocar la tarjeta o de entrar con Google no se pregunta de nuevo


# ---------- La tarjeta «Moodle» ----------

def con_enlace(herramientas: list[dict]) -> list[dict]:
    """Pone la dirección de las tarjetas de Moodle. Si en Herramientas pusiste otra página, se respeta."""
    if CONFIG.aula_url:
        for h in herramientas:
            if h["clave"] not in ("moodle", "moodle-admin") or h.get("url_propia"):
                continue
            if not h["url"] or urlsplit(h["url"]).netloc.lower() == urlsplit(CONFIG.aula_url).netloc.lower():
                h["url"] = f"{PREFIJO}/aula" + ("?ir=admin" if h["clave"] == "moodle-admin" else "")
    return herramientas


def puede_entrar(correo: str, estado: str) -> bool:
    return es_admin(correo) or estado == "activo"


def _marca(correo: str) -> str:
    """Le dice a Moodle de quién es la tarjeta sin escribir el correo en la dirección."""
    return hmac.new(CONFIG.aula_secreto.encode(), correo.lower().encode(), hashlib.sha256).hexdigest()


@router.get("/aula")
async def ir_al_aula(request: Request, ir: str = Query("", max_length=10), u: dict = Depends(requiere_usuario)):
    if not CONFIG.aula_url:
        raise HTTPException(404, "El aula todavía no está conectada.")
    if not puede_entrar(u["correo"], u["estado"]):
        return RedirectResponse(f"{PREFIJO}/alumno", status_code=303)     # ahí se le explica por qué
    if not CONFIG.aula_unica:
        return RedirectResponse(f"{CONFIG.aula_url}/login/index.php", status_code=303)
    request.session["aula_directo"] = int(time.time())
    q = {"quien": _marca(u["correo"])} | ({"ir": "admin"} if ir == "admin" and u["rol"] == "admin" else {})
    return RedirectResponse(f"{CONFIG.aula_url}/local/biaanientrar/index.php?{urlencode(q)}", status_code=303)


# ---------- Lo que ve el navegador ----------

def regreso_pendiente(request: Request) -> str | None:
    """Tras entrar con Google: si la persona venía de Moodle, a dónde devolverla (lo usa main._abrir_sesion)."""
    r = request.session.get("aula_regreso")
    if r and time.time() - r["desde"] <= DURA_IDA:
        return f"{PREFIJO}/cuenta/autorizar?{r['q']}"
    return None


@router.get("/cuenta/autorizar")
async def autorizar(request: Request, client_id: str = Query("", max_length=100),
                    redirect_uri: str = Query("", max_length=300), response_type: str = Query("", max_length=20),
                    state: str = Query("", max_length=2000), cuenta: str = Query("", max_length=10)):
    if not CONFIG.aula_unica:
        raise HTTPException(404)
    # Solo se regresa a Moodle, a su dirección exacta: nadie puede pedir un pase para otro sitio.
    vuelta = f"{CONFIG.aula_url}/admin/oauth2callback.php"
    if client_id != CLIENTE or redirect_uri != vuelta or response_type != "code" or not state:
        raise HTTPException(400, "Esta liga para entrar al aula no es válida. Vuelve a empezar desde el aula.")
    q = urlencode({"client_id": client_id, "redirect_uri": redirect_uri, "response_type": "code", "state": state})

    if cuenta == "otra":
        request.session.clear()
        request.state.usuario = None
    u = await usuario_actual(request)
    if not u:
        request.session["aula_regreso"] = {"q": q, "desde": int(time.time())}
        return RedirectResponse(f"{PREFIJO}/auth/google" if CONFIG.google_listo else f"{PREFIJO}/entrar",
                                status_code=303)
    if not puede_entrar(u["correo"], u["estado"]):
        log.info("AULA no (%s) correo=%s", u["estado"], u["correo"])
        return await pagina(request, "aula.html", status_code=403, usuario=u, permitido=False, q=q)

    # Si llegó desde el aula y ya había sesión aquí, se pregunta: la compu puede ser compartida.
    hace = time.time() - max(request.session.pop("aula_directo", 0), request.session["usuario"]["desde"])
    if hace > DURA_DIRECTO and cuenta != "esta":
        return await pagina(request, "aula.html", usuario=u, permitido=True, q=q)

    codigo = secrets.token_urlsafe(32)
    await db.guardar_pase(_huella(codigo), "codigo", u["id"], DURA_CODIGO)
    log.info("AULA pase correo=%s", u["correo"])
    return RedirectResponse(f"{vuelta}?{urlencode({'code': codigo, 'state': state})}", status_code=303)


# ---------- Lo que pide el servidor de Moodle ----------

def _huella(pase: str) -> str:
    return hashlib.sha256(pase.encode()).hexdigest()


def _no(error: str, status: int) -> JSONResponse:
    return JSONResponse({"error": error}, status_code=status)


@router.post("/cuenta/token")
async def token(grant_type: str = Form("", max_length=40), code: str = Form("", max_length=200),
                client_id: str = Form("", max_length=100), client_secret: str = Form("", max_length=300),
                redirect_uri: str = Form("", max_length=300)):
    if not CONFIG.aula_unica:
        raise HTTPException(404)
    if client_id != CLIENTE or not hmac.compare_digest(client_secret.encode(), CONFIG.aula_secreto.encode()):
        log.warning("AULA: alguien pidió un token con una llave que no es")
        return _no("invalid_client", 401)
    if grant_type != "authorization_code":
        return _no("unsupported_grant_type", 400)
    uid = await db.usar_pase(_huella(code), "codigo")
    if uid is None or redirect_uri != f"{CONFIG.aula_url}/admin/oauth2callback.php":
        return _no("invalid_grant", 400)
    nuevo = secrets.token_urlsafe(32)
    await db.guardar_pase(_huella(nuevo), "token", uid, DURA_TOKEN)
    return JSONResponse({"access_token": nuevo, "token_type": "Bearer", "expires_in": DURA_TOKEN,
                         "scope": "openid profile email"})


@router.get("/cuenta/usuario")
async def datos_usuario(request: Request):
    if not CONFIG.aula_unica:
        raise HTTPException(404)
    tipo, _, pase = request.headers.get("authorization", "").partition(" ")
    uid = await db.usar_pase(_huella(pase.strip()), "token") if tipo.lower() == "bearer" and pase else None
    fila = await db.usuario_por_id(uid) if uid else None
    if not fila or not puede_entrar(fila["correo"], fila["estado"]):
        return _no("invalid_token", 401)
    google = (fila["nombre_google"] or "").split()
    if "@" in (fila["nombre_google"] or ""):      # Google no dio nombre: Moodle se lo pide a la persona
        google = []
    corte = 1 if len(google) < 4 else 2           # «Ana María López Ruiz» → «Ana María» y «López Ruiz»
    datos = {"sub": str(fila["id"]), "email": fila["correo"], "email_verified": True,
             "given_name": fila["nombre"] or " ".join(google[:corte]),
             "family_name": fila["apellidos"] or ("" if fila["nombre"] else " ".join(google[corte:]))}
    return JSONResponse({k: v for k, v in datos.items() if v})
