"""Lo que dice el chat mientras el bot piensa (panel → Asistente → Mientras espera).

El navegador avanza solo por las etapas; no pregunta nada al servidor. Los textos viajan una vez,
con /chat-web/estado, y los muestra estatico/chat-flotante.js.
"""
from . import db

MAX_TEXTOS, MAX_LARGO = 12, 120

# clave: (segundo en que aparece, etiqueta del panel). Los segundos se cuentan desde que se manda el mensaje.
ETAPAS = {
    "recibido": (0, "Al mandar el mensaje"),
    "buscando": (2.5, "A los 3 segundos"),
    "escribiendo": (6, "A los 6 segundos"),
    "tarda": (20, "Si tarda más de 20 segundos"),
    "sigue": (45, "Si tarda más de 45 segundos"),
}

POR_DEFECTO = {
    "variar": True,               # apagado: siempre el primer texto de cada etapa
    "textos": {
        "recibido": ["Recibiendo tu mensaje…", "¡Gracias por escribir! Ya lo estamos leyendo…",
                     "Tu mensaje ya llegó…", "¡Qué gusto leerte! Un momento…"],
        "buscando": ["Contactando a un agente libre…", "Buscando quién te atiende mejor…",
                     "Pasando tu mensaje a un agente…", "Un agente ya viene a ayudarte…"],
        "escribiendo": ["Escribiendo…", "Preparando tu respuesta…", "Ya casi, escribiendo tu respuesta…",
                        "Poniendo las ideas en orden…"],
        "tarda": ["Estamos trabajando en responderte, espera un poco más 🙂",
                  "Nos está tomando un poquito más, gracias por tu paciencia 💡",
                  "Seguimos contigo, ya casi está tu respuesta 🙂",
                  "Queremos contestarte bien; danos unos segundos más 💡"],
        "sigue": ["Seguimos aquí, no te hemos olvidado. Gracias por esperar 💚",
                  "Hoy vamos un poco más lento, pero tu respuesta viene en camino 💚",
                  "Gracias por tu paciencia, seguimos preparando tu respuesta 💚"],
    },
}


async def ajustes() -> dict:
    g = await db.ajuste("espera") or {}
    guardados = g.get("textos") or {}
    return {"variar": g.get("variar", POR_DEFECTO["variar"]),
            "textos": {c: guardados.get(c) or POR_DEFECTO["textos"][c] for c in ETAPAS}}


def leer_formulario(form) -> dict:
    """Un texto por renglón. Una etapa vacía vuelve a los textos de fábrica (ver ajustes)."""
    textos = {}
    for c in ETAPAS:
        renglones = (" ".join(r.split())[:MAX_LARGO] for r in str(form.get(f"espera_{c}") or "").splitlines())
        textos[c] = list(dict.fromkeys(r for r in renglones if r))[:MAX_TEXTOS]
    return {"variar": form.get("variar") == "1", "textos": textos}


def publico(a: dict) -> list[dict]:
    """Lo que recibe el navegador: las etapas en orden, con uno o varios textos."""
    return [{"seg": seg, "textos": a["textos"][c] if a["variar"] else a["textos"][c][:1]}
            for c, (seg, _) in ETAPAS.items()]
