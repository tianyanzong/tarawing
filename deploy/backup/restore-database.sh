#!/usr/bin/env bash
# Restores a dump into a NEW database, so nothing live is overwritten:
#   restore-database.sh <file.dump or file.dump.gpg> <new database name> <owner role>
# An encrypted dump (.gpg) needs the private key in the gpg of whoever runs this.
# Point the site's DATABASE_URL at the new database once it has been checked.
set -Eeuo pipefail

PG_CONTAINER="${PG_CONTAINER:-shared-postgres}"
dump="${1:-}" database="${2:-}" owner="${3:-}"
if [[ ! -f "$dump" || ! "$database" =~ ^[a-z][a-z0-9_]*$ || ! "$owner" =~ ^[a-z][a-z0-9_]*$ ]]; then
  echo "Usage: restore-database.sh <file.dump or file.dump.gpg> <new database name> <owner role>" >&2
  exit 2
fi

source="$dump"
if [[ "$dump" == *.gpg ]]; then
  # Opened whole first, so a wrong key or a damaged file changes nothing.
  umask 077
  opened="$(mktemp -d)"
  trap 'rm -rf "$opened"' EXIT
  gpg --quiet --output "$opened/dump" --decrypt "$dump"
  source="$opened/dump"
fi

# Fails if the database already exists.
docker exec "$PG_CONTAINER" createdb -U postgres -O "$owner" "$database"
docker exec "$PG_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -c "REVOKE ALL ON DATABASE \"$database\" FROM PUBLIC" >/dev/null
docker exec -i "$PG_CONTAINER" pg_restore -U postgres -d "$database" --no-owner --no-privileges \
  --role="$owner" --exit-on-error <"$source"
echo "Restored $dump into \"$database\" (owner $owner)."
