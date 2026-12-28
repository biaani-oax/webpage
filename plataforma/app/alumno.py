"""Páginas del alumno: sus herramientas (Moodle incluido) y su perfil con foto."""
import re
from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, RedirectResponse

from . import aula, db, fotos
from .config import PREFIJO
from .seguridad import requiere_usuario, revisar_csrf
from .web import avisar, pagina

router = APIRouter(prefix=PREFIJO)

# Límites de cada campo del perfil (lo que el formulario acepta)
LARGOS = {"nombre": 60, "apellidos": 80, "telefono": 20, "tutor_nombre": 120,
          "tutor_telefono": 20, "escuela": 120, "grado": 40}


@router.get("/alumno")
async def inicio_alumno(request: Request, u: dict = Depends(requiere_usuario)):
    return await pagina(request, "alumno.html", usuario=u,
                        herramientas=aula.con_enlace(await db.herramientas_visibles(u)),
                        seccion="inicio")


@router.get("/alumno/perfil")
async def ver_perfil(request: Request, u: dict = Depends(requiere_usuario)):
    return await pagina(request, "perfil.html", usuario=u, perfil=u, seccion="perfil", errores={})


def limpiar_perfil(form) -> tuple[dict, dict]:
    """Devuelve (datos, errores). Teléfonos: solo dígitos, espacios, + y guiones."""
    datos, errores = {}, {}
    for campo, largo in LARGOS.items():
        v = " ".join((form.get(campo) or "").split())[:largo] or None
        if v and campo.endswith("telefono") and not re.fullmatch(r"\+?[\d\s\-()]{7,20}", v):
            errores[campo] = "Escribe solo números (10 dígitos)."
        datos[campo] = v
    nac = (form.get("fecha_nacimiento") or "").strip()
    datos["fecha_nacimiento"] = None
    if nac:
        try:
            d = date.fromisoformat(nac)
            if not date(1930, 1, 1) <= d <= date.today():
                raise ValueError
            datos["fecha_nacimiento"] = d
        except ValueError:
            errores["fecha_nacimiento"] = "Fecha no válida."
    if not datos["nombre"]:
        errores["nombre"] = "Escribe tu nombre."
    return datos, errores


@router.post("/alumno/perfil")
async def guardar_perfil(request: Request, u: dict = Depends(requiere_usuario)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    datos, errores = limpiar_perfil(form)
    if errores:
        return await pagina(request, "perfil.html", status_code=422, usuario=u,
                            perfil={**u, **datos}, seccion="perfil", errores=errores)
    await db.guardar_perfil(u["id"], datos)
    avisar(request, "Guardamos tu perfil.")
    return RedirectResponse(f"{PREFIJO}/alumno/perfil", status_code=303)


async def subir_foto_de(request: Request, uid: int, archivo: UploadFile) -> str | None:
    """Procesa y guarda la foto; devuelve un mensaje de error o None."""
    contenido = await archivo.read(fotos.MAX_BYTES + 1)
    try:
        jpeg = fotos.procesar(contenido)
    except fotos.FotoInvalida as e:
        return str(e)
    nombre = fotos.guardar(uid, jpeg)
    vieja = await db.guardar_foto(uid, nombre)
    fotos.borrar(vieja)
    return None


@router.post("/alumno/foto")
async def subir_foto(request: Request, foto: UploadFile = File(...), csrf: str = Form(""),
                     u: dict = Depends(requiere_usuario)):
    revisar_csrf(request, csrf)
    error = await subir_foto_de(request, u["id"], foto)
    avisar(request, error or "Foto actualizada.", "error" if error else "ok")
    return RedirectResponse(f"{PREFIJO}/alumno/perfil", status_code=303)


@router.get("/fotos/{uid}")
async def ver_foto(uid: int, u: dict = Depends(requiere_usuario)):
    """La foto solo la ven su dueño y administración."""
    if u["id"] != uid and u["rol"] != "admin":
        raise HTTPException(404)
    fila = await db.usuario_por_id(uid)
    ruta = fotos.ruta(fila["foto"]) if fila else None
    if not ruta:
        raise HTTPException(404)
    return FileResponse(ruta, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})
