#!/usr/bin/env bash
# Instala (o actualiza) la agenda de clases muestra: Easy!Appointments + MariaDB en Docker.
# Se puede correr las veces que quieras: conserva las contraseñas que ya existan en agenda/.env.
#
#   ./agenda/instalar.sh --base-url https://servidor.tu-tailnet.ts.net:8444
#
# Opciones:
#   --base-url URL   dirección con la que se abrirá la agenda (obligatoria la primera vez)
#   --puerto N       puerto local (127.0.0.1) del contenedor. Por omisión 8200
#   --sin-serve      no configurar «tailscale serve» (p. ej. si ya la publica Caddy con tu dominio)
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV="$AQUI/.env"
BASE_URL="" PUERTO="" SERVE=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --base-url) BASE_URL="${2%/}"; shift 2 ;;
    --puerto)   PUERTO="$2"; shift 2 ;;
    --sin-serve) SERVE=0; shift ;;
    -h|--help)  sed -n 2,11p "$0"; exit 0 ;;
    *) echo "Opción desconocida: $1 (usa --help)" >&2; exit 1 ;;
  esac
done

# --- 1. Docker ---
if ! docker compose version >/dev/null 2>&1; then
  cat >&2 <<'TXT'
Falta Docker con «docker compose». En Ubuntu/Debian:
  sudo apt install -y docker.io docker-compose-v2
  sudo usermod -aG docker "$USER"     # luego cierra sesión y vuelve a entrar
TXT
  exit 1
fi

# --- 2. agenda/.env (lee lo que ya haya, completa lo que falte) ---
leer() { [[ -f "$ENV" ]] && grep -E "^$1=" "$ENV" | tail -1 | cut -d= -f2- || true; }
clave() { openssl rand -base64 33 | tr -dc 'A-Za-z0-9' | head -c 32; }

BASE_URL="${BASE_URL:-$(leer AGENDA_BASE_URL)}"
PUERTO="${PUERTO:-$(leer AGENDA_PUERTO)}"; PUERTO="${PUERTO:-8200}"
if [[ -z "$BASE_URL" || "$BASE_URL" == *tu-tailnet* ]]; then
  echo "Falta --base-url (ej. https://servidor.tu-tailnet.ts.net:8444, con el nombre real de tu servidor)." >&2; exit 1
fi
if [[ ! "$BASE_URL" =~ ^https?://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
  echo "Dirección no válida: $BASE_URL (sin ruta ni / al final)" >&2; exit 1
fi

BD_CLAVE="$(leer AGENDA_BD_CLAVE)";           BD_CLAVE="${BD_CLAVE:-$(clave)}"
BD_ROOT="$(leer AGENDA_BD_CLAVE_ROOT)";       BD_ROOT="${BD_ROOT:-$(clave)}"

{
  echo "# Generado por agenda/instalar.sh. No se sube a GitHub."
  echo "AGENDA_BASE_URL=$BASE_URL"
  echo "AGENDA_PUERTO=$PUERTO"
  echo "AGENDA_BD_CLAVE=$BD_CLAVE"
  echo "AGENDA_BD_CLAVE_ROOT=$BD_ROOT"
  for v in CORREO_SERVIDOR CORREO_PUERTO CORREO_AUTH CORREO_USUARIO CORREO_CLAVE CORREO_DE; do
    echo "$v=$(leer "$v")"
  done
} > "$ENV.nuevo"
chmod 600 "$ENV.nuevo"; mv "$ENV.nuevo" "$ENV"
echo "✓ agenda/.env listo"

# --- 3. Contenedores ---
docker compose --project-directory "$AQUI" pull --quiet
docker compose --project-directory "$AQUI" up -d
echo "✓ Agenda corriendo en 127.0.0.1:$PUERTO"

# --- 4. Publicarla en tu tailnet (solo si la dirección es *.ts.net) ---
if [[ $SERVE == 1 && "$BASE_URL" =~ ^https://[^/]+\.ts\.net(:([0-9]+))?$ ]]; then
  PUERTO_TS="${BASH_REMATCH[2]:-443}"
  if [[ "$PUERTO_TS" == 443 || "$PUERTO_TS" == 8443 ]]; then
    echo "⚠ El puerto $PUERTO_TS ya lo usan el bot (443) o la plataforma (8443). Usa otro, p. ej. :8444." >&2; exit 1
  fi
  sudo tailscale serve --bg --https="$PUERTO_TS" "http://127.0.0.1:$PUERTO"
  echo "✓ tailscale serve: $BASE_URL → 127.0.0.1:$PUERTO (solo tu tailnet)"
fi

cat <<TXT

Listo. Siguiente:
  1. Abre $BASE_URL  → la primera vez sale el asistente: crea tu usuario administrador.
  2. Configura el servicio «Clase muestra» y tus horarios (agenda/README.md §3).
  3. Que la página apunte aquí:  ./sitio/configurar.sh <dirección-plataforma> --agenda $BASE_URL
  4. En la plataforma, pestaña Herramientas → «Agenda · clases muestra» → URL: $BASE_URL/index.php/calendar
TXT
