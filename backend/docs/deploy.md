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
| `CORS_ALLOWED_ORIGINS` | only if a web build of an app is used: its origin(s), comma separated |
| `SECURE_HSTS_SECONDS`, `SECURE_SSL_REDIRECT` | `31536000` and `1` once HTTPS works (HSTS is off by default) |

Production refuses to start without strong, different `DJANGO_SECRET_KEY` and `JWT_SECRET`, with fixed OTP codes
(`OTP_TEST_NUMBERS`) or with Celery running inline (no `REDIS_URL`). Do not keep fixed OTP numbers in production:
anyone who knows the number and code can sign in as that user. App-store reviewers get a real account on a
real phone number, or a separate staging server with `DASTRAS_DEMO=1`. `seed_demo` also needs `DASTRAS_DEMO=1`.

## 3. Start

```bash
docker compose up -d --build --wait
docker compose exec web python manage.py createsuperuser
```

Open `https://api.dastras.tj/admin/` and sign in.

Do not publish port 8000 to the internet. The app trusts `X-Forwarded-For` only from the Caddy container
(`FORWARDED_ALLOW_IPS`, fixed at `172.29.77.10` on the compose network), so the sign-in and SMS limits see the real
client address and a faked header from anywhere else is ignored. Requests are also capped per address:
600 per minute on `/graphql` and 10 per 5 minutes on the admin sign-in form.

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
- **Backups:** `deploy/backup.sh` dumps the database (`pg_dump -Fc`, checked with
  `pg_restore --list`) and archives the media volume into `backups/`, keeps
  `BACKUP_KEEP_DAYS` (14) days, and fails loudly: on any error nothing is left
  under a final name and `BACKUP_ALERT_URL` gets a POST. Cron:
  ```
  30 3 * * * /srv/delivery/backend/deploy/backup.sh >> /var/log/dastras-backup.log 2>&1
  ```
  Settings (environment of the cron job, all optional):
  - `BACKUP_RCLONE_REMOTE` - off-site copy, e.g. `s3:bucket/dastras`. Without it the
    script warns that backups are local only. Set it up once with `rclone config`
    (any provider; <https://rclone.org/docs/>) and test with `rclone lsd <remote>:`.
    The same retention is applied on the remote.
  - `BACKUP_ALERT_URL` - POSTed on failure; `BACKUP_PING_URL` - requested on success
    (healthchecks.io: ping URL, and ping URL + `/fail`; it also alarms when the ping stops).
  - `BACKUP_DIR`, `BACKUP_KEEP_DAYS`, `COMPOSE` (compose command, default `docker compose`).
- **Monthly:** `deploy/restore_check.sh backups/dastras-db-<latest>.dump` restores the dump
  into a throwaway database, counts users and orders, and drops it. Non-zero exit = the
  backup is not usable.
- **Update to a new version:** first take a backup and run `restore_check.sh` on it
  before applying migrations (some migrations delete or cancel rows and cannot be undone).
  ```bash
  deploy/backup.sh && deploy/restore_check.sh "$(ls -t backups/dastras-db-*.dump | head -1)"
  git pull
  docker compose up -d --build --wait
  ```
  Database changes are applied automatically when the web container starts.
  The first update that brings the fixed compose network (`172.29.77.0/24`) needs the containers recreated
  once: `docker compose down && docker compose up -d --build --wait` (data volumes are kept).

## Restore a backup

Stop the app, restore, start again (the dump is a custom-format archive, not SQL):

```bash
docker compose stop web worker
docker compose exec -T db psql -U dastras -d postgres -c "DROP DATABASE dastras" -c "CREATE DATABASE dastras"
docker compose exec -T db pg_restore -U dastras -d dastras --no-owner --exit-on-error < backups/dastras-db-YYYYMMDD-HHMM.dump
# media (uploaded photos and documents)
docker compose run --rm --no-deps -T web sh -c 'cd /app/media && tar xzf -' < backups/dastras-media-YYYYMMDD-HHMM.tar.gz
docker compose up -d --wait
```

Pull a file back from off-site first with `rclone copy <remote>/dastras-db-....dump backups/`.
