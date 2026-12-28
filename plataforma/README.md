# plataforma/

La parte "con cuenta" de la web de Biaani. Todo vive bajo `/plataforma` (Caddy sirve la página estática en `/` y manda `/plataforma` a Python).

| Quién | Qué ve |
|---|---|
| Correos en `ADMIN_EMAILS` | Panel con pestañas a la izquierda: **Inicio**, **Usuarios**, **Herramientas**, **Chatbot web** (visor tipo WhatsApp Web), **Chatbot** (ajustes del bot), **Asistente** (el personaje flotante de la página), **Pedidos** (ventana a Google Sheets), **Tour del maker** (editor del plano y las fichas), **Conoce la academia** (editor de sus bloques) |
| Alumno **activo** | Sus herramientas (Moodle para todos + las que le asignes) y su perfil con foto |
| Alumno **pendiente** o **pausado** | Solo su perfil (datos y foto) y un aviso |
| **Bloqueado** | No puede entrar |
| Cualquier visitante de la página | La burbuja de chat (canal `web` del bot) el tour del maker space (`/plataforma/tour/maker`, lo abre «Conoce el Maker Space») y «Conoce la academia» (`/plataforma/academia`) |

## 📍 Dónde estoy

| | |
|---|---|
| **Fase** | 3 · usuarios y permisos, perfil con foto, panel con pestañas, visor en vivo, ajustes del bot, chat flotante |
| **Requiere** | `whatsapp-chatbot` en la rama `claude/project-thread-d4p077` (tabla `bot_ajustes` y ruta `/web/mensaje`) |
| **Siguiente** | Fase 4: modo manual (contestar desde el visor y devolverle el control al bot) |

### Fases

| Fase | Entregable | Estado |
|---|---|---|
| 1 | Entrar con Google, admin por correo, visor de chats de solo lectura | ✅ |
| 2 | Usuarios (pendiente/activo/pausado/bloqueado), herramientas por persona con URL propia y vencimiento, perfil con foto, panel con pestañas, visor verde que se actualiza solo | ✅ |
| 3 | Pestaña Chatbot (modelo, máquina, prompt, temperatura… con versiones) y burbuja de chat como canal `web` | ✅ |
| 4 | **Modo manual**: tomar una conversación, contestar desde el visor (sale por WhatsApp/Telegram/web) y devolverla al piloto automático | Siguiente |
| 5 | Entrada única: la cuenta de la plataforma sirve en Moodle (ver [moodle-con-google.md](../docs/moodle-con-google.md)) | Lista en código; falta publicarla (`entrada-unica.yml` de `biaani-infra`) |
| 6 | Herramientas protegidas de verdad: Caddy pregunta a la plataforma si esa persona tiene permiso antes de abrir ComfyUI/AnythingLLM (`forward_auth`) | Idea |
| 7 | Credencial imprimible (PDF con foto, nombre y QR) | Idea |

### Pendientes anotados
- [x] **Borrar conversaciones web viejas**: las de `platform = 'web'` sin mensajes en 30 días (la cookie también dura 30 días y se renueva con cada mensaje).
- [ ] **Pasar la conversación web a WhatsApp/Telegram** cuando la misma persona escriba por ahí (pedirle su número en la burbuja o un código de enlace; mover sus `messages` a la conversación nueva).
- [ ] Si un alumno con sesión usa la burbuja, ligar su conversación a su cuenta.
- [ ] Aviso de privacidad (LFPDPPP): hay datos y fotos de menores. Hace falta antes de abrirlo a alumnos reales.
- [ ] Respaldo diario de `biaani_plataforma` y de la carpeta de fotos.
- [ ] Cerrar sesión en todos lados (sesiones guardadas en el servidor).

---

## 1. Instalar con un solo comando

Todo es **PostgreSQL** (el mismo servidor donde ya vive la base del bot). En el servidor, dentro de `webpage/plataforma`:

```bash
./instalar.sh --admin tu-correo@gmail.com
# con Google:  ./instalar.sh --admin tu-correo@gmail.com --google-id ID --google-secret SECRETO
```

Eso hace, sin que copies claves a mano:

1. Crea la base **`biaani_plataforma`** (alumnos y administración) con su usuario y una clave al azar.
2. En la base del bot (`biaani_chatbot`) crea `bot_ajustes` si falta y el usuario **`biaani_web`** (`sql/rol-chatbot.sql`), con el que la página lee los chats y guarda los ajustes del bot.
3. Crea `.venv` e instala lo necesario.
4. Escribe `plataforma/.env` (permisos 600, con respaldo del anterior) y pone en el `.env` del bot la llave del chat web (`WEB_CHAT_TOKEN`) y `WEB_RETENCION_DIAS=30`.
5. Instala el servicio **`biaani-plataforma`** (systemd) y lo reinicia, y reinicia `biaani-bot` si su llave cambió. La plataforma arranca sola cada vez que prende el servidor: **no tienes que correr uvicorn a mano**.

