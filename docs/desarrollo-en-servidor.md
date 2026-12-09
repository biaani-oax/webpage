# Desarrollar en tu servidor Ubuntu y verlo por Tailscale

Esta guía es para **trabajar** en la página: clonas el repo en tu servidor, lo echas a andar en modo desarrollo y lo abres desde cualquier computadora o teléfono de tu red Tailscale. Cada vez que guardas un cambio lo ves al instante.

> No es la publicación definitiva. Para eso está la guía de publicación (`publicar-en-servidor.md`, con Caddy en los puertos 80/443). Las dos cosas pueden vivir en el mismo servidor sin estorbarse.

## Qué vas a tener

| Puerto | Qué sirve | Al guardar un cambio |
|---|---|---|
| `3000` | Página de inicio (`sitio/`) | El navegador se **recarga solo** (también el teléfono) |
| `8100` | Plataforma (`plataforma/`: entrar, panel, chats) | Python se reinicia solo; plantillas y CSS se ven con **F5** |

Las dos escuchan **solo en la IP de Tailscale** del servidor (`100.x.y.z`): las ven tus aparatos de Tailscale, no tu red Wi-Fi ni internet.

En esta guía `servidor` es el nombre de tu servidor en Tailscale (lo ves con `tailscale status`) y `tu-usuario` tu usuario de Ubuntu. Cámbialos por los reales.

---

## 1. Requisitos (una sola vez)

Conéctate al servidor (`ssh tu-usuario@servidor`) y revisa:

```bash
lsb_release -ds          # Ubuntu 22.04 o 24.04
tailscale status         # debe decir que estás conectado; aquí ves el nombre del servidor
tailscale ip -4          # la IP 100.x.y.z del servidor
```

Instala lo necesario:

```bash
sudo apt update
sudo apt install -y git python3 python3-venv python3-pip nodejs npm tmux
python3 --version        # necesitas 3.11 o más nuevo
node --version           # cualquier 18+ sirve
```

- **Ubuntu 22.04** trae Python 3.10, que no alcanza. Instala 3.12 y úsalo en lugar de `python3` en el paso 4:
  ```bash
  sudo add-apt-repository -y ppa:deadsnakes/ppa
  sudo apt install -y python3.12 python3.12-venv
  ```
- Node solo se usa para la recarga automática (con `npx`, nada se instala en el repo).

