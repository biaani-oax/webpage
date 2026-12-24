#!/usr/bin/env python3
"""Tour del maker space y «Conoce la academia» desde la terminal (no necesita la base ni el .env).

  python3 tour.py revisar [archivo.json]    revisa un tour o una página de la academia (por defecto los de ejemplo)
                                            y lista lo que dice -definir-
  python3 tour.py vista-previa [carpeta]    arma cuatro archivos que se abren solos: index.html (tour),
                                            editor.html, academia.html y editor-academia.html (editores de prueba);
                                            por defecto en datos/tour-vista-previa/
  python3 tour.py abrir                     arma la vista previa y la sirve en http://localhost:8765

Lo de verdad se edita en la plataforma: /plataforma/admin/tour y /plataforma/admin/academia (solo administración).
Los editores de la vista previa guardan solo en tu navegador: sirven para probar sin servidor.
Necesita jinja2 (viene en requirements.txt).
"""
import base64
import functools
import http.server
import json
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
sys.path.insert(0, str(RAIZ))
from app import academia_datos, tour_datos  # noqa: E402
from app.tour_datos import ErrorTour  # noqa: E402

ESTATICO = RAIZ / "app" / "estatico"
PREFIJO = "/plataforma"


def _revisar_uno(nombre: str, modulo, datos: dict, lista: str) -> int:
    try:
        limpio = modulo.revisar(datos)
    except ErrorTour as err:
        print(f"✗ {nombre}: {err}")
        return 1
    print(f"✓ {nombre} en orden: {len(limpio[lista])} {lista}.")
    falta = list(modulo.pendientes(limpio))
    for f in falta:
        print(f"    por completar · {f}")
    return 0


def cmd_revisar(archivo: str | None = None) -> int:
    if not archivo:
        return (_revisar_uno("Tour del maker", tour_datos, tour_datos.ejemplo(), "maquinas")
                | _revisar_uno("Conoce la academia", academia_datos, academia_datos.ejemplo(), "bloques"))
    try:
        datos = json.loads(Path(archivo).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"No pude leer {archivo}: {err}")
        return 1
    if "bloques" in datos:
        return _revisar_uno(archivo, academia_datos, datos, "bloques")
    return _revisar_uno(archivo, tour_datos, datos, "maquinas")


def _incrustar(html: str) -> str:
    """Mete CSS, JS y fuentes dentro del HTML para que se abra solo, sin servidor."""
    def css(m):
        ruta = ESTATICO / m[1]
        texto = ruta.read_text(encoding="utf-8")
        def fuente(f):
            archivo = ruta.parent / f[1]
            if not archivo.exists():
                return f[0]
            return f'url("data:font/woff2;base64,{base64.b64encode(archivo.read_bytes()).decode()}")'
        texto = re.sub(r'url\("((?:\.\./)?fuentes/[^"]+)"\)', fuente, texto)
        return f"<style>\n{texto}\n</style>"

    scripts = []

    def js(m):
        scripts.append((ESTATICO / m[1]).read_text(encoding="utf-8").replace("</script", "<\\/script"))
        return ""

    html = re.sub(rf'<link rel="stylesheet" href="{PREFIJO}/estatico/([^"]+)">', css, html)
    html = re.sub(rf'\s*<script src="{PREFIJO}/estatico/([^"]+)" defer></script>', js, html)
    html = re.sub(r'\s*<link rel="preload"[^>]*>', "", html)
    # Al final del <body>: así la página y sus datos ya existen cuando corren.
    i = html.rindex("</body>")
    return html[:i] + "".join(f"<script>\n{t}\n</script>\n" for t in scripts) + html[i:]


