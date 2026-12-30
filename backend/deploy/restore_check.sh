#!/usr/bin/env bash
# Restores a dump from backup.sh into a throwaway database and checks tables, migrations and orders. Exit 0 = the backup is usable.
# Usage: deploy/restore_check.sh backups/dastras-db-YYYYMMDD-HHMM.dump
# An encrypted .dump.age also needs BACKUP_AGE_IDENTITY=<private key file> (not on the production server).
set -euo pipefail

dump=${1:?usage: restore_check.sh <dump file>}
[ -s "$dump" ] || { echo "no such dump: $dump" >&2; exit 1; }
source_name=$dump
plain=""
if [[ $dump == *.age ]]; then
  : "${BACKUP_AGE_IDENTITY:?set BACKUP_AGE_IDENTITY to the age private key file}"
  plain=$(mktemp)   # mktemp files are owner only
  trap 'rm -f "$plain"' EXIT
  age -d -i "$BACKUP_AGE_IDENTITY" "$dump" > "$plain"
  dump=$plain
fi
cd "${BACKEND_DIR:-$(dirname "$0")/..}"
COMPOSE=${COMPOSE:-docker compose}
DB_USER=${BACKUP_DB_USER:-dastras}
DB_NAME=${BACKUP_DB_NAME:-dastras}
tmp_db="restore_check_$$"

# $COMPOSE is intentionally unquoted: it may hold several words.
# shellcheck disable=SC2086
{
  cleanup() { $COMPOSE exec -T db psql -U "$DB_USER" -d postgres -qc "DROP DATABASE IF EXISTS $tmp_db" > /dev/null 2>&1 || true; rm -f "$plain"; }
  trap cleanup EXIT
  $COMPOSE exec -T db psql -U "$DB_USER" -d postgres -qc "CREATE DATABASE $tmp_db"
  $COMPOSE exec -T db pg_restore -U "$DB_USER" -d "$tmp_db" --no-owner --exit-on-error < "$dump"
  q() { $COMPOSE exec -T db psql -U "$DB_USER" -d "$1" -Atc "$2" | tr -d ''; }
  for t in accounts_user orders_order catalog_restaurant delivery_walletentry django_migrations; do
    [ "$(q "$tmp_db" "SELECT to_regclass('public.$t') IS NOT NULL")" = t ] || { echo "table $t is missing from the dump" >&2; exit 1; }
  done
  users=$(q "$tmp_db" "SELECT count(*) FROM accounts_user")
  orders=$(q "$tmp_db" "SELECT count(*) FROM orders_order")
  shops=$(q "$tmp_db" "SELECT count(*) FROM catalog_restaurant")
  wallet=$(q "$tmp_db" "SELECT count(*) FROM delivery_walletentry")
  echo "restored: $users users, $orders orders, $shops restaurants, $wallet wallet entries"
  [ "$users" -gt 0 ] || { echo "restored database has no users" >&2; exit 1; }

  mig=$(q "$tmp_db" "SELECT count(*) FROM django_migrations")
  live=$(q "$DB_NAME" "SELECT count(*) FROM django_migrations")
  echo "migrations: $mig in the dump, $live in the live database"
  [ "$mig" -gt 0 ] || { echo "dump has no applied migrations" >&2; exit 1; }
  [ "$mig" -le "$live" ] || { echo "dump has more migrations than the live database: made by newer code" >&2; exit 1; }
  [ "$mig" -eq "$live" ] || echo "warning: dump is older than the live schema; run migrate after restoring" >&2

  if [ "$orders" -gt 0 ]; then
    echo "latest order: $(q "$tmp_db" "SELECT to_char(max(created_at), 'YYYY-MM-DD HH24:MI') || ' (' || (now()::date - max(created_at)::date) || ' days ago)' FROM orders_order")"
  else
    echo "warning: no orders in the dump (fine for a new server)" >&2
  fi
}
echo "restore check OK: $source_name"
