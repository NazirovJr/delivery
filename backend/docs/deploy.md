# Putting Dastras on a server

One Linux server runs everything: the API and websockets, the background
worker, PostgreSQL with PostGIS, Redis and Caddy (which gets the HTTPS
certificate by itself). This setup is tested by `tools/smoke_test.py` in CI.

## What you need

- A server with Ubuntu 24.04, 2 CPU, 4 GB RAM, 40 GB disk. It can be in
  Tajikistan or abroad; it needs a public IP and ports 80 and 443 open.
- A domain for the API, for example `api.dastras.tj`, with an **A record**
  pointing to the server's IP.

## 1. Install Docker (once)

```bash
curl -fsSL https://get.docker.com | sh
```

## 2. Get the code and settings

```bash
git clone https://github.com/NazirovJr/delivery.git /srv/delivery
cd /srv/delivery/backend
cp .env.example .env
nano .env
```

In `.env` change at least:

| Setting | Value |
|---|---|
| `DJANGO_SECRET_KEY`, `JWT_SECRET` | two different long random strings (`openssl rand -hex 32`) |
| `POSTGRES_PASSWORD` | a long random string |
| `API_DOMAIN`, `DJANGO_ALLOWED_HOSTS` | `api.dastras.tj` |
| `DJANGO_CSRF_TRUSTED_ORIGINS`, `PUBLIC_BASE_URL` | `https://api.dastras.tj` |
| `SMS_BACKEND` | `console` while testing; `osonsms` or `failover` once the SMS account works |
| `PUSH_BACKEND` | `expo` once the apps are built in our Expo account |
| `OTP_TEST_NUMBERS` | a number with a fixed code for testing and app-store review, e.g. `+992900000099:482915` |

## 3. Start

```bash
docker compose up -d --build --wait
docker compose exec web python manage.py createsuperuser
```

Open `https://api.dastras.tj/admin/` and sign in.

Do not publish port 8000 to the internet: `FORWARDED_ALLOW_IPS=*` in `docker-compose.yml` is safe only because
Caddy is the sole way in; otherwise anyone could fake their address in `X-Forwarded-For` and dodge the sign-in and SMS limits.

## 4. Set up the business in the admin

1. **Settings → Configuration:** currency, delivery fee (flat or per km),
   courier share, commission, support phone.
2. **Zones:** draw Panjakent's delivery area on the map.
3. **Restaurants:** add each merchant, its location, hours, menu, and a staff
   user (role "store") for the store app.
4. **Riders:** add each courier with a username and password and their zone.
5. **Legal pages:** the terms and privacy texts are drafts. Have them checked,
   then edit them here. The apps open them at `/terms` and `/privacy`.

## 5. Check it works

From any computer with Python and this repository:

```bash
cd backend
pip install httpx websockets graphql-core
python tools/smoke_test.py https://api.dastras.tj --phone +992900000099 --code 482915 \
  --store-user <store staff user> --store-password <password> \
  --rider-user <courier user> --rider-password <password>
```

It places a real cash order at the first open merchant near the town centre,
accepts it, delivers it and checks that the customer saw every step live.
Cancel or ignore that order afterwards in the admin. (On a test server,
`docker compose exec web python manage.py seed_demo` creates a demo merchant
and the default demo users.)

## Every day

- **Logs:** `docker compose logs -f web worker`
- **Backups:** nightly via cron, copied off the server (see "Backups" below).
- **Update to a new version:**
  ```bash
  git pull
  docker compose up -d --build --wait
  ```
  Database changes are applied automatically when the web container starts.

## Backups

`deploy/backup.sh` saves the database (`dastras-<time>.sql.gz`) and the
`media` volume with menu photos (`dastras-media-<time>.tar.gz`) into
`backups/`, deletes local copies older than `BACKUP_KEEP_DAYS`, and, if
`BACKUP_RCLONE_REMOTE` is set, uploads both files with rclone. A failed
upload gives a non-zero exit code and no healthcheck ping.

**rclone is installed on the host** (`apt install rclone`) rather than run as
a container: one VPS, one binary, and `rclone config` stores the credentials
in the root user's home, not in the repo.

```bash
apt install -y rclone
rclone config            # new remote, e.g. "b2" (Backblaze B2, Cloudflare R2, any S3, or SFTP for a Hetzner Storage Box)
rclone lsd b2:           # check it works
```

Settings (in `.env` or in the cron environment):

| Setting | Meaning |
|---|---|
| `BACKUP_RCLONE_REMOTE` | where to upload, e.g. `b2:dastras-backups/prod`; empty = local copies only |
| `BACKUP_KEEP_DAYS` | local retention, default `14` |
| `BACKUP_REMOTE_KEEP_DAYS` | remote retention, default `30`, `0` keeps everything |
| `BACKUP_DIR` | local folder, default `backups` |
| `HEALTHCHECK_URL` | optional healthchecks.io-style URL, pinged after a successful run; the service alerts you if the ping does not arrive |

Cron (`crontab -e` as the user that runs docker), every night at 03:30:

```
30 3 * * * cd /srv/delivery/backend && ./deploy/backup.sh >> backups/backup.log 2>&1
```

## Restore a backup

`deploy/restore.sh` erases the current database and media of the stack in
this folder and loads the backup. It asks you to type `restore` first.

```bash
./deploy/restore.sh backups/dastras-20260101-033000.sql.gz backups/dastras-media-20260101-033000.tar.gz
# or straight from the remote:
./deploy/restore.sh b2:dastras-backups/prod/dastras-20260101-033000.sql.gz b2:dastras-backups/prod/dastras-media-20260101-033000.tar.gz
```

The media file is optional (database only). The script stops web and worker,
recreates the database, loads the dump, restores media and starts the stack.

### Monthly test restore

A backup you never restored is not a backup. Once a month, on **staging**
(never on production):

1. `rclone ls b2:dastras-backups/prod | tail` and pick the newest pair.
2. On the staging server: `cd /srv/delivery/backend && ./deploy/restore.sh <db> <media>`
   (needs the same rclone remote configured there, read-only access is enough).
3. Check that the data is there: `docker compose exec web python manage.py shell -c "from apps.orders.models import Order; print(Order.objects.count(), Order.objects.first().created_at)"`
   (the latest order should be from the day of the backup), open
   `https://staging-api.<domain>/admin/` and look at a restaurant with a photo.
4. Note the date and result somewhere your team sees.

## Staging

Staging is a second copy of the same stack on a **separate small VPS**
(1 CPU, 2 GB is enough). It cannot share the production server: Caddy there
already owns ports 80 and 443.

1. Create a server, point `staging-api.<domain>` (A record) to it, install
   Docker and clone the repo as in steps 1-2 above.
2. `cp .env.staging.example .env`, then fill in the two random secrets and
   `POSTGRES_PASSWORD` and replace `<domain>`. Use values different from
   production. The file sets `SMS_BACKEND=console`, `PUSH_BACKEND=console` and
   `OTP_TEST_NUMBERS`: no real SMS or push is ever sent; codes appear in
   `docker compose logs web`.
3. `docker compose up -d --build --wait`, then
   `docker compose exec web python manage.py seed_demo` for sample data (or
   restore a production backup, see above; it contains real customer phones,
   so keep staging access limited).
4. Apps: the `staging` profile already exists in `apps/*/eas.json`
   (APK, `staging` update channel). It does not set the API address, so pass it
   at build time: `EXPO_PUBLIC_API_URL=https://staging-api.<domain> eas build --profile staging --platform android`
   (or set it for the `staging` environment in EAS).
