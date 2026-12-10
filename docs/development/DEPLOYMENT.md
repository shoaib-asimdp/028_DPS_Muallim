# Deployment and backups

How to run Muallim's API on a server (MU-062, covering MU-046 and MU-047). The stack is `docker-compose.prod.yml`:

| Service | What it does | Reachable from |
|---|---|---|
| `caddy` | HTTPS (automatic Let's Encrypt certificate), 1 MB request limit, access log without query strings, the privacy policy page at `/privacy` | the internet, ports 80 and 443 |
| `api` | The FastAPI image (non-root, `ENV=prod`, API docs off, one process) | Caddy only |
| `migrate` | Runs `alembic upgrade head` once; the API starts only if it succeeds | — |
| `db` | PostgreSQL 16 on the `pgdata` volume | the API and `migrate` only; its network has no internet access |

Backups: `deploy/backup/backup.sh`, run nightly by a systemd timer, makes a `pg_dump`, encrypts it to the owner's **public** GPG key and copies it off the server with rclone.

## 1. What you need

- A small Linux server (1 vCPU, 1–2 GB RAM, 20 GB disk is plenty), Ubuntu 24.04 LTS or Debian 12, with SSH access.
- A domain or subdomain for the API, e.g. `api.example.org`.
- Off-server storage for backups that rclone supports: an S3-compatible bucket (Backblaze B2, Cloudflare R2, Wasabi), or an SFTP server. Use a bucket or folder only for these backups, with credentials that can only reach it.
- On your own computer: GPG, to make the backup key and to read backups.

## 2. Prepare the server (once)

As root, or with `sudo`:

```bash
apt update && apt upgrade -y
apt install -y git ufw unattended-upgrades
# Docker Engine and the compose plugin: https://docs.docker.com/engine/install/

# A deploy user that runs the stack and the backups (not root).
adduser --disabled-password --gecos "" muallim
usermod -aG docker muallim
mkdir -p /opt/muallim /var/backups/muallim
chown muallim:muallim /opt/muallim /var/backups/muallim
chmod 700 /var/backups/muallim

# Firewall: SSH, HTTP and HTTPS only.
ufw default deny incoming
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw enable
```

- Sign in with SSH keys only: set `PasswordAuthentication no` and `PermitRootLogin no` in `/etc/ssh/sshd_config`, then `systemctl restart ssh`.
- Docker's published ports bypass `ufw`. That is why only Caddy publishes ports; the database and the API publish none.
- `unattended-upgrades` installs security updates automatically.

**DNS:** add an `A` record (and an `AAAA` record if the server has IPv6) for the API name pointing at the server. Caddy can only get the certificate once the name resolves to the server.

## 3. First start

As the `muallim` user:

```bash
cd /opt/muallim
git clone https://github.com/shoaib-asimdp/028_DPS_Muallim.git .
git checkout main

(umask 077; cp deploy/env.prod.example deploy/.env.prod)
nano deploy/.env.prod   # DOMAIN, OPERATOR_NAME, PRIVACY_CONTACT, POSTGRES_PASSWORD, JWT_SECRET
alias dc='docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod'
dc up -d --build
dc ps -a                # migrate "Exited (0)"; db and api "healthy"; caddy "Up"
```

The stack refuses to start while a required value is missing. Put the alias in `~/.bashrc` so the commands below work.

Create the Muallim account (it asks for a name, a login ID and the password):

```bash
dc exec api python -m app.cli create-muallim
```

**Check from your own computer:**

```bash
curl -sS https://api.example.org/api/v1/health                        # {"status":"ok", ...}
curl -sSI https://api.example.org/api/v1/health | grep -i strict-transport
curl -s -o /dev/null -w '%{http_code}\n' https://api.example.org/api/v1/docs   # 404
nc -zv -w 3 api.example.org 5432                                     # must fail
curl -sS https://api.example.org/privacy | grep -A1 'Who is responsible'  # your name and contact
```

The privacy policy (`deploy/site/privacy.html`) is a draft: read it before launch. `docs/product/STORE-PRIVACY.md` has the store answers that go with it.

Then sign in from the app. The mobile build points at `https://api.example.org/api/v1` through `EXPO_PUBLIC_API_URL` (MU-048).

### 3.1 Push notifications (optional, MU-065)

Phone notifications are off until you turn them on. Do this only once the app builds are linked to an Expo project and have push credentials (`MOBILE-BUILDS.md` §4.1). Set `PUSH_ENABLED=true` in `.env.prod`, and `EXPO_PUSH_ACCESS_TOKEN` if *Enhanced push security* is on in the Expo account. Then run `docker compose -f docker-compose.prod.yml up -d api`. Each push sends a short title (for example "Homework for Aisha Khan") through Expo and Apple or Google; the privacy policy says so.

## 4. Updates

```bash
cd /opt/muallim
git pull
dc up -d --build        # builds, runs migrations, then replaces the API
dc ps -a; dc logs --tail 50 api
```

- If a migration fails, `migrate` exits non-zero and the old API keeps running. Read `dc logs migrate`, then fix and run `dc up -d` again.
- Take a backup first for anything with a database change: `deploy/backup/backup.sh`.

**Logs:** `dc logs -f caddy api`. The logs hold no tokens, no passwords and no query strings. They do hold client IP addresses, so each container's log rotates at 10 MB, keeping 5 files at most; the privacy policy says logs are overwritten.

**Secrets:**
- Changing `JWT_SECRET` (then `dc up -d`) signs everyone out; they sign in again with their passwords.
- Changing `POSTGRES_PASSWORD` in the file does not change the database's password. Change it inside PostgreSQL first: `dc exec db psql -U muallim -c "\password muallim"`.

## 5. Backups

### 5.1 The backup key (once, on your own computer)

```bash
gpg --quick-gen-key "Muallim backups" default default never   # choose a strong passphrase
gpg --export --armor "Muallim backups" > muallim-backup.pub.asc
gpg --export-secret-keys --armor "Muallim backups" > muallim-backup.private.asc
```

- Keep the **private** key and its passphrase in two safe places, e.g. a password manager and an encrypted USB stick. Without it no backup can be read.
- Never copy the private key to the server.
- Copy only `muallim-backup.pub.asc` to `/opt/muallim/deploy/backup/` on the server.

### 5.2 Off-server storage (once, on the server)

```bash
cd /opt/muallim/deploy/backup
mkdir -p rclone && chmod 700 rclone
docker run --rm -it --user "$(id -u):$(id -g)" -v "$PWD/rclone:/config/rclone" rclone/rclone:1.71 config
#   create a remote called "offsite" for the bucket or SFTP server
(umask 077; cp env.backup.example .env.backup)
nano .env.backup        # RCLONE_REMOTE, e.g. offsite:my-bucket/muallim
./backup.sh             # first backup by hand; it must end with "done"
```

- If the storage supports it, turn on object lock or versioning, so that someone who breaks into the server cannot delete the backups.
- `.env.backup`, `rclone/` and the key file are git-ignored or untracked; never commit them.

### 5.3 Every night

```bash
sudo cp /opt/muallim/deploy/backup/muallim-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now muallim-backup.timer
systemctl list-timers muallim-backup.timer    # next run around 02:30
journalctl -u muallim-backup -n 30            # the last run's output
```

- Each run keeps 7 days on the server and 30 days off-site.
- A failed run marks the service as failed (`systemctl --failed`) and logs where it stopped.
- Check the journal weekly, or add monitoring.

### 5.4 Prove a backup can be restored (once per phase, and after any change to backups)

On your own computer, with the private key:

```bash
rclone copy offsite:my-bucket/muallim/muallim-20261210T023000Z.dump.gpg .
deploy/backup/restore-check.sh muallim-20261210T023000Z.dump.gpg
```

The script decrypts the backup and restores it into a throwaway PostgreSQL container. It then prints the migration version and row counts, and checks that there is one Muallim account and all 114 surahs. The live database is not touched.

### 5.5 Restore for real (data loss on the server)

1. On your own computer, decrypt the chosen backup: `(umask 077; gpg -o muallim.dump -d muallim-….dump.gpg)`.
2. Copy it to the server: `scp muallim.dump muallim@server:/var/backups/muallim/`.
3. On the server:

   ```bash
   dc stop caddy api
   dc exec -T db sh -c 'dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
   dc exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error' \
     < /var/backups/muallim/muallim.dump
   shred -u /var/backups/muallim/muallim.dump
   dc up -d
   ```

4. Delete the decrypted copy on your own computer.
5. Sign in from the app and check recent records. Anything written after the backup was taken is lost.
6. Repeat any privacy deletions made since that backup (§6): a restore brings deleted children back.

## 6. Privacy requests

The commands are described in `backend/README.md` (*Privacy requests*). On the server:

```bash
# Find the student
dc exec db psql -U muallim -d muallim -c "SELECT id, full_name, status FROM students WHERE full_name ILIKE '%name%'"
# Export
(umask 077; dc exec -T api python -m app.cli export-student <STUDENT_ID> --out - > student.json)
# Delete (asks for the full name)
dc exec api python -m app.cli delete-student <STUDENT_ID>
```

- Keep a list of deletions, with no names: just the date and the student ID. A restore from an older backup brings deleted children back, so §5.5 needs this list.
- Deleted data stays in the backups for up to 30 days.

## 7. Security notes

- **Sign-in attempt limit:**
  - The API allows `LOGIN_ATTEMPTS_PER_ADDRESS` attempts (default 20) per client address per 15 minutes. After that it answers 429 with `Retry-After`.
  - It also keeps the per-account lockout (5 wrong passwords → 15 minutes).
  - The client address comes from Caddy's `X-Forwarded-For`, which Caddy sets itself. A client cannot fake it, and only Caddy can reach the API.
  - The limit is in memory, so it resets when the API restarts.
- **Request size:** Caddy refuses request bodies over 1 MB with 413.
- **Headers:** HSTS, `nosniff`, `X-Frame-Options: DENY`, `no-referrer`, `no-store` and a restrictive CSP. No `Server` header.
- **Database:** no published port, and an internal Docker network with no internet access.
- **Backups:**
  - They are encrypted before they leave the database container's pipe; the server holds only the public key.
  - The rclone credentials can reach only the backup bucket or folder.
- **Not covered here:** intrusion detection and uptime monitoring. Add an external uptime check on `/api/v1/health` if you want alerts.

## 8. Verification record

- **2026-12-10, on a development machine.** The stack ran under a separate project name, with `DOMAIN=localhost` (Caddy's local certificate) on ports 18080/18443.
  - A missing secret was refused; `migrate` ran before the API started.
  - Health 200 over HTTPS, and HTTP redirected to HTTPS. The security headers and HSTS were present, with no `Server` header. Docs and the OpenAPI file gave 404.
  - `create-muallim` worked and sign-in worked. The 6th attempt from one address got 429, even with a faked `X-Forwarded-For`. A 2 MB body got 413.
  - The database and the API published no ports, and the database had no internet access. Neither Caddy's log nor the API's log held the searched name or the token.
  - A backup with a throwaway key worked:
    - the file was owner-only (600), with no readable dump content;
    - it could not be decrypted without the private key;
    - it was copied to a local stand-in for the off-site storage;
    - old copies were pruned: 10 days old locally, 40 days old off-site; newer ones were kept.
  - `restore-check.sh` restored it: migration 0011, 1 Muallim, 114 surahs.
  - The §5.5 restore on a live server has not been run yet.
- **2026-12-10, privacy page (MU-063), same local set-up:**
  - The stack refused to start without `PRIVACY_CONTACT`.
  - `/privacy` returned 200 `text/html`, with the operator name and contact filled in and HTML in them escaped. It had a strict CSP (no scripts), HSTS, `nosniff` and `no-referrer`, and no `Server` header.
  - `/privacy.html` itself isn't served, and API routes still reach the API.
  - Every container uses `json-file` logs with `max-size 10m`, `max-file 5`.
- **On the real server:** to be recorded after the first deployment.
