#!/usr/bin/env bash
# Abre la tienda demo solo en esta máquina: http://127.0.0.1:8200/tienda/
# Antes: tienda-demo-bd.sh subir   (o "actualizar" si la base ya existe)
set -euo pipefail
cd "$(dirname "$0")"
[ -f .env ] || cp .env.example .env
[ -x .venv/bin/uvicorn ] || { python3 -m venv .venv && .venv/bin/pip -q install -r requirements.txt; }
exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "${PUERTO:-8200}" "$@"
