"""Panel de administración: Inicio, Usuarios, Herramientas, Chatbot web (visor), Chatbot (ajustes),
Asistente flotante y Pedidos."""
import logging
import os
import re
from datetime import date

import httpx2 as httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import JSONResponse, RedirectResponse, Response

from . import ajustes_bot, asistente, aula, chats, db, espera, pedidos
from .alumno import limpiar_perfil, subir_foto_de
from .config import PREFIJO
from .seguridad import es_admin, requiere_admin, revisar_csrf
from .web import ICONOS, avisar, pagina, plantillas

router = APIRouter(prefix=f"{PREFIJO}/admin")
log = logging.getLogger("biaani.admin")

REFRESCO_MIN, REFRESCO_MAX = 3, 300


# ---------- Inicio ----------

@router.get("")
async def inicio(request: Request, u: dict = Depends(requiere_admin)):
    return await pagina(request, "admin/inicio.html", usuario=u, pestana="inicio",
                        conteo=await db.conteo_estados(), bitacora=await db.bitacora(15),
                        ejemplo=chats.modo_ejemplo(),
                        puertas=aula.con_enlace([dict(h) for h in await db.herramientas(True)
                                                 if h["clave"].startswith(("moodle", "agenda"))]))


# ---------- Usuarios ----------

@router.get("/usuarios")
async def usuarios(request: Request, q: str = Query("", max_length=80), estado: str = Query("", max_length=12),
                   u: dict = Depends(requiere_admin)):
    return await pagina(request, "admin/usuarios.html", usuario=u, pestana="usuarios",
                        lista=await db.lista_usuarios(q, estado), q=q, estado=estado,
                        conteo=await db.conteo_estados(), nuevos=await db.ajuste("nuevos_alumnos", "pendiente"),
                        estados=db.ESTADOS)


@router.post("/usuarios/registro")
async def registro(request: Request, nuevos: str = Form(...), csrf: str = Form(""),
                   u: dict = Depends(requiere_admin)):
    revisar_csrf(request, csrf)
    if nuevos not in ("pendiente", "activo"):
        raise HTTPException(400, "Opción no válida.")
    await db.guardar_ajuste("nuevos_alumnos", nuevos, u["correo"])
    await db.anotar(u["correo"], "registro", nuevos_alumnos=nuevos)
    avisar(request, "Listo: quien entre por primera vez quedará " + ("activo." if nuevos == "activo" else "pendiente hasta que lo actives."))
    return RedirectResponse(f"{PREFIJO}/admin/usuarios", status_code=303)


@router.post("/usuarios/nuevo")
async def usuario_nuevo(request: Request, correo: str = Form(...), csrf: str = Form(""),
                        u: dict = Depends(requiere_admin)):
    revisar_csrf(request, csrf)
    correo = correo.strip().lower()
    if not re.fullmatch(r"[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}", correo):
        avisar(request, "Ese correo no parece válido.", "error")
        return RedirectResponse(f"{PREFIJO}/admin/usuarios", status_code=303)
    fila = await db.preregistrar(correo, "activo")
    if fila is None:
        existente = await db.usuario_por_correo(correo)
        return RedirectResponse(f"{PREFIJO}/admin/usuarios/{existente['id']}", status_code=303)
    await db.anotar(u["correo"], "alta", correo=correo)
    avisar(request, f"Agregamos a {correo}. Ya puede entrar con su cuenta de Google.")
    return RedirectResponse(f"{PREFIJO}/admin/usuarios/{fila['id']}", status_code=303)


async def _ficha(request: Request, admin_: dict, uid: int, perfil=None, errores=None, status_code=200):
    fila = await db.usuario_por_id(uid)
    if not fila:
        raise HTTPException(404, "Ese usuario no existe.")
    return await pagina(request, "admin/usuario.html", status_code=status_code, usuario=admin_,
                        pestana="usuarios", alumno=fila, perfil=perfil or fila, errores=errores or {},
                        es_admin_alumno=es_admin(fila["correo"]), estados=db.ESTADOS,
                        herramientas=[h for h in await db.herramientas() if h["para"] != "admin"],
                        permisos=await db.permisos_de(uid))


@router.get("/usuarios/{uid}")
async def ficha(request: Request, uid: int, u: dict = Depends(requiere_admin)):
    return await _ficha(request, u, uid)