Se puede correr otra vez sin romper nada: conserva claves y lo que ya tengas en `.env`; solo cambia lo que pases. `./instalar.sh -h` muestra todas las opciones (`--base-url`, `--entorno produccion`, `--bot-env RUTA`, `--chatbot-db`, `--escuchar`, `--sin-servicio`, `--nuevas-claves`…). Después de bajar código nuevo (`git pull`), vuelve a correrlo o haz `sudo systemctl restart biaani-plataforma`.

### El servicio

```bash
systemctl status biaani-plataforma          # ¿está corriendo?
journalctl -u biaani-plataforma -f          # ver lo que pasa (Ctrl+C para salir)
sudo systemctl restart biaani-plataforma    # tras cambiar código o .env
```

Corre con tu usuario, desde esta misma carpeta y su `.venv`, sin `--reload`. Solo puede escribir en `datos/` (las fotos). Dónde escucha sale de `BASE_URL`:

| `BASE_URL` | El servicio escucha en |
|---|---|
| `http://servidor.tu-tailnet.ts.net:8100` o `http://100.x.y.z:8100` | Ese nombre o IP de Tailscale, puerto 8100 (solo tus aparatos llegan) |
| `https://…` o sin puerto (Caddy, `tailscale serve`/Funnel adelante) | `127.0.0.1:8100`; el proxy es quien la expone |

Para forzar otra: `./instalar.sh --escuchar 127.0.0.1` (se recuerda en `.env`).

### Modo desarrollo (recarga al guardar)

```bash
./desarrollo.sh
```

Detiene el servicio (los dos no pueden usar el puerto 8100 a la vez), corre `uvicorn --reload` en la misma dirección y, cuando sales con **Ctrl+C**, vuelve a arrancar el servicio. Así la plataforma nunca se queda apagada por olvido.

- `http://TU-IP:8100/` → página de inicio con la burbuja de chat (con `SERVIR_SITIO=1`)
- `http://TU-IP:8100/plataforma` → entrar. Con `ENTORNO=desarrollo` hay botones **Probar como admin** / **Probar como alumno** sin Google.

> La burbuja funciona en la misma dirección que la plataforma (`:8100` con `SERVIR_SITIO=1`, o detrás de Caddy) **y** en una página aparte (el `:3000` de browser-sync u otro dominio) si esa dirección está en `SITIO_ORIGENES` y la página tiene su `sitio/config.js`. Guía completa: [`docs/arquitectura.md`](../docs/arquitectura.md).

## 2. ¿Por qué dos bases?

| Base | Qué guarda | Quién entra |
|---|---|---|
| `biaani_chatbot` (ya la tenías) | Contactos de WhatsApp/Telegram/web, conversaciones, mensajes y versiones de ajustes del bot | El bot (dueño) y la plataforma como `biaani_web`: solo lectura, más agregar ajustes |
| `biaani_plataforma` (nueva) | Cuentas de Google de alumnos y tuya, estado, perfil y foto, herramientas y permisos, bitácora | Solo la plataforma |

Están separadas a propósito: el bot (y el modelo de lenguaje) nunca ve datos de alumnos, y la página no puede borrar ni cambiar mensajes del bot. Las tablas de la plataforma las crea la app sola al arrancar (`sql/plataforma.sql`).

## 3. Chat flotante

La llave que comparten la plataforma (`BOT_WEB_TOKEN`) y el bot (`WEB_CHAT_TOKEN`) la pone el instalador. El bot está publicado en internet por Tailscale Funnel (por el webhook de Meta), así que su ruta `/web/mensaje` responde 404 a quien no traiga la llave. Cada visitante se reconoce con una cookie al azar (no por IP: en una escuela muchas personas comparten IP). Las conversaciones web sin mensajes en **30 días** se borran solas (el bot revisa una vez al día; se cambia con `WEB_RETENCION_DIAS`).

## 4. Entrar con Google

1. https://console.cloud.google.com → proyecto "Biaani web" → **Pantalla de consentimiento de OAuth** (Externo; permisos solo `openid`, `email`, `profile`).
2. **Credenciales → ID de cliente de OAuth → Aplicación web** y en *URI de redireccionamiento autorizados* agrega exactamente tu `BASE_URL` + `/plataforma/auth/callback`.
3. Pásalos al instalador: `./instalar.sh --google-id ID --google-secret SECRETO` (o ponlos en `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`).

Google solo acepta `http://` para `localhost`; cualquier otra dirección debe ser `https://` (Tailscale HTTPS o tu dominio).

## 5. En el servidor (producción, solo por Tailscale)

Es el mismo instalador, con `--entorno produccion` y la dirección HTTPS:

```bash
./instalar.sh --entorno produccion --base-url https://servidor.tu-tailnet.ts.net
```

