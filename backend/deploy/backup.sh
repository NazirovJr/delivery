#!/usr/bin/env bash
# Nightly backup: database (pg_dump -Fc, verified) + media volume, local retention,
# rclone off-site copy (required unless BACKUP_ALLOW_LOCAL_ONLY=1), optional alert/ping webhooks.
# Settings: see docs/deploy.md.
# Cron: 30 3 * * * /srv/delivery/backend/deploy/backup.sh >> /var/log/dastras-backup.log 2>&1
set -euo pipefail
umask 077   # dumps hold personal data: owner only

cd "${BACKEND_DIR:-$(dirname "$0")/..}"
COMPOSE=${COMPOSE:-docker compose}   # e.g. "docker compose -p x --env-file .env.x -f a.yml"
BACKUP_DIR=${BACKUP_DIR:-$PWD/backups}
KEEP=${BACKUP_KEEP_DAYS:-14}
DB_USER=${BACKUP_DB_USER:-dastras}
DB_NAME=${BACKUP_DB_NAME:-dastras}
stamp=$(date +%Y%m%d-%H%M)
db_file="$BACKUP_DIR/dastras-db-$stamp.dump"
media_file="$BACKUP_DIR/dastras-media-$stamp.tar.gz"

RC_LOCAL_ONLY=3   # saved locally, but no off-site copy: reported through the ping, not as a failure

notify() { curl -fsS -m 10 --retry 2 -o /dev/null "${@:2}" "$1" || echo "warning: could not reach $1" >&2; }

on_exit() {
  rc=$?
  # encrypted copies exist only for the upload
  rm -f "$db_file.tmp" "$media_file.tmp" "$db_file.age" "$media_file.age"
  if [ "$rc" -eq "$RC_LOCAL_ONLY" ]; then
    echo "BACKUP INCOMPLETE: no off-site copy (BACKUP_RCLONE_REMOTE is not set), local files kept" >&2
  elif [ "$rc" -ne 0 ]; then
    echo "BACKUP FAILED (exit $rc)" >&2
    [ -z "${BACKUP_ALERT_URL:-}" ] || notify "$BACKUP_ALERT_URL" -X POST --data "dastras backup failed on $(hostname), exit $rc"
  fi
}
trap on_exit EXIT

mkdir -p "$BACKUP_DIR"

# $COMPOSE is intentionally unquoted: it may hold several words.
# shellcheck disable=SC2086
{
  $COMPOSE exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$db_file.tmp"
  [ -s "$db_file.tmp" ] || { echo "empty dump" >&2; exit 1; }
  $COMPOSE exec -T db pg_restore --list < "$db_file.tmp" > /dev/null

  $COMPOSE exec -T web tar czf - -C /app/media . > "$media_file.tmp"
  gzip -t "$media_file.tmp"
  mv "$db_file.tmp" "$db_file"   # both files verified: only now they get their final names
  mv "$media_file.tmp" "$media_file"
}
echo "saved $db_file ($(wc -c < "$db_file") bytes), $media_file ($(wc -c < "$media_file") bytes)"

find "$BACKUP_DIR" -maxdepth 1 \( -name 'dastras-db-*.dump' -o -name 'dastras-media-*.tar.gz' \) -mtime "+$KEEP" -delete

if [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
  uploads=("$db_file" "$media_file")
  if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
    command -v age > /dev/null || { echo "BACKUP_AGE_RECIPIENT is set, but age is not installed: nothing uploaded" >&2; exit 1; }
    age -r "$BACKUP_AGE_RECIPIENT" -o "$db_file.age" "$db_file"
    age -r "$BACKUP_AGE_RECIPIENT" -o "$media_file.age" "$media_file"
    uploads=("$db_file.age" "$media_file.age")
  elif ! rclone listremotes --long 2>/dev/null | awk -v r="${BACKUP_RCLONE_REMOTE%%:*}:" '$1 == r && $2 == "crypt" { f = 1 } END { exit !f }'; then
    echo "WARNING: off-site backups are NOT encrypted: set BACKUP_AGE_RECIPIENT or use an rclone crypt remote (docs/deploy.md)" >&2
  fi
  for f in "${uploads[@]}"; do rclone copy "$f" "$BACKUP_RCLONE_REMOTE"; done
  rclone delete "$BACKUP_RCLONE_REMOTE" --min-age "${KEEP}d" --include 'dastras-db-*.dump' --include 'dastras-media-*.tar.gz' \
    --include 'dastras-db-*.dump.age' --include 'dastras-media-*.tar.gz.age'
  echo "uploaded to $BACKUP_RCLONE_REMOTE"
else
  if [ "${BACKUP_ALLOW_LOCAL_ONLY:-}" != 1 ]; then
    [ -z "${BACKUP_PING_URL:-}" ] || notify "${BACKUP_PING_URL%/}/fail" -X POST --data "backup on $(hostname) is local only: BACKUP_RCLONE_REMOTE is not set"
    exit "$RC_LOCAL_ONLY"
  fi
  echo "WARNING: BACKUP_RCLONE_REMOTE is not set, backups are local only (lost with the server)" >&2
fi

[ -z "${BACKUP_PING_URL:-}" ] || notify "$BACKUP_PING_URL"
