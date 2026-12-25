#!/usr/bin/env bash
# Keeps a second copy of the VPS's daily backups on another machine. Run it there
# (cron): it pulls, because the VPS cannot reach a machine on a private network.
# The key it uses may only read the VPS's backup folder (rrsync -ro). Images are
# not copied: they can be built again from Git.
set -Eeuo pipefail
umask 077

REMOTE="${REMOTE:-wchen@76.13.177.124}"
KEY="${KEY:-$HOME/.ssh/tarawing_offsite}"
KNOWN_HOSTS="${KNOWN_HOSTS:-$HOME/.ssh/tarawing_offsite_known_hosts}"
DEST="${DEST:-$HOME/backups/tarawing-offsite}"
KEEP_DAYS="${KEEP_DAYS:-30}"
# The VPS backs up once a day, so an older newest copy means something stopped.
MAX_AGE_HOURS="${MAX_AGE_HOURS:-36}"

[[ "$KEEP_DAYS" =~ ^[1-9][0-9]*$ ]] || { echo "KEEP_DAYS must be a positive number." >&2; exit 2; }
fail() { echo "$(date -u +%FT%TZ) OFF-SITE BACKUP FAILED: $*" >&2; exit 1; }
trap 'fail "line $LINENO"' ERR

mkdir -p "$DEST"
exec 9>"$DEST/.lock"
flock -n 9 || exit 0

# Copies already here are never overwritten or deleted to match the VPS, so
# damage there does not reach them. globals.sql.gz is left behind: it lists the
# accounts of every project that shares the PostgreSQL server.
rsync -a --ignore-existing --exclude='*.partial' --exclude='globals.sql.gz' --exclude='globals.sql.gz.gpg' \
  -e "ssh -i '$KEY' -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20 -o UserKnownHostsFile='$KNOWN_HOSTS' -o StrictHostKeyChecking=yes" \
  "$REMOTE:./" "$DEST/"

shopt -s nullglob
backups=("$DEST"/20*Z)
((${#backups[@]})) || fail "no backups received"
encrypted=0
for backup in "${backups[@]}"; do
  dumps=("$backup"/*.dump "$backup"/*.dump.gpg)
  config=("$backup"/config.tar.gz "$backup"/config.tar.gz.gpg)
  [[ "${dumps[*]}" == *.gpg ]] && encrypted=1
  [[ ${#dumps[@]} -gt 0 && ( -f "${config[0]}" || -f "${config[1]}" ) ]] || fail "$backup is incomplete"
  (cd "$backup" && sha256sum --check --quiet --ignore-missing SHA256SUMS) || fail "$backup does not match its checksums"
done

# Names are UTC times, such as 20261210-034501Z, so the last one is the newest.
newest="$(basename "${backups[-1]}")"
taken="$(date -u -d "${newest:0:4}-${newest:4:2}-${newest:6:2} ${newest:9:2}:${newest:11:2}:${newest:13:2}" +%s)"
((($(date -u +%s) - taken) <= MAX_AGE_HOURS * 3600)) || fail "newest backup $newest is more than $MAX_AGE_HOURS hours old"

# Once backups are encrypted, a readable one means the VPS lost its key setting.
readable=("${backups[-1]}"/*.dump)
((encrypted == 0 || ${#readable[@]} == 0)) || fail "newest backup $newest is not encrypted, though an earlier one is"

# Old copies go only after a recent one has been checked.
find "$DEST" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime +"$KEEP_DAYS" -exec rm -rf {} +

echo "$(date -u +%FT%TZ) Off-site copy checked: newest $newest, $(du -sh "$DEST" | cut -f1) in $DEST"
