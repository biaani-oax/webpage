"""Lectura del catálogo (esquema publico) y cálculo de precios del carrito.

Los precios salen siempre de la base; el navegador solo manda sku, variante y cantidad.
"""
import json
import re
from decimal import ROUND_HALF_UP, Decimal

import asyncpg
from pydantic import BaseModel, Field, model_validator

_pool: asyncpg.Pool | None = None
DOCENA = 12
PIEZA_DOCENA = "pliego"      # lo único que se vende por docena es papel picado


async def conectar(dsn: str) -> None:
    global _pool
    _pool = await asyncpg.create_pool(dsn, min_size=1, max_size=4, command_timeout=5, server_settings={
        "application_name": "biaani-tienda", "default_transaction_read_only": "on"})


async def cerrar() -> None:
    if _pool:
        await _pool.close()


async def productos() -> list[asyncpg.Record]:
    return await _pool.fetch("SELECT * FROM publico.productos")


async def producto(slug: str) -> asyncpg.Record | None:
    return await _pool.fetchrow("SELECT * FROM publico.productos WHERE slug = $1", slug)


async def precios(skus: list[str]) -> dict[tuple[str, str], list[asyncpg.Record]]:
    """{(sku, variante): [rangos ordenados por cantidad]}"""
    grupos: dict = {}
    for r in await _pool.fetch(
            "SELECT sku, variante, cantidad_min, cantidad_max, precio, precio_desde, nota, sin_pedido_minimo "
            "FROM publico.catalogo WHERE sku = ANY($1) ORDER BY sku, variante, cantidad_min", skus):
        grupos.setdefault((r["sku"], r["variante"]), []).append(r)
    return grupos


async def promociones() -> list[asyncpg.Record]:
    return await _pool.fetch(
        "SELECT * FROM publico.promociones WHERE vigente_desde <= current_date "
        "AND (vigente_hasta IS NULL OR vigente_hasta >= current_date) ORDER BY vigente_hasta")


async def crear_pedido(datos: str) -> tuple[str, str]:
    async with _pool.acquire() as con, con.transaction():
        await con.execute("SET TRANSACTION READ WRITE")        # lo demás de la tienda es de solo lectura
        r = await con.fetchrow("SELECT folio, token FROM publico.crear_pedido($1::jsonb)", datos)
    return r["folio"], r["token"]


async def seguir_pedido(token: str) -> dict | None:
    r = await _pool.fetchval("SELECT publico.seguir_pedido($1)", token)
    return json.loads(r) if r else None


async def icono(sku: str) -> asyncpg.Record | None:
    return await _pool.fetchrow("SELECT version, svg FROM publico.iconos WHERE sku = $1", sku)


async def pedido_minimo() -> Decimal:
    return await _pool.fetchval(
        "SELECT valor FROM publico.reglas WHERE clave = 'pedido_minimo_personalizado'") or Decimal(0)


def dinero(n) -> str:
    n = Decimal(n)
    return f"${n:,.0f}" if n == n.to_integral_value() else f"${n:,.2f}"


def plural(unidad: str, n: int) -> str:
    if n == 1:
        return unidad
    if unidad[-1] in "aeiou":
        return unidad + "s"
    return unidad + "es"


def rango_texto(r, unidad: str) -> str:
    a, b = r["cantidad_min"], r["cantidad_max"]
    if b is None:
        return f"{a} {plural(unidad, a)} o más" if a > 1 else f"por {unidad}"
    return f"{a} {plural(unidad, a)}" if a == b else f"{a} a {b} {plural(unidad, b)}"


def precio_texto(r) -> str:
    """El rango de una sola cantidad (2 llaveros) se muestra por el total."""
    n = r["cantidad_min"]
    if n == r["cantidad_max"] and n > 1:
        return f"{dinero(r['precio'] * n)} en total"
    return ("desde " if r["precio_desde"] else "") + dinero(r["precio"]) + (" c/u" if n > 1 else "")


def _piezas(variante: str, cantidad: int) -> int:
    m = re.match(r"Paquete de (\d+)", variante)
    return cantidad * int(m[1]) if m else cantidad


class Linea(BaseModel):
    sku: str = Field(max_length=20)
    variante: str = Field("", max_length=120)
    cantidad: int = Field(ge=0, le=9999)
    sueltas: int = Field(0, ge=0, lt=DOCENA)      # solo en lo que se vende por docena

    @model_validator(mode="after")
    def algo(self):
        if not self.cantidad and not self.sueltas:
            raise ValueError("cantidad vacía")
        return self


def docenas_texto(piezas: int) -> str:
    d, s = divmod(piezas, DOCENA)
    partes = ([f"{d} {plural('docena', d)}"] if d else []) + ([f"{s} {plural(PIEZA_DOCENA, s)}"] if s else [])
    return " y ".join(partes)


