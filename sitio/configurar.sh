#!/usr/bin/env bash
# Escribe sitio/config.js con las direcciones de esta copia de la página (el archivo no se sube a GitHub).
#   ./sitio/configurar.sh https://servidor.tu-tailnet.ts.net:8443
#   ./sitio/configurar.sh https://servidor.tu-tailnet.ts.net:8443 --agenda https://servidor.tu-tailnet.ts.net:8444
#   ./sitio/configurar.sh https://app.biaanioax.com      # dominio: página en biaanioax.com, plataforma en app.
#   ./sitio/configurar.sh            # sin dirección: misma dirección que la página (/plataforma)
# --agenda: a dónde lleva «Agenda tu clase muestra» (Easy!Appointments, ver agenda/README.md).
#           Sin ella, el botón sigue abriendo WhatsApp.
# --moodle: dirección del aula (sin ella: https://aula.biaanioax.com).
# --moodle-invitado: dirección completa para «Entrar como invitado» (sin ella: la entrada normal del aula).
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
URL="" AGENDA="" MOODLE="" INVITADO=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --agenda) AGENDA="${2%/}"; shift 2 ;;
    --moodle) MOODLE="${2%/}"; shift 2 ;;
    --moodle-invitado) INVITADO="$2"; shift 2 ;;
    *) URL="$1"; shift ;;
  esac
done
URL="${URL%/}"; URL="${URL%/plataforma}"
valida() { [[ -z "$1" || "$1" =~ ^https?://[A-Za-z0-9.:-]+$ ]]; }
if ! valida "$URL"; then
  echo "Dirección no válida: usa algo como https://servidor.tu-tailnet.ts.net:8443 (sin ruta)" >&2; exit 1
fi
if ! valida "$AGENDA"; then
  echo "Dirección de agenda no válida: usa algo como https://servidor.tu-tailnet.ts.net:8444 (sin ruta)" >&2; exit 1
fi
if ! valida "$MOODLE"; then
  echo "Dirección de Moodle no válida: usa algo como https://aula.biaanioax.com (sin ruta)" >&2; exit 1
fi
if [[ -n "$INVITADO" && ! "$INVITADO" =~ ^https?://[A-Za-z0-9.:/?=\&_%-]+$ ]]; then
  echo "Dirección de invitado no válida: usa la dirección completa, con https://" >&2; exit 1
fi
cat > "$AQUI/config.js" <<JS
// Generado por sitio/configurar.sh. No se sube a GitHub.
window.BIAANI_CONFIG = { plataforma: "${URL}/plataforma", agenda: "${AGENDA}", moodle: "${MOODLE}", moodleInvitado: "${INVITADO}" };
JS
echo "Listo: sitio/config.js → ${URL}/plataforma${AGENDA:+ · agenda ${AGENDA}}"
[[ -n "$URL" ]] && echo "Recuerda: en plataforma/.env, SITIO_ORIGENES debe incluir la dirección con la que abres la página (ej. http://servidor:3000) para que funcione la burbuja de chat."
exit 0