Con `https://` el servicio escucha solo en `127.0.0.1:8100` y Caddy la expone con `despliegue/Caddyfile.plataforma` (HTTPS de Tailscale). Otra opción para verla sin Caddy: túnel SSH (`ssh -L 8100:127.0.0.1:8100 tu-usuario@servidor` → http://localhost:8100/plataforma).

---

## Cómo usar el panel

- **Usuarios**: quien entra por primera vez queda *pendiente* (o *activo*, lo eliges abajo de la lista). En la ficha cambias el estado, das herramientas (con dirección propia, p. ej. el ComfyUI de *su* estación, y fecha de vencimiento), editas sus datos, cambias la foto y dejas notas internas. "Agregar alumno" da de alta un correo antes de que entre.
- **Herramientas**: nombre, dirección, ícono y quién la ve (*todos los activos*, *por persona* o *solo admin*). Sin dirección = "Próximamente".
- **Chatbot web**: conversaciones de WhatsApp, Telegram y la burbuja, con filtro por canal. Se actualiza solo cada N segundos (5 por defecto; se cambia en Chatbot → Visor de chats). Si nadie escribió, cada actualización es una sola lectura mínima; con la pestaña oculta no consulta nada.
- **Chatbot**: piloto automático (apagado = guarda pero no contesta), proveedor (Ollama o API compatible con OpenAI), máquina, modelo (desplegable con los modelos instalados en ese Ollama, con tamaño; «Otro…» para escribir uno, y se actualiza solo al cambiar de máquina), temperatura, top-p, largo de respuesta, contexto, memoria, keep-alive, RAG y el system prompt. Cada guardado es una versión con autor; puedes restaurar cualquiera. El bot la toma en ~10 s sin reiniciar.
- **Asistente**: enciende o apaga el asistente flotante, elige su diseño y edita qué dice y qué botones ofrece en cada sección de la página. Tiene un banco de pruebas para ver todos sus estados. Cómo hacer su diseño: [`docs/asistente.md`](../docs/asistente.md).
- **Pedidos**: lista, búsqueda, registrar, editar y eliminar pedidos. No hay base propia: todo se lee y escribe en una hoja de Google Sheets (`PEDIDOS_HOJA` + cuenta de servicio). Sin configurar, muestra pedidos de ejemplo. Guía: [`docs/pedidos-google-sheets.md`](../docs/pedidos-google-sheets.md).
- **Tour del maker**: el plano del maker space visto desde arriba. Arrastras cada máquina, jalas su esquina para cambiar el tamaño, llenas su ficha (qué hace, cómo funciona, productos, video) y puedes subir tu propio dibujo SVG. Agregar, duplicar, quitar y ordenar el recorrido. **Guardar** lo publica al momento; **Deshacer último guardado** regresa el anterior. Guía: [`docs/tour-maker.md`](../docs/tour-maker.md).
- **Conoce la academia**: los bloques de la página que presenta la academia (STEAM, maker, aula, talleres, eventos). Mismo editor: arrastrar, tamaño, color, imagen propia, y lo que muestra cada bloque al abrirse (letras, piezas o tarjetas). Guía en el mismo documento.

## Seguridad

| Qué | Cómo |
|---|---|
| Sin contraseñas | Solo Google (OpenID Connect) con `state` y `nonce`; correo verificado |
| Admin | `ADMIN_EMAILS` en el `.env` del servidor; no se puede bloquear desde el panel |
| Estados y permisos | Se leen de la base en **cada** petición: bloquear o pausar aplica al instante. Herramientas vencidas desaparecen solas |
| Sesión | Cookie firmada, `HttpOnly`, `SameSite=Lax`, `Secure` con HTTPS, solo en `/plataforma`, 12 h máx. |
| CSRF | Token en todo `POST` + revisión de `Origin`; la burbuja exige además un encabezado propio |
| Fotos | Máx. 6 MB; se vuelven a dibujar como JPEG 600×800 (se borra el EXIF con GPS); solo las ven su dueño y admin; carpeta fuera del repo |
| Base del bot | `biaani_web`: SELECT en conversaciones, solo INSERT en `bot_ajustes`, transacciones de solo lectura por defecto |
| Chat flotante | Llave compartida con el bot, 8 mensajes/min por IP, 1000 caracteres máx., texto siempre con `textContent` |
| Entrada a Moodle | Pases de un solo uso (60 s) solo para la dirección exacta del aula; se guarda su huella, no el pase; llave compartida generada en el servidor |
| Abuso | 60/min en acceso (alcanza para un salón con la misma IP), 120/min general (429); cuerpos de más de 8 MB rechazados |
| Encabezados | CSP estricta (solo scripts propios), `X-Frame-Options: DENY`, `nosniff`, `no-store` |
| Bitácora | Cada cambio del panel queda con quién y cuándo (Inicio → Últimos cambios); accesos en `journalctl` |
| Servidor | Servicio systemd endurecido: sin privilegios extra, todo el sistema de solo lectura salvo `datos/`; detrás de Caddy escucha solo en `127.0.0.1` |

Las herramientas enlazadas (ComfyUI, AnythingLLM) **no quedan protegidas** solo por estar en la plataforma: quien tenga la dirección puede abrirla. Mantenlas dentro de Tailscale hasta la fase 6.
