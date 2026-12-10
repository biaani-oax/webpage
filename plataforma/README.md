# plataforma/

La parte "con cuenta" de la web de Biaani. Todo vive bajo `/plataforma` (Caddy sirve la página estática en `/` y manda `/plataforma` a Python).

| Quién | Qué ve |
|---|---|
| Correos en `ADMIN_EMAILS` | Panel con pestañas a la izquierda: **Inicio**, **Usuarios**, **Herramientas**, **Chatbot web** (visor tipo WhatsApp Web), **Chatbot** (ajustes del bot) |
| Alumno **activo** | Sus herramientas (Moodle para todos + las que le asignes) y su perfil con foto |
| Alumno **pendiente** o **pausado** | Solo su perfil (datos y foto) y un aviso |
| **Bloqueado** | No puede entrar |
| Cualquier visitante de la página | La burbuja de chat (canal `web` del bot) |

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
| 5 | Moodle con la misma cuenta de Google (ver [moodle-con-google.md](../docs/moodle-con-google.md)) | Guía lista; se hace en Moodle |
| 6 | Herramientas protegidas de verdad: Caddy pregunta a la plataforma si esa persona tiene permiso antes de abrir ComfyUI/AnythingLLM (`forward_auth`) | Idea |
| 7 | Credencial imprimible (PDF con foto, nombre y QR) | Idea |

### Pendientes anotados
- [ ] **Borrar conversaciones web viejas**: las de `platform = 'web'` sin mensajes en N días (y la cookie dura 6 meses). Falta decidir N.
- [ ] **Pasar la conversación web a WhatsApp/Telegram** cuando la misma persona escriba por ahí (pedirle su número en la burbuja o un código de enlace; mover sus `messages` a la conversación nueva).
- [ ] Si un alumno con sesión usa la burbuja, ligar su conversación a su cuenta.
- [ ] Aviso de privacidad (LFPDPPP): hay datos y fotos de menores. Hace falta antes de abrirlo a alumnos reales.
- [ ] Respaldo diario de `biaani_plataforma` y de la carpeta de fotos.
- [ ] Cerrar sesión en todos lados (sesiones guardadas en el servidor).

---

## 1. Verla en tu computadora o en el servidor de desarrollo

Necesitas Python 3.11+ y PostgreSQL (el del servidor sirve).

```bash
cd webpage/plataforma
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # y llénalo (pasos 2 a 4)
uvicorn app.main:app --port 8100 --reload
# en el servidor por Tailscale:  --host "$(tailscale ip -4)"
```

- http://localhost:8100/ → página de inicio con la burbuja de chat (con `SERVIR_SITIO=1`)
- http://localhost:8100/plataforma → entrar. Con `ENTORNO=desarrollo` hay botones **Probar como admin** / **Probar como alumno** sin Google.

> La burbuja solo funciona si la página y la plataforma están en la **misma dirección** (el puerto 8100 con `SERVIR_SITIO=1`, o detrás de Caddy). En el `:3000` de browser-sync no aparece.

## 2. Base de la plataforma (usuarios y permisos)

Una sola vez, en el servidor:

```bash
sudo -u postgres psql -f sql/crear-base-plataforma.sql
sudo -u postgres psql -c "\password biaani_plataforma"
```

En `.env`: `PLATAFORMA_DATABASE_URL=postgresql://biaani_plataforma:LA_CLAVE@127.0.0.1:5432/biaani_plataforma`

Las tablas las crea la app sola al arrancar (`sql/plataforma.sql`). Está separada de la base del bot a propósito: el bot nunca ve datos de alumnos.

## 3. Conexión a la base del chatbot

Primero arranca **una vez** el bot actualizado (crea la tabla `bot_ajustes`). Luego:

```bash
sudo -u postgres psql -d biaani_chatbot -f sql/rol-chatbot.sql
sudo -u postgres psql -d biaani_chatbot -c "\password biaani_web"      # solo la primera vez
```

En `.env`: `DATABASE_URL=postgresql://biaani_web:LA_CLAVE@127.0.0.1:5432/biaani_chatbot`

`biaani_web` lee `users`, `conversations` y `messages`, y solo puede **agregar** versiones en `bot_ajustes` (no cambiar ni borrar). Si ya habías corrido `rol-solo-lectura.sql`, corre este encima: lo reemplaza.

