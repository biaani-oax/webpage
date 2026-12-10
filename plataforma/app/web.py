"""Plantillas y utilidades compartidas por todas las páginas."""
import hashlib
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import Request
from fastapi.templating import Jinja2Templates

from .config import CONFIG, PREFIJO
from .seguridad import token_csrf, usuario_actual

AQUI = Path(__file__).parent
ZONA = ZoneInfo(CONFIG.zona_horaria)
ICONOS = sorted(p.stem for p in (AQUI / "estatico" / "img" / "iconos").glob("*.svg"))

# autoescape activado: el texto de los chats o de un perfil no puede inyectar HTML
plantillas = Jinja2Templates(directory=AQUI / "plantillas")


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
    dias = (datetime.now(ZONA).date() - d.date()).days
    if dias == 0:
        return "Hoy"
    if dias == 1:
        return "Ayer"
    if dias < 7:
        return DIAS[d.weekday()].capitalize()
    return f"{d.day} {MESES[d.month - 1]} {d.year}"


def f_cuando_corto(dt):
    """Para listas: hora si es de hoy, si no el día."""
    d = _local(dt)
    if not d:
        return ""
    return f_hora(dt) if d.date() == datetime.now(ZONA).date() else f_dia(dt)


def f_fecha(v):
    if isinstance(v, datetime):
        v = _local(v)
    if isinstance(v, (date, datetime)):
        return f"{v.day} {MESES[v.month - 1]} {v.year}"
    return ""


def f_color(texto):
    """Color de avatar estable por contacto, solo con colores de marca."""
    n = int(hashlib.sha1(str(texto).encode()).hexdigest(), 16)
    return ["azul", "verde", "naranja"][n % 3]


def f_inicial(nombre):
    nombre = (nombre or "").strip()
    return nombre[0].upper() if nombre else "#"


plantillas.env.filters.update(hora=f_hora, dia=f_dia, cuando=f_cuando_corto, fecha=f_fecha,
                              color=f_color, inicial=f_inicial)
plantillas.env.globals.update(P=PREFIJO, CONFIG=CONFIG, ICONOS=ICONOS, hoy=date.today)


async def pagina(request: Request, nombre: str, status_code: int = 200, **ctx):
    if "usuario" not in ctx:
        ctx["usuario"] = await usuario_actual(request)
    ctx["csrf"] = token_csrf(request)
    ctx["aviso"] = request.session.pop("aviso", None)
    return plantillas.TemplateResponse(request, nombre, ctx, status_code=status_code)


def avisar(request: Request, texto: str, tipo: str = "ok") -> None:
    """Mensaje que aparece una vez en la siguiente página (después de guardar)."""
    request.session["aviso"] = {"texto": texto, "tipo": tipo}
