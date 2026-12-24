#!/usr/bin/env bash
# Instala o actualiza la plataforma Biaani en un solo paso (se puede correr las veces que quieras).
#
#   ./instalar.sh --admin tu-correo@gmail.com
#   ./instalar.sh --admin tu-correo@gmail.com --google-id XXX.apps.googleusercontent.com --google-secret YYY
#
# Qué hace:
#   1. Crea la base de la plataforma (biaani_plataforma) y su usuario, si faltan.
#   2. En la base del chatbot crea la tabla bot_ajustes (si falta) y el usuario biaani_web
#      con el que la página lee los chats y guarda los ajustes del bot.
#   3. Genera las claves que faltan (Postgres, sesión, llave del chat web). Nunca las imprime.
#   4. Crea el entorno de Python (.venv) e instala lo necesario.
#   5. Escribe plataforma/.env (guarda copia del anterior) y pone la llave del chat en el .env del bot
#      (y reinicia biaani-bot si la llave cambió).
#   6. Instala el servicio biaani-plataforma (systemd) y lo reinicia: arranca solo con el servidor.
#      Para editar con recarga automática: ./desarrollo.sh
# Lo que ya existe no se toca: las claves se conservan si todavía funcionan.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV="$AQUI/.env"

# ---------- opciones ----------
ADMIN="" BASE_URL="" GOOGLE_ID="" GOOGLE_SECRET="" ENTORNO=""
CHATBOT_DB="biaani_chatbot" BOT_ENV="" BOT_URL="" PG_HOST="127.0.0.1" PG_PORT="5432"
NUEVAS_CLAVES=0 SIN_VENV=0 SIN_SERVICIO=0 ESCUCHAR="" SITIO_ORIGENES_OPC=""
PEDIDOS_HOJA_OPC="" PEDIDOS_PESTANA_OPC="" CUENTA_SERVICIO_OPC=""

ayuda() {
  cat <<'TXT'
Uso: ./instalar.sh [opciones]

  --admin CORREO           Correo(s) de Google del administrador, separados por coma (obligatorio la 1a vez)
  --base-url URL           Dirección con la que abres la plataforma, sin "/" al final.
                           Por defecto: http://<IP de Tailscale>:8100 (o http://localhost:8100)
  --google-id ID           ID de cliente OAuth de Google (Aplicación web)
  --google-secret SECRETO  Secreto de ese cliente
  --entorno desarrollo|produccion   Por defecto: desarrollo (muestra "Probar como admin/alumno")
  --chatbot-db NOMBRE      Base del chatbot. Por defecto: biaani_chatbot
  --bot-env RUTA           .env del chatbot donde va la llave del chat web.
                           Por defecto: ~/projects/chatbot/.env si existe
  --bot-url URL            Dónde escucha el bot. Por defecto: http://127.0.0.1:8000
  --sitio-origen URLS      Direcciones de la página de inicio que viven aparte (otro puerto/dominio) y
                           muestran la burbuja de chat, separadas por coma. Ej.: http://servidor:3000
  --pedidos-hoja URL       Enlace de la hoja de Google Sheets de pedidos (o solo su ID)
  --pedidos-pestana NOMBRE Pestaña de esa hoja. Por defecto: Pedidos
  --cuenta-servicio RUTA   Llave .json de la cuenta de servicio de Google (se copia a plataforma/datos/)
                           Guía: docs/pedidos-google-sheets.md
  --pg-host / --pg-port    Servidor de Postgres. Por defecto: 127.0.0.1 / 5432
  --nuevas-claves          Cambia TODAS las claves y llaves (cierra sesiones; reinicia bot y plataforma)
  --sin-venv               No crea ni actualiza .venv
  --escuchar HOST          Dónde escucha el servicio. Por defecto sale de --base-url: con http://…:8100
                           escucha en ese nombre/IP (solo se llega por Tailscale); con https:// o sin
                           puerto (Caddy o "tailscale serve" adelante), en 127.0.0.1
  --sin-servicio           No instala ni reinicia el servicio biaani-plataforma
  -h, --help               Esta ayuda

Las opciones que no pases conservan lo que ya haya en plataforma/.env.
TXT
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --admin) ADMIN="$2"; shift 2 ;;
    --base-url) BASE_URL="${2%/}"; shift 2 ;;
    --google-id) GOOGLE_ID="$2"; shift 2 ;;
    --google-secret) GOOGLE_SECRET="$2"; shift 2 ;;
    --entorno) ENTORNO="$2"; shift 2 ;;
    --chatbot-db) CHATBOT_DB="$2"; shift 2 ;;
    --bot-env) BOT_ENV="$2"; shift 2 ;;
    --bot-url) BOT_URL="${2%/}"; shift 2 ;;
    --sitio-origen) SITIO_ORIGENES_OPC="$2"; shift 2 ;;
    --pedidos-hoja) PEDIDOS_HOJA_OPC="$2"; shift 2 ;;
    --pedidos-pestana) PEDIDOS_PESTANA_OPC="$2"; shift 2 ;;
    --cuenta-servicio) CUENTA_SERVICIO_OPC="$2"; shift 2 ;;
    --pg-host) PG_HOST="$2"; shift 2 ;;
    --pg-port) PG_PORT="$2"; shift 2 ;;
    --nuevas-claves) NUEVAS_CLAVES=1; shift ;;
    --sin-venv) SIN_VENV=1; shift ;;
    --sin-servicio) SIN_SERVICIO=1; shift ;;
    --escuchar) ESCUCHAR="$2"; shift 2 ;;
    -h|--help) ayuda; exit 0 ;;
    *) echo "Opción desconocida: $1 (usa --help)"; exit 1 ;;
  esac