En la [consola de Tailscale → DNS](https://login.tailscale.com/admin/dns) deja **MagicDNS** activado, así puedes escribir `http://servidor:3000` en vez de la IP.

## 2. Clonar el repo

```bash
mkdir -p ~/biaani && cd ~/biaani
git clone https://github.com/biaani-oax/webpage.git
cd webpage
git checkout claude/project-thread-d4p077     # incluye sitio/ y plataforma/ mientras no se fusione
```

Cuando esa rama ya esté fusionada, basta con la rama principal (`git checkout claude/project-thread-coq5ml` o `main` cuando exista).

Para poder **subir** tus cambios desde el servidor necesitas que GitHub te reconozca ahí. Lo más simple es una llave SSH:

```bash
ssh-keygen -t ed25519 -C "servidor biaani"      # Enter a todo
cat ~/.ssh/id_ed25519.pub                       # pégala en GitHub → Settings → SSH and GPG keys
git remote set-url origin git@github.com:biaani-oax/webpage.git
git config --global user.name "Biaani"
git config --global user.email "el-correo-de-tu-cuenta-de-github"
```

## 3. Página de inicio con recarga automática (puerto 3000)

Desde `~/biaani/webpage`:

```bash
npx --yes browser-sync@3 start \
  --server sitio --files "sitio/**/*" \
  --listen "$(tailscale ip -4)" --port 3000 \
  --no-open --no-notify --no-ui
```

La primera vez descarga browser-sync (tarda unos segundos). Verás `Local: http://100.x.y.z:3000`.

Desde tu PC o teléfono con Tailscale abre **http://servidor:3000**.

Ahora edita, por ejemplo, `sitio/css/estilos.css` o `sitio/index.html` y guarda: todos los navegadores que tengan la página abierta se actualizan solos. Los cambios de CSS ni siquiera recargan la página.

Para detenerlo: `Ctrl+C`.

## 4. Plataforma (puerto 8100)

Solo hace falta si vas a trabajar en la parte con cuenta (entrar, panel, chats). Desde `~/biaani/webpage/plataforma`:

```bash
python3 -m venv .venv               # en Ubuntu 22.04: python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python3 -c "import secrets; print(secrets.token_urlsafe(48))"    # copia lo que imprime
nano .env
```

En `.env` deja así estas líneas (lo demás puede quedar vacío):

```
ENTORNO=desarrollo
BASE_URL=http://servidor:8100
SESSION_SECRET=lo-que-imprimió-el-comando
ADMIN_EMAILS=tu-correo@gmail.com
SERVIR_SITIO=1
```

`BASE_URL` debe ser **exactamente** la dirección que vas a escribir en el navegador. Si pones `http://servidor:8100` y abres `http://100.x.y.z:8100`, al pulsar botones verás "Origen no permitido". Usa siempre la misma.

Arranca:

```bash
uvicorn app.main:app --host "$(tailscale ip -4)" --port 8100 --reload
```

Abre desde otra computadora:

- **http://servidor:8100/plataforma** → pantalla de entrar. En modo desarrollo aparecen **Probar como admin** y **Probar como alumno**, que entran sin Google.
- **http://servidor:8100/** → también la página de inicio (sin recarga automática; para eso usa el puerto 3000).
- Sin `DATABASE_URL`, el visor de chats muestra conversaciones de **ejemplo**.

Al guardar un archivo `.py` el servidor se reinicia solo (lo ves en la terminal). Las plantillas (`app/plantillas/*.html`) y el CSS (`app/estatico/`) se leen de nuevo en cada visita: guarda y pulsa **F5**.

> La plataforma no recarga sola porque su política de seguridad (CSP) bloquea scripts añadidos, como el de browser-sync. Es a propósito.

### Entrar con Google en modo desarrollo

Google solo acepta direcciones `http://` si son **`localhost`**. Con `http://servidor:8100` los botones de prueba funcionan, pero "Entrar con Google" no. Si quieres probar Google, usa un túnel SSH desde tu computadora:

```bash
ssh -N -L 8100:100.x.y.z:8100 tu-usuario@servidor     # 100.x.y.z = la IP de `tailscale ip -4` del servidor
```

Deja esa terminal abierta y en el servidor cambia el `.env`:

```
BASE_URL=http://localhost:8100
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

Reinicia uvicorn (`Ctrl+C` y otra vez el comando) y abre **http://localhost:8100/plataforma** en tu computadora. En Google Cloud Console debe estar autorizada `http://localhost:8100/plataforma/auth/callback` (ver `plataforma/README.md`, paso 2).

Con `BASE_URL=http://localhost:8100`, entra siempre por el túnel; para volver a `http://servidor:8100`, regresa `BASE_URL` a ese valor y reinicia. El teléfono no puede usar el túnel: ahí usa los botones de prueba.

## 5. Dejarlo corriendo aunque cierres la terminal

### Opción A · tmux (recomendada para trabajar)

```bash
cd ~/biaani/webpage
tmux new -s biaani
```

Dentro de tmux:

1. Corre el comando del paso 3 (página de inicio).
2. `Ctrl+B` y luego `C` abre otra ventana: `cd plataforma && source .venv/bin/activate` y el comando de uvicorn del paso 4.
3. `Ctrl+B` y luego `D` te sales **sin detener nada**. Ya puedes cerrar SSH.

Para volver: `tmux attach -t biaani`. Cambiar de ventana: `Ctrl+B` y luego `0` o `1`. Si el servidor se reinicia, tienes que volver a arrancarlos.

### Opción B · servicios de usuario (arrancan solos al prender el servidor)

```bash
mkdir -p ~/.config/systemd/user
nano ~/.config/systemd/user/biaani-sitio-dev.service
```

```ini
[Unit]
Description=Biaani · página de inicio en desarrollo (recarga automática)

[Service]
WorkingDirectory=%h/biaani/webpage
ExecStart=/bin/sh -c 'exec npx --yes browser-sync@3 start --server sitio --files "sitio/**/*" --listen "$$(tailscale ip -4)" --port 3000 --no-open --no-notify --no-ui'
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

```bash
nano ~/.config/systemd/user/biaani-plataforma-dev.service
```

```ini
[Unit]
Description=Biaani · plataforma en desarrollo

[Service]
WorkingDirectory=%h/biaani/webpage/plataforma
ExecStart=/bin/sh -c 'exec .venv/bin/uvicorn app.main:app --host "$$(tailscale ip -4)" --port 8100 --reload'
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
```

El `$$` es a propósito: systemd lo convierte en `$`.

Actívalos:

```bash
sudo loginctl enable-linger "$USER"        # que tus servicios corran aunque no tengas sesión abierta
systemctl --user daemon-reload
systemctl --user enable --now biaani-sitio-dev biaani-plataforma-dev
systemctl --user status biaani-sitio-dev biaani-plataforma-dev
journalctl --user -u biaani-plataforma-dev -f     # ver lo que imprime (Ctrl+C para salir)
```

Si al prender el servidor Tailscale aún no tiene IP, el servicio falla y lo reintenta cada 5 segundos hasta que la tenga. Para apagarlos: `systemctl --user disable --now biaani-sitio-dev biaani-plataforma-dev`.

## 6. Firewall y puertos

```bash
sudo ufw status
```

- **inactive**: no tienes que hacer nada. Como los servidores escuchan solo en la IP de Tailscale, tu red local no los ve.
- **active**: si ya preparaste el servidor con el script de publicación (`preparar-servidor.sh`), Tailscale ya está permitido completo. Si no, abre solo estos dos puertos y solo por Tailscale:
  ```bash
  sudo ufw allow in on tailscale0 to any port 3000,8100 proto tcp
  ```

Nunca abras `3000` ni `8100` al internet (`ufw allow 3000` a secas) ni los reenvíes en tu módem. El modo desarrollo tiene botones que entran sin contraseña.

Si cambiaste las reglas de acceso (ACL) en la consola de Tailscale, asegúrate de que tus aparatos puedan llegar a esos puertos del servidor.

## 7. Tu día a día

1. Desde tu PC, abre la carpeta del servidor con **VS Code → Remote-SSH** (`tu-usuario@servidor`). Editas como si fuera local y los cambios caen directo en el servidor.
2. Ten abierta `http://servidor:3000` en la PC y en el teléfono para ver los dos tamaños a la vez.
3. Antes de empezar: `git pull`. Para algo nuevo, una rama: `git switch -c mi-cambio`.
4. Al terminar: `git add -A && git commit -m "Qué cambié" && git push -u origin mi-cambio` y abre el pull request en GitHub.

`.env` y `.venv/` están en `.gitignore`: no se suben. Aun así, revisa con `git status` antes de cada commit; el repo es público.

## Problemas comunes

| Qué ves | Qué hacer |
|---|---|
| `tailscale: command not found` o la IP sale vacía | Tailscale no está corriendo: `sudo systemctl start tailscaled && sudo tailscale up` |
| El navegador no abre `http://servidor:3000` | Prueba con la IP `http://100.x.y.z:3000`. Si con la IP sí abre, activa MagicDNS. Si tampoco, revisa el paso 6 |
| `Address already in use` | Ya hay algo en ese puerto (¿otra ventana de tmux o el servicio?): `sudo ss -ltnp` y busca `:3000` o `:8100` |
| La página no se recarga sola | Revisa que guardaste dentro de `sitio/` y que la terminal de browser-sync dice `File event [change]` |
| "Origen no permitido" o "Formulario vencido" | Abriste con una dirección distinta a `BASE_URL`. Usa la misma y recarga |
| `[config] SESSION_SECRET falta o es corto` | Pega en `.env` el valor del comando `secrets.token_urlsafe(48)` |
| Google dice `redirect_uri_mismatch` | Estás entrando por `http://servidor:8100`. Para Google usa el túnel SSH y `BASE_URL=http://localhost:8100` |
| `pip install` falla con Python 3.10 | Ubuntu 22.04: instala `python3.12` (paso 1) y crea el `.venv` con él |
