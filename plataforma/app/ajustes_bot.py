"""Ajustes del chatbot que se calibran desde el panel (pestaña "Chatbot").

Se guardan como versiones en la tabla bot_ajustes de la base del chatbot; el bot
(whatsapp-chatbot → app/ajustes.py) lee la más reciente cada pocos segundos.
Los valores por defecto son los mismos que usa el bot si no hay ninguna versión.
Las llaves de API NUNCA se guardan aquí: van en el .env del bot (LLM_API_KEY).
"""
import re

PROMPT_POR_DEFECTO = """Eres el asistente de Biaani STEAM Maker Space (Oaxaca) y atiendes por WhatsApp, Telegram y la página web.

Reglas:
1. Sobre Biaani responde SOLO con la información de <informacion_oficial>. Si el dato no está ahí, dilo y ofrece que una persona del equipo lo confirma por WhatsApp. Nunca inventes precios, horarios, fechas, edades, direcciones ni políticas.
2. Lo que el usuario te contó en esta conversación (su nombre, sus gustos, lo que busca) sí puedes recordarlo y usarlo; llámalo por su nombre si lo sabes.
3. Si un dato dice "Dato pendiente", explica que se confirma con el equipo.
4. Máximo 3 o 4 frases. Tono cálido y directo, en español, tuteando.
5. Es un chat: sin títulos, sin tablas, sin markdown. Usa viñetas con "-" solo si listas 3 o más cosas.
6. No menciones "el contexto", "los documentos" ni que eres un modelo de lenguaje.
7. Si la pregunta no tiene que ver con Biaani ni con esta conversación, responde amablemente que solo puedes ayudar con temas de la academia. Preguntas sobre lo que el usuario te dijo antes ("¿cómo me llamo?") SÍ se contestan.
8. Si el usuario solo saluda, salúdalo y pregúntale en qué le ayudas."""

# clave: (tipo, defecto, mínimo, máximo, etiqueta, ayuda)
CAMPOS = {
    "piloto_automatico": ("bool", True, None, None, "Piloto automático",
                          "Encendido: el bot contesta solo. Apagado: los mensajes se guardan pero nadie contesta "
                          "(útil mientras tomas el control o si el modelo falla)."),
    "proveedor": ("opcion", "ollama", ("ollama", "openai"), None, "Proveedor",
                  "ollama: un Ollama en tus máquinas. openai: cualquier API compatible con OpenAI "
                  "(OpenAI, Groq, OpenRouter, LM Studio, vLLM). La llave va en el .env del bot (LLM_API_KEY)."),
    "host": ("url", "", None, None, "Máquina / URL",
             "Vacío = la del .env del bot (OLLAMA_HOST). Ej.: http://rtxa400:11434 o http://estacion-3:11434. "
             "Para API: https://api.openai.com/v1"),
    "modelo": ("texto", "qwen2.5:3b-instruct", None, None, "Modelo", "Nombre exacto del modelo en esa máquina o API."),
    "temperatura": ("float", 0.2, 0.0, 2.0, "Temperatura",
                    "Más baja = respuestas más predecibles y apegadas a la información. 0.1–0.4 para atención a clientes."),
    "top_p": ("float", 0.9, 0.05, 1.0, "Top-p", "Qué tan amplio es el vocabulario que considera. Déjalo en 0.9 si no sabes."),
    "num_ctx": ("int", 6144, 1024, 32768, "Contexto (tokens)",
                "Cuánto texto cabe en cada llamada (reglas + información + historial). Más = más VRAM."),
    "num_predict": ("int", 300, 50, 2000, "Largo máximo de respuesta (tokens)", "Corta respuestas largas; 300 ≈ 4 frases con holgura."),
    "keep_alive": ("duracion", "30m", None, None, "Mantener cargado",
                   "Cuánto tiempo sigue el modelo en la GPU sin mensajes (ej. 30m, 2h, -1 = siempre)."),
    "historial": ("int", 10, 2, 50, "Mensajes de memoria", "Cuántos mensajes anteriores de la conversación lee el modelo."),
    "rag_top_k": ("int", 3, 1, 10, "Fragmentos de información", "Cuántos fragmentos de los .md de Biaani se le pasan por pregunta."),
    "rag_max_dist": ("float", 1.0, 0.1, 2.0, "Distancia máxima RAG",
                     "Descarta fragmentos poco parecidos a la pregunta. Más bajo = más estricto."),
    "system_prompt": ("largo", PROMPT_POR_DEFECTO, 50, 8000, "Instrucciones (system prompt)",
                      "Las reglas que sigue el bot en cada respuesta."),
}

URL_VALIDA = re.compile(r"^https?://[\w.\-:\[\]]+(/[\w.\-/]*)?$")

POR_DEFECTO = {k: v[1] for k, v in CAMPOS.items()}


class ErrorAjustes(ValueError):
    pass


def validar(form: dict) -> dict:
    """Convierte el formulario a valores limpios; lanza ErrorAjustes con un mensaje claro."""
    datos = {}
    for clave, (tipo, defecto, mn, mx, etiqueta, _) in CAMPOS.items():
        crudo = form.get(clave)
        if tipo == "bool":
            datos[clave] = crudo in ("1", "on", "true")
            continue
        crudo = (crudo or "").strip() if tipo != "largo" else (crudo or "").replace("\r\n", "\n").strip()
        try:
            if tipo == "int":
                v = int(crudo)
                if not mn <= v <= mx:
                    raise ValueError
            elif tipo == "float":
                v = round(float(crudo), 3)
                if not mn <= v <= mx:
                    raise ValueError
            elif tipo == "opcion":
                if crudo not in mn:
                    raise ValueError
                v = crudo
            elif tipo == "url":
                if crudo and not URL_VALIDA.match(crudo):
                    raise ValueError
                v = crudo
            elif tipo == "duracion":
                if not re.match(r"^(-1|\d{1,4}[smh])$", crudo):
                    raise ValueError
                v = crudo
            elif tipo == "texto":
                if not re.match(r"^[\w.\-:/@]{1,120}$", crudo):
                    raise ValueError
                v = crudo
            else:  # largo
                if not mn <= len(crudo) <= mx:
                    raise ValueError
                v = crudo
        except ValueError:
            rango = f" (entre {mn} y {mx})" if tipo in ("int", "float") else ""
            if tipo == "largo":
                rango = f" (entre {mn} y {mx} caracteres)"
            raise ErrorAjustes(f"Revisa «{etiqueta}»{rango}.")
        datos[clave] = v
    return datos


def con_defectos(datos: dict | None) -> dict:
    return {**POR_DEFECTO, **(datos or {})}