def cmd_vista_previa(carpeta: str | None = None) -> Path:
    try:
        import jinja2
    except ImportError:
        sys.exit("Falta jinja2:  python3 -m pip install jinja2   (o usa el .venv de la plataforma)")
    salida = Path(carpeta) if carpeta else RAIZ / "datos" / "tour-vista-previa"
    salida.mkdir(parents=True, exist_ok=True)
    env = jinja2.Environment(loader=jinja2.FileSystemLoader(RAIZ / "app" / "plantillas"), autoescape=True)

    class Config:
        energia_url = ""
        energia_terminal_url = ""

    # (módulo, plantilla pública, editor, archivo público, archivo editor, clave del navegador, variable global)
    paginas = ((tour_datos, "tour_maker.html", "admin/tour.html", "index.html", "editor.html",
                "biaani-tour-maker", "TOUR_DATOS", f"{PREFIJO}/tour/maker"),
               (academia_datos, "academia.html", "admin/academia.html", "academia.html", "editor-academia.html",
                "biaani-academia", "ACADEMIA_DATOS", f"{PREFIJO}/academia"))
    for mod, publica, admin, f_pub, f_ed, clave, variable, ruta in paginas:
        datos = mod.revisar(mod.ejemplo())
        ctx = dict(P=PREFIJO, CONFIG=Config(), ICONOS=[], datos=datos, csrf="", aviso=None, pestana="",
                   usuario={"rol": "admin", "mostrar": "Vista previa", "correo": "", "foto": None, "id": 0},
                   guardado=False, hay_previo=False, pendientes=list(mod.pendientes(datos)),
                   opciones={k: getattr(mod, k) for k in ("TIPOS", "DIBUJOS", "COLORES", "ICONOS") if hasattr(mod, k)})
        html_pub = env.get_template(publica).render(**ctx)
        html_ed = env.get_template(admin).render(**ctx)
        # Sin servidor: el editor guarda en el navegador y la página lo lee de ahí.
        html_ed = html_ed.replace("</head>", "<script>window.TOUR_DEMO = true;</script>\n</head>", 1)
        html_pub = html_pub.replace("</head>", f"<script>try{{const g=JSON.parse(localStorage.getItem('{clave}'));"
                                    f"if(g)window.{variable}=g}}catch(e){{}}</script>\n</head>", 1)
        html_ed = html_ed.replace("<script>window.TOUR_DEMO = true;</script>",
                                  "<script>window.TOUR_DEMO = true; window.confirm = () => true;</script>", 1)
        for nombre, html in ((f_pub, html_pub), (f_ed, html_ed)):
            html = html.replace("<body", BARRA_DEMO_CSS + "\n<body", 1)
            html = re.sub(r"(<body[^>]*>)", lambda m: m[1] + BARRA_DEMO, html, count=1)
            html = html.replace("</title>", "</title>\n  " + BUSQUEDA, 1)
            html = html.replace(f'href="{ruta}"', f'href="{f_pub}"')
            html = html.replace(f'"{PREFIJO}/tour/maker"', '"index.html"')     # «Tour al maker» de la academia
            html = _incrustar(html)
            html = re.sub(rf'"{PREFIJO}/estatico/img/([^"]+)"', lambda m: f'"{_img(m[1])}"', html)
            html = re.sub(r'\s*<link rel="icon"[^>]*>', "", html)
            (salida / nombre).write_text(html, encoding="utf-8")
    print(f"Listo en {salida}: index.html (tour), editor.html, academia.html y editor-academia.html")
    return salida


BARRA_DEMO = ('<nav class="vp-barra" aria-label="Vista previa">Vista previa ·'
              ' <a href="index.html">Tour del maker</a> <a href="editor.html">Editor del tour</a>'
              ' <a href="academia.html">Conoce la academia</a> <a href="editor-academia.html">Editor de la academia</a></nav>')
BARRA_DEMO_CSS = ("<style>.vp-barra{display:flex;flex-wrap:wrap;gap:.4rem 1rem;align-items:center;padding:.5rem 1rem;"
                  "font:700 .9rem/1.3 var(--fuente-texto);background:var(--azul-tinte);color:var(--carbon)}"
                  ".vp-barra a{color:inherit}</style>")
BUSQUEDA = ('<meta name="claude:search" content="Vista previa de dos páginas de una academia STEAM con maker space: '
            'un plano visto desde arriba con las máquinas del taller y sus fichas, y un rectángulo de bloques que se '
            'abren (qué es STEAM, maker, aula en línea, talleres y eventos). Incluye sus editores para mover, cambiar '
            'el tamaño y llenar cada ficha o bloque, que guardan en el navegador.">')


def _img(ruta: str) -> str:
    archivo = ESTATICO / "img" / ruta
    if not archivo.exists():
        return ""
    return f"data:image/svg+xml;base64,{base64.b64encode(archivo.read_bytes()).decode()}"


def cmd_abrir() -> int:
    salida = cmd_vista_previa()
    manejador = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(salida))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 8765), manejador) as srv:
        print("Abre http://localhost:8765/ (tour), /editor.html, /academia.html o /editor-academia.html  ·  Ctrl+C para salir")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    orden, *resto = sys.argv[1:] or ["ayuda"]
    if orden == "revisar":
        sys.exit(cmd_revisar(*resto[:1]))
    if orden == "vista-previa":
        cmd_vista_previa(*resto[:1])
        sys.exit(0)
    if orden == "abrir":
        sys.exit(cmd_abrir())
    print(__doc__)
