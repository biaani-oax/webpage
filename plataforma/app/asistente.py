"""Asistente flotante de la página: el personaje que aparece abajo a la derecha y se puede tocar.

Tres piezas separadas, para que el diseño se haga aparte sin tocar nada de esto:
  1. Guion (aquí, se edita en el panel → Asistente): qué dice y qué botones ofrece en cada sección.
  2. Motor (estatico/asistente/asistente.js): lo muestra, atiende los clics y lo conecta con el chat.
  3. Vestido (estatico/asistente/vestidos/<nombre>/): el dibujo y sus animaciones.

Navegador ──► GET  /plataforma/asistente/config   guion + vestido (una vez por visita)
          ──► POST /plataforma/asistente/evento   cuenta clics por día, sin guardar quién fue

Los clics se resuelven en el navegador con el guion ya descargado: son instantáneos y funcionan aunque
el modelo de lenguaje esté apagado. Solo las preguntas pasan por el chat (chat_web.py → bot).
Guía completa y contrato: docs/asistente.md
"""
import re

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response

from . import db
from .chat_web import _revisar_origen as revisar_origen
from .config import PREFIJO
from .web import AQUI

router = APIRouter(prefix=f"{PREFIJO}/asistente")

VERSION = 1                       # versión del contrato; sube solo si cambia algo que rompa un vestido
VESTIDOS = AQUI / "estatico" / "asistente" / "vestidos"
VESTIDO_BASE = "robot"
MAX_ACCIONES = 3
MAX_NOMBRE, MAX_FRASE, MAX_BOTON, MAX_VALOR = 40, 240, 40, 300

# Secciones que la página anuncia con el evento "biaani:seccion". Para una diapositiva nueva basta
# con agregarla aquí. "general" es lo que dice cuando la sección no tiene frase propia.
SECCIONES = {
    "general": "General (cualquier parte de la página)",
    "academia": "Academia y bienvenida",
    "maker": "Maker Space",
    "tienda": "Tienda de productos y servicios",
    "moodle": "Plataforma Moodle",
}

# tipo: (etiqueta del panel, ayuda para el campo "valor")
TIPOS = {
    "chat": ("Abrir el chat", "Pregunta que se manda sola. Vacío = solo abre el chat."),
    "ir": ("Ir a una sección", "Clave de la sección: " + ", ".join(s for s in SECCIONES if s != "general")),
    "agenda": ("Agendar clase muestra", "Se deja vacío: usa la agenda de la página."),
    "entrar": ("Ingresar / Registrarse", "Se deja vacío: abre la entrada de la plataforma."),
    "enlace": ("Abrir un enlace", "Dirección completa, con https://"),
}
# Carácter: lo que dice si le pican muchas veces seguidas. clave: etiqueta del panel. Una frase por renglón.
MOMENTOS = {
    "molesto": "Cuando le pican varias veces (aviso)",
    "furioso": "Primer enojo, justo antes de perseguir el ratón",
    "borra": "Segundo enojo, justo antes de borrar la pantalla",
    "dibuja": "Con la pantalla borrada: explica cómo recuperarla",
    "explota": "Tercer enojo, justo antes de explotar",
    "calmado": "Cuando se calma y regresa a su lugar",
}
MAX_FRASES, MAX_EXCLAMACION = 10, 120
EVENTOS = ("aparece", "clic", "accion")


def _a(texto: str, tipo: str, valor: str = "") -> dict:
    return {"texto": texto, "tipo": tipo, "valor": valor}


POR_DEFECTO = {
    "activo": True,               # se apaga en el panel
    "nombre": "Asistente de Biaani",
    "vestido": VESTIDO_BASE,
    "caracter": {
        "activo": True,
        "molesto": ["Oye, me haces cosquillas…", "¡Ey! Con uno basta, sí te oí.", "Cuidado, que tengo carácter…"],
        "furioso": ["¡YA ESTUVO! ¡Ahora voy por tu ratón!", "¡Robotsito FURIOSO!", "¡Grrr! ¡Dame ese ratón!"],
        "borra": ["¿Otra vez? ¡Pues ahora te BORRO todo!", "¡Se acabó! ¡Adiós, página!"],
        "dibuja": ["Ups… Pasa el ratón o el dedo para dibujarla otra vez.", "Me pasé. Píntala tú: pasa el ratón o el dedo por la pantalla."],
        "explota": ["¡TRES VECES! ¡Voy a… voy a EXPLOTAR!", "¡Peligro! ¡Sobrecalentamiento!"],
        "calmado": ["Uf… perdón, ya me calmé. ¿En qué te ayudo?", "Conté hasta diez. ¿Amigos otra vez?",
                    "Ya pasó. Fue un cortocircuito."],
    },
    "secciones": {
        "general": {"texto": "¡Hola! ¿Te ayudo a encontrar algo?", "acciones": [
            _a("Tengo una pregunta", "chat"), _a("Agendar clase muestra", "agenda")]},
        "academia": {"texto": "Aquí aprendemos haciendo. ¿Quieres venir a una clase muestra?", "acciones": [
            _a("Agendar clase muestra", "agenda"), _a("Ver membresías", "chat", "¿Qué membresías tienen?")]},
        "maker": {"texto": "¿Tienes una idea? En el Maker Space la fabricamos.", "acciones": [
            _a("¿Qué pueden fabricar?", "chat", "¿Qué pueden fabricar en el Maker Space?")]},
        "tienda": {"texto": "Productos y servicios hechos en Biaani. ¿Buscas algo en especial?", "acciones": [
            _a("Hacer un pedido", "chat", "Quiero hacer un pedido")]},
        "moodle": {"texto": "Esta es nuestra aula en línea. ¿Ya tienes cuenta?", "acciones": [
            _a("Entrar", "entrar"), _a("Quiero saber más", "chat", "¿Cómo funciona la plataforma en línea?")]},
    },
}


