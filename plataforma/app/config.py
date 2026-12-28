"""Configuración de la plataforma. Todo sale de variables de entorno (.env).

El repo es público: aquí no va ningún correo, secreto, URL de base de datos ni IP.
Lo que se cambia seguido (herramientas, enlaces, ajustes del bot) vive en la base
y se edita desde el panel de administración, no aquí.
"""
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parents[1]          # plataforma/
load_dotenv(RAIZ / ".env")

PREFIJO = "/plataforma"                             # todas las rutas viven aquí


def _lista_origenes(valor: str | None) -> frozenset[str]:
    """'http://servidor:3000, https://biaanioax.com/' → {'http://servidor:3000', 'https://biaanioax.com'}"""
    origenes = set()
    for o in (valor or "").split(","):
        o = o.strip().rstrip("/")
        if not o:
            continue
        if not re.match(r"^https?://[\w.\-]+(:\d{1,5})?$", o):
            sys.exit(f"[config] SITIO_ORIGENES: «{o}» no es un origen válido (ej. http://servidor:3000, sin ruta).")
        origenes.add(o.lower())
    return frozenset(origenes)


def _lista_correos(valor: str | None) -> frozenset[str]:
    return frozenset(c.strip().lower() for c in (valor or "").split(",") if c.strip())


@dataclass(frozen=True)
class Config:
    entorno: str
    base_url: str
    secreto_sesion: str
    google_client_id: str
    google_client_secret: str
    admins: frozenset[str]
    plataforma_db_url: str
    chat_db_url: str | None
    fotos_dir: Path
    bot_url: str
    bot_token: str
    energia_url: str                      # API del panel de energía (rpi3b); vacío = sin sección Estaciones
    energia_terminal_url: str             # terminal web de la rpi3b; vacío = sin enlace
    zona_horaria: str
    servir_sitio: bool
    aula_url: str                         # Moodle; vacío = la tarjeta usa lo que diga Herramientas
    aula_secreto: str                     # llave compartida con Moodle; vacío = sin entrada única
    sitio_origenes: frozenset[str]        # otras direcciones de la página que pueden usar el chat (CORS)

    @property
    def desarrollo(self) -> bool:
        return self.entorno == "desarrollo"

    @property
    def https(self) -> bool:
        return self.base_url.startswith("https://")

    @property
    def google_listo(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def aula_unica(self) -> bool:
        """¿La cuenta de la plataforma sirve para entrar a Moodle? (ver aula.py)"""
        return bool(self.aula_url and self.aula_secreto)

    @property
    def chat_web_listo(self) -> bool:
        # La base del chatbot no hace falta para platicar: solo trae la conversación anterior
        return bool(self.bot_token)


def cargar() -> Config:
    entorno = os.getenv("ENTORNO", "produccion").strip().lower()
    if entorno not in ("produccion", "desarrollo"):
        sys.exit("[config] ENTORNO debe ser 'produccion' o 'desarrollo'")

    secreto = os.getenv("SESSION_SECRET", "")
    if len(secreto) < 32:
        sys.exit("[config] SESSION_SECRET falta o es corto (mínimo 32 caracteres). "
                 "Genera uno con:  python3 -c \"import secrets; print(secrets.token_urlsafe(48))\"")

    admins = _lista_correos(os.getenv("ADMIN_EMAILS"))
    if not admins:
        print("[config] AVISO: ADMIN_EMAILS está vacío; nadie entrará como administrador.")

    plataforma_db = (os.getenv("PLATAFORMA_DATABASE_URL") or "").strip()
    if not plataforma_db:
        sys.exit("[config] Falta PLATAFORMA_DATABASE_URL (la base de usuarios de la plataforma). "
                 "Mira plataforma/README.md, paso 3.")

    bot_token = (os.getenv("BOT_WEB_TOKEN") or "").strip()
    if bot_token and len(bot_token) < 32:
        sys.exit("[config] BOT_WEB_TOKEN debe tener al menos 32 caracteres (el mismo valor que WEB_CHAT_TOKEN del bot).")

    bot_url = os.getenv("BOT_URL", "http://127.0.0.1:8000").rstrip("/")
    if not re.match(r"^https?://", bot_url):
        sys.exit("[config] BOT_URL debe empezar con http:// o https://")

    energia_url = os.getenv("ENERGIA_URL", "").strip().rstrip("/")
    if energia_url and not re.match(r"^https?://", energia_url):
        sys.exit("[config] ENERGIA_URL debe empezar con http:// o https://")
    energia_terminal_url = os.getenv("ENERGIA_TERMINAL_URL", "").strip().rstrip("/")
    if energia_terminal_url and not re.match(r"^https?://", energia_terminal_url):
        sys.exit("[config] ENERGIA_TERMINAL_URL debe empezar con http:// o https://")

    aula_url = os.getenv("AULA_URL", "").strip().rstrip("/")
    if aula_url and not re.match(r"^https?://[\w.\-]+(:\d{1,5})?$", aula_url):
        sys.exit("[config] AULA_URL debe ser la dirección de Moodle sin ruta (ej. https://aula.tu-dominio.com).")
    aula_secreto = os.getenv("AULA_CLIENT_SECRET", "").strip()
    if aula_secreto and len(aula_secreto) < 32:
        sys.exit("[config] AULA_CLIENT_SECRET debe tener al menos 32 caracteres "
                 "(la genera scripts/entrada-unica.sh de moodle-server).")

    cfg = Config(
        entorno=entorno,
        base_url=os.getenv("BASE_URL", "http://localhost:8100").rstrip("/"),
        secreto_sesion=secreto,
        google_client_id=os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        google_client_secret=os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
        admins=admins,
        plataforma_db_url=plataforma_db,
        chat_db_url=(os.getenv("DATABASE_URL") or "").strip() or None,
        fotos_dir=Path(os.getenv("FOTOS_DIR") or RAIZ / "datos" / "fotos"),
        bot_url=bot_url,
        bot_token=bot_token,
        energia_url=energia_url,
        energia_terminal_url=energia_terminal_url,
        zona_horaria=os.getenv("ZONA_HORARIA", "America/Mexico_City"),
        servir_sitio=os.getenv("SERVIR_SITIO", "0") == "1",
        aula_url=aula_url,
        aula_secreto=aula_secreto,
        sitio_origenes=_lista_origenes(os.getenv("SITIO_ORIGENES")),
    )

    if not cfg.desarrollo and not cfg.google_listo:
        sys.exit("[config] En producción hacen falta GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.")
    for viejo in ("ACCESO_ALUMNOS", "ALUMNOS_EMAILS", "MOODLE_URL_ADMIN", "MOODLE_URL_ALUMNOS",
                  "COMFYUI_URL", "ANYTHINGLLM_URL"):
        if os.getenv(viejo):
            print(f"[config] AVISO: {viejo} ya no se usa; eso se configura en el panel de administración.")
    if cfg.desarrollo:
        print("[config] ⚠️  ENTORNO=desarrollo: existe un acceso de prueba sin Google en "
              f"{PREFIJO}/entrar-prueba. Nunca lo uses en el servidor.")
    return cfg


CONFIG = cargar()
