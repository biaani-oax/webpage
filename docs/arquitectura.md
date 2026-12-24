# Cómo está armado Biaani (página, plataforma y bot)

> ¿Qué puerto es qué y cómo entrar desde fuera? Ver [accesos.md](accesos.md).

Servicios **separados a propósito**: cada uno tiene su puerto, su público y su mantenimiento. Si uno se cae, los otros siguen.

| Servicio | Para quién | Puerto en el servidor | Cómo se llega | Quién lo ve |
|---|---|---|---|---|
| **Página** (`sitio/`) | Cualquier visitante | `3000` (browser-sync, desarrollo) | `http://servidor:3000` | Tu red Tailscale |
| **Plataforma** (`plataforma/`, FastAPI) | Alumnos, docentes y tú (con Google) | `127.0.0.1:8100` | `tailscale serve` → `https://servidor.tu-tailnet.ts.net:8443/plataforma` | Tu red Tailscale |
| **Bot** (`biaani-oax/chatbot`) | WhatsApp, Telegram y la burbuja | `127.0.0.1:8000` | `tailscale funnel` → `https://servidor.tu-tailnet.ts.net` (443) | Internet (Meta y Telegram tienen que llegar) |
| **Agenda** (`agenda/`, Easy!Appointments) | Quien quiere clase muestra; tú en su panel | `127.0.0.1:8200` (Docker) | `tailscale serve` → `https://servidor.tu-tailnet.ts.net:8444` | Tu red Tailscale |

`servidor.tu-tailnet.ts.net` es el nombre completo de tu servidor en Tailscale (lo ves con `tailscale status --json | grep DNSName`). Cámbialo por el real en todo lo que sigue. No lo escribas en archivos del repo: el repo es público.

```
 Visitante ──► Página :3000 ──(Ingresar / Registrarse)──► Plataforma :8443 ──► Google
                 │                                             │
                 └── burbuja de chat ──► Plataforma /chat-web ──┴──► Bot 127.0.0.1:8000 ──► LLM (Ollama)
 WhatsApp / Telegram ──► Funnel :443 ──► Bot
```

## Por qué separados
- **Privilegios:** la página no tiene sesión ni datos de nadie; la plataforma sí (cookies, alumnos, fotos). Una falla en la página no expone la plataforma.
- **Exposición:** el bot tiene que ser público (Meta y Telegram lo llaman); la plataforma no. Por eso el bot usa *Funnel* y la plataforma solo *serve* (solo tu tailnet).
- **Mantenimiento:** puedes cambiar textos de la página sin reiniciar la plataforma, y actualizar la plataforma sin tocar el bot.

## Cómo se conectan
**Botón «Ingresar / Registrarse».** La página no sabe en qué dirección vive la plataforma: lo lee de `sitio/config.js`, que **no** se sube a GitHub (cada servidor tiene el suyo). Sin ese archivo, usa `/plataforma` en la misma dirección (sirve cuando Caddy publique las dos cosas juntas en tu dominio). Registrarse e ingresar son lo mismo: entras con Google y, si eres nuevo, quedas *pendiente* hasta que te actives desde el panel.

**Burbuja de chat en la página.** La burbuja se descarga de la plataforma y le habla a la plataforma, que a su vez le pasa el mensaje al bot con la llave secreta (el navegador nunca ve esa llave). Como la página (`:3000`) y la plataforma (`:8443`) son direcciones distintas:
- La plataforma solo acepta a la página si su dirección está en `SITIO_ORIGENES` (CORS, y solo para `/plataforma/chat-web` y `/plataforma/asistente`; el resto de la plataforma sigue cerrado a otros sitios).
- Cada visitante recibe un identificador al azar que la página guarda en el navegador (`localStorage`) y manda en cada mensaje. **No** usamos IP (en una escuela muchos comparten IP) ni cookies de terceros (Safari y Chrome las bloquean).
- Las conversaciones web sin mensajes en 30 días se borran solas (lo hace el bot).

Opción descartada: que la página le hable directo al bot por Funnel. Habría que poner la llave en el navegador (cualquiera la copia) o abrir el bot a peticiones de navegadores. Pasar por la plataforma deja el bot igual que hoy.

> La burbuja en `:3000` solo la ven aparatos de tu tailnet, porque la plataforma (`:8443`) también es solo de la tailnet. Cuando la página sea pública con tu dominio, Caddy publicará `/plataforma/chat-web` junto a ella y todo queda en la misma dirección.

**WhatsApp.** Los botones abren WhatsApp en otra pestaña (en el teléfono, la app): la página se queda abierta.

## Qué correr (una vez, en el servidor)
Desde `~/projects/webpage` (o donde tengas el repo), en la rama principal al día:

