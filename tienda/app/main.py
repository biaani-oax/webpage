"""Tienda demo de Biaani: catálogo, ficha y carrito. Solo lee la base; todavía no crea pedidos."""
import os
import re
import sys
from contextlib import asynccontextmanager
from itertools import groupby
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as ErrorHTTP

from . import catalogo as cat

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
load_dotenv(RAIZ / ".env")
P = "/tienda"
DSN = (os.getenv("TIENDA_DATABASE_URL") or "").strip()
DEMO = os.getenv("TIENDA_DEMO", "0") == "1"
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; "
       "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")


@asynccontextmanager
async def vida(_app):
    if not DSN:
        sys.exit("[tienda] Falta TIENDA_DATABASE_URL (mira .env.example)")
    await cat.conectar(DSN)
    yield
    await cat.cerrar()


app = FastAPI(lifespan=vida, docs_url=None, redoc_url=None, openapi_url=None)
app.mount(f"{P}/estatico", StaticFiles(directory=AQUI / "estatico"))
# Colores, fuentes y logo: los mismos archivos de la plataforma, sin duplicarlos
app.mount(f"{P}/marca", StaticFiles(directory=RAIZ.parent / "plataforma/app/estatico"))

tpl = Jinja2Templates(directory=AQUI / "plantillas")
tpl.env.globals.update(P=P, DEMO=DEMO)
tpl.env.filters.update(dinero=cat.dinero, precio=cat.precio_texto)
tpl.env.globals.update(rango=cat.rango_texto, plural=cat.plural)


@app.middleware("http")
async def encabezados(request: Request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("Content-Security-Policy", CSP)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    return resp


@app.exception_handler(ErrorHTTP)
async def error(request: Request, exc: ErrorHTTP):
    texto = "No encontramos esa página." if exc.status_code == 404 else "Algo salió mal."
    return tpl.TemplateResponse(request, "error.html", {"texto": texto}, status_code=exc.status_code)


@app.get("/")
@app.get(P)
async def raiz():
    return RedirectResponse(f"{P}/")


@app.get(f"{P}/", response_class=HTMLResponse)
async def inicio(request: Request):
    prods = sorted(await cat.productos(), key=lambda p: not p["destacado"])
    orden = list(dict.fromkeys(p["categoria"] for p in await cat.productos()))
    prods.sort(key=lambda p: orden.index(p["categoria"]))
    grupos = [{"nombre": n, "ancla": re.sub(r"\W+", "-", n.lower()), "productos": list(g)}
              for n, g in groupby(prods, key=lambda p: p["categoria"])]
    return tpl.TemplateResponse(request, "inicio.html", {"grupos": grupos})


@app.get(P + "/producto/{slug}", response_class=HTMLResponse)
async def ficha(request: Request, slug: str):
    p = await cat.producto(slug)
    if not p:
        raise HTTPException(404)
    grupos = await cat.precios([p["sku"]])
    variantes = [{"nombre": v, "rangos": r} for (_, v), r in grupos.items()]
    return tpl.TemplateResponse(request, "producto.html", {"p": p, "variantes": variantes})


@app.get(P + "/icono/{sku}.svg")
async def icono(sku: str):
    i = await cat.icono(sku)
    if not i:
        raise HTTPException(404)
    return Response(i["svg"], media_type="image/svg+xml", headers={
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "Cache-Control": "public, max-age=300", "ETag": f'"{i["version"]}"'})


@app.get(f"{P}/carrito", response_class=HTMLResponse)
async def carrito(request: Request):
    return tpl.TemplateResponse(request, "carrito.html", {})


@app.get(f"{P}/alta", response_class=HTMLResponse)
async def alta(request: Request):
    """Marcador: aquí irá el alta de productos. En público no existe."""
    if not DEMO:
        raise HTTPException(404)
    return tpl.TemplateResponse(request, "alta.html", {})


class Linea(BaseModel):
    sku: str = Field(max_length=20)
    variante: str = Field("", max_length=120)
    cantidad: int = Field(ge=1, le=9999)


class Carrito(BaseModel):
    lineas: list[Linea] = Field(max_length=50)


@app.post(f"{P}/api/carrito")
async def api_carrito(c: Carrito):
    return await cat.calcular([(x.sku, x.variante, x.cantidad) for x in c.lineas])
