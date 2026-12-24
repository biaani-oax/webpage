#!/usr/bin/env bash
# ¿Por qué no aparece la burbuja de chat? Recorre el camino completo y dice dónde se corta.
#
#   ./plataforma/revisar-burbuja.sh http://servidor:3000      # la dirección EXACTA con la que abres la página
#
# Córrelo en el servidor de la plataforma. Solo lee: no cambia nada, no manda mensajes al bot
# y no imprime llaves.
set -uo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV="$AQUI/.env"
PAGINA="${1:-}"; PAGINA="${PAGINA%/}"
if [[ ! "$PAGINA" =~ ^https?://[A-Za-z0-9.:-]+$ ]]; then
  echo "Uso: $0 http://servidor:3000   (la dirección con la que abres la página, sin ruta)" >&2; exit 2
fi
PAGINA="${PAGINA,,}"                     # el navegador manda el origen en minúsculas
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

ok()    { printf '  \033[32m✓\033[0m %s\n' "$*"; }
falla() { printf '  \033[31m✗ %s\033[0m\n' "$1"; shift; printf '    → %s\n' "$@"; exit 1; }
pide()  { curl -sS -m 10 -o "$TMP/cuerpo" -D "$TMP/cabeza" -w '%{http_code}' "$@" 2>"$TMP/error"; }
leer_env() { [[ -f "$ENV" ]] && sed -n "s/^$1=//p" "$ENV" | tail -n1; }

echo "1. La página ($PAGINA)"
C="$(pide "$PAGINA/")" || falla "No abre: $(cat "$TMP/error")" "¿Está corriendo la página? Ver docs/desarrollo-en-servidor.md"
[[ "$C" == 200 ]] || falla "Responde $C en vez de 200"
grep -q 'js/sitio.js' "$TMP/cuerpo" || falla "La página publicada no carga js/sitio.js: es una versión vieja" \
  "git pull en esa carpeta (o vuelve a publicar sitio/ si se sirve desde otra, ej. /srv/biaani/current)"
C="$(pide "$PAGINA/js/sitio.js")"
[[ "$C" == 200 ]] && grep -q 'chat-flotante' "$TMP/cuerpo" || falla "js/sitio.js falta o es una versión vieja ($C)" "Vuelve a publicar sitio/"
ok "carga js/sitio.js"

PLATAFORMA=""
C="$(pide "$PAGINA/config.js")"
[[ "$C" == 200 ]] && PLATAFORMA="$(sed -n 's/.*plataforma: *"\([^"]*\)".*/\1/p' "$TMP/cuerpo" | tail -n1)"
if [[ -z "$PLATAFORMA" ]]; then
  ok "sin config.js: busca la plataforma en su misma dirección"; PLATAFORMA="/plataforma"
fi
PLATAFORMA="${PLATAFORMA%/}"
[[ "$PLATAFORMA" == /* ]] && PLATAFORMA="$PAGINA$PLATAFORMA"
ok "la plataforma está en $PLATAFORMA"
[[ "$PAGINA" == https://* && "$PLATAFORMA" == http://* ]] && falla \
  "La página es https y la plataforma http: el navegador lo bloquea" "./sitio/configurar.sh https://…  (la dirección https de la plataforma)"

echo "2. La plataforma"
C="$(pide "$PLATAFORMA/estatico/chat-flotante.js")" || falla "No contesta: $(cat "$TMP/error")" \
  "systemctl status biaani-plataforma" "¿config.js tiene la dirección correcta?  ./sitio/configurar.sh https://…"
[[ "$C" == 200 ]] || falla "No encuentra la burbuja ahí (responde $C)" \
  "La página busca la plataforma en una dirección que no es:  ./sitio/configurar.sh DIRECCION_DE_LA_PLATAFORMA"
ok "entrega chat-flotante.js"

C="$(pide -H "Origin: $PAGINA" -H 'X-Biaani-Chat: 1' "$PLATAFORMA/chat-web/estado")"
[[ "$C" == 200 ]] || falla "chat-web/estado responde $C" "journalctl -u biaani-plataforma -n 30"
grep -q '"activo": *true' "$TMP/cuerpo" || falla "El chat está apagado en la plataforma: falta BOT_WEB_TOKEN en plataforma/.env" \
  "./plataforma/instalar.sh   (pone la misma llave en la plataforma y en el bot)" \
  "Si el bot vive en otra máquina: copia a mano su WEB_CHAT_TOKEN como BOT_WEB_TOKEN y revisa BOT_URL" \
  "Después: sudo systemctl restart biaani-plataforma"
ok "el chat está activo"

ORIGEN_PLAT="$(sed -E 's|^(https?://[^/]+).*|\1|' <<<"${PLATAFORMA,,}")"
if [[ "$ORIGEN_PLAT" != "$PAGINA" ]]; then
  PERMITIDO="$(tr -d '\r' <"$TMP/cabeza" | sed -n 's/^[Aa]ccess-[Cc]ontrol-[Aa]llow-[Oo]rigin: *//p')"
  SO="$(leer_env SITIO_ORIGENES || true)"
  [[ "$PERMITIDO" == "$PAGINA" ]] || falla "La plataforma no deja que $PAGINA use el chat (CORS)" \
    "./plataforma/instalar.sh --sitio-origen ${SO:+$SO,}$PAGINA"
  ok "acepta a la página (SITIO_ORIGENES)"
fi
echo "  La burbuja debe aparecer en $PAGINA. Si no la ves: recarga sin caché (Ctrl+Shift+R)."

echo "3. El bot (para que además conteste)"
TOKEN="$(leer_env BOT_WEB_TOKEN || true)"; BOT="$(leer_env BOT_URL || true)"; BOT="${BOT:-http://127.0.0.1:8000}"
if [[ -z "$TOKEN" ]]; then echo "  (sin plataforma/.env aquí: corre esto en el servidor de la plataforma para revisar el bot)"; exit 0; fi
# Visitante no válido a propósito: con la llave correcta el bot responde 422 y no guarda ni contesta nada.
# La llave entra por stdin para que no se vea en la lista de procesos.
C="$(printf 'header = "X-Biaani-Token: %s"\n' "$TOKEN" | pide -K - -H 'Content-Type: application/json' \
  --data '{"visitante":"!!!!!!!!!!!!!!!!!!!!!!!!","texto":"revision"}' "${BOT%/}/web/mensaje")" \
  || falla "El bot no contesta en $BOT: $(cat "$TMP/error")" "systemctl status biaani-bot" "¿Vive en otra máquina? Ajusta BOT_URL en plataforma/.env"
case "$C" in
  422) ok "el bot contesta y la llave coincide" ;;
  404) falla "El bot rechaza la llave: BOT_WEB_TOKEN (plataforma) ≠ WEB_CHAT_TOKEN (bot), o el bot es una versión vieja" \
         "./plataforma/instalar.sh   (o iguala las llaves a mano) y reinicia biaani-bot" ;;
  *)   falla "El bot responde $C" "journalctl -u biaani-bot -n 30" ;;
esac
