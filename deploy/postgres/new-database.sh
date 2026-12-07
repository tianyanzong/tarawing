#!/usr/bin/env bash
# Creates a site's own role and database. Runs inside the postgres container:
#   docker compose exec -e DB_PASSWORD="$(openssl rand -hex 24)" postgres bash /scripts/new-database.sh tarawing
set -Eeuo pipefail

name="${1:-}"
password="${DB_PASSWORD:-}"
[[ "$name" =~ ^[a-z][a-z0-9_]{0,50}$ ]] || { echo "Usage: new-database.sh <name: a-z, 0-9, _>" >&2; exit 2; }
# Letters and digits only, so it can sit in a DATABASE_URL as it is.
[[ "$password" =~ ^[A-Za-z0-9]{24,}$ ]] || { echo "DB_PASSWORD must be at least 24 letters or digits." >&2; exit 2; }

psql -U postgres -v ON_ERROR_STOP=1 -v name="$name" -v password="$password" <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'password';
CREATE DATABASE :"name" OWNER :"name";
-- Other sites' roles cannot even connect.
REVOKE ALL ON DATABASE :"name" FROM PUBLIC;
SQL
echo "Created role and database \"$name\"."
