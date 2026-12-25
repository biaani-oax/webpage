"""Base de la plataforma (usuarios, herramientas, permisos, ajustes, bitácora)."""
import json
import logging
from datetime import date

import asyncpg

from .config import CONFIG, RAIZ

log = logging.getLogger("biaani.db")
_pool: asyncpg.Pool | None = None

ESTADOS = ("pendiente", "activo", "pausado", "bloqueado")
PARA = ("todos", "asignada", "admin")


async def _init_con(con):
    await con.set_type_codec("jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")


async def conectar() -> None:
    global _pool
    _pool = await asyncpg.create_pool(dsn=CONFIG.plataforma_db_url, min_size=1, max_size=6,
                                      command_timeout=10, init=_init_con,
                                      server_settings={"application_name": "biaani-plataforma"})
    async with _pool.acquire() as con:
        await con.execute((RAIZ / "sql" / "plataforma.sql").read_text(encoding="utf-8"))
    log.info("base de la plataforma lista")


async def cerrar() -> None:
    if _pool is not None:
        await _pool.close()


def pool() -> asyncpg.Pool:
    return _pool


# ---------- usuarios ----------

async def usuario_por_correo(correo: str):
    return await _pool.fetchrow("SELECT * FROM usuarios WHERE correo = $1", correo.lower())


async def usuario_por_id(uid: int):
    return await _pool.fetchrow("SELECT * FROM usuarios WHERE id = $1", uid)


async def registrar_entrada(correo: str, nombre_google: str, estado_nuevo: str):
    """Crea al usuario si no existe (con estado_nuevo) y marca su último acceso."""
    return await _pool.fetchrow("""
        INSERT INTO usuarios (correo, nombre_google, estado, ultimo_acceso)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (correo) DO UPDATE
           SET nombre_google = COALESCE(EXCLUDED.nombre_google, usuarios.nombre_google),
               ultimo_acceso = NOW()
        RETURNING *
    """, correo.lower(), nombre_google, estado_nuevo)


async def lista_usuarios(busqueda: str = "", estado: str = ""):
    patron = f"%{_escapar_like(busqueda.strip()[:80])}%" if busqueda.strip() else None
    return await _pool.fetch("""
        SELECT u.*, (SELECT count(*) FROM permisos p WHERE p.usuario_id = u.id
                     AND (p.vence IS NULL OR p.vence >= CURRENT_DATE)) AS n_herramientas
        FROM usuarios u
        WHERE ($1::text IS NULL OR u.correo ILIKE $1 OR u.nombre ILIKE $1
               OR u.apellidos ILIKE $1 OR u.nombre_google ILIKE $1)
          AND ($2::text = '' OR u.estado = $2)
        ORDER BY (u.estado = 'pendiente') DESC, u.ultimo_acceso DESC NULLS LAST, u.creado DESC
        LIMIT 500
    """, patron, estado if estado in ESTADOS else "")


async def conteo_estados() -> dict:
    filas = await _pool.fetch("SELECT estado, count(*) n FROM usuarios GROUP BY estado")
    return {f["estado"]: f["n"] for f in filas}


CAMPOS_PERFIL = ("nombre", "apellidos", "fecha_nacimiento", "telefono", "tutor_nombre",
                 "tutor_telefono", "escuela", "grado")


async def guardar_perfil(uid: int, datos: dict) -> None:
    sets = ", ".join(f"{c} = ${i + 2}" for i, c in enumerate(CAMPOS_PERFIL))
    await _pool.execute(f"UPDATE usuarios SET {sets}, actualizado = NOW() WHERE id = $1",
                        uid, *[datos.get(c) for c in CAMPOS_PERFIL])


async def guardar_foto(uid: int, archivo: str | None) -> str | None:
    """Guarda el nombre de la foto nueva y devuelve el de la anterior (para borrarla)."""
    return await _pool.fetchval("""
        WITH vieja AS (SELECT foto FROM usuarios WHERE id = $1)
        UPDATE usuarios SET foto = $2, actualizado = NOW() WHERE id = $1
        RETURNING (SELECT foto FROM vieja)
    """, uid, archivo)


async def guardar_admin_usuario(uid: int, estado: str, notas: str | None) -> None:
    await _pool.execute("UPDATE usuarios SET estado = $2, notas_admin = $3, actualizado = NOW() WHERE id = $1",
                        uid, estado, notas)


async def preregistrar(correo: str, estado: str):
    return await _pool.fetchrow("""
        INSERT INTO usuarios (correo, estado) VALUES ($1, $2)
        ON CONFLICT (correo) DO NOTHING RETURNING id
    """, correo.lower(), estado)


# ---------- herramientas y permisos ----------

async def herramientas(solo_activas: bool = False):
    return await _pool.fetch(
        "SELECT * FROM herramientas WHERE ($1 = FALSE OR activa) ORDER BY orden, nombre", solo_activas)


async def herramienta(hid: int):
    return await _pool.fetchrow("SELECT * FROM herramientas WHERE id = $1", hid)