```bash
git pull

# 1. Plataforma detrás de "tailscale serve" en 8443 (solo tu tailnet). Queda guardado aunque reinicies.
sudo tailscale serve --bg --https=8443 http://127.0.0.1:8100

# 2. Plataforma: dirección pública, que escuche solo en 127.0.0.1 y qué página puede usar la burbuja.
#    Pon todas las formas con las que abres la página (con MagicDNS corto, con IP...), separadas por coma.
./plataforma/instalar.sh \
  --base-url https://servidor.tu-tailnet.ts.net:8443 \
  --escuchar 127.0.0.1 \
  --sitio-origen http://servidor:3000,http://100.x.y.z:3000

# 3. Página: a dónde manda «Ingresar / Registrarse» y de dónde baja la burbuja.
./sitio/configurar.sh https://servidor.tu-tailnet.ts.net:8443

# 4. Página con recarga automática (igual que siempre; ver desarrollo-en-servidor.md)
npx --yes browser-sync@3 start --server sitio --files "sitio/**/*" \
  --listen "$(tailscale ip -4)" --port 3000 --no-open --no-notify --no-ui
```

El bot no cambia: sigue en `127.0.0.1:8000` con Funnel en 443 (`sudo tailscale funnel --bg 8000` si algún día lo tienes que volver a poner). Revisa todo con:

```bash
tailscale serve status            # debe mostrar :443 (Funnel) → 8000 y :8443 (solo tailnet) → 8100
systemctl status biaani-plataforma biaani-bot
```

## Google Cloud (credencial OAuth «Aplicación web»)
| Campo | Valor |
|---|---|
| Orígenes autorizados de JavaScript | `https://servidor.tu-tailnet.ts.net:8443` |
| URI de redirección autorizado | `https://servidor.tu-tailnet.ts.net:8443/plataforma/auth/callback` |

Tiene que coincidir letra por letra con `BASE_URL` (puerto incluido). Si pegas la dirección sin `:8443`, Google regresa al **bot** (443) y ves «Not Found».

## Si algo falla
| Síntoma | Causa probable |
|---|---|
| «Ingresar» manda a `http://servidor:3000/plataforma` | Falta `sitio/config.js`: corre el paso 3 |
| No aparece la burbuja (no sabes por qué) | En el servidor de la plataforma: `./plataforma/revisar-burbuja.sh http://servidor:3000` (la dirección con la que abres la página). Dice qué falla y el comando para arreglarlo |
| No aparece la burbuja en `:3000` | La dirección de la barra del navegador no está en `SITIO_ORIGENES` (tiene que ser idéntica: `http://`, nombre y puerto). En la consola del navegador verás un error de CORS |
| La burbuja dice «El asistente no está disponible» | El bot está apagado o `BOT_WEB_TOKEN` (plataforma) ≠ `WEB_CHAT_TOKEN` (bot): vuelve a correr el instalador |
| Google dice `redirect_uri_mismatch` | El URI de redirección de la tabla de arriba no está igual en Google Cloud |

## Con dominio: biaanioax.com (bln50, Cloudflare Tunnel)

Cloudflare pone el HTTPS y el túnel `cloudflared` de bln50 entrega todo a nginx en `127.0.0.1:80`
(túnel y DNS: repo `biaani-infra`). Nada queda abierto a internet; el bot vive en rtxa400 con su propio túnel.

| Dirección | Qué | Detrás | Configuración |
|---|---|---|---|
| `https://biaanioax.com` (y `www` → raíz) | Página (`sitio/`) | nginx, `/srv/biaani/current` | `./sitio/configurar.sh https://app.biaanioax.com` |
| `https://app.biaanioax.com/plataforma` | Plataforma | nginx → `127.0.0.1:8100` | `BASE_URL=https://app.biaanioax.com`, `SITIO_ORIGENES=https://biaanioax.com,https://www.biaanioax.com`, `ENTORNO=produccion` |
| `https://aula.biaanioax.com` | Moodle | nginx (repo `moodle-server`) | `WWWROOT`, `SSLPROXY=1` en su `.env` |
| `https://bot.biaanioax.com/webhook` | Bot (rtxa400) | túnel de rtxa400 → `127.0.0.1:8000` | `PUBLIC_URL`, `CHECK_FUNNEL=0` en el `.env` del bot |

nginx de bln50: [`plataforma/despliegue/nginx-biaanioax.conf`](../plataforma/despliegue/nginx-biaanioax.conf).
Google Cloud Console → credencial OAuth → URI de redirección autorizado: `https://app.biaanioax.com/plataforma/auth/callback`.

