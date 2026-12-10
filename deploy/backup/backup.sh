#!/usr/bin/env bash
# Nightly encrypted backup of the Muallim database (MU-062).
#
# 1. pg_dump (custom format) from the running `db` container;
# 2. encrypted with GPG to the owner's PUBLIC key: this server cannot decrypt its backups;
# 3. copied off the server with rclone (official Docker image);
# 4. old copies removed: KEEP_LOCAL_DAYS here, KEEP_REMOTE_DAYS at the destination.
#
# Settings come from deploy/backup/.env.backup (see env.backup.example). Exits non-zero on
# any failure, so the systemd unit is marked failed and the journal shows why.
set -Eeuo pipefail
umask 077

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
CONFIG="${BACKUP_CONFIG:-$HERE/.env.backup}"
# shellcheck source=/dev/null
source "$CONFIG"

: "${BACKUP_DIR:?set BACKUP_DIR}"
: "${GPG_PUBLIC_KEY:?set GPG_PUBLIC_KEY (path to the exported public key of the owner)}"
: "${RCLONE_REMOTE:?set RCLONE_REMOTE (e.g. offsite:muallim-backups)}"
: "${RCLONE_CONFIG_DIR:?set RCLONE_CONFIG_DIR (directory holding rclone.conf)}"
KEEP_LOCAL_DAYS="${KEEP_LOCAL_DAYS:-7}"
KEEP_REMOTE_DAYS="${KEEP_REMOTE_DAYS:-30}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-$ROOT/deploy/.env.prod}"
COMPOSE_PROJECT="${COMPOSE_PROJECT:-muallim-prod}"
RCLONE_IMAGE="${RCLONE_IMAGE:-rclone/rclone:1.71}"
# Extra `docker run` arguments for rclone, e.g. a volume for a local test destination.
read -r -a RCLONE_DOCKER_ARGS <<< "${RCLONE_DOCKER_ARGS:-}"

log() { printf '%s backup: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
trap 'log "FAILED at line $LINENO"; rm -f "${partial:-}"' ERR

mkdir -p "$BACKUP_DIR"
name="muallim-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
final="$BACKUP_DIR/$name"
partial="$final.partial"

log "dumping and encrypting to $final"
docker compose -p "$COMPOSE_PROJECT" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  | gpg --batch --yes --no-tty --quiet --trust-model always \
      --recipient-file "$GPG_PUBLIC_KEY" --output "$partial" --encrypt
if [[ ! -s "$partial" ]]; then
  log "FAILED: the encrypted dump is empty"
  rm -f "$partial"
  exit 1
fi
mv "$partial" "$final"
partial=""
log "created $name ($(du -h "$final" | cut -f1))"

rclone() {
  docker run --rm --user "$(id -u):$(id -g)" \
    -v "$RCLONE_CONFIG_DIR:/config/rclone" -v "$BACKUP_DIR:/backups:ro" \
    "${RCLONE_DOCKER_ARGS[@]}" "$RCLONE_IMAGE" "$@"
}
log "copying to $RCLONE_REMOTE"
rclone copy "/backups/$name" "$RCLONE_REMOTE"
rclone check --one-way --include "$name" /backups "$RCLONE_REMOTE"
log "removing off-site copies older than $KEEP_REMOTE_DAYS days"
rclone delete --min-age "${KEEP_REMOTE_DAYS}d" --include "muallim-*.dump.gpg" "$RCLONE_REMOTE"

log "removing local copies older than $KEEP_LOCAL_DAYS days"
find "$BACKUP_DIR" -maxdepth 1 -name 'muallim-*.dump.gpg' -mtime "+$KEEP_LOCAL_DAYS" -print -delete
log "done"
