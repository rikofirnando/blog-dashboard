#!/bin/sh
set -eu

: "${DB_PASSWORD:?Set DB_PASSWORD}"
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 \
  --set app_password="$DB_PASSWORD" <<'SQL'
CREATE ROLE blog LOGIN PASSWORD :'app_password';
ALTER DATABASE blog OWNER TO blog;
SQL
