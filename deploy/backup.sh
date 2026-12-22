#!/usr/bin/env bash
# Daily backup of the Mudron database on the VPS, kept for 14 days in /root/backups/mudron.
# Customers' files (GridFS printFiles.*) and upload pieces are left out: they are deleted after printing
# anyway, and a backup must not keep them. Install once, as root (see deploy/README.md → Backups):
#
#   (crontab -l 2>/dev/null; echo "30 3 * * * bash /var/www/mudron/deploy/backup.sh >> /var/log/mudron-backup.log 2>&1") | crontab -
#
# (Run through bash, not chmod +x: a changed file mode would block deploy.sh's `git pull --ff-only`.)
# Never prints passwords; the log only says which file was written and how big it is.
set -euo pipefail
umask 077

KEEP_DAYS=14
DIR=/root/backups/mudron
INFRA=/var/www/infra

mkdir -p "$DIR"
cd "$INFRA"
# shellcheck disable=SC1091
. ./.env

file="$DIR/mudron-$(date +%F-%H%M).archive.gz"
trap 'rm -f "$file.part"' EXIT
docker compose exec -T mongo mongodump -u root -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin \
  --db mudron --excludeCollection printFiles.files --excludeCollection printFiles.chunks \
  --excludeCollection uploadparts --archive --gzip --quiet > "$file.part"
mv "$file.part" "$file"

# mongodump exits 0 even for a database that doesn't exist, writing ~150 bytes; a real one is far bigger.
size=$(stat -c %s "$file")
if [ "$size" -lt 1000 ]; then
  echo "$(date -Is) FAILED: backup is only $size bytes ($file)"
  exit 1
fi
find "$DIR" -name 'mudron-*.archive.gz' -mtime +"$KEEP_DAYS" -delete
echo "$(date -Is) ok $file ($size bytes)"
