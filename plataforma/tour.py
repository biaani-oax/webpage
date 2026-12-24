#!/usr/bin/env python3
"""Tour del maker space desde la terminal (no necesita la base ni el .env).

  python3 tour.py revisar [archivo.json]    revisa un tour (por defecto el de ejemplo) y lista lo que dice -definir-
  python3 tour.py vista-previa [carpeta]    arma index.html (tour) y editor.html (editor de prueba) en un solo
                                            archivo cada uno; por defecto en datos/tour-vista-previa/
  python3 tour.py abrir                     arma la vista previa y la sirve en http://localhost:8765

El tour de verdad se edita en la plataforma: /plataforma/admin/tour (solo administración).
El editor de la vista previa guarda solo en tu navegador: sirve para probar sin servidor.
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
from app.tour_datos import TIPOS, ErrorTour, ejemplo, pendientes, revisar  # noqa: E402

ESTATICO = RAIZ / "app" / "estatico"
PREFIJO = "/plataforma"


def cmd_revisar(archivo: str | None = None) -> int:
    try:
        datos = json.loads(Path(archivo).read_text(encoding="utf-8")) if archivo else ejemplo()
    except (OSError, json.JSONDecodeError) as err:
        print(f"No pude leer {archivo}: {err}")
        return 1
    try:
        limpio = revisar(datos)
    except ErrorTour as err:
        print(f"✗ {err}")
        return 1
    print(f"✓ Tour en orden: {len(limpio['maquinas'])} máquinas.")
    falta = list(pendientes(limpio))
    if falta:
        print(f"\nPor completar ({len(falta)}):")
        for f in falta:
            print(f"  · {f}")
    return 0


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
        texto = re.sub(r'url\("(fuentes/[^"]+)"\)', fuente, texto)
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
    datos = revisar(ejemplo())
    env = jinja2.Environment(loader=jinja2.FileSystemLoader(RAIZ / "app" / "plantillas"), autoescape=True)

    class Config:
        energia_url = ""
        energia_terminal_url = ""

    ctx = dict(P=PREFIJO, CONFIG=Config(), ICONOS=[], datos=datos, csrf="", aviso=None, pestana="tour",
               usuario={"rol": "admin", "mostrar": "Vista previa", "correo": "", "foto": None, "id": 0},
               guardado=False, hay_previo=False, tipos=TIPOS, pendientes=list(pendientes(datos)))
    tour = env.get_template("tour_maker.html").render(**ctx)
    editor = env.get_template("admin/tour.html").render(**ctx)
    # En la vista previa el editor no tiene servidor: guarda en el navegador y su tour lo lee de ahí.
    editor = editor.replace("</head>", "<script>window.TOUR_DEMO = true;</script>\n</head>", 1)
    editor = editor.replace(f'href="{PREFIJO}/tour/maker"', 'href="index.html"')
    tour = tour.replace("</head>", "<script>try{const g=JSON.parse(localStorage.getItem('biaani-tour-maker'));"
                        "if(g&&g.maquinas)window.TOUR_DATOS=g}catch(e){}</script>\n</head>", 1)
    for nombre, html in (("index.html", tour), ("editor.html", editor)):
        html = _incrustar(html)
        html = re.sub(rf'src="{PREFIJO}/estatico/img/([^"]+)"', lambda m: _img(m[1]), html)
        html = re.sub(rf'<link rel="icon"[^>]*>', "", html)
        (salida / nombre).write_text(html, encoding="utf-8")
    print(f"Listo: {salida / 'index.html'} (tour) y {salida / 'editor.html'} (editor de prueba)")
    return salida


def _img(ruta: str) -> str:
    archivo = ESTATICO / "img" / ruta
    if not archivo.exists():
        return 'src=""'
    return f'src="data:image/svg+xml;base64,{base64.b64encode(archivo.read_bytes()).decode()}"'


def cmd_abrir() -> int:
    salida = cmd_vista_previa()
    manejador = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(salida))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 8765), manejador) as srv:
        print("Abre http://localhost:8765/ (tour) o http://localhost:8765/editor.html  ·  Ctrl+C para salir")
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
