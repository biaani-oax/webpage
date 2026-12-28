#!/usr/bin/env bash
# Base de la tienda demo en un servidor: Postgres en Docker, solo en 127.0.0.1, con contraseña y volumen propio.
# Se puede repetir: si ya existe, solo actualiza vistas y funciones y conserva los pedidos.
#   base-demo.sh CARPETA_SQL ARCHIVO_CLAVE [NOMBRE] [PUERTO]
# ARCHIVO_CLAVE: ahí queda la contraseña de biaani_web (se crea si falta; nunca se imprime).
set -euo pipefail
SQL="$1"; CLAVE="$2"; NOMBRE="${3:-biaani-tienda-demo}"; PUERTO="${4:-5442}"
BASE=biaani_chatbot          # los SQL esperan este nombre; está aislada en su contenedor
umask 077
[ -s "$CLAVE" ] || openssl rand -hex 24 > "$CLAVE"
sql() { local u="$1"; shift; docker exec -i "$NOMBRE" psql -X -q -v ON_ERROR_STOP=1 -U "$u" -d "$BASE" "$@"; }

if ! docker container inspect "$NOMBRE" >/dev/null 2>&1; then
  docker run -d --name "$NOMBRE" --restart unless-stopped -p "127.0.0.1:$PUERTO:5432" -v "$NOMBRE:/var/lib/postgresql/data" \
    -e POSTGRES_PASSWORD="$(openssl rand -hex 24)" -e POSTGRES_DB="$BASE" -e TZ=America/Mexico_City postgres:17-alpine >/dev/null
fi
docker start "$NOMBRE" >/dev/null
i=0
until docker exec "$NOMBRE" pg_isready -q -h 127.0.0.1 -U postgres -d "$BASE" 2>/dev/null; do
  i=$((i + 1)); [ "$i" -lt 60 ] || { echo "Postgres no arrancó: docker logs $NOMBRE" >&2; exit 1; }; sleep 1
done
if [ "$(sql postgres -Atc "SELECT to_regclass('negocio.pedido_archivos') IS NOT NULL")" = t ]; then
  FALTAN="03_vistas 07_tienda 08_iconos 09_pedidos_tienda"
else
  sql postgres -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='biaani') THEN CREATE ROLE biaani LOGIN; END IF; END \$\$" \
    -c "ALTER DATABASE $BASE OWNER TO biaani"
  FALTAN="01_esquema 02_configuracion 03_vistas 04_acceso 05_catalogo_inicial 06_ficha_gueelavi 07_tienda 08_iconos 09_pedidos_tienda"
fi
for f in $FALTAN; do
  u=biaani; [ "$f" = 04_acceso ] && u=postgres
  echo "→ $f"; sql "$u" < "$SQL/$f.sql"
done
printf "ALTER ROLE biaani_web PASSWORD '%s';\n" "$(cat "$CLAVE")" | sql postgres
echo "Listo: $NOMBRE en 127.0.0.1:$PUERTO"
