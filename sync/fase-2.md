# Fase 2 · Bot + WhatsApp Business

**Meta:** el mismo bot de la página contesta en el WhatsApp de Biaani, y tú puedes tomar cualquier conversación.

El código ya recibe y contesta mensajes de la API de WhatsApp (repo `chatbot`). Falta conectarlo de forma segura y medirlo. Cada paso deja algo que se puede ver.

| # | Paso | Entregable | Dónde |
|---|---|---|---|
| 1 | **Datos al día.** El repo `chatbot` tiene fijada la versión del 26 de noviembre de `base-conocimiento`; hay que subirla y quitar fechas pasadas | El bot da precios y fechas vigentes | `chatbot`, `biaani` |
| 2 | **Benchmarks.** `python -m bench.run --rapido` y luego la matriz completa, con preguntas reales de clientes | Reporte con modelo y prompt elegidos | `chatbot/bench` |
| 3 | **Firma de Meta.** Comprobar `X-Hub-Signature-256` en `/webhook`; hoy cualquiera que tenga la dirección puede mandar mensajes falsos | Un mensaje sin firma se rechaza | `chatbot` |
| 4 | **Dirección fija.** `bot.biaanioax.com` por el túnel de Cloudflare, publicando solo `/webhook` | Meta verifica el webhook | `biaani-infra`, `chatbot` #12 |
| 5 | **Número de prueba.** Conversaciones reales tuyas y de 2 o 3 conocidos | Lista de respuestas malas corregidas | Meta, `chatbot` |
| 6 | **Tomar la conversación.** Pausar el bot por chat y contestar tú desde el panel | Botón «Yo contesto» en Chats | `webpage`, `chatbot` |
| 7 | **Número de Biaani.** Pasarlo a la API y vigilar una semana | WhatsApp de Biaani con bot | Meta |

Los pasos 1 a 3 no necesitan nada de Meta. El 3 va antes que el 4.

## Decisión pendiente: el número
El número actual vive en la **app** WhatsApp Business.

| Opción | A favor | En contra |
|---|---|---|
| **Número aparte para empezar** (recomendada) | No arriesga el número que ya usan tus clientes | Hay que conseguir una línea; al final se decide si se cambia |
| App y API en el mismo número («coexistencia») | Sigues contestando desde el teléfono | Meta la ofrece mediante un proveedor (Solution Partner o Tech Provider). Se apagan las listas de difusión |
| Mover el número a la API | Todo queda en el bot | Pierdes la app en ese número: solo contestas desde el panel, así que el paso 6 debe estar listo |

## Costos y límites de Meta (consultado el 24 dic 2026)
- Desde el **1 de octubre de 2026**, las respuestas normales son gratis hasta **1,000 al mes por número**; desde la 1,001 se cobran. Cada globo que manda el bot cuenta, así que conviene contestar en un solo mensaje.
- Recibir mensajes no cuesta. Las conversaciones que llegan de un anuncio «clic a WhatsApp» son gratis mientras dure su ventana.
- Pasadas 24 h desde el último mensaje del cliente, solo se puede escribir con una plantilla aprobada, y se cobra.
- Fuentes: [precios](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) · [coexistencia](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users). Revisa la tarifa de México en la página de precios antes del paso 7.

## Antes de abrirlo al público
- El aviso de privacidad (#12) debe mencionar WhatsApp y las conversaciones guardadas, con cuidado especial porque hay menores.
- Respaldo diario de la base del bot.