async def guardar_herramienta(hid: int | None, d: dict):
    if hid is None:
        return await _pool.fetchval("""
            INSERT INTO herramientas (clave, nombre, descripcion, url, icono, para, orden, activa)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id
        """, d["clave"], d["nombre"], d["descripcion"], d["url"], d["icono"], d["para"], d["orden"], d["activa"])
    await _pool.execute("""
        UPDATE herramientas SET nombre=$2, descripcion=$3, url=$4, icono=$5, para=$6, orden=$7, activa=$8
        WHERE id = $1
    """, hid, d["nombre"], d["descripcion"], d["url"], d["icono"], d["para"], d["orden"], d["activa"])
    return hid


async def permisos_de(uid: int) -> dict:
    filas = await _pool.fetch("SELECT * FROM permisos WHERE usuario_id = $1", uid)
    return {f["herramienta_id"]: f for f in filas}


async def guardar_permisos(uid: int, permisos: dict[int, dict]) -> None:
    """Reemplaza los permisos del usuario por los dados {herramienta_id: {url_propia, vence}}."""
    async with _pool.acquire() as con, con.transaction():
        await con.execute("DELETE FROM permisos WHERE usuario_id = $1 AND NOT (herramienta_id = ANY($2::bigint[]))",
                          uid, list(permisos))
        for hid, p in permisos.items():
            await con.execute("""
                INSERT INTO permisos (usuario_id, herramienta_id, url_propia, vence) VALUES ($1,$2,$3,$4)
                ON CONFLICT (usuario_id, herramienta_id) DO UPDATE
                   SET url_propia = EXCLUDED.url_propia, vence = EXCLUDED.vence
            """, uid, hid, p.get("url_propia"), p.get("vence"))


async def herramientas_visibles(usuario: dict) -> list[dict]:
    """Lo que ve una persona en su página, según su estado, rol y permisos."""
    if usuario["rol"] == "admin":
        filas = await _pool.fetch("SELECT *, NULL::text url_propia, NULL::date vence FROM herramientas "
                                  "WHERE activa ORDER BY orden, nombre")
        return [dict(f) for f in filas]
    if usuario["estado"] != "activo":
        return []
    filas = await _pool.fetch("""
        SELECT h.*, p.url_propia, p.vence
        FROM herramientas h
        LEFT JOIN permisos p ON p.herramienta_id = h.id AND p.usuario_id = $1
        WHERE h.activa AND h.para <> 'admin'
          AND (h.para = 'todos' OR (p.usuario_id IS NOT NULL AND (p.vence IS NULL OR p.vence >= $2)))
        ORDER BY h.orden, h.nombre
    """, usuario["id"], date.today())
    return [dict(f) for f in filas]


# ---------- entrada única a Moodle (aula.py) ----------

async def guardar_pase(huella: str, tipo: str, uid: int, segundos: int) -> None:
    await _pool.execute("DELETE FROM pases_aula WHERE vence < NOW()")
    await _pool.execute("""
        INSERT INTO pases_aula (huella, tipo, usuario_id, vence)
        VALUES ($1, $2, $3, NOW() + make_interval(secs => $4))
    """, huella, tipo, uid, segundos)


async def usar_pase(huella: str, tipo: str) -> int | None:
    """Devuelve de quién es el pase y lo borra: cada pase sirve una sola vez."""
    return await _pool.fetchval("""
        DELETE FROM pases_aula WHERE huella = $1 AND tipo = $2 AND vence >= NOW() RETURNING usuario_id
    """, huella, tipo)


# ---------- ajustes y bitácora ----------

async def ajuste(clave: str, defecto=None):
    v = await _pool.fetchval("SELECT valor FROM ajustes WHERE clave = $1", clave)
    return defecto if v is None else v


async def guardar_ajuste(clave: str, valor, autor: str) -> None:
    await _pool.execute("""
        INSERT INTO ajustes (clave, valor, autor) VALUES ($1, $2, $3)
        ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, autor = EXCLUDED.autor, actualizado = NOW()
    """, clave, valor, autor)


async def anotar(quien: str, accion: str, /, **detalle) -> None:
    await _pool.execute("INSERT INTO bitacora (correo, accion, detalle) VALUES ($1, $2, $3)",
                        quien, accion, detalle)


async def bitacora(limite: int = 100):
    return await _pool.fetch("SELECT * FROM bitacora ORDER BY cuando DESC LIMIT $1", limite)


# ---------- asistente flotante ----------

async def contar_asistente(tipo: str, seccion: str, accion: str) -> None:
    await _pool.execute("""
        INSERT INTO asistente_conteo (tipo, seccion, accion) VALUES ($1, $2, $3)
        ON CONFLICT (dia, tipo, seccion, accion) DO UPDATE SET n = asistente_conteo.n + 1
    """, tipo, seccion, accion)


async def conteo_asistente(dias: int = 30):
    return await _pool.fetch("""
        SELECT tipo, seccion, accion, sum(n)::bigint AS n FROM asistente_conteo
        WHERE dia > CURRENT_DATE - $1::int
        GROUP BY tipo, seccion, accion ORDER BY n DESC
    """, dias)


def _escapar_like(t: str) -> str:
    return t.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