class ErrorGuion(ValueError):
    pass


# ---------- Guion ----------

def vestidos() -> list[str]:
    """Carpetas de diseño instaladas (cada una con su vestido.js)."""
    return sorted(p.parent.name for p in VESTIDOS.glob("*/vestido.js")
                  if re.fullmatch(r"[a-z0-9-]{2,40}", p.parent.name))


async def guion() -> dict:
    """El guion guardado, completado con lo que falte (por ejemplo, una sección recién agregada)."""
    g = await db.ajuste("asistente") or {}
    return {**POR_DEFECTO, **g, "caracter": {**POR_DEFECTO["caracter"], **(g.get("caracter") or {})}, "secciones": {
        c: (g.get("secciones") or {}).get(c) or POR_DEFECTO["secciones"].get(c) or {"texto": "", "acciones": []}
        for c in SECCIONES}}


def _linea(v, largo: int) -> str:
    return " ".join(str(v or "").split())[:largo]


def leer_formulario(form) -> dict:
    """Formulario del panel → guion, sin validar (para volver a mostrar lo escrito si hay error)."""
    secciones = {}
    for c in SECCIONES:
        acciones = [_a(_linea(form.get(f"{c}_{i}_texto"), MAX_BOTON), str(form.get(f"{c}_{i}_tipo") or ""),
                       _linea(form.get(f"{c}_{i}_valor"), MAX_VALOR)) for i in range(MAX_ACCIONES)]
        secciones[c] = {"texto": _linea(form.get(f"{c}_texto"), MAX_FRASE),
                        "acciones": [a for a in acciones if a["texto"]]}      # sin texto = botón vacío
    return {"activo": form.get("activo") == "1", "nombre": _linea(form.get("nombre"), MAX_NOMBRE),
            "vestido": str(form.get("vestido") or ""), "caracter": _leer_caracter(form), "secciones": secciones}


def _leer_caracter(form) -> dict:
    """Un momento sin frases vuelve a las de fábrica."""
    c = {"activo": form.get("caracter_activo") == "1"}
    for m in MOMENTOS:
        frases = [_linea(r, MAX_EXCLAMACION) for r in str(form.get(f"caracter_{m}") or "").splitlines()]
        c[m] = [f for f in frases if f][:MAX_FRASES] or POR_DEFECTO["caracter"][m]
    return c


def validar(g: dict) -> None:
    if not g["nombre"]:
        raise ErrorGuion("Ponle un nombre al asistente.")
    if g["vestido"] not in vestidos():
        raise ErrorGuion("Ese diseño no está instalado.")
    if not g["secciones"]["general"]["texto"]:
        raise ErrorGuion("La sección General necesita una frase: se usa cuando las demás están vacías.")
    for c, s in g["secciones"].items():
        for a in s["acciones"]:
            donde = f"{SECCIONES[c]}, botón «{a['texto']}»: "
            if a["tipo"] not in TIPOS:
                raise ErrorGuion(donde + "elige qué hace.")
            if a["tipo"] == "ir" and (a["valor"] not in SECCIONES or a["valor"] == "general"):
                raise ErrorGuion(donde + TIPOS["ir"][1] + ".")
            # solo http(s): nunca "javascript:" ni otros esquemas
            if a["tipo"] == "enlace" and not re.fullmatch(r"https?://[^\s<>\"']{3,290}", a["valor"]):
                raise ErrorGuion(donde + "la dirección debe empezar con https://")
            if a["tipo"] in ("agenda", "entrar"):
                a["valor"] = ""


def publico(g: dict) -> dict:
    """Lo que recibe el navegador."""
    nombre = g["vestido"] if g["vestido"] in vestidos() else VESTIDO_BASE    # por si borraron la carpeta
    return {"activo": True, "version": VERSION, "nombre": g["nombre"],
            "vestido": {"nombre": nombre, "ruta": f"asistente/vestidos/{nombre}/"},
            "caracter": {m: g["caracter"][m] for m in MOMENTOS} if g["caracter"]["activo"] else None,
            "secciones": g["secciones"]}


# ---------- API de la página ----------

@router.get("/config")
async def config():
    g = await guion()
    return JSONResponse(publico(g) if g["activo"] else {"activo": False, "version": VERSION})


@router.post("/evento", status_code=204)
async def evento(request: Request):
    """Suma 1 al contador del día. Solo acepta valores del guion: nadie puede llenar la tabla de basura."""
    revisar_origen(request)
    try:
        e = await request.json()
    except ValueError:
        raise HTTPException(400, "Evento no válido.")
    if not isinstance(e, dict) or e.get("tipo") not in EVENTOS or e.get("seccion") not in list(SECCIONES):
        raise HTTPException(400, "Evento no válido.")
    g = await guion()
    accion = ""
    if e["tipo"] == "accion":
        accion = e.get("accion")
        # con el respaldo, una sección sin frase muestra los botones de "general"
        botones = g["secciones"][e["seccion"]]["acciones"] + g["secciones"]["general"]["acciones"]
        if accion not in [a["texto"] for a in botones]:
            return Response(status_code=204)      # página abierta con un guion anterior: no se cuenta
    if g["activo"]:
        await db.contar_asistente(e["tipo"], e["seccion"], accion)
    return Response(status_code=204)
