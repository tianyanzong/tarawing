#!/usr/bin/env bash
# Daily backup, kept on the VPS: the databases in the shared PostgreSQL (all of
# them unless DATABASES names some), the deployment's .env files, and the images
# the sites are running. Run it on the
# host (cron). Settings come from backup.env beside this script, if present.
# With BACKUP_PUBLIC_KEY the databases, roles and settings are encrypted with gpg:
# only the private key, which must never be on this server, opens them.
set -Eeuo pipefail
umask 077

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
[[ -f "$here/backup.env" ]] && . "$here/backup.env"

BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
# Versions of each image that stay.
KEEP_IMAGES="${KEEP_IMAGES:-3}"
PG_CONTAINER="${PG_CONTAINER:-shared-postgres}"
# Space separated. Empty means every database, for a VPS backed up by this script alone.
DATABASES="${DATABASES:-}"
# Compose project names whose images are saved, space separated.
APP_PROJECTS="${APP_PROJECTS:-tarawing}"
# Files with secrets or settings that are not in Git, space separated.
CONFIG_FILES="${CONFIG_FILES:-$here/../app/.env $here/../postgres/.env}"
# File with the public key to encrypt with. Empty leaves the backup readable.
BACKUP_PUBLIC_KEY="${BACKUP_PUBLIC_KEY:-}"

[[ "$KEEP_DAYS" =~ ^[1-9][0-9]*$ ]] || { echo "KEEP_DAYS must be a positive number." >&2; exit 2; }
[[ "$KEEP_IMAGES" =~ ^[1-9][0-9]*$ ]] || { echo "KEEP_IMAGES must be a positive number." >&2; exit 2; }
if [[ -z "$BACKUP_PUBLIC_KEY" ]]; then
  echo "Warning: BACKUP_PUBLIC_KEY is not set, so this backup is not encrypted." >&2
elif ! grep -qs "BEGIN PGP PUBLIC KEY BLOCK" "$BACKUP_PUBLIC_KEY" || grep -q "PRIVATE KEY" "$BACKUP_PUBLIC_KEY"; then
  echo "$(date -u +%FT%TZ) BACKUP FAILED: $BACKUP_PUBLIC_KEY is not a file with a public key." >&2
  exit 2
fi
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/images"
exec 9>"$BACKUP_DIR/.lock"
flock -n 9 || { echo "Another backup is running." >&2; exit 1; }

stamp="$(date -u +%Y%m%d-%H%M%SZ)"
work="$BACKUP_DIR/daily/$stamp.partial"
mkdir "$work"
trap 'rm -rf "$work"; echo "$(date -u +%FT%TZ) BACKUP FAILED" >&2' ERR

# Databases: roles, then one custom-format dump each, checked to be readable.
docker exec "$PG_CONTAINER" pg_dumpall -U postgres --globals-only </dev/null | gzip >"$work/globals.sql.gz"
if [[ -n "$DATABASES" ]]; then
  # A name that does not exist fails at pg_dump.
  databases="$(tr -s ' ' '\n' <<<"$DATABASES")"
else
  databases="$(docker exec "$PG_CONTAINER" psql -U postgres -Atc \
    "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres' ORDER BY 1" </dev/null)"
fi
[[ -n "$databases" ]] || { echo "No databases found in $PG_CONTAINER." >&2; false; }
while IFS= read -r database; do
  docker exec "$PG_CONTAINER" pg_dump -U postgres -Fc -d "$database" </dev/null >"$work/$database.dump"
  docker exec -i "$PG_CONTAINER" pg_restore --list <"$work/$database.dump" >/dev/null
done <<<"$databases"

# Settings that exist only on this server.
present=()
for file in $CONFIG_FILES; do
  if [[ -f "$file" ]]; then present+=("$(realpath "$file")"); else echo "Warning: $file not found." >&2; fi
done
if ((${#present[@]})); then tar -czPf "$work/config.tar.gz" "${present[@]}"; fi

# Only the encrypted copies stay. Images hold no secrets and are left as they are.
if [[ -n "$BACKUP_PUBLIC_KEY" ]]; then
  for file in "$work"/*.dump "$work/globals.sql.gz" "$work/config.tar.gz"; do
    [[ -f "$file" ]] || continue
    gpg --batch --quiet --no-options --no-keyring --no-random-seed-file --trust-model always \
      --cipher-algo AES256 --compress-algo none --recipient-file "$BACKUP_PUBLIC_KEY" --output "$file.gpg" --encrypt "$file"
    rm -f "$file"
  done
fi

# Site images. One copy per image, shared by every day that ran it.
: >"$work/images.txt"
for project in $APP_PROJECTS; do
  containers="$(docker ps -q --filter "label=com.docker.compose.project=$project")"
  [[ -n "$containers" ]] || { echo "Warning: no running containers for $project." >&2; continue; }
  for container in $containers; do
    image="$(docker inspect -f '{{.Config.Image}}' "$container")"
    digest="$(docker inspect -f '{{.Image}}' "$container")"
    file="${digest#sha256:}"
    file="${file:0:20}.tar.gz"
    if [[ ! -f "$BACKUP_DIR/images/$file" ]]; then
      docker save "$image" | gzip >"$BACKUP_DIR/images/$file.partial"
      mv "$BACKUP_DIR/images/$file.partial" "$BACKUP_DIR/images/$file"
    fi
    echo "$file $image" >>"$work/images.txt"
  done
done
git -C "$here" rev-parse HEAD >"$work/commit.txt" 2>/dev/null || rm -f "$work/commit.txt"

(cd "$work" && sha256sum ./* >SHA256SUMS)
mv "$work" "$BACKUP_DIR/daily/$stamp"
trap - ERR

# Old backups go only after a new one has succeeded.
find "$BACKUP_DIR/daily" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +
# Images are large: for each name (tags aside), only the KEEP_IMAGES versions
# that the newest backups ran stay. Backup folders are named by time.
kept="$(printf '%s\n' "$BACKUP_DIR"/daily/*Z/images.txt | sort -r | xargs -d '\n' cat |
  awk -v keep="$KEEP_IMAGES" '!seen[$1]++ { name = $2; sub(/:[^:\/]*$/, "", name); if (++count[name] <= keep) print $1 }')"
for archive in "$BACKUP_DIR/images"/*.tar.gz; do
  [[ -e "$archive" ]] || continue
  grep -qxF "$(basename "$archive")" <<<"$kept" || rm -f "$archive"
done

echo "$(date -u +%FT%TZ) Backup written to $BACKUP_DIR/daily/$stamp ($(du -sh "$BACKUP_DIR/daily/$stamp" | cut -f1))"