done

ok()    { printf '  \033[32m✓\033[0m %s\n' "$*"; }
paso()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
falla() { printf '\n\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[[ "$CHATBOT_DB" =~ ^[a-z_][a-z0-9_]*$ ]] || falla "--chatbot-db: solo minúsculas, números y _"
[[ -z "$ENTORNO" || "$ENTORNO" =~ ^(desarrollo|produccion)$ ]] || falla "--entorno debe ser desarrollo o produccion"

# Lee un valor del .env actual (vacío si no existe)
leer_env() { [[ -f "$1" ]] && sed -n "s/^$2=//p" "$1" | tail -n1 || true; }
# Clave al azar segura para URLs (solo letras, números, - y _)
clave() { python3 -c "import secrets; print(secrets.token_urlsafe($1))"; }
# Postgres como superusuario; el SQL entra por stdin (postgres no necesita leer tu carpeta)
pg() { (cd / && sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 "$@"); }
# ¿Funciona esta URL de Postgres?
conecta() { [[ -n "$1" ]] && PGCONNECT_TIMEOUT=5 psql "$1" -X -q -c 'SELECT 1' >/dev/null 2>&1; }

# ¿Esta URL (http o postgresql) apunta a otra máquina?
remoto() {
  [[ -n "$1" ]] && python3 -c "import sys; from urllib.parse import urlsplit
sys.exit(0 if (urlsplit(sys.stdin.read().strip()).hostname or 'localhost') not in ('localhost', '127.0.0.1', '::1') else 1)" <<<"$1"
}

# ---------- 0. requisitos ----------
paso "0. Revisando requisitos"
command -v python3 >/dev/null || falla "Falta python3"
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' \
  || falla "Necesitas Python 3.11 o más nuevo (tienes $(python3 -V)). Ver docs/desarrollo-en-servidor.md"
command -v psql >/dev/null || falla "Falta psql (sudo apt install postgresql-client)"
pg -c 'SELECT 1' >/dev/null || falla "No pude entrar a Postgres como 'postgres' (¿está instalado y corriendo? ¿tienes sudo?)"
ok "Python $(python3 -c 'import platform; print(platform.python_version())'), PostgreSQL $(pg -tAc 'SHOW server_version')"

PLAT_URL_ACTUAL="$(leer_env "$ENV" PLATAFORMA_DATABASE_URL)"
CHAT_URL_ACTUAL="$(leer_env "$ENV" DATABASE_URL)"
ADMIN="${ADMIN:-$(leer_env "$ENV" ADMIN_EMAILS)}"
[[ -n "$ADMIN" ]] || falla "Falta --admin tu-correo@gmail.com (el correo de Google que será administrador)"

# ---------- 1. base de la plataforma ----------
paso "1. Base de la plataforma (usuarios, perfiles, permisos)"
pg < "$AQUI/sql/crear-base-plataforma.sql"
if [[ $NUEVAS_CLAVES == 0 ]] && conecta "$PLAT_URL_ACTUAL"; then
  PLAT_URL="$PLAT_URL_ACTUAL"; ok "biaani_plataforma lista (clave sin cambios)"
else
  PW="$(clave 24)"
  echo "ALTER ROLE biaani_plataforma PASSWORD :'pw';" | pg -v pw="$PW"
  PLAT_URL="postgresql://biaani_plataforma:$PW@$PG_HOST:$PG_PORT/biaani_plataforma"
  conecta "$PLAT_URL" || falla "No pude conectar con biaani_plataforma (revisa pg_hba.conf: debe permitir 'scram-sha-256' en 127.0.0.1)"
  ok "biaani_plataforma lista (clave nueva)"
fi

# ---------- 2. base del chatbot ----------
if remoto "$CHAT_URL_ACTUAL"; then
paso "2. Base del chatbot en otra máquina"
# Vive donde corre el bot: aquí no se crea ni se cambia nada, aunque ahora esté apagada.
CHAT_URL="$CHAT_URL_ACTUAL"
if conecta "$CHAT_URL"; then ok "conectada (DATABASE_URL sin cambios)"
else echo "  ! No contesta ahora. Conservo DATABASE_URL: los chats del panel vuelven cuando prendas esa máquina"; fi
else
paso "2. Acceso de la página a la base del chatbot ($CHATBOT_DB)"
[[ "$(pg -tAc "SELECT 1 FROM pg_database WHERE datname = '$CHATBOT_DB'")" == 1 ]] \
  || falla "No existe la base $CHATBOT_DB. Instala primero el chatbot (python -m app.database.setup) o usa --chatbot-db"
pg -d "$CHATBOT_DB" <<'SQL'
-- La misma tabla que crea el bot al arrancar (sql/schema.sql); aquí por si el bot aún no se actualiza
CREATE TABLE IF NOT EXISTS bot_ajustes (
    id BIGSERIAL PRIMARY KEY,
    datos JSONB NOT NULL,
    autor TEXT NOT NULL,
    creado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Que sea del dueño de la base (el usuario del bot), no de postgres
DO $$ BEGIN
  EXECUTE format('ALTER TABLE bot_ajustes OWNER TO %I',
                 (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = current_database()));
END $$;
SQL
sed "s/biaani_chatbot/$CHATBOT_DB/g" "$AQUI/sql/rol-chatbot.sql" | pg -d "$CHATBOT_DB"
if [[ $NUEVAS_CLAVES == 0 ]] && conecta "$CHAT_URL_ACTUAL"; then
  CHAT_URL="$CHAT_URL_ACTUAL"; ok "usuario biaani_web listo (clave sin cambios)"
else
  PW="$(clave 24)"
  echo "ALTER ROLE biaani_web PASSWORD :'pw';" | pg -v pw="$PW"
  CHAT_URL="postgresql://biaani_web:$PW@$PG_HOST:$PG_PORT/$CHATBOT_DB"
  conecta "$CHAT_URL" || falla "No pude conectar como biaani_web a $CHATBOT_DB"
  ok "usuario biaani_web listo (clave nueva)"
fi
ok "biaani_web: lee chats, solo agrega ajustes del bot"
fi

# ---------- 3. entorno de Python ----------
if [[ $SIN_VENV == 0 ]]; then
  paso "3. Entorno de Python (.venv)"
  [[ -d "$AQUI/.venv" ]] || python3 -m venv "$AQUI/.venv"
  "$AQUI/.venv/bin/pip" install -q --upgrade pip
  "$AQUI/.venv/bin/pip" install -q -r "$AQUI/requirements.txt"
  ok "dependencias instaladas"
fi

# ---------- 4. plataforma/.env ----------
paso "4. Configuración (plataforma/.env)"
if [[ -z "$BASE_URL" ]]; then
  BASE_URL="$(leer_env "$ENV" BASE_URL)"
  if [[ -z "$BASE_URL" ]]; then
    TS_IP="$(tailscale ip -4 2>/dev/null | head -n1 || true)"
    BASE_URL="http://${TS_IP:-localhost}:8100"
  fi
fi
SESSION_SECRET="$(leer_env "$ENV" SESSION_SECRET)"
[[ $NUEVAS_CLAVES == 1 || ${#SESSION_SECRET} -lt 32 ]] && SESSION_SECRET="$(clave 48)"
TOKEN="$(leer_env "$ENV" BOT_WEB_TOKEN)"
# Con el bot en otra máquina la llave se conserva: cambiarla solo aquí lo desconectaría
BOT_URL="${BOT_URL:-$(leer_env "$ENV" BOT_URL)}"
if [[ ${#TOKEN} -lt 32 ]] || { [[ $NUEVAS_CLAVES == 1 ]] && ! remoto "$BOT_URL"; }; then TOKEN="$(clave 40)"; fi

[[ -f "$ENV" ]] && cp -p "$ENV" "$ENV.respaldo-$(date +%Y%m%d-%H%M%S)"
[[ -f "$ENV" ]] || cp "$AQUI/.env.example" "$ENV"
chmod 600 "$ENV"

# Cambia o agrega claves del .env sin tocar las demás líneas (los valores no pasan por la línea de comandos)
poner_env() {
  local archivo="$1"; shift
  python3 - "$archivo" "$@" <<'PY'
import os, sys
archivo, pares = sys.argv[1], sys.argv[2:]
valores = {k: os.environ[k] for k in pares}
lineas = open(archivo, encoding="utf-8").read().splitlines() if os.path.exists(archivo) else []
vistos = set()
for i, l in enumerate(lineas):
    k = l.split("=", 1)[0].strip()
    if "=" in l and not l.lstrip().startswith("#") and k in valores:
        lineas[i] = f"{k}={valores[k]}"; vistos.add(k)
lineas += [f"{k}={v}" for k, v in valores.items() if k not in vistos]
open(archivo, "w", encoding="utf-8").write("\n".join(lineas) + "\n")
PY
}

export ADMIN_EMAILS="$ADMIN" BASE_URL PLATAFORMA_DATABASE_URL="$PLAT_URL" DATABASE_URL="$CHAT_URL" \
       SESSION_SECRET BOT_WEB_TOKEN="$TOKEN" BOT_URL="${BOT_URL:-$(leer_env "$ENV" BOT_URL)}"
export BOT_URL="${BOT_URL:-http://127.0.0.1:8000}"
export ENTORNO="${ENTORNO:-$(leer_env "$ENV" ENTORNO)}"; export ENTORNO="${ENTORNO:-desarrollo}"
CLAVES=(ADMIN_EMAILS BASE_URL PLATAFORMA_DATABASE_URL DATABASE_URL SESSION_SECRET BOT_WEB_TOKEN BOT_URL ENTORNO)
if [[ -n "$SITIO_ORIGENES_OPC" ]]; then export SITIO_ORIGENES="$SITIO_ORIGENES_OPC"; CLAVES+=(SITIO_ORIGENES); fi
if [[ -n "$GOOGLE_ID" ]]; then export GOOGLE_CLIENT_ID="$GOOGLE_ID"; CLAVES+=(GOOGLE_CLIENT_ID); fi
if [[ -n "$GOOGLE_SECRET" ]]; then export GOOGLE_CLIENT_SECRET="$GOOGLE_SECRET"; CLAVES+=(GOOGLE_CLIENT_SECRET); fi
# Pedidos (Google Sheets): ver docs/pedidos-google-sheets.md
if [[ -n "$PEDIDOS_HOJA_OPC" ]]; then
  [[ "$PEDIDOS_HOJA_OPC" =~ ^(https://docs\.google\.com/spreadsheets/d/)?[A-Za-z0-9_-]{20,} ]] \
    || falla "--pedidos-hoja: no parece un enlace de Google Sheets"
  export PEDIDOS_HOJA="$PEDIDOS_HOJA_OPC"; CLAVES+=(PEDIDOS_HOJA)
fi
if [[ -n "$PEDIDOS_PESTANA_OPC" ]]; then export PEDIDOS_PESTANA="$PEDIDOS_PESTANA_OPC"; CLAVES+=(PEDIDOS_PESTANA); fi
if [[ -n "$CUENTA_SERVICIO_OPC" ]]; then
  [[ -f "$CUENTA_SERVICIO_OPC" ]] || falla "--cuenta-servicio: no existe $CUENTA_SERVICIO_OPC"
  python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert d['type']=='service_account' and d['private_key']" \
    "$CUENTA_SERVICIO_OPC" 2>/dev/null || falla "--cuenta-servicio: no es la llave .json de una cuenta de servicio"
  mkdir -p "$AQUI/datos"; chmod 700 "$AQUI/datos"
  install -m 600 "$CUENTA_SERVICIO_OPC" "$AQUI/datos/cuenta-servicio.json"
  export GOOGLE_CUENTA_SERVICIO="$AQUI/datos/cuenta-servicio.json"; CLAVES+=(GOOGLE_CUENTA_SERVICIO)
  ok "llave de la cuenta de servicio copiada a plataforma/datos/ (permisos 600)"
fi
poner_env "$ENV" "${CLAVES[@]}"
ok "plataforma/.env escrito (permisos 600; copia del anterior junto a él)"

# ---------- 5. .env del bot ----------
paso "5. Llave del chat web en el bot"
if [[ -z "$BOT_ENV" && -f "$HOME/projects/chatbot/.env" ]]; then BOT_ENV="$HOME/projects/chatbot/.env"; fi
BOT_LISTO=0 BOT_CAMBIO=0
if [[ -n "$BOT_ENV" && -w "$BOT_ENV" ]]; then
  export WEB_CHAT_TOKEN="$TOKEN"
  RET="$(leer_env "$BOT_ENV" WEB_RETENCION_DIAS)"; export WEB_RETENCION_DIAS="${RET:-30}"
  [[ "$(leer_env "$BOT_ENV" WEB_CHAT_TOKEN)" == "$TOKEN" && -n "$RET" ]] || BOT_CAMBIO=1
  cp -p "$BOT_ENV" "$BOT_ENV.respaldo-$(date +%Y%m%d-%H%M%S)"
  poner_env "$BOT_ENV" WEB_CHAT_TOKEN WEB_RETENCION_DIAS
  ok "WEB_CHAT_TOKEN y WEB_RETENCION_DIAS=$WEB_RETENCION_DIAS en $BOT_ENV"
  BOT_LISTO=1
else
  echo "  ! No encontré el .env del bot (o no puedo escribirlo). Corre otra vez con --bot-env /ruta/al/chatbot/.env"
fi

BOT_REINICIADO=0
if [[ $BOT_CAMBIO == 1 ]] && systemctl cat biaani-bot >/dev/null 2>&1; then
  if sudo systemctl restart biaani-bot; then ok "biaani-bot reiniciado (ya usa la llave nueva)"; BOT_REINICIADO=1
  else echo "  ! No pude reiniciar biaani-bot: sudo systemctl restart biaani-bot"; fi
elif [[ $BOT_LISTO == 1 && $BOT_CAMBIO == 0 ]]; then
  ok "la llave del bot no cambió (no hace falta reiniciarlo)"; BOT_REINICIADO=1
fi

# ---------- 6. servicio ----------
SERVICIO="biaani-plataforma"
URL_HOST="$(python3 -c "import sys; from urllib.parse import urlsplit; print(urlsplit(sys.argv[1]).hostname or '')" "$BASE_URL")"
URL_PUERTO="$(python3 -c "import sys; from urllib.parse import urlsplit; print(urlsplit(sys.argv[1]).port or '')" "$BASE_URL")"
PUERTO=8100
if [[ -n "$ESCUCHAR" ]]; then
  export ESCUCHAR; poner_env "$ENV" ESCUCHAR          # elegida a mano: se recuerda para la próxima vez
else
  ESCUCHAR="$(leer_env "$ENV" ESCUCHAR)"
fi
if [[ -z "$ESCUCHAR" ]]; then
  # http://nombre:8100 → el navegador llega directo a uvicorn (solo por Tailscale).
  # https:// o sin puerto → hay alguien adelante (Caddy, tailscale serve/funnel) que manda a 127.0.0.1.
  if [[ "$BASE_URL" == http://* && "$URL_PUERTO" == "$PUERTO" && "$URL_HOST" != "localhost" ]]; then
    ESCUCHAR="$URL_HOST"
  else
    ESCUCHAR="127.0.0.1"
  fi
fi
[[ "$ESCUCHAR" =~ ^[A-Za-z0-9.:_-]+$ ]] || falla "--escuchar: dirección inválida ($ESCUCHAR)"
SERVICIO_OK=0
if [[ $SIN_SERVICIO == 1 ]]; then
  :
elif ! command -v systemctl >/dev/null || [[ ! -d /run/systemd/system ]]; then
  echo "  ! Este equipo no usa systemd: arráncala a mano con ./desarrollo.sh"
else
  paso "6. Servicio $SERVICIO (arranca solo con el servidor)"
  FOTOS="$(leer_env "$ENV" FOTOS_DIR)"; DATOS="$AQUI/datos"
  mkdir -p "$DATOS"; chmod 700 "$DATOS"
  [[ -n "$FOTOS" ]] && { mkdir -p "$FOTOS"; DATOS="$DATOS $FOTOS"; }
  UNIDAD_TMP="$(mktemp)"
  sed -e "s|@USUARIO@|$(id -un)|g" -e "s|@GRUPO@|$(id -gn)|g" -e "s|@CARPETA@|$AQUI|g" \
      -e "s|@HOST@|$ESCUCHAR|g" -e "s|@PUERTO@|$PUERTO|g" -e "s|@DATOS@|$DATOS|g" \
      "$AQUI/despliegue/$SERVICIO.service" > "$UNIDAD_TMP"
  sudo install -m 644 "$UNIDAD_TMP" "/etc/systemd/system/$SERVICIO.service"; rm -f "$UNIDAD_TMP"
  sudo systemctl daemon-reload
  sudo systemctl enable -q "$SERVICIO"
  sudo systemctl restart "$SERVICIO"
  sleep 3
  if systemctl is-active --quiet "$SERVICIO"; then
    ok "$SERVICIO corriendo en $ESCUCHAR:$PUERTO como $(id -un) (y arranca solo al prender el servidor)"
    SERVICIO_OK=1
  else
    echo "  ! $SERVICIO no arrancó. Últimas líneas:"
    sudo journalctl -u "$SERVICIO" -n 15 --no-pager | sed 's/^/      /'
    echo "    ¿Tienes un uvicorn abierto a mano en el puerto $PUERTO? Ciérralo (Ctrl+C) y:"
    echo "    sudo systemctl restart $SERVICIO"
  fi
fi

# ---------- listo ----------
GOOGLE_OK="$(leer_env "$ENV" GOOGLE_CLIENT_ID)"
paso "Listo ✨"
echo "  Administrador: $ADMIN"
echo "  Dirección:     $BASE_URL/plataforma"
echo "  Entorno:       $ENTORNO"
SO="$(leer_env "$ENV" SITIO_ORIGENES)"
[[ -n "$SO" ]] && echo "  Página aparte: $SO   (burbuja de chat permitida ahí)"
[[ -z "$GOOGLE_OK" ]] && echo "  Google:        sin configurar (pasa --google-id y --google-secret; mientras, usa 'Probar como admin' en desarrollo)"
[[ -n "$GOOGLE_OK" ]] && echo "  Google:        agrega en Google Cloud este URI de redirección: $BASE_URL/plataforma/auth/callback"
PH="$(leer_env "$ENV" PEDIDOS_HOJA)"
CS="$(leer_env "$ENV" GOOGLE_CUENTA_SERVICIO)"; CS="${CS:-$AQUI/datos/cuenta-servicio.json}"
if [[ -n "$PH" && -f "$CS" ]]; then
  CORREO_CS="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['client_email'])" "$CS" 2>/dev/null || true)"
  echo "  Pedidos:       conectado a la hoja. Compártela como Editor con: ${CORREO_CS:-(correo de la cuenta de servicio)}"
else
  echo "  Pedidos:       modo ejemplo (falta --pedidos-hoja y/o --cuenta-servicio; ver docs/pedidos-google-sheets.md)"
fi
echo
if [[ $SERVICIO_OK == 1 ]]; then
  echo "  La plataforma ya está corriendo como servicio; no tienes que arrancar nada."
  echo "    Ver qué pasa:          journalctl -u $SERVICIO -f"
  echo "    Tras cambiar código:   sudo systemctl restart $SERVICIO   (o vuelve a correr este instalador)"
  echo "    Editar con recarga:    ./desarrollo.sh   (para el servicio y lo regresa al salir)"
else
  echo "  Arráncala con: ./desarrollo.sh"
fi
[[ $BOT_LISTO == 1 && $BOT_REINICIADO == 0 ]] && echo "  Falta: sudo systemctl restart biaani-bot   (para que el bot lea la llave nueva)"
