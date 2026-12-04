# plataforma/ · fase 1

La parte "con cuenta" de la web de Biaani: **entrar con Google**, minisitio de **Moodle**, **recursos para alumnos** y el **visor de chats** del bot (estilo WhatsApp Web, solo lectura).

| Quién | Qué ve |
|---|---|
| Correos en `ADMIN_EMAILS` | Panel, **Chats** (lee `biaani_db`), Moodle (admin y alumnos), vista de alumno |
| Cualquier otra cuenta de Google con acceso | Recursos: Moodle alumnos, ComfyUI, AnythingLLM (por ahora "Próximamente") |
| Sin sesión | Solo la pantalla "Entrar con Google" |

Python (FastAPI + plantillas HTML), sin JavaScript en el navegador. Mismas librerías que `whatsapp-chatbot`.

```
app/main.py         rutas: entrar, salir, panel, moodle, alumno, chats
app/seguridad.py    encabezados, límite de peticiones, CSRF, roles
app/chats.py        consultas SOLO LECTURA a users / conversations / messages
app/config.py       lee el .env (aquí no hay ni un secreto)
app/plantillas/     HTML (Jinja)
app/estatico/       CSS, tokens de marca, logo, patrón, fuentes
sql/rol-solo-lectura.sql        usuario de Postgres que solo puede leer
despliegue/                     servicio systemd + Caddyfile para Tailscale HTTPS
```

Rutas: todo vive en `/plataforma` (`/plataforma/entrar`, `/plataforma/admin/chats`, …), así Caddy sirve la página estática en `/` y manda `/plataforma` a Python.

---

## 1. Verla en tu computadora (5 minutos, sin Google)

Necesitas Python 3.11 o más nuevo.

```bash
git clone https://github.com/biaani-oax/webpage.git
cd webpage
git checkout claude/project-thread-d4p077      # mientras no esté en main
cd plataforma
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edita `.env` y deja al menos:

```
ENTORNO=desarrollo
SESSION_SECRET=   ← pega aquí lo que imprima: python3 -c "import secrets; print(secrets.token_urlsafe(48))"
ADMIN_EMAILS=tu-correo@gmail.com
```

Arranca:

```bash
uvicorn app.main:app --port 8100 --reload
```

- http://localhost:8100/ → página de inicio (`sitio/`)
- http://localhost:8100/plataforma → pantalla de entrar. Con `ENTORNO=desarrollo` salen los botones **Probar como admin** / **Probar como alumno** para ver todo sin configurar Google.
- Sin `DATABASE_URL`, el visor de chats muestra **conversaciones de ejemplo** (dice "Ejemplo" arriba).

Para leer tus chats reales desde tu compu, pon en `DATABASE_URL` el usuario de solo lectura (paso 3).

## 2. Activar "Entrar con Google"

1. https://console.cloud.google.com → crea un proyecto "Biaani web".
2. **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo *Externo*, nombre "Biaani", tu correo de soporte. Permisos: solo `openid`, `email`, `profile` (no requieren verificación de Google).
   - Mientras esté en modo **Prueba**, solo entran los correos que agregues en *Usuarios de prueba* (máx. 100). Es un filtro extra útil en esta fase.
3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**.
   - *URI de redireccionamiento autorizados*: agrega **exactamente** cada dirección que uses + `/plataforma/auth/callback`:
     - `http://localhost:8100/plataforma/auth/callback`
     - `https://servidor.tu-tailnet.ts.net/plataforma/auth/callback` (si usas la opción B de abajo)
4. Copia el ID y el secreto a `.env` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). **Nunca** en el código ni en GitHub.

Google solo acepta `http://` para `localhost`; cualquier otra dirección tiene que ser `https://`.

## 3. Usuario de Postgres de solo lectura

En el servidor donde vive `biaani_db`:

```bash
sudo -u postgres psql -d biaani_db -f sql/rol-solo-lectura.sql
sudo -u postgres psql -d biaani_db -c "\password biaani_web"
```

Y en `.env`: `DATABASE_URL=postgresql://biaani_web:LA_CONTRASEÑA@127.0.0.1:5432/biaani_db`

Ese usuario solo tiene `SELECT` en `users`, `conversations` y `messages`, abre todo en modo solo lectura y máximo 5 conexiones. Aunque el código tuviera un error, Postgres no lo deja escribir (probado: `permission denied` / `read-only transaction`).

## 4. En tu servidor, visible solo por Tailscale

