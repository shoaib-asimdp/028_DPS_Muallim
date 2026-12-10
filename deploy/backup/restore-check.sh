#!/usr/bin/env bash
# Prove a backup can be restored (MU-062). Run on a machine that holds the PRIVATE key
# (never the server). The dump is decrypted, restored into a throwaway PostgreSQL
# container, checked, and the container is removed. Nothing touches the live database.
#
#   deploy/backup/restore-check.sh muallim-20261210T031500Z.dump.gpg
set -Eeuo pipefail
umask 077

backup="${1:?usage: restore-check.sh BACKUP.dump.gpg}"
image="${POSTGRES_IMAGE:-postgres:16-alpine}"
work="$(mktemp -d)"
container="muallim-restore-check-$$"
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

echo "decrypting $backup"
gpg --batch --quiet --decrypt --output "$work/muallim.dump" "$backup"

echo "starting a throwaway database"
password="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
docker run -d --name "$container" -e POSTGRES_USER=restore -e POSTGRES_PASSWORD="$password" \
  -e POSTGRES_DB=restored "$image" >/dev/null
for _ in $(seq 1 60); do
  docker exec "$container" pg_isready -U restore -d restored >/dev/null 2>&1 && break
  sleep 1
done
sleep 2  # the entrypoint restarts the server once after initialising

echo "restoring"
docker exec -i "$container" pg_restore -U restore -d restored --no-owner --exit-on-error \
  < "$work/muallim.dump"

echo "checking"
docker exec "$container" psql -U restore -d restored -v ON_ERROR_STOP=1 -At -F ': ' -c "
  SELECT 'migration', version_num FROM alembic_version
  UNION ALL SELECT 'users', count(*)::text FROM users
  UNION ALL SELECT 'muallim accounts', count(*)::text FROM users WHERE role = 'muallim'
  UNION ALL SELECT 'students', count(*)::text FROM students
  UNION ALL SELECT 'lessons', count(*)::text FROM progress_entries
  UNION ALL SELECT 'attendance', count(*)::text FROM attendance_records
  UNION ALL SELECT 'homework', count(*)::text FROM homework
  UNION ALL SELECT 'surahs', count(*)::text FROM quran_surahs;"
muallims="$(docker exec "$container" psql -U restore -d restored -At -c \
  "SELECT count(*) FROM users WHERE role = 'muallim'")"
surahs="$(docker exec "$container" psql -U restore -d restored -At -c "SELECT count(*) FROM quran_surahs")"
if [[ "$muallims" != "1" || "$surahs" != "114" ]]; then
  echo "RESTORE CHECK FAILED: expected 1 Muallim and 114 surahs" >&2
  exit 1
fi
echo "restore check passed"
