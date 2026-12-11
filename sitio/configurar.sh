#!/usr/bin/env bash
# Escribe sitio/config.js con la dirección de la plataforma (el archivo no se sube a GitHub).
#   ./sitio/configurar.sh https://servidor.tu-tailnet.ts.net:8443
#   ./sitio/configurar.sh            # sin dirección: misma dirección que la página (/plataforma)
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
URL="${1:-}"
URL="${URL%/}"; URL="${URL%/plataforma}"
if [[ -n "$URL" && ! "$URL" =~ ^https?://[A-Za-z0-9.:-]+$ ]]; then
  echo "Dirección no válida: usa algo como https://servidor.tu-tailnet.ts.net:8443 (sin ruta)" >&2; exit 1
fi
cat > "$AQUI/config.js" <<JS
// Generado por sitio/configurar.sh. No se sube a GitHub.
window.BIAANI_CONFIG = { plataforma: "${URL}/plataforma" };
JS
echo "Listo: sitio/config.js → ${URL}/plataforma"
[[ -n "$URL" ]] && echo "Recuerda: en plataforma/.env, SITIO_ORIGENES debe incluir la dirección con la que abres la página (ej. http://servidor:3000) para que funcione la burbuja de chat."