async def calcular(lineas: list[tuple[str, str, int, int]]) -> dict:
    """Precio de cada renglón, avisos y subtotal.

    Devuelve los renglones en el mismo orden en que llegan. Los que comparten sku y opción
    (llaveros con nombres distintos) suman sus piezas para el precio por cantidad.
    Lo que se vende por docena admite piezas sueltas, a precio proporcional redondeado al peso.
    """
    prods = {p["sku"]: p for p in await productos()}
    por_docena = {s for s, p in prods.items() if p["unidad"] == "docena"}
    # En lo que va por docena se cuentan pliegos; en lo demás, la unidad de siempre
    contar = lambda sku, c, sueltas: c * DOCENA + sueltas if sku in por_docena else c
    juntas: dict[tuple[str, str], int] = {}
    for sku, variante, cantidad, sueltas in lineas:
        juntas[(sku, variante)] = juntas.get((sku, variante), 0) + contar(sku, cantidad, sueltas)
    tabla = await precios([s for s, _ in juntas])

    piezas: dict[str, int] = {}
    for (sku, variante), n in juntas.items():
        piezas[sku] = piezas.get(sku, 0) + _piezas(variante, n)

    salida, subtotal, personalizado, completo, aconsejados = [], Decimal(0), False, True, set()
    for sku, variante, cantidad, sueltas in lineas:
        propia = contar(sku, cantidad, sueltas)
        n = juntas[(sku, variante)]        # el rango se elige con la suma; el importe es de este renglón
        p, rangos = prods.get(sku), tabla.get((sku, variante), [])
        if not p or not rangos:
            salida.append({"sku": sku, "variante": variante, "cantidad": propia, "error": "Ya no está disponible."})
            completo = False
            continue
        fila = {"sku": sku, "slug": p["slug"], "nombre": p["nombre"], "variante": variante, "cantidad": propia}
        docena = sku in por_docena
        if sueltas and not docena:
            salida.append(fila | {"error": "Este producto no se vende por docena."})
            completo = False
            continue
        if docena:
            fila |= {"por_docena": DOCENA, "minimo": p["minimo_piezas"] * DOCENA, "detalle": docenas_texto(propia)}
            if piezas[sku] < p["minimo_piezas"] * DOCENA:
                m = p["minimo_piezas"]
                salida.append(fila | {"error": f"Mínimo {m} {plural('docena', m)} ({m * DOCENA} {plural(PIEZA_DOCENA, 2)}); puedes combinar medidas."})
                completo = False
                continue
            n = max(1, n // DOCENA)       # los rangos van en docenas; media de una medida paga el primero
        r = next((r for r in rangos if n >= r["cantidad_min"] and (r["cantidad_max"] is None or n <= r["cantidad_max"])), None)
        if r is None:
            mayor = next((x for x in rangos if x["cantidad_min"] > n), None)
            fila["error"] = (f"Se vende desde {mayor['cantidad_min']} {plural(p['unidad'], mayor['cantidad_min'])}."
                             if mayor else "Esa cantidad se cotiza aparte.")
            completo = False
        else:
            importe = r["precio"] * propia
            if docena:
                importe = (importe / DOCENA).quantize(Decimal(1), ROUND_HALF_UP)
            subtotal += importe
            personalizado = personalizado or (p["personalizado"] and not r["sin_pedido_minimo"])
            fila |= {"unitario": dinero(r["precio"]) + (" por docena" if docena else " c/u"), "importe": dinero(importe), "desde": r["precio_desde"]}
            # ¿Llevar más cuesta igual o menos? (11 llaveros = $330, 12 = $300)
            mejor = next((x for x in rangos if x["cantidad_min"] > n and x["precio"] * x["cantidad_min"] <= r["precio"] * n), None)
            if mejor and not docena and (sku, variante) not in aconsejados:
                aconsejados.add((sku, variante))
                m = mejor["cantidad_min"]
                fila["consejo"] = f"Por {dinero(mejor['precio'] * m)} te llevas {m}."
            if not docena and piezas[sku] < p["minimo_piezas"]:
                fila["error"] = f"Mínimo {p['minimo_piezas']} {plural(p['unidad'], p['minimo_piezas'])}; puedes combinar modelos."
                completo = False
        salida.append(fila)

    minimo = await pedido_minimo()
    aviso = None
    if salida and personalizado and subtotal < minimo:
        aviso = f"El pedido mínimo con personalización es de {dinero(minimo)}."
    return {"lineas": salida, "subtotal": dinero(subtotal), "total": f"{subtotal:.2f}", "bajo_minimo": subtotal < minimo, "aviso": aviso, "completo": completo and not aviso}
