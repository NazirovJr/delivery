#!/usr/bin/env bash
# Restores a dump from backup.sh into a throwaway database and checks it. Exit 0 = the backup is usable.
# Usage: deploy/restore_check.sh backups/dastras-db-YYYYMMDD-HHMM.dump
set -euo pipefail

dump=${1:?usage: restore_check.sh <dump file>}
[ -s "$dump" ] || { echo "no such dump: $dump" >&2; exit 1; }
cd "${BACKEND_DIR:-$(dirname "$0")/..}"
COMPOSE=${COMPOSE:-docker compose}
DB_USER=${BACKUP_DB_USER:-dastras}
tmp_db="restore_check_$$"

# $COMPOSE is intentionally unquoted: it may hold several words.
# shellcheck disable=SC2086
{
  cleanup() { $COMPOSE exec -T db psql -U "$DB_USER" -d postgres -qc "DROP DATABASE IF EXISTS $tmp_db" > /dev/null 2>&1 || true; }
  trap cleanup EXIT
  $COMPOSE exec -T db psql -U "$DB_USER" -d postgres -qc "CREATE DATABASE $tmp_db"
  $COMPOSE exec -T db pg_restore -U "$DB_USER" -d "$tmp_db" --no-owner --exit-on-error < "$dump"
  users=$($COMPOSE exec -T db psql -U "$DB_USER" -d "$tmp_db" -Atc "SELECT count(*) FROM accounts_user" | tr -d '\r')
  orders=$($COMPOSE exec -T db psql -U "$DB_USER" -d "$tmp_db" -Atc "SELECT count(*) FROM orders_order" | tr -d '\r')
  echo "restored: $users users, $orders orders"
  [ "$users" -gt 0 ] || { echo "restored database has no users" >&2; exit 1; }
}
echo "restore check OK: $dump"
