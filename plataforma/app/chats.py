"""Lectura de conversaciones del chatbot (biaani_db de whatsapp-chatbot). SOLO LECTURA.

Tablas que usa (ver biaani-oax/whatsapp-chatbot → sql/schema.sql):
  users(id, platform, platform_user_id, display_name, created_at)
  conversations(id, user_id, summary, created_at, updated_at)
  messages(id, conversation_id, role, content, metadata, created_at)

Defensa en capas para que nunca escriba:
  1. El rol de Postgres solo tiene SELECT (sql/rol-solo-lectura.sql).
  2. Cada conexión abre con default_transaction_read_only=on.
  3. Este archivo solo tiene SELECT con parámetros ($1), nunca SQL armado con texto.

Sin DATABASE_URL se muestran conversaciones de ejemplo para ver el diseño.
"""
from datetime import datetime, timedelta, timezone

import asyncpg

from .config import CONFIG

POR_PAGINA = 80
_pool: asyncpg.Pool | None = None


async def conectar() -> None:
    global _pool
    if CONFIG.database_url and _pool is None:
        _pool = await asyncpg.create_pool(
            dsn=CONFIG.database_url,
            min_size=1,
            max_size=4,
            command_timeout=10,
            server_settings={
                "default_transaction_read_only": "on",
                "statement_timeout": "5000",
                "application_name": "biaani-plataforma",
            },
        )


async def cerrar() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def modo_ejemplo() -> bool:
    return _pool is None


def _patron(texto: str) -> str:
    """Búsqueda segura con ILIKE: escapa % y _ que escriba la persona."""
    t = texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{t}%"


async def lista_conversaciones(busqueda: str = "") -> list[dict]:
    busqueda = busqueda.strip()[:80]
    if modo_ejemplo():
        filas = _EJEMPLO_LISTA
        if busqueda:
            b = busqueda.lower()
            filas = [f for f in filas if b in (f["nombre"] or "").lower() or b in f["contacto"]]
        return filas

    filas = await _pool.fetch("""
        SELECT c.id, u.platform, u.platform_user_id, u.display_name,
               lm.content AS ultimo, lm.role AS ultimo_rol,
               COALESCE(lm.created_at, c.updated_at) AS cuando
        FROM conversations c
        JOIN users u ON u.id = c.user_id
        LEFT JOIN LATERAL (
            SELECT m.content, m.role, m.created_at
            FROM messages m
            WHERE m.conversation_id = c.id AND m.role <> 'tool'
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
        ) lm ON TRUE
        WHERE $1::text IS NULL
           OR u.display_name ILIKE $1 OR u.platform_user_id ILIKE $1
        ORDER BY cuando DESC
        LIMIT 300
    """, _patron(busqueda) if busqueda else None)
    return [{
        "id": f["id"],
        "plataforma": f["platform"],
        "contacto": f["platform_user_id"],
        "nombre": f["display_name"],
        "ultimo": f["ultimo"],
        "ultimo_rol": f["ultimo_rol"],
        "cuando": f["cuando"],
    } for f in filas]


async def conversacion(conv_id: int, antes_de: int | None = None) -> dict | None:
    """Cabecera + mensajes (los más nuevos primero). antes_de = id para cargar más viejos."""
    if modo_ejemplo():
        cab = next((c for c in _EJEMPLO_LISTA if c["id"] == conv_id), None)
        if not cab:
            return None
        msgs = [m for m in _EJEMPLO_MENSAJES.get(conv_id, [])]
        return {**cab, "mensajes": list(reversed(msgs)), "hay_mas": False}

    cab = await _pool.fetchrow("""
        SELECT c.id, u.platform, u.platform_user_id, u.display_name, c.summary
        FROM conversations c JOIN users u ON u.id = c.user_id
        WHERE c.id = $1
    """, conv_id)
    if not cab:
        return None
    filas = await _pool.fetch("""
        SELECT id, role, content, created_at
        FROM messages
        WHERE conversation_id = $1 AND ($2::bigint IS NULL OR id < $2)
        ORDER BY created_at DESC, id DESC
        LIMIT $3
    """, conv_id, antes_de, POR_PAGINA + 1)
    hay_mas = len(filas) > POR_PAGINA
    return {
        "id": cab["id"],
        "plataforma": cab["platform"],
        "contacto": cab["platform_user_id"],
        "nombre": cab["display_name"],
        "resumen": cab["summary"],
        "mensajes": [{"id": f["id"], "rol": f["role"], "texto": f["content"], "cuando": f["created_at"]}
                     for f in filas[:POR_PAGINA]],
        "hay_mas": hay_mas,
    }


# ---------- Datos de ejemplo (inventados, solo para ver el diseño) ----------

def _hace(**kw) -> datetime:
    return datetime.now(timezone.utc) - timedelta(**kw)


_EJEMPLO_MENSAJES = {
    1: [
        {"id": 1, "rol": "user", "texto": "Hola, buenas tardes. ¿Tienen clases de robótica para niños?", "cuando": _hace(days=1, minutes=30)},
        {"id": 2, "rol": "assistant", "texto": "¡Hola! Sí 😊 Tenemos robótica los sábados para primaria y secundaria. ¿Qué edad tiene tu hijo o hija?", "cuando": _hace(days=1, minutes=29)},
        {"id": 3, "rol": "user", "texto": "Tiene 10 años", "cuando": _hace(minutes=14)},
        {"id": 4, "rol": "tool", "texto": "rag: 3 fragmentos (talleres.md > Robótica)", "cuando": _hace(minutes=14)},
        {"id": 5, "rol": "assistant", "texto": "Perfecto, a los 10 años entra al grupo de primaria. El precio vigente te lo confirmamos por aquí mismo. ¿Quieres que te apartemos un lugar para este sábado?", "cuando": _hace(minutes=13)},
        {"id": 6, "rol": "user", "texto": "¿Y cuánto cuesta?", "cuando": _hace(minutes=2)},
    ],
    2: [
        {"id": 7, "rol": "user", "texto": "Quiero imprimir una pieza en 3D, ¿cómo le hago?", "cuando": _hace(hours=3)},
        {"id": 8, "rol": "assistant", "texto": "¡Claro! Mándanos tu archivo STL y te decimos el tiempo y el costo. También puedes venir el sábado al Maker Space.", "cuando": _hace(hours=3)},
    ],
    3: [
        {"id": 9, "rol": "user", "texto": "Gracias!", "cuando": _hace(days=4)},
        {"id": 10, "rol": "assistant", "texto": "¡Con gusto! Aquí estamos para lo que necesites 💡", "cuando": _hace(days=4)},
    ],
}

_EJEMPLO_LISTA = [
    {"id": 1, "plataforma": "whatsapp", "contacto": "5210000000001", "nombre": "Mamá de Sofía (ejemplo)",
     "ultimo": "¿Y cuánto cuesta?", "ultimo_rol": "user", "cuando": _hace(minutes=2), "resumen": ""},
    {"id": 2, "plataforma": "telegram", "contacto": "100000002", "nombre": "Diego (ejemplo)",
     "ultimo": _EJEMPLO_MENSAJES[2][-1]["texto"], "ultimo_rol": "assistant", "cuando": _hace(hours=3), "resumen": ""},
    {"id": 3, "plataforma": "whatsapp", "contacto": "5210000000003", "nombre": None,
     "ultimo": _EJEMPLO_MENSAJES[3][-1]["texto"], "ultimo_rol": "assistant", "cuando": _hace(days=4), "resumen": ""},
]
