#!/usr/bin/env bash
# Backup: database dump + media archive, local rotation, optional offsite upload.
# Run from backend/ (cron example in docs/deploy.md). Settings come from the
# environment or from BACKUP_* / HEALTHCHECK_URL lines in .env:
#   BACKUP_DIR               local folder (default: backups)
#   BACKUP_KEEP_DAYS         local retention in days (default: 14)
#   BACKUP_RCLONE_REMOTE     rclone destination, e.g. b2:dastras-backups/prod (empty = no upload)
#   BACKUP_REMOTE_KEEP_DAYS  remote retention in days (default: 30, 0 = keep forever)
#   HEALTHCHECK_URL          healthchecks.io-style URL, pinged only on full success
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env}"
if [ -f "$ENV_FILE" ]; then
  while IFS='=' read -r key value; do
    case "$key" in
      BACKUP_*|HEALTHCHECK_URL) [ -n "${!key:-}" ] || export "$key=$value" ;;
    esac
  done < "$ENV_FILE"
fi

dir="${BACKUP_DIR:-backups}"
keep="${BACKUP_KEEP_DAYS:-14}"
remote="${BACKUP_RCLONE_REMOTE:-}"
remote_keep="${BACKUP_REMOTE_KEEP_DAYS:-30}"
stamp="$(date +%Y%m%d-%H%M%S)"
db_file="$dir/dastras-$stamp.sql.gz"
media_file="$dir/dastras-media-$stamp.tar.gz"

mkdir -p "$dir"
trap 'rm -f "$db_file.part" "$media_file.part"' EXIT

echo "[backup] dumping database"
docker compose exec -T db pg_dump -U dastras -d dastras --no-owner | gzip > "$db_file.part"
[ -s "$db_file.part" ] || { echo "[backup] ERROR: empty database dump" >&2; exit 1; }
gzip -t "$db_file.part"
mv "$db_file.part" "$db_file"

echo "[backup] archiving media"
docker compose exec -T web tar -czf - -C /app/media . > "$media_file.part"
gzip -t "$media_file.part"
mv "$media_file.part" "$media_file"

echo "[backup] rotating local copies older than $keep days"
find "$dir" -maxdepth 1 -type f \( -name 'dastras-*.sql.gz' -o -name 'dastras-media-*.tar.gz' \) -mtime "+$keep" -delete

if [ -n "$remote" ]; then
  command -v rclone >/dev/null || { echo "[backup] ERROR: rclone is not installed (BACKUP_RCLONE_REMOTE is set)" >&2; exit 1; }
  echo "[backup] uploading to $remote"
  rclone copyto "$db_file" "$remote/$(basename "$db_file")"
  rclone copyto "$media_file" "$remote/$(basename "$media_file")"
  if [ "$remote_keep" != "0" ]; then
    rclone delete "$remote" --min-age "${remote_keep}d" --include 'dastras-*.sql.gz' --include 'dastras-media-*.tar.gz'
  fi
else
  echo "[backup] BACKUP_RCLONE_REMOTE is not set: copies stay on this server only"
fi

echo "[backup] done: $db_file, $media_file"
if [ -n "${HEALTHCHECK_URL:-}" ]; then
  curl -fsS -m 10 --retry 3 -o /dev/null "$HEALTHCHECK_URL" || echo "[backup] warning: healthcheck ping failed" >&2
fi
