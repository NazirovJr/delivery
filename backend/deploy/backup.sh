#!/bin/sh
# Nightly database backup. Keeps the last 14 days in ./backups.
# Install with: crontab -e  ->  30 3 * * * cd /srv/delivery/backend && ./deploy/backup.sh
set -eu
mkdir -p backups
file="backups/dastras-$(date +%Y%m%d-%H%M).sql.gz"
docker compose exec -T db pg_dump -U dastras -d dastras | gzip > "$file"
find backups -name 'dastras-*.sql.gz' -mtime +14 -delete
echo "saved $file"
