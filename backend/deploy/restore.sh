#!/usr/bin/env bash
# Restore the database and media from backup files. DESTROYS current data.
#   ./deploy/restore.sh dastras-YYYYMMDD-HHMMSS.sql.gz [dastras-media-YYYYMMDD-HHMMSS.tar.gz]
# Files can be local paths or rclone paths (e.g. b2:bucket/prod/dastras-...sql.gz).
# Set RESTORE_YES=1 to skip the confirmation (non-interactive use).
# Run from backend/ on the server being restored (use staging for test restores).
set -euo pipefail
cd "$(dirname "$0")/.."

[ $# -ge 1 ] && [ $# -le 2 ] || { echo "usage: $0 <db.sql.gz> [media.tar.gz]" >&2; exit 2; }
db_src="$1"
media_src="${2:-}"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# A local path is used as is; "remote:path" is downloaded with rclone.
fetch() {
  if [ -f "$1" ]; then echo "$1"; return; fi
  case "$1" in
    *:*)
      command -v rclone >/dev/null || { echo "[restore] ERROR: rclone is needed for $1" >&2; exit 1; }
      rclone copyto "$1" "$tmp/$(basename "$1")" >&2
      echo "$tmp/$(basename "$1")" ;;
    *) echo "[restore] ERROR: file not found: $1" >&2; exit 1 ;;
  esac
}
db_file="$(fetch "$db_src")"
gzip -t "$db_file"
media_file=""
if [ -n "$media_src" ]; then media_file="$(fetch "$media_src")"; gzip -t "$media_file"; fi

echo "This will ERASE the current database${media_file:+ and media} of the stack in $(pwd)"
echo "and replace it with: $db_src${media_src:+ and $media_src}"
if [ "${RESTORE_YES:-}" != "1" ]; then
  read -r -p "Type 'restore' to continue: " answer
  [ "$answer" = "restore" ] || { echo "[restore] cancelled"; exit 1; }
fi

echo "[restore] stopping web and worker"
docker compose stop web worker
docker compose up -d --wait db

echo "[restore] recreating database"
docker compose exec -T db psql -U dastras -d postgres -v ON_ERROR_STOP=1 \
  -c "DROP DATABASE IF EXISTS dastras WITH (FORCE)" -c "CREATE DATABASE dastras OWNER dastras"
gzip -dc "$db_file" | docker compose exec -T db psql -U dastras -d dastras -v ON_ERROR_STOP=1 -q -o /dev/null

if [ -n "$media_file" ]; then
  echo "[restore] restoring media"
  docker compose run --rm --no-deps -T --entrypoint sh web \
    -c 'find /app/media -mindepth 1 -delete && tar -xzf - -C /app/media' < "$media_file"
fi

echo "[restore] starting the stack"
docker compose up -d --wait
echo "[restore] done"
