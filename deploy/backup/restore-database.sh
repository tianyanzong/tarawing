#!/usr/bin/env bash
# Restores a dump into a NEW database, so nothing live is overwritten:
#   restore-database.sh <file.dump> <new database name> <owner role>
# Point the site's DATABASE_URL at the new database once it has been checked.
set -Eeuo pipefail

PG_CONTAINER="${PG_CONTAINER:-shared-postgres}"
dump="${1:-}" database="${2:-}" owner="${3:-}"
if [[ ! -f "$dump" || ! "$database" =~ ^[a-z][a-z0-9_]*$ || ! "$owner" =~ ^[a-z][a-z0-9_]*$ ]]; then
  echo "Usage: restore-database.sh <file.dump> <new database name> <owner role>" >&2
  exit 2
fi

# Fails if the database already exists.
docker exec "$PG_CONTAINER" createdb -U postgres -O "$owner" "$database"
docker exec "$PG_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -c "REVOKE ALL ON DATABASE \"$database\" FROM PUBLIC" >/dev/null
docker exec -i "$PG_CONTAINER" pg_restore -U postgres -d "$database" --no-owner --no-privileges \
  --role="$owner" --exit-on-error <"$dump"
echo "Restored $dump into \"$database\" (owner $owner)."
