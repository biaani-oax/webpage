# Accesos: qué puerto es qué y cómo entrar desde fuera

Una sola hoja para no revolverse: cada servicio, en qué puerto vive, si es `http` o `https` y cómo se llega desde tu casa, desde Tailscale y desde internet.

> En esta guía `servidor` es el nombre corto del servidor en Tailscale y `servidor.tu-tailnet.ts.net` el completo (lo ves con `tailscale status --json | grep DNSName`). El repo es público: no escribas aquí el nombre real.
>
> **Moodle vive en otra máquina.** Ya no comparte servidor con la página, la plataforma y el bot. Aquí la llamamos `servidor-moodle`. Todo lo de Moodle se hace en esa máquina, y se entra por su propio subdominio: `https://aula.biaanioax.com`.

## La idea en una frase

Ningún servicio escucha directo hacia tu red local ni hacia internet. Todos escuchan **solo dentro del servidor** (`127.0.0.1`) y **Tailscale** los publica con HTTPS:

- `tailscale serve` = solo los aparatos de tu tailnet (con Tailscale instalado y tu cuenta).
- `tailscale funnel` = cualquier persona en internet. Solo existe en los puertos **443, 8443 y 10000**, y abre **todo** lo que haya en ese puerto (todas las rutas).

Por eso: adentro del servidor todo es `http`; lo que tú escribes en el navegador (`https://…ts.net`) es `https`, y el candado lo pone Tailscale.

## Tabla de servicios

| Servicio | Programa | Puerto interno | Desde tu red local (sin Tailscale) | Desde Tailscale | Desde internet |
|---|---|---|---|---|---|
| **Página de Biaani** (desarrollo) | browser-sync | `3000` en la IP de Tailscale · `http` | No | `http://servidor:3000` | No |
| **Página de Biaani** (publicada) | Caddy | `127.0.0.1:8080` · `http` | No | `https://servidor.tu-tailnet.ts.net/` | `https://servidor.tu-tailnet.ts.net/` (Funnel 443) |
| **Plataforma** (alumnos, panel, chats) | uvicorn, servicio `biaani-plataforma` | `127.0.0.1:8100` · `http` | No | `https://servidor.tu-tailnet.ts.net:8443/plataforma` (serve) | No, a propósito (fase 3 con dominio) |
| **Chatbot** (WhatsApp, Telegram, burbuja) | uvicorn, servicio `biaani-bot` | `127.0.0.1:8000` · `http` | No | No hace falta | Solo `/webhook`, para Meta (vía Caddy en Funnel 443) |
| **Agenda** (clases muestra) | Easy!Appointments en Docker | `127.0.0.1:8200` · `http` | No | `https://servidor.tu-tailnet.ts.net:8444` (serve) | No (opción: Funnel 10000, ver abajo) |
| **ComfyUI** | ComfyUI | `8188` (normal) · `http` | No | `https://servidor.tu-tailnet.ts.net:8445` (serve) | **Nunca**: no tiene contraseña |
| **AnythingLLM** | AnythingLLM | `3001` (normal) · `http` | No | `https://servidor.tu-tailnet.ts.net:8446` (serve) | **Nunca** sin login propio |
| **Moodle** (cursos), en `servidor-moodle` | nginx + php8.4-fpm, con PostgreSQL y Redis (repo `moodle-server`) | `127.0.0.1:80` · `http` | Sí, por internet: `https://aula.biaanioax.com` | No hace falta: `https://aula.biaanioax.com` | `https://aula.biaanioax.com` (túnel de Cloudflare en `servidor-moodle`) |
| PostgreSQL (plataforma y bot) | postgres | `127.0.0.1:5432` | No | No | No |
| MariaDB (agenda) | Docker | sin puerto afuera | No | No | No |
| Ollama (modelos del bot) | ollama | `127.0.0.1:11434` | No | No | No |
| SSH | sshd | `22` | Según tu firewall | `ssh tu-usuario@servidor` | No |

Notas:
- **Telegram** no necesita nada publicado: el bot le pregunta a Telegram (polling).
- La **burbuja de chat** habla con la plataforma y la plataforma con el bot por `127.0.0.1:8000`. El bot no tiene que estar en internet para eso, solo para el webhook de WhatsApp.
- **ComfyUI y AnythingLLM** no están en estos repos: los puertos `8188` y `3001` son los que traen de fábrica. Confírmalos con `sudo ss -tlnp` (abajo). Si alguno corre en otra máquina de tu tailnet (la estación de un alumno), se publica igual, pero en esa máquina.
- **Desde tu red local sin Tailscale no entra nada, a propósito.** Lo más fácil es instalar Tailscale en ese aparato. La página publicada sí abre desde cualquier lado porque está en internet.

