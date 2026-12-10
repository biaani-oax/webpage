#!/usr/bin/env bash
# Modo desarrollo: la plataforma se recarga sola cada vez que guardas un archivo.
#
#   ./desarrollo.sh
#
# Detiene el servicio biaani-plataforma (los dos no pueden usar el puerto 8100 a la vez),
# corre uvicorn con --reload en la misma dirección y, al salir con Ctrl+C,
# vuelve a arrancar el servicio. Así nunca se queda apagada la plataforma.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICIO="biaani-plataforma"
UNIDAD="/etc/systemd/system/$SERVICIO.service"
cd "$AQUI"

[[ -x .venv/bin/uvicorn ]] || { echo "Falta .venv: corre primero ./instalar.sh"; exit 1; }

# Misma dirección y puerto que el servicio (los escribió instalar.sh)
HOST="127.0.0.1" PUERTO="8100"
if [[ -f "$UNIDAD" ]]; then
  HOST="$(sed -n 's/.*--host \([^ ]*\) --port \([0-9]*\).*/\1/p' "$UNIDAD" | head -n1)"
  PUERTO="$(sed -n 's/.*--host \([^ ]*\) --port \([0-9]*\).*/\2/p' "$UNIDAD" | head -n1)"
fi

ESTABA_ACTIVO=0
if systemctl is-active --quiet "$SERVICIO" 2>/dev/null; then
  ESTABA_ACTIVO=1
  echo "Parando $SERVICIO mientras desarrollas…"
  sudo systemctl stop "$SERVICIO"
fi

regresar() {
  if [[ $ESTABA_ACTIVO == 1 ]]; then
    echo; echo "Arrancando otra vez $SERVICIO…"
    sudo systemctl start "$SERVICIO" && echo "Listo: la plataforma sigue corriendo como servicio."
  fi
}
trap regresar EXIT

echo "Modo desarrollo en http://$HOST:$PUERTO/plataforma  (Ctrl+C para salir)"
.venv/bin/uvicorn app.main:app --host "$HOST" --port "$PUERTO" --reload