def _url_ok(v: str) -> bool:
    return bool(re.fullmatch(r"https?://[^\s<>\"']{3,300}", v))


@router.post("/usuarios/{uid}")
async def guardar_ficha(request: Request, uid: int, u: dict = Depends(requiere_admin)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    fila = await db.usuario_por_id(uid)
    if not fila:
        raise HTTPException(404)

    datos, errores = limpiar_perfil(form)
    errores.pop("nombre", None)                       # admin puede dejarlo vacío (alta por correo)
    estado = form.get("estado", fila["estado"])
    if estado not in db.ESTADOS or (es_admin(fila["correo"]) and estado == "bloqueado"):
        errores["estado"] = "Estado no válido."
    notas = (form.get("notas_admin") or "").strip()[:2000] or None

    permisos = {}
    for h in await db.herramientas():
        if h["para"] != "asignada" or form.get(f"h_{h['id']}") != "1":
            continue
        url = (form.get(f"url_{h['id']}") or "").strip() or None
        vence = (form.get(f"vence_{h['id']}") or "").strip() or None
        if url and not _url_ok(url):
            errores[f"url_{h['id']}"] = "La dirección debe empezar con https://"
        if vence:
            try:
                vence = date.fromisoformat(vence)
            except ValueError:
                errores[f"vence_{h['id']}"] = "Fecha no válida."
        permisos[h["id"]] = {"url_propia": url, "vence": vence}

    if errores:
        return await _ficha(request, u, uid, perfil={**dict(fila), **datos, "estado": estado, "notas_admin": notas},
                            errores=errores, status_code=422)
    await db.guardar_perfil(uid, datos)
    await db.guardar_admin_usuario(uid, estado, notas)
    await db.guardar_permisos(uid, permisos)
    await db.anotar(u["correo"], "usuario", correo=fila["correo"], estado=estado,
                    herramientas=sorted(permisos))
    avisar(request, "Cambios guardados.")
    return RedirectResponse(f"{PREFIJO}/admin/usuarios/{uid}", status_code=303)


@router.post("/usuarios/{uid}/foto")
async def foto_alumno(request: Request, uid: int, foto: UploadFile = File(...), csrf: str = Form(""),
                      u: dict = Depends(requiere_admin)):
    revisar_csrf(request, csrf)
    if not await db.usuario_por_id(uid):
        raise HTTPException(404)
    error = await subir_foto_de(request, uid, foto)
    avisar(request, error or "Foto actualizada.", "error" if error else "ok")
    return RedirectResponse(f"{PREFIJO}/admin/usuarios/{uid}", status_code=303)


# ---------- Herramientas ----------

@router.get("/herramientas")
async def herramientas(request: Request, editar: str | None = None, u: dict = Depends(requiere_admin)):
    lista = await db.herramientas()
    actual = None
    if editar == "nueva":
        actual = {"id": None, "clave": "", "nombre": "", "descripcion": "", "url": "", "icono": "chip-ia",
                  "para": "asignada", "orden": 100, "activa": True}
    elif editar and editar.isdigit():
        actual = await db.herramienta(int(editar))
    return await pagina(request, "admin/herramientas.html", usuario=u, pestana="herramientas",
                        lista=lista, actual=actual, error=None)


@router.post("/herramientas")
async def guardar_herramienta(request: Request, u: dict = Depends(requiere_admin)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    hid = int(form["id"]) if (form.get("id") or "").isdigit() else None
    d = {
        "clave": (form.get("clave") or "").strip().lower(),
        "nombre": " ".join((form.get("nombre") or "").split())[:60],
        "descripcion": " ".join((form.get("descripcion") or "").split())[:200],
        "url": (form.get("url") or "").strip() or None,
        "icono": form.get("icono") if form.get("icono") in ICONOS else "chip-ia",
        "para": form.get("para") if form.get("para") in db.PARA else "asignada",
        "orden": int(form["orden"]) if (form.get("orden") or "").lstrip("-").isdigit() else 100,
        "activa": form.get("activa") == "1",
    }
    error = None
    if not d["nombre"]:
        error = "Ponle un nombre."
    elif d["url"] and not _url_ok(d["url"]):
        error = "La dirección debe empezar con https:// (o http:// dentro de tu red)."
    elif hid is None and not re.fullmatch(r"[a-z0-9-]{2,40}", d["clave"]):
        error = "La clave: solo minúsculas, números y guiones (ej. estacion-gpu)."
    if error:
        return await pagina(request, "admin/herramientas.html", status_code=422, usuario=u,
                            pestana="herramientas", lista=await db.herramientas(),
                            actual={**d, "id": hid}, error=error)
    try:
        hid = await db.guardar_herramienta(hid, d)
    except Exception as e:      # clave repetida
        if "unique" not in str(e).lower():
            raise
        return await pagina(request, "admin/herramientas.html", status_code=422, usuario=u,
                            pestana="herramientas", lista=await db.herramientas(),
                            actual={**d, "id": None}, error="Ya existe una herramienta con esa clave.")
    await db.anotar(u["correo"], "herramienta", clave=d["clave"] or hid, url=d["url"], activa=d["activa"])
    avisar(request, f"Guardamos «{d['nombre']}».")
    return RedirectResponse(f"{PREFIJO}/admin/herramientas", status_code=303)


# ---------- Chatbot web (visor estilo WhatsApp Web) ----------

def _qs(q: str, plat: str) -> str:
    from urllib.parse import urlencode
    p = {k: v for k, v in (("q", q), ("plat", plat)) if v}
    return ("?" + urlencode(p)) if p else ""


@router.get("/chats")
@router.get("/chats/{conv_id}")
async def visor_chats(request: Request, conv_id: int | None = None,
                      q: str = Query("", max_length=80), plat: str = Query("", max_length=10),
                      antes: int | None = Query(None, ge=1), u: dict = Depends(requiere_admin)):
    lista = await chats.lista_conversaciones(q, plat)
    actual = None
    if conv_id is not None:
        actual = await chats.conversacion(conv_id, antes)
        if actual is None:
            raise HTTPException(404, "Esa conversación no existe.")
    return await pagina(request, "admin/chats.html", usuario=u, pestana="chats", lista=lista, actual=actual,
                        q=q, plat=plat if plat in chats.PLATAFORMAS else "", qs=_qs(q, plat),
                        ejemplo=chats.modo_ejemplo(), ultimo=await chats.ultimo_id(),
                        refresco=await db.ajuste("visor_refresco_seg", 5), antes=antes)


@router.get("/chats-actualizar")
async def visor_actualizar(request: Request, ultimo: int = Query(0, ge=0), conv: int | None = Query(None, ge=1),
                           desde: int = Query(0, ge=0), q: str = Query("", max_length=80),
                           plat: str = Query("", max_length=10), u: dict = Depends(requiere_admin)):
    """Lo llama visor.js cada N segundos. Si no hay mensajes nuevos en TODA la base,
    responde 204 sin consultar nada más (una sola lectura barata por intervalo)."""
    nuevo_ultimo = await chats.ultimo_id()
    if nuevo_ultimo == ultimo:
        return Response(status_code=204)
    entorno = {"P": PREFIJO, "qs": _qs(q, plat)}
    lista = await chats.lista_conversaciones(q, plat)
    html_lista = plantillas.get_template("admin/_lista_chats.html").render(lista=lista, actual={"id": conv}, **entorno)
    html_mensajes, nuevo_desde = "", desde
    if conv:
        msgs = await chats.mensajes_nuevos(conv, desde)
        if msgs:
            nuevo_desde = msgs[0]["id"]
            html_mensajes = plantillas.get_template("admin/_mensajes.html").render(mensajes=msgs, **entorno)
    return JSONResponse({"ultimo": nuevo_ultimo, "desde": nuevo_desde, "lista": html_lista,
                         "mensajes": html_mensajes})


# ---------- Chatbot (ajustes) ----------

OTRO_MODELO = "__otro__"   # opción «Otro (escribir nombre)…» del desplegable de modelos


async def _modelos_de(host: str) -> list[dict] | None:
    """Modelos instalados en un Ollama (GET /api/tags), para el desplegable del formulario.

    Ollama no usa llaves, así que la plataforma lo consulta directo (solo lectura). Sin host en los
    ajustes se usa OLLAMA_HOST del .env de la plataforma o el Ollama local. None = no respondió.
    """
    host = (host or os.getenv("OLLAMA_HOST") or "http://127.0.0.1:11434").rstrip("/")
    if not host.startswith(("http://", "https://")):
        host = "http://" + host
    try:
        async with httpx.AsyncClient(timeout=2.0) as cli:
            r = await cli.get(f"{host}/api/tags")
            r.raise_for_status()
            modelos = r.json().get("models", [])
    except Exception as e:
        log.info("No se pudo leer la lista de modelos de %s: %s", host, e)
        return None
    lista = []
    for m in modelos:
        nombre = m.get("name") or m.get("model")
        if not nombre:
            continue
        det = m.get("details") or {}
        extra = [x for x in (det.get("parameter_size"), det.get("quantization_level")) if x]
        if m.get("size"):
            extra.append(f"{m['size'] / 1e9:.1f} GB")
        lista.append({"nombre": nombre, "detalle": " · ".join(extra)})
    return sorted(lista, key=lambda m: m["nombre"])


async def _pagina_chatbot(request: Request, u: dict, valores: dict, versiones, error: str | None = None,
                          status_code: int = 200):
    modelos = await _modelos_de(valores["host"]) if valores["proveedor"] == "ollama" else None
    return await pagina(request, "admin/chatbot.html", status_code=status_code, usuario=u, pestana="chatbot",
                        valores=valores, campos=ajustes_bot.CAMPOS, versiones=versiones, modelos=modelos,
                        otro_modelo=OTRO_MODELO, error=error,
                        refresco=await db.ajuste("visor_refresco_seg", 5), sin_base=chats.modo_ejemplo())


@router.get("/chatbot")
async def chatbot(request: Request, u: dict = Depends(requiere_admin)):
    versiones = await chats.ajustes_bot_versiones()
    actuales = ajustes_bot.con_defectos(versiones[0]["datos"] if versiones else None)
    return await _pagina_chatbot(request, u, actuales, versiones)


@router.get("/chatbot/modelos")
async def modelos_chatbot(host: str = Query("", max_length=200), u: dict = Depends(requiere_admin)):
    """Lista de modelos para refrescar el desplegable al cambiar la máquina (sin recargar la página)."""
    host = host.strip()
    if host and not ajustes_bot.URL_VALIDA.match(host):
        return JSONResponse({"ok": False, "error": "URL no válida"}, status_code=422)
    modelos = await _modelos_de(host)
    return JSONResponse({"ok": modelos is not None, "modelos": modelos or []},
                        headers={"Cache-Control": "no-store"})


@router.post("/chatbot")
async def guardar_chatbot(request: Request, u: dict = Depends(requiere_admin)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    versiones = await chats.ajustes_bot_versiones()
    if versiones is None:
        raise HTTPException(409, "La base del chatbot aún no tiene la tabla bot_ajustes: actualiza whatsapp-chatbot.")
    form = dict(form)
    if form.get("modelo") == OTRO_MODELO:          # eligió «Otro…» en el desplegable
        form["modelo"] = form.get("modelo_otro", "")
    try:
        datos = ajustes_bot.validar(form)
    except ajustes_bot.ErrorAjustes as e:
        valores = {**ajustes_bot.con_defectos(versiones[0]["datos"] if versiones else None),
                   **{k: form.get(k) for k in ajustes_bot.CAMPOS}}
        return await _pagina_chatbot(request, u, valores, versiones, error=str(e), status_code=422)
    vid = await chats.guardar_ajustes_bot(datos, u["correo"])
    await db.anotar(u["correo"], "chatbot", version=vid, modelo=datos["modelo"],
                    piloto_automatico=datos["piloto_automatico"])
    avisar(request, f"Guardado (versión {vid}). El bot lo toma en unos segundos, sin reiniciar.")
    return RedirectResponse(f"{PREFIJO}/admin/chatbot", status_code=303)


@router.post("/chatbot/restaurar")
async def restaurar_chatbot(request: Request, version: int = Form(...), csrf: str = Form(""),
                            u: dict = Depends(requiere_admin)):
    revisar_csrf(request, csrf)
    versiones = await chats.ajustes_bot_versiones(200) or []
    v = next((x for x in versiones if x["id"] == version), None)
    if not v:
        raise HTTPException(404, "Esa versión no existe.")
    vid = await chats.guardar_ajustes_bot(ajustes_bot.con_defectos(v["datos"]), u["correo"])
    await db.anotar(u["correo"], "chatbot-restaurar", desde=version, version=vid)
    avisar(request, f"Restauramos la versión {version} (quedó como versión {vid}).")
    return RedirectResponse(f"{PREFIJO}/admin/chatbot", status_code=303)


@router.post("/chatbot/visor")
async def guardar_refresco(request: Request, refresco: int = Form(...), csrf: str = Form(""),
                           u: dict = Depends(requiere_admin)):
    revisar_csrf(request, csrf)
    if not REFRESCO_MIN <= refresco <= REFRESCO_MAX:
        avisar(request, f"El refresco debe estar entre {REFRESCO_MIN} y {REFRESCO_MAX} segundos.", "error")
    else:
        await db.guardar_ajuste("visor_refresco_seg", refresco, u["correo"])
        avisar(request, f"El visor se actualizará cada {refresco} s.")
    return RedirectResponse(f"{PREFIJO}/admin/chatbot#visor", status_code=303)


# ---------- Asistente flotante (guion; ver app/asistente.py) ----------

async def _pagina_asistente(request: Request, u: dict, guion: dict, error: str | None = None, status_code: int = 200):
    conteo = await db.conteo_asistente()
    totales = {t: sum(f["n"] for f in conteo if f["tipo"] == t) for t in asistente.EVENTOS}
    return await pagina(request, "admin/asistente.html", status_code=status_code, usuario=u, pestana="asistente",
                        guion=guion, secciones=asistente.SECCIONES, tipos=asistente.TIPOS,
                        vestidos=asistente.vestidos(), momentos=asistente.MOMENTOS, max_acciones=asistente.MAX_ACCIONES, error=error,
                        totales=totales, botones=[f for f in conteo if f["tipo"] == "accion"][:10],
                        espera=await espera.ajustes(), etapas=espera.ETAPAS)


@router.get("/asistente")
async def ver_asistente(request: Request, u: dict = Depends(requiere_admin)):
    return await _pagina_asistente(request, u, await asistente.guion())


@router.post("/asistente")
async def guardar_asistente(request: Request, u: dict = Depends(requiere_admin)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    guion = asistente.leer_formulario(form)
    try:
        asistente.validar(guion)
    except asistente.ErrorGuion as e:
        return await _pagina_asistente(request, u, guion, error=str(e), status_code=422)
    await db.guardar_ajuste("asistente", guion, u["correo"])
    await db.anotar(u["correo"], "asistente", activo=guion["activo"], vestido=guion["vestido"])
    avisar(request, "Guardado. " + ("El asistente ya aparece en la página." if guion["activo"]
                                    else "El asistente está apagado: la página muestra la burbuja de chat de siempre."))
    return RedirectResponse(f"{PREFIJO}/admin/asistente", status_code=303)


@router.post("/asistente/espera")
async def guardar_espera(request: Request, u: dict = Depends(requiere_admin)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    nuevos = espera.leer_formulario(form)
    await db.guardar_ajuste("espera", nuevos, u["correo"])
    await db.anotar(u["correo"], "espera", variar=nuevos["variar"])
    avisar(request, "Guardado. Quien abra o recargue la página verá los textos nuevos.")
    return RedirectResponse(f"{PREFIJO}/admin/asistente#espera", status_code=303)


@router.get("/asistente/prueba")
async def probar_asistente(request: Request, vestido: str = Query("", max_length=40),
                           u: dict = Depends(requiere_admin)):
    """Banco de pruebas: el asistente de verdad sobre una página de mentira, aunque esté apagado."""
    guion = await asistente.guion()
    if vestido in asistente.vestidos():
        guion["vestido"] = vestido
    return await pagina(request, "admin/asistente_prueba.html", usuario=u, datos=asistente.publico(guion),
                        secciones=asistente.SECCIONES, vestidos=asistente.vestidos())


# ---------- Pedidos (ventana a una hoja de Google Sheets; ver app/pedidos.py) ----------

async def _pagina_pedidos(request: Request, u: dict, q: str = "", actual: dict | None = None,
                          borrar: dict | None = None, error: str | None = None, status_code: int = 200):
    tabla, error_hoja = None, None
    try:
        tabla = await pedidos.leer()
    except pedidos.ErrorHoja as e:
        error_hoja = str(e)
    filas = tabla.filas if tabla else []
    if q:
        qq = q.lower()
        filas = [f for f in filas if any(qq in str(v).lower() for v in f["valores"])]
    columnas = tabla.columnas if tabla else []
    # Estados ya usados en la hoja + los sugeridos, para el autocompletado del campo "Estado"
    i_estado = next((i for i, c in enumerate(columnas) if pedidos.tipo_campo(c) == "estado"), None)
    usados = {f["valores"][i_estado] for f in (tabla.filas if tabla else []) if i_estado is not None}
    estados = list(dict.fromkeys(pedidos.ESTADOS_SUGERIDOS + sorted(e for e in usados if e)))
    return await pagina(request, "admin/pedidos.html", status_code=status_code, usuario=u, pestana="pedidos",
                        columnas=columnas, filas=list(reversed(filas)), total=len(tabla.filas) if tabla else 0,
                        q=q, actual=actual, borrar=borrar, error=error, error_hoja=error_hoja,
                        estados=estados, i_estado=i_estado, tipo_campo=pedidos.tipo_campo,
                        ejemplo=pedidos.modo_ejemplo(), falta=pedidos.que_falta(),
                        enlace=pedidos.AJUSTES.enlace, pestana_hoja=pedidos.AJUSTES.pestana,
                        cuenta=pedidos.correo_cuenta_servicio())


@router.get("/pedidos")
async def lista_pedidos(request: Request, q: str = Query("", max_length=80),
                        editar: str = Query("", max_length=60), borrar: str = Query("", max_length=60),
                        u: dict = Depends(requiere_admin)):
    actual = elegido = None
    if editar or borrar:
        try:
            tabla = await pedidos.leer()
        except pedidos.ErrorHoja:
            tabla = None              # el error se muestra arriba de la tabla
        if editar == "nuevo" and tabla:
            vals = [""] * len(tabla.columnas)
            for i, c in enumerate(tabla.columnas):
                t = pedidos.tipo_campo(c)
                if t == "date" and c.lower().startswith("fecha"):
                    vals[i] = pedidos.hoy()
                elif t == "estado":
                    vals[i] = pedidos.ESTADOS_SUGERIDOS[0]
            actual = {"folio": "", "valores": vals}
        elif tabla:
            folio = editar or borrar
            elegido = next((f for f in tabla.filas if f["folio"] == folio), None)
            if not elegido:
                avisar(request, f"No encontré el pedido {folio}: quizá lo cambiaron en la hoja.", "error")
                return RedirectResponse(f"{PREFIJO}/admin/pedidos", status_code=303)
            if editar:
                actual = elegido
    return await _pagina_pedidos(request, u, q, actual=actual, borrar=elegido if borrar else None)


@router.post("/pedidos")
async def guardar_pedido(request: Request, u: dict = Depends(requiere_admin)):
    form = await request.form()
    revisar_csrf(request, form.get("csrf"))
    folio = (form.get("folio") or "").strip()
    valores = None
    try:
        tabla = await pedidos.leer()
        valores = pedidos.limpiar(tabla.columnas, form)
        if not any(valores[1:]):
            return await _pagina_pedidos(request, u, actual={"folio": folio, "valores": valores},
                                         error="El pedido está vacío: llena al menos un dato.", status_code=422)
        if folio:
            n = await pedidos.editar(folio, valores)
            texto = f"Pedido {folio} actualizado en la hoja." if n else f"El pedido {folio} no tenía cambios."
        else:
            folio = await pedidos.agregar(valores)
            texto = f"Pedido {folio} registrado en la hoja."
    except pedidos.ErrorHoja as e:
        actual = {"folio": folio, "valores": valores} if valores else None   # no se pierde lo escrito
        return await _pagina_pedidos(request, u, actual=actual, error=str(e), status_code=502)
    await db.anotar(u["correo"], "pedido", folio=folio, accion="editar" if form.get("folio") else "nuevo")
    avisar(request, texto)
    return RedirectResponse(f"{PREFIJO}/admin/pedidos", status_code=303)


@router.post("/pedidos/borrar")
async def borrar_pedido(request: Request, folio: str = Form(..., max_length=60), csrf: str = Form(""),
                        u: dict = Depends(requiere_admin)):
    revisar_csrf(request, csrf)
    try:
        await pedidos.borrar(folio)
    except pedidos.ErrorHoja as e:
        avisar(request, str(e), "error")
        return RedirectResponse(f"{PREFIJO}/admin/pedidos", status_code=303)
    await db.anotar(u["correo"], "pedido", folio=folio, accion="borrar")
    avisar(request, f"Pedido {folio} eliminado de la hoja.")
    return RedirectResponse(f"{PREFIJO}/admin/pedidos", status_code=303)