## Lo que pasa hoy: `https://servidor.tu-tailnet.ts.net/` muestra el chatbot

```
status       "online"
application  "Biaani Chatbot"
```

No es una falla del bot: es su página de estado. El instalador del bot corrió `tailscale funnel --bg 8000`, que pone **todo** el puerto 443 (la dirección sin puerto) apuntando al bot. Eso sirve para WhatsApp, pero tiene dos problemas:

1. La página de Biaani no puede vivir en esa dirección.
2. Todo el bot queda en internet, incluido `/admin` y `/docs` (protegidos con token, pero expuestos).

### El arreglo: Caddy en medio

Funnel 443 apunta a **Caddy** (`127.0.0.1:8080`), y Caddy reparte por ruta:

```
internet / tailnet ──► Funnel :443 ──► Caddy 127.0.0.1:8080 ─┬─ /webhook ──► bot 127.0.0.1:8000
                                                            └─ todo lo demás ──► página (archivos)
tailnet ──► serve :8443 ──► plataforma 127.0.0.1:8100
tailnet ──► serve :8444 ──► agenda 127.0.0.1:8200
tailnet ──► serve :8445 / :8446 ──► ComfyUI / AnythingLLM
internet ──► Cloudflare ──► túnel en servidor-moodle ──► Moodle (nginx 127.0.0.1:80), en https://aula.biaanioax.com
```

La URL del webhook de WhatsApp **no cambia** (`https://servidor.tu-tailnet.ts.net/webhook`): no hay que tocar nada en Meta.

Por qué Caddy y no `tailscale funnel --set-path /webhook …`: según la versión, Tailscale recorta la ruta antes de pasarla al servicio (llegaría `/` en vez de `/webhook`) y el bot no la reconocería. Caddy no recorta nada y es el mismo que usaremos con tu dominio.

#### Paso 1. Instalar Caddy (si no está)

```bash
caddy version || {
  sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
  sudo apt update && sudo apt install -y caddy
}
```

