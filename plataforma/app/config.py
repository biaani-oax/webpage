"""Configuración de la plataforma. Todo sale de variables de entorno (.env).

El repo es público: aquí no va ningún correo, secreto, URL de base de datos ni IP.
"""
import os
import sys
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parents[1]          # plataforma/
load_dotenv(RAIZ / ".env")

PREFIJO = "/plataforma"                             # todas las rutas viven aquí


def _lista_correos(valor: str | None) -> frozenset[str]:
    return frozenset(c.strip().lower() for c in (valor or "").split(",") if c.strip())


def _url_o_none(nombre: str) -> str | None:
    """Enlaces opcionales (Moodle, ComfyUI...). Vacío = 'Próximamente'."""
    valor = (os.getenv(nombre) or "").strip()
    if not valor:
        return None
    if not valor.startswith(("https://", "http://")):
        sys.exit(f"[config] {nombre} debe empezar con https:// (o http:// en tu red)")
    return valor


@dataclass(frozen=True)
class Config:
    entorno: str
    base_url: str
    secreto_sesion: str
    google_client_id: str
    google_client_secret: str
    admins: frozenset[str]
    acceso_alumnos: str                 # "todos" | "lista"
    alumnos: frozenset[str]
    database_url: str | None
    zona_horaria: str
    servir_sitio: bool
    enlaces: dict

    @property
    def desarrollo(self) -> bool:
        return self.entorno == "desarrollo"

    @property
    def https(self) -> bool:
        return self.base_url.startswith("https://")

    @property
    def google_listo(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)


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

    acceso = os.getenv("ACCESO_ALUMNOS", "todos").strip().lower()
    if acceso not in ("todos", "lista"):
        sys.exit("[config] ACCESO_ALUMNOS debe ser 'todos' o 'lista'")

    cfg = Config(
        entorno=entorno,
        base_url=os.getenv("BASE_URL", "http://localhost:8100").rstrip("/"),
        secreto_sesion=secreto,
        google_client_id=os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        google_client_secret=os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
        admins=admins,
        acceso_alumnos=acceso,
        alumnos=_lista_correos(os.getenv("ALUMNOS_EMAILS")),
        database_url=(os.getenv("DATABASE_URL") or "").strip() or None,
        zona_horaria=os.getenv("ZONA_HORARIA", "America/Mexico_City"),
        servir_sitio=os.getenv("SERVIR_SITIO", "0") == "1",
        enlaces={
            "moodle_admin": _url_o_none("MOODLE_URL_ADMIN"),
            "moodle_alumnos": _url_o_none("MOODLE_URL_ALUMNOS"),
            "comfyui": _url_o_none("COMFYUI_URL"),
            "anythingllm": _url_o_none("ANYTHINGLLM_URL"),
        },
    )

    if not cfg.desarrollo and not cfg.google_listo:
        sys.exit("[config] En producción hacen falta GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.")
    if cfg.desarrollo:
        print("[config] ⚠️  ENTORNO=desarrollo: existe un acceso de prueba sin Google en "
              f"{PREFIJO}/entrar-prueba. Nunca lo uses en el servidor.")
    return cfg


CONFIG = cargar()