## 4. Chat flotante

1. Genera una llave: `python3 -c "import secrets; print(secrets.token_urlsafe(40))"`
2. Ponla en **los dos** `.env`: `BOT_WEB_TOKEN=` (plataforma) y `WEB_CHAT_TOKEN=` (bot). Reinicia ambos.
3. Abre la página de inicio: abajo a la derecha aparece la burbuja verde.

El bot está publicado en internet por Tailscale Funnel (por el webhook de Meta), así que su ruta `/web/mensaje` responde 404 a quien no traiga la llave. Cada visitante se reconoce con una cookie al azar (no por IP: en una escuela muchas personas comparten IP).

## 5. Entrar con Google

1. https://console.cloud.google.com → proyecto "Biaani web" → **Pantalla de consentimiento de OAuth** (Externo; permisos solo `openid`, `email`, `profile`).
2. **Credenciales → ID de cliente de OAuth → Aplicación web** y en *URI de redireccionamiento autorizados* agrega exactamente tu `BASE_URL` + `/plataforma/auth/callback`.
3. Copia el ID y el secreto a `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

Google solo acepta `http://` para `localhost`; cualquier otra dirección debe ser `https://` (Tailscale HTTPS o tu dominio).

## 6. En el servidor (producción, solo por Tailscale)

```bash
sudo useradd --system --home /srv/biaani/plataforma --shell /usr/sbin/nologin biaani-web
sudo mkdir -p /srv/biaani/plataforma/datos
sudo cp -r plataforma/. /srv/biaani/plataforma/
cd /srv/biaani/plataforma
sudo python3 -m venv .venv && sudo .venv/bin/pip install -r requirements.txt
sudo cp .env.example .env && sudo nano .env            # ENTORNO=produccion, BASE_URL, llaves…
sudo chown -R biaani-web:biaani-web /srv/biaani/plataforma && sudo chmod 600 .env
sudo cp despliegue/biaani-plataforma.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now biaani-plataforma
journalctl -u biaani-plataforma -f
```

Para abrirla: túnel SSH (`ssh -L 8100:127.0.0.1:8100 tu-usuario@servidor` → http://localhost:8100/plataforma) o HTTPS de Tailscale con `despliegue/Caddyfile.plataforma`.

---

## Cómo usar el panel

- **Usuarios**: quien entra por primera vez queda *pendiente* (o *activo*, lo eliges abajo de la lista). En la ficha cambias el estado, das herramientas (con dirección propia, p. ej. el ComfyUI de *su* estación, y fecha de vencimiento), editas sus datos, cambias la foto y dejas notas internas. "Agregar alumno" da de alta un correo antes de que entre.
- **Herramientas**: nombre, dirección, ícono y quién la ve (*todos los activos*, *por persona* o *solo admin*). Sin dirección = "Próximamente".
- **Chatbot web**: conversaciones de WhatsApp, Telegram y la burbuja, con filtro por canal. Se actualiza solo cada N segundos (5 por defecto; se cambia en Chatbot → Visor de chats). Si nadie escribió, cada actualización es una sola lectura mínima; con la pestaña oculta no consulta nada.
- **Chatbot**: piloto automático (apagado = guarda pero no contesta), proveedor (Ollama o API compatible con OpenAI), máquina, modelo (sugiere los instalados), temperatura, top-p, largo de respuesta, contexto, memoria, keep-alive, RAG y el system prompt. Cada guardado es una versión con autor; puedes restaurar cualquiera. El bot la toma en ~10 s sin reiniciar.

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
| Abuso | 10/min en acceso, 120/min general (429); cuerpos de más de 8 MB rechazados |
| Encabezados | CSP estricta (solo scripts propios), `X-Frame-Options: DENY`, `nosniff`, `no-store` |
| Bitácora | Cada cambio del panel queda con quién y cuándo (Inicio → Últimos cambios); accesos en `journalctl` |
| Servidor | Escucha en `127.0.0.1`; systemd con usuario propio, solo puede escribir en `datos/` |

Las herramientas enlazadas (ComfyUI, AnythingLLM) **no quedan protegidas** solo por estar en la plataforma: quien tenga la dirección puede abrirla. Mantenlas dentro de Tailscale hasta la fase 6.
