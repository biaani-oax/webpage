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
#   5. Escribe plataforma/.env (guarda copia del anterior) y pone la llave del chat en el .env del bot.
# Lo que ya existe no se toca: las claves se conservan si todavía funcionan.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV="$AQUI/.env"

# ---------- opciones ----------
ADMIN="" BASE_URL="" GOOGLE_ID="" GOOGLE_SECRET="" ENTORNO=""
CHATBOT_DB="biaani_chatbot" BOT_ENV="" BOT_URL="" PG_HOST="127.0.0.1" PG_PORT="5432"
NUEVAS_CLAVES=0 SIN_VENV=0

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
  --pg-host / --pg-port    Servidor de Postgres. Por defecto: 127.0.0.1 / 5432
  --nuevas-claves          Cambia TODAS las claves y llaves (cierra sesiones; reinicia bot y plataforma)
  --sin-venv               No crea ni actualiza .venv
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
    --pg-host) PG_HOST="$2"; shift 2 ;;
    --pg-port) PG_PORT="$2"; shift 2 ;;
    --nuevas-claves) NUEVAS_CLAVES=1; shift ;;
    --sin-venv) SIN_VENV=1; shift ;;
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
[[ $NUEVAS_CLAVES == 1 || ${#TOKEN} -lt 32 ]] && TOKEN="$(clave 40)"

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
if [[ -n "$GOOGLE_ID" ]]; then export GOOGLE_CLIENT_ID="$GOOGLE_ID"; CLAVES+=(GOOGLE_CLIENT_ID); fi
if [[ -n "$GOOGLE_SECRET" ]]; then export GOOGLE_CLIENT_SECRET="$GOOGLE_SECRET"; CLAVES+=(GOOGLE_CLIENT_SECRET); fi
poner_env "$ENV" "${CLAVES[@]}"
ok "plataforma/.env escrito (permisos 600; copia del anterior junto a él)"

# ---------- 5. .env del bot ----------
paso "5. Llave del chat web en el bot"
if [[ -z "$BOT_ENV" && -f "$HOME/projects/chatbot/.env" ]]; then BOT_ENV="$HOME/projects/chatbot/.env"; fi
BOT_LISTO=0
if [[ -n "$BOT_ENV" && -w "$BOT_ENV" ]]; then
  export WEB_CHAT_TOKEN="$TOKEN"
  RET="$(leer_env "$BOT_ENV" WEB_RETENCION_DIAS)"; export WEB_RETENCION_DIAS="${RET:-30}"
  cp -p "$BOT_ENV" "$BOT_ENV.respaldo-$(date +%Y%m%d-%H%M%S)"
  poner_env "$BOT_ENV" WEB_CHAT_TOKEN WEB_RETENCION_DIAS
  ok "WEB_CHAT_TOKEN y WEB_RETENCION_DIAS=$WEB_RETENCION_DIAS en $BOT_ENV"
  BOT_LISTO=1
else
  echo "  ! No encontré el .env del bot (o no puedo escribirlo). Corre otra vez con --bot-env /ruta/al/chatbot/.env"
fi

# ---------- listo ----------
GOOGLE_OK="$(leer_env "$ENV" GOOGLE_CLIENT_ID)"
paso "Listo ✨"
echo "  Administrador: $ADMIN"
echo "  Dirección:     $BASE_URL/plataforma"
echo "  Entorno:       $ENTORNO"
[[ -z "$GOOGLE_OK" ]] && echo "  Google:        sin configurar (pasa --google-id y --google-secret; mientras, usa 'Probar como admin' en desarrollo)"
[[ -n "$GOOGLE_OK" ]] && echo "  Google:        agrega en Google Cloud este URI de redirección: $BASE_URL/plataforma/auth/callback"
echo
echo "  Siguiente:"
[[ $BOT_LISTO == 1 ]] && echo "    sudo systemctl restart biaani-bot        # para que el bot lea la llave nueva"
HOST="$(python3 -c "from urllib.parse import urlsplit; print(urlsplit('$BASE_URL').hostname)")"
echo "    cd $AQUI && .venv/bin/uvicorn app.main:app --host $HOST --port 8100 --reload"