(Son los pasos oficiales de [caddyserver.com/docs/install](https://caddyserver.com/docs/install#debian-ubuntu-raspbian).)

#### Paso 2. Copiar la página a donde Caddy la pueda leer

Caddy corre como usuario `caddy` y no puede entrar a tu carpeta personal. Copia `sitio/` a `/srv`:

```bash
sudo mkdir -p /srv/biaani/sitio
sudo rsync -a --delete ~/projects/webpage/sitio/ /srv/biaani/sitio/
```

Repite el `rsync` cada vez que cambies la página (después lo hará solo la publicación automática de `publicar-en-servidor.md`).

#### Paso 3. Caddyfile

Reemplaza `/etc/caddy/Caddyfile` por esto:

```caddyfile
# Solo escucha dentro del servidor. Tailscale Funnel lo publica con HTTPS en el 443.
{
	auto_https off
}

http://127.0.0.1:8080 {
	encode zstd gzip

	# WhatsApp (Meta) llama aquí. Lo único del bot que queda en internet.
	handle /webhook {
		reverse_proxy 127.0.0.1:8000
	}

	# Todo lo demás: la página de Biaani
	handle {
		root * /srv/biaani/sitio
		try_files {path} {path}.html {path}/index.html
		file_server
	}

	header {
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
	}
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl -sI http://127.0.0.1:8080/ | head -1                  # HTTP/1.1 200 OK (la página)
curl -s  http://127.0.0.1:8080/webhook -o /dev/null -w '%{http_code}\n'   # 403 = respondió el bot (bien)
```

#### Paso 4. Cambiar Funnel 443 del bot a Caddy

```bash
tailscale serve status                                   # anota cómo está hoy
sudo tailscale funnel --https=443 off                    # quita "443 → bot"
sudo tailscale funnel --bg --https=443 http://127.0.0.1:8080
```

WhatsApp queda sin recibir solo los segundos entre los dos comandos (Meta reintenta).

#### Paso 5. Lo de solo-tailnet (si falta algo)

```bash
sudo tailscale serve --bg --https=8443 http://127.0.0.1:8100   # plataforma
sudo tailscale serve --bg --https=8444 http://127.0.0.1:8200   # agenda
sudo tailscale serve --bg --https=8445 http://127.0.0.1:8188   # ComfyUI
sudo tailscale serve --bg --https=8446 http://127.0.0.1:3001   # AnythingLLM
```

Moodle ya no se publica aquí: vive en `servidor-moodle` y entra por `https://aula.biaanioax.com` (ver la sección [Moodle](#moodle)). Si este servidor todavía tiene el `:8447` de cuando Moodle vivía aquí, quítalo con `sudo tailscale serve --https=8447 off`.

Para que ComfyUI y AnythingLLM no se salten esto, deben escuchar en `127.0.0.1` (no en `0.0.0.0`). En ComfyUI es `--listen 127.0.0.1`; en AnythingLLM, el puerto de Docker como `127.0.0.1:3001:3001`.

#### Paso 6. Revisar

```bash
tailscale serve status
```

Debe verse más o menos así:

```
# Funnel on:
https://servidor.tu-tailnet.ts.net (Funnel on)
|-- / proxy http://127.0.0.1:8080

https://servidor.tu-tailnet.ts.net:8443 (tailnet only)
|-- / proxy http://127.0.0.1:8100
https://servidor.tu-tailnet.ts.net:8444 (tailnet only)
|-- / proxy http://127.0.0.1:8200
...
```

Y desde el teléfono **con datos, sin Tailscale**: `https://servidor.tu-tailnet.ts.net/` abre la página; `…:8443` no debe abrir.

**Aviso del bot:** al arrancar, el bot revisa que Funnel apunte a su puerto 8000. Como ahora apunta a Caddy, en el log saldrá `Tailscale Funnel está activo pero no apunta al puerto 8000`. Es falsa alarma. Para callarlo, pon `CHECK_FUNNEL=0` en el `.env` del bot y `sudo systemctl restart biaani-bot`.

**Para regresar como estaba:**
```bash
sudo tailscale funnel --https=443 off && sudo tailscale funnel --bg 8000
```

### Lo que este arreglo todavía no resuelve

- El botón **Ingresar / Registrarse** y la **burbuja** de la página apuntan a la plataforma (`:8443`), que es solo-tailnet. Alguien de internet ve la página, pero esos dos no le funcionan. Se resuelve cuando la plataforma salga a internet (fase 3, con tu dominio y Caddy).
- No uses `plataforma/despliegue/Caddyfile.plataforma` mientras Funnel tenga el 443: los dos querrían el mismo puerto en la IP de Tailscale y gana Tailscale.

## Moodle

Moodle **sí está instalado**, en su propia máquina (`servidor-moodle`), con el repo privado `biaani-oax/moodle-server` (no con Docker). Antes vivía en el mismo servidor que la página y el bot; ya no. Todo lo de esta sección se hace en la terminal de `servidor-moodle`:

| Pieza | Servicio | Dónde |
|---|---|---|
| Web | `nginx` | `127.0.0.1:80`, nombre `aula.biaanioax.com`, raíz `/var/www/moodle/public` |
| PHP | `php8.4-fpm` | `/run/php/php8.4-fpm.sock` |
| Base de datos | `postgresql` | base y usuario `moodle` |
| Caché y sesiones | `redis-server` | — |
| Túnel | `cloudflared` | lleva `aula.biaanioax.com` a `http://127.0.0.1:80` |
| Configuración | — | `/var/www/moodle/config.php` (`$CFG->wwwroot`) |

### Cómo se llega a Moodle: `https://aula.biaanioax.com`

Moodle tiene su propio subdominio, sin puerto. Abre igual desde tu casa, desde el celular con datos o desde la escuela: no hace falta Tailscale.

```
internet ──► Cloudflare (candado https) ──► túnel cloudflared en servidor-moodle ──► nginx 127.0.0.1:80 ──► Moodle
```

En `config.php` deben estar estas dos líneas:

```php
$CFG->wwwroot  = 'https://aula.biaanioax.com';
$CFG->sslproxy = true;     // el candado lo pone Cloudflare, nginx recibe http
```

Moodle siempre te regresa a su `wwwroot`, así que no sirve entrar por la IP ni por el nombre de Tailscale: usa siempre `https://aula.biaanioax.com`. Si cambias el `wwwroot`, borra la caché:

```bash
cd / && sudo -u www-data php8.4 /var/www/moodle/admin/cli/purge_caches.php
```

- Si el navegador dice **demasiadas redirecciones**: agrega `$CFG->reverseproxy = true;` en `config.php` y borra la caché.
- En la plataforma (pestaña **Herramientas**), pon la herramienta Moodle en `https://aula.biaanioax.com/login/index.php`, y sigue [moodle-con-google.md](moodle-con-google.md) para entrar con Google (el URI de redirección también usa `aula.biaanioax.com`).
- Si `servidor-moodle` todavía publica un puerto de Tailscale de antes (por ejemplo `:8447`), ya no hace falta: `tailscale serve status` lo muestra y `sudo tailscale serve --https=8447 off` lo quita.
- Moodle no funciona bien en una subruta como `/moodle`: por eso tiene su propio subdominio.

## ¿Está corriendo? Revisión rápida de Moodle y la plataforma

Si el navegador dice **No se puede conectar** (Firefox: *Unable to connect*), algo no está escuchando. Moodle y la plataforma están en máquinas distintas: cada bloque se corre en la suya.

```bash
# En servidor-moodle. Moodle: debe responder "active" cinco veces
systemctl is-active nginx php8.4-fpm postgresql redis-server cloudflared
curl -sI -H 'Host: aula.biaanioax.com' http://127.0.0.1/ | head -1   # 200 o 303 = Moodle responde por dentro

# En servidor. Plataforma
systemctl is-active biaani-plataforma
curl -sI http://127.0.0.1:8100/plataforma | head -1
tailscale serve status                      # debe salir :8443 (plataforma)
```

| Lo que sale | Qué significa | Qué hacer |
|---|---|---|
| Algún servicio dice `inactive` o `failed` | Ese servicio se detuvo | `sudo systemctl restart NOMBRE` y mira por qué con `journalctl -u NOMBRE -n 50` |
| Plataforma: todo `active` y `curl` responde, pero el navegador no conecta | Tailscale no publica el `:8443`, o tu aparato no tiene Tailscale encendido | `tailscale serve status` en `servidor`. En tu aparato, enciende Tailscale |
| Moodle: `aula.biaanioax.com` muestra una página de error de Cloudflare | El túnel o nginx están apagados en `servidor-moodle` | `systemctl status cloudflared nginx` y `journalctl -u cloudflared -n 50` |
| `502 Bad Gateway` en la plataforma | Tailscale publica el puerto, pero el servicio de atrás está apagado | Revisa `biaani-plataforma` |
| `curl` a Moodle da `500` | PHP o la base de datos fallan | `journalctl -u php8.4-fpm -n 50` y `systemctl status postgresql` |

## Si algo falla: cómo diagnosticar

Comandos que más sirven:

```bash
tailscale serve status            # qué publica Tailscale, en qué puerto, y si es Funnel o solo tailnet
tailscale funnel status           # lo mismo, visto desde Funnel
tailscale status                  # ¿el servidor y tu aparato están conectados?
sudo ss -tlnp                     # quién escucha en qué puerto (127.0.0.1 = solo adentro; 0.0.0.0 = todas las redes)
systemctl status caddy biaani-plataforma biaani-bot
docker compose -f ~/projects/webpage/agenda/docker-compose.yml ps
journalctl -u biaani-bot -n 50    # log del bot (igual con -u caddy, -u biaani-plataforma)
curl -sI http://127.0.0.1:8100/plataforma | head -1    # ¿responde la plataforma por dentro?
```

| Lo que ves | Causa probable | Qué hacer |
|---|---|---|
| `https://…ts.net/` muestra `"Biaani Chatbot"` | Funnel 443 apunta directo al bot | El arreglo de arriba (pasos 3 y 4) |
| Moodle no abre o muestra el chatbot | Usaste una dirección vieja (`…ts.net:8447` o el nombre del servidor de la página) | Entra por `https://aula.biaanioax.com`; si no abre, sección [Moodle](#moodle) y la revisión rápida |
| `502 Bad Gateway` en una dirección `ts.net` | Tailscale publica el puerto, pero el servicio de atrás está apagado | `systemctl status …` del servicio; `sudo ss -tlnp` para ver que escuche en ese puerto |
| La página no carga desde internet pero sí con Tailscale | Ese puerto es `serve`, no `funnel`, o Funnel no está permitido en la consola | `tailscale serve status` debe decir *Funnel on*. En la consola de Tailscale → Access controls, permite Funnel a la máquina |
| No abre nada `https://…ts.net` ni con Tailscale | Tailscale apagado en tu aparato o MagicDNS/HTTPS desactivado | `tailscale status`; consola → DNS → MagicDNS y HTTPS Certificates activados |
| `http://servidor:3000` no abre | browser-sync no está corriendo | `systemctl --user status biaani-sitio-dev` o córrelo a mano (`desarrollo-en-servidor.md`) |
| Google dice `redirect_uri_mismatch` | Entraste sin `:8443` o `BASE_URL` no es igual | Usa `https://…ts.net:8443/plataforma`; ver `arquitectura.md` |
| WhatsApp dejó de contestar (Telegram sí) | Funnel 443 no llega al bot o Caddy no pasa `/webhook` | `curl -s http://127.0.0.1:8080/webhook -o /dev/null -w '%{http_code}\n'` debe dar 403; `tailscale serve status` debe tener Funnel on en 443 |
| `Address already in use` al arrancar algo | Otro programa ya tiene ese puerto | `sudo ss -tlnp \| grep :PUERTO` y para el que sobra |
| Desde la red de casa (sin Tailscale) no entra nada | Así está diseñado | Instala Tailscale en ese aparato, o usa la dirección pública (solo la página) |
| ComfyUI abre desde la red de casa con `http://IP-local:8188` | ComfyUI escucha en `0.0.0.0` | Arráncalo con `--listen 127.0.0.1` y publícalo con `serve` (paso 5) |