Primero instálala como servicio:

```bash
sudo useradd --system --home /srv/biaani/plataforma --shell /usr/sbin/nologin biaani-web
sudo mkdir -p /srv/biaani/plataforma
sudo cp -r plataforma/. /srv/biaani/plataforma/        # o rsync desde tu compu
cd /srv/biaani/plataforma
sudo python3 -m venv .venv && sudo .venv/bin/pip install -r requirements.txt
sudo cp .env.example .env && sudo nano .env            # ENTORNO=produccion, BASE_URL, secretos…
sudo chown -R biaani-web:biaani-web /srv/biaani/plataforma && sudo chmod 600 .env
sudo cp despliegue/biaani-plataforma.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now biaani-plataforma
journalctl -u biaani-plataforma -f                      # ver accesos y errores
```

La app escucha solo en `127.0.0.1:8100`: nadie la alcanza directo, ni siquiera por Tailscale. Hay dos formas de abrirla:

**Opción A · túnel SSH (la más simple, sin certificados).** Desde tu compu conectada a Tailscale:

```bash
ssh -L 8100:127.0.0.1:8100 tu-usuario@nombre-del-servidor
```

Deja esa terminal abierta y abre http://localhost:8100/plataforma. Funciona con Google porque es `localhost` (`BASE_URL=http://localhost:8100`). Sirve en PC; en el teléfono es incómodo.

**Opción B · HTTPS dentro de Tailscale (PC y teléfono).** Usa `despliegue/Caddyfile.plataforma`:
1. Consola de Tailscale → **DNS**: activa MagicDNS y **HTTPS Certificates**.
2. `echo 'TS_PERMIT_CERT_UID=caddy' | sudo tee -a /etc/default/tailscaled && sudo systemctl restart tailscaled`
3. Cambia `servidor.tu-tailnet.ts.net` por el nombre real, cópialo a `/etc/caddy/Caddyfile`, `sudo systemctl reload caddy`.
4. En `.env`: `BASE_URL=https://servidor.tu-tailnet.ts.net` y agrega esa dirección de callback en Google (paso 2).
5. Desde cualquier aparato con Tailscale: `https://servidor.tu-tailnet.ts.net/plataforma`.

🔸 *Por confirmar:* que Google acepte un callback en `*.ts.net`. Debería (es un dominio público con HTTPS), pero si lo rechaza, usa la opción A hasta tener tu dominio propio.

---

## Seguridad de esta fase

| Qué | Cómo |
|---|---|
| Sin contraseñas | Solo Google (OpenID Connect) con `state` y `nonce`; se exige correo verificado |
| Quién es admin | `ADMIN_EMAILS` en el `.env` del servidor, nunca en el repo. Se revisa en **cada** petición: si quitas un correo y reinicias, pierde el acceso |
| Alumnos | `ACCESO_ALUMNOS=todos` o `lista` + `ALUMNOS_EMAILS` |
| Sesión | Cookie firmada, `HttpOnly`, `SameSite=Lax`, `Secure` con HTTPS, solo en `/plataforma`, dura máximo 12 h. Se crea una nueva al entrar |
| CSRF | Token por sesión en todo `POST` (salir) + revisión del `Origin` |
| Base de datos | Usuario `biaani_web` solo `SELECT` + transacciones solo lectura + consultas con parámetros |
| Fuerza bruta / abuso | 10 peticiones/min por IP en rutas de acceso, 120/min en el resto (responde 429) |
| Encabezados | CSP estricta (sin scripts externos ni en línea), `X-Frame-Options: DENY`, `nosniff`, `no-store` en páginas con sesión, HSTS con HTTPS |
| Texto de los chats | Se escapa siempre: un mensaje con `<script>` se ve como texto |
| Servidor | Escucha en `127.0.0.1`; systemd con usuario propio y sistema de archivos de solo lectura; `/docs` de FastAPI apagado |
| Bitácora | `journalctl -u biaani-plataforma` registra quién entró, quién fue rechazado y desde qué IP |
| Modo desarrollo | Los botones de prueba solo existen con `ENTORNO=desarrollo` y se bloquean si la petición viene por Caddy |

Pendiente para fases siguientes: sesiones guardadas en el servidor (para "cerrar sesión en todos lados"), 2FA obligatorio en la cuenta de Google admin, respaldo diario de `biaani_db`, y una auditoría de quién leyó qué chat cuando puedas contestar desde aquí.
