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
| `SENTRY_DSN` | optional error monitoring: a Sentry or GlitchTip (same protocol, self-hostable) project DSN; empty = off. Passwords, SMS codes and auth headers are stripped from events |
| `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE` | `production` (or `staging`); performance sampling 0–1, default `0` |
| `SECURE_HSTS_SECONDS` | HTTPS-only lifetime for browsers, default 1 year (0 = off). Only sent on HTTPS requests |
| `CORS_ALLOWED_ORIGINS` | comma-separated browser origins allowed to call the API; empty by default (the native apps do not need CORS) |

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
- **Uptime:** point any uptime service at `https://api.dastras.tj/health` (alert on non-200).
- **Backups:** add `deploy/backup.sh` to cron (see the file). Copy the
  `backups/` folder off the server regularly.
- **Update to a new version:**
  ```bash
  git pull
  docker compose up -d --build --wait
  ```
  Database changes are applied automatically when the web container starts.

## Restore a backup

```bash
gunzip -c backups/dastras-YYYYMMDD-HHMM.sql.gz | docker compose exec -T db psql -U dastras -d dastras
```
