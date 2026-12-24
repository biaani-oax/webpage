# Futuro · Un equipo de bots con personalidad

**Idea de Biaani (24 dic 2026):** varios bots, cada uno con su forma de ser. Al abrir el chat te toca uno al azar; cuando termina de atender, queda libre. Si la rtxa400 está ocupada, se enciende la rtx4060 o la rtx3060 y ahí atienden otros bots.

Va **después de la [fase 2](fase-2.md)**: primero un bot que conteste bien, luego el equipo.

## Cómo funcionaría

```
visitante ─► recepción ─► ¿hay bot libre en la rtxa400? ─ sí ─► uno al azar
                              │ no
                              ├─► a la fila, con mensaje de espera
                              └─► enciende rtx4060 / rtx3060 ─► al estar lista, sus bots toman la fila
```

| Pieza | Regla |
|---|---|
| **Personaje** | Nombre, tono, saludo y aspecto del robotsito (`vestidos/`). Cambia cómo lo dice, **nunca qué dice**: precios, fechas y reglas salen de la misma `base-conocimiento/` |
| **Asignación** | Al azar entre los libres. Se guarda en la conversación: si recargas o vuelves, te atiende el mismo |
| **Lugar** | Cada máquina atiende un número fijo de conversaciones a la vez, que se decide midiendo |
| **Liberar** | Al despedirse, o tras unos minutos sin mensajes (configurable). Si el cliente vuelve y su bot está ocupado, otro equipo contesta con el mismo personaje |
| **Encender** | Solo si la fila pasa de cierto tiempo. Usa el panel de Estaciones (#14), que ya sabe encender equipos |
| **Apagar** | Solo lo que encendió la recepción, tras un rato sin uso, y nunca si alguien está usando la máquina |
| **Si no enciende** | La fila sigue en la rtxa400. Nadie se queda sin respuesta |

El personaje y la máquina son cosas separadas: el personaje es un texto y un dibujo; la máquina solo presta su tarjeta. Así cualquier personaje puede atender desde cualquier equipo.

## Pasos

| # | Paso | Entregable | Dónde |
|---|---|---|---|
| 1 | **Medir** cuántas conversaciones a la vez aguanta cada tarjeta y cuánto tarda en estar lista desde apagada | Tabla por máquina: lugares y segundos | `chatbot/bench` |
| 2 | **Personajes**, todos en la rtxa400: 2 o 3 para empezar, al azar | Cada visitante conoce a uno distinto | `chatbot`, `webpage` |
| 3 | **Lugares y fila**, con liberación | El panel muestra quién atiende a quién | `chatbot`, `webpage` |
| 4 | **Segunda máquina**, encendida a mano | Los bots se reparten en dos tarjetas | `chatbot`, `biaani-infra` |
| 5 | **Encendido y apagado solos** | Con fila llena, la máquina despierta sin que hagas nada | `biaani-infra`, `chatbot` |

El paso 2 se puede hacer solo y ya se nota. Los pasos 3 a 5 valen la pena cuando haya fila de verdad.

## Qué cambia en el código
- Hoy hay **una** configuración para todos (`bot_ajustes`), con un modelo y una máquina. Harían falta una tabla de personajes, una de máquinas y, en `conversations`, qué personaje atiende.
- Los personajes se editan en el panel, no en el código.
- El benchmark se corre con cada personaje: ninguno se usa si inventa datos o baja la calificación.

## Por resolver
- **rtx4060:** no está en el inventario de `biaani-infra`. La rtx3060 sí, pero como Windows; hay que confirmar su sistema.
- Las dos necesitan Ollama con el mismo modelo, accesible solo por Tailscale, y el encendido remoto probado.
- **Honestidad:** los bots se presentan como asistentes virtuales. «Contactando un agente libre» puede sonar a persona; conviene «buscando un asistente libre». Y siempre debe haber forma de pedir a una persona.
