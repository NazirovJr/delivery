# Putting Dastras on a server

One Linux server runs everything: the API and websockets, the background
worker, the Celery scheduler (`beat`), PostgreSQL with PostGIS, Redis and Caddy (which gets the HTTPS
certificate by itself). This setup is tested by `tools/smoke_test.py` in CI.

## What you need

- A server with Ubuntu 24.04, 2 CPU, 4 GB RAM, 40 GB disk. It can be in
  Tajikistan or abroad; it needs a public IP and ports 80 and 443 open.
- A domain for the API, for example `api.dastras.tj`, with an **A record**
  pointing to the server's IP.

What the compose file does so this fits on that server:

- **Redis keeps its data.** It is the Celery queue (reminders, push, SMS) and websocket pub/sub, so it writes an
  append-only file (AOF, flushed every second) to the `redisdata` volume: queued tasks survive a restart. It is
  capped at 256 MB with `noeviction` (when full it refuses writes instead of dropping queue keys).
- **Logs are rotated**: every container keeps at most 5 files of 10 MB, so logs cannot fill the disk.
- **Memory limits** stop one container from taking the whole 4 GB (and the OOM killer from picking Postgres):
  `db` 1g, `web` 768m, `worker` 512m, `beat` 256m, `redis` 320m, `caddy` 128m, `migrate` 512m. On a bigger server
  raise them in `.env`, e.g. `DASTRAS_DB_MEM=2g`, `DASTRAS_WEB_MEM=1536m` (also `DASTRAS_WORKER_MEM`,
  `DASTRAS_BEAT_MEM`, `DASTRAS_REDIS_MEM`, `DASTRAS_CADDY_MEM`, `DASTRAS_MIGRATE_MEM`), then `docker compose up -d`.
  If you raise `redis`, raise `--maxmemory` in `docker-compose.yml` too.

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
| `CUSTOMER_APP_URL` | optional: store link of the customer app; the public menu page `/m/<slug>/` shows a download button when set |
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

This builds the image on the server, which is fine for the first start. For updates use the
tagged-image flow below. Database migrations run in the one-shot `migrate` service; `web` and `worker`
(and `beat`) start only after it exits with 0, so two web workers or a restart never race the migrations.
`docker compose ps -a` shows `migrate` as `Exited (0)`; if it failed, `web` does not start and
`docker compose logs migrate` says why.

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
`docker compose exec web python manage.py seed_demo` (needs `DASTRAS_DEMO=1`) creates a demo merchant
and the default demo users.)

## Logs, request ids, Sentry and health

- Logs are JSON, one object per line (`ts`, `level`, `logger`, `msg`, `request_id`, `exc`) in `web`, `worker` and
  `beat`; `LOG_FORMAT=text` gives a readable format for a terminal. Every HTTP response carries `X-Request-ID`
  (the caller's own is kept if it is 8-64 letters, digits, `.`, `_` or `-`); tasks queued during a request log the
  same id in the worker, so `docker compose logs | grep <id>` follows one request through both.
- Sentry: set `SENTRY_DSN` in `.env` (optionally `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`,
  `SENTRY_TRACES_SAMPLE_RATE`) and restart `web`, `worker` and `beat`. Empty means off. Personal data is not sent
  (`send_default_pii` is off); events carry the `request_id` tag.
- `GET /health` checks the database (`SELECT 1`) and, when `REDIS_URL` is set, Redis: `200 {"ok": true}` or
  `503 {"ok": false, "failed": ["db"|"redis"]}` (point an uptime monitor here). `GET /livez` only says the process
  answers; the container health check uses it, so a Redis outage does not mark `web` unhealthy.

## Every day

- **Logs:** `docker compose logs -f web worker beat`
- **Backups:** `deploy/backup.sh` dumps the database (`pg_dump -Fc`, checked with
  `pg_restore --list`) and archives the media volume into `backups/`, keeps
  `BACKUP_KEEP_DAYS` (14) days, and fails loudly: on any error nothing is left
  under a final name and `BACKUP_ALERT_URL` gets a POST. Cron:
  ```
  30 3 * * * /srv/delivery/backend/deploy/backup.sh >> /var/log/dastras-backup.log 2>&1
  ```
  Settings (environment of the cron job, all optional):
  - `BACKUP_RCLONE_REMOTE` - off-site copy, e.g. `s3:bucket/dastras`. Set it up once with
    `rclone config` (any provider; <https://rclone.org/docs/>) and test with `rclone lsd <remote>:`.
    The same retention is applied on the remote. **Without it the backup counts as incomplete:**
    the files stay in `backups/`, but the script exits 3, sends no success ping and calls
    `BACKUP_PING_URL/fail`, because a copy on the same server is lost with it.
  - `BACKUP_AGE_RECIPIENT` - an [age](https://age-encryption.org) public key (`age1…`). The dumps hold personal
    data: with the key set, only encrypted `*.age` files are uploaded, and the server cannot decrypt them. See
    "Encrypting the off-site copy" below. An rclone `crypt` remote also works, but its password sits on the server.
    With neither, the backup still runs and prints a warning.
  - `BACKUP_ALLOW_LOCAL_ONLY=1` - accept a local-only backup (test stand, CI): warning
    instead of the failure, success ping as usual. Do not set it in production.
  - `BACKUP_ALERT_URL` - POSTed on failure; `BACKUP_PING_URL` - requested on success
    (healthchecks.io: ping URL, and ping URL + `/fail`; it also alarms when the ping stops).
  - `BACKUP_DIR`, `BACKUP_KEEP_DAYS`, `COMPOSE` (compose command, default `docker compose`).
- **Encrypting the off-site copy:**
  1. On your own computer, not on the server: `age-keygen -o dastras-backup.key`. It prints the public key.
     Keep the file in two safe places off the server: without it the off-site backups cannot be read.
  2. On the server: `apt install age`, then give the cron job `BACKUP_AGE_RECIPIENT=age1…` (the public key).
     If the key is set and `age` is missing or the key is malformed, the run fails before anything is uploaded;
     the local files stay.
  3. To restore, see "Restore a backup". Local files in `backups/` stay unencrypted, readable by their owner only;
     files made before this need `chmod 700 backups && chmod 600 backups/*` once. Unencrypted copies already on the
     remote leave with the retention.
- **Monthly:** `deploy/restore_check.sh backups/dastras-db-<latest>.dump` restores the dump
  into a throwaway database, checks that the users, orders, restaurants, wallet entries and
  `django_migrations` tables exist, that there are users and migrations (and no more
  migrations than the live database), prints the age of the latest order, and drops it.
  Non-zero exit = the backup is not usable. No orders is only a warning (new server). CI runs
  the same backup and check against the test stack on every push.
- **Update to a new version:** see "Releases" below.

## Monitoring

Three independent signals; point each at a healthchecks.io-style service (or UptimeRobot for the first):

- **Site is up**: an external uptime monitor on `https://<domain>/health` (200 = db and Redis answer).
- **Celery is alive**: set `HEARTBEAT_PING_URL` in `.env`. The `heartbeat` beat task (every 5 min) requests it, so the
  pings stop when beat, Redis or the worker is down. Set the check's period to 5 min with a grace of about 10 min.
- **No order is stuck**: `manage.py check_stuck_orders` reads only the database, so it still works when Celery is
  down. It exits 1 and lists the orders when a `PENDING` order waited more than 15 min for the merchant
  (`--pending-minutes`), a delivery order stayed `ACCEPTED` without a courier for 20 min (`--accepted-minutes`), or an
  `ASSIGNED`/`PICKED` order had no status change for 90 min (`--transit-minutes`). With `STUCK_ORDERS_PING_URL` (or
  `--ping-url`) it pings the URL when all is well and POSTs the list to `<url>/fail` otherwise. Host cron, every 5 min:

```bash
*/5 * * * * cd /opt/dastras && docker compose exec -T web python manage.py check_stuck_orders --ping-url "$URL" >/dev/null 2>&1
```

(`docker compose exec` does not read the host's `.env` as the process environment, so pass `--ping-url` as above.)

## SMS limits and phone-like logins

SMS go only to the countries in `SMS_ALLOWED_PREFIXES` (default `+992,+7`). Code SMS are capped over all numbers by
`SMS_MAX_PER_HOUR` (300) and `SMS_MAX_PER_DAY` (2000); when a cap is reached, sign-in by code is refused until the
period ends and the log has one warning "SMS limit of ... reached". Raise the caps if real sign-ups reach them.

Once after the update, list courier, merchant and staff accounts whose login looks like a phone number, and give them
another login in the admin (the command changes nothing):

```bash
docker compose exec -T web python manage.py list_phone_logins
```

## Background jobs and data retention

`worker` runs the queued jobs (push, SMS, courier reminders). They retry with backoff, are acknowledged only after
they ran, and are cut off after 90 s, so a crashed worker hands its task back. Run exactly **one** `beat`
(`docker compose up -d` starts it; never scale it): it follows the static schedule in `CELERY_BEAT_SCHEDULE`
(`config/settings.py`):

- every minute: re-queues merchant-SMS, "not accepted" and "no courier" reminders whose timer was lost (Redis restart).
  An order only the office can accept rings it (push and SMS) every `unaccepted_alert_minutes`, up to
  `OFFICE_REMINDER_MAX` (default 6) times. The "no
  courier" reminder repeats every `unassigned_alert_minutes` until a courier is assigned or `UNASSIGNED_ALERT_MAX`
  (default 6) reminders were sent.
- every 5 minutes: the monitoring heartbeat (see Monitoring).
- daily 03:30: cleanup of the rows below and expired admin sessions.

| Data | Kept | Why |
|---|---|---|
| SMS codes (`OtpCode`) | `OTP_RETENTION_DAYS`, default 7 | abuse investigation; useless after the code expires |
| Push log (`Notification`) | `NOTIFICATION_RETENTION_DAYS`, default 90 | shown in the app's list |
| Voice notes about the house (`VoiceNote`, in the database) | until the address or the account is deleted; with an order `VOICE_RETENTION_DAYS`, default 30, after it ended; never attached: 1 day (task `purge-voice-notes`, 03:45) | the courier plays it on the way; database backups contain them |
| Change history (`auditlog` `LogEntry`) | `AUDIT_RETENTION_DAYS`, default 365; `0` = forever | who changed what. Entries about payout requests, cash hand-ins and refunds are kept forever with the tables below |
| Orders, order events, refunds, courier wallet, cash hand-ins | forever | financial records |

**Account deletion** (the app's "delete account", GraphQL `Deactivate`): open orders that are not yet picked up
are cancelled; if an order is already on its way the request is refused until it is delivered. Then the customer's
name, phone, email, push token, addresses, favourites, support tickets, notifications and SMS codes are removed, the
sign-in is blocked and old tokens stop working, and the phone number and email become free for a new sign-up. Orders
stay (the courier and merchant ledgers need them) with the delivery address text, notes, chat messages and review
text scrubbed and the delivery point rounded to about 1 km, and without the errand description and pickup point; the user row remains as `deleted-<id>` without personal data.
The change history of the account and its orders (and the admin site's own log of the account) keeps its entries (who, when, money and status) without the personal values. Courier, merchant and staff accounts are
only blocked, not anonymised.

**Accounts deleted before the change history was scrubbed on deletion** are cleaned once by hand (history and leftover errand data in orders). It cannot be undone,
so take a backup first (see Backups), then look at the counts of a dry run, then apply:

```bash
deploy/backup.sh && deploy/restore_check.sh "$(ls -t backups/dastras-db-*.dump | head -1)"
docker compose exec web python manage.py scrub_audit_log            # dry run: counts only, writes nothing
docker compose exec web python manage.py scrub_audit_log --apply
```

It is safe to repeat. Database backups taken earlier still hold the removed data until they rotate out: `BACKUP_KEEP_DAYS`, 14 days by default
(see Backups); copies kept off the server follow their own retention.

## Releases: images, staging, production

CI builds the backend image on every push to `main` (and on `v*` tags) and pushes it to GitHub Container
Registry as `ghcr.io/<owner>/dastras-backend:<full commit sha>` (plus `:main`, and the tag name for tags).
Servers pull a tag instead of building. The compose files use
`image: ${DASTRAS_IMAGE:-dastras-backend:local}`; without `DASTRAS_IMAGE` they build from the checkout
as before (local work, the demo, CI).

One-time on each server: make the image pullable. Either make the package public, or sign in with a
read-only token (`read:packages`) of a deploy user:

```bash
echo "$GHCR_READ_TOKEN" | docker login ghcr.io -u <github user> --password-stdin
```

The checkout on the server (`git pull`) is only for `docker-compose.yml`, `deploy/` and the scripts.
Pick the matching commit first, then the image with the same sha.

### Staging

Staging is a second compose project with its own `.env` and its own data, on the same server
(different directory, different ports) or on another one. A separate server is better: it is also
where app-store reviewers and rehearsals of risky migrations go.

```bash
git clone https://github.com/NazirovJr/delivery.git /srv/delivery-staging
cd /srv/delivery-staging/backend
cp .env.example .env     # own secrets and POSTGRES_PASSWORD, API_DOMAIN=<staging domain>, DASTRAS_DEMO=1 if demo data is wanted
```

Same server as production: use `docker compose -p dastras-staging` and give it its own network in staging's `.env`
(`DASTRAS_SUBNET=172.29.78.0/24`, `DASTRAS_PROXY_IP=172.29.78.10`, `FORWARDED_ALLOW_IPS=172.29.78.10`), and publish other ports (or put staging behind the production Caddy as a
second site). Staging sends no real SMS or push: `SMS_BACKEND=console`, `PUSH_BACKEND=console`.

### Deploy a tag (staging first, then production)

`SHA` is the full commit sha of a green `main` run (the image exists only after CI passed).

```bash
# 1. staging
cd /srv/delivery-staging/backend
git fetch && git checkout <SHA>
export DASTRAS_IMAGE=ghcr.io/<owner>/dastras-backend:<SHA>
deploy/backup.sh && deploy/restore_check.sh "$(ls -t backups/dastras-db-*.dump | head -1)"
docker compose pull
docker compose up -d --wait         # migrate runs once, then web and worker
python tools/smoke_test.py https://<staging domain> --phone <test number> --code <code> --insecure

# 2. production: the same tag, only after staging is green
cd /srv/delivery/backend
git fetch && git checkout <SHA>
export DASTRAS_IMAGE=ghcr.io/<owner>/dastras-backend:<SHA>
deploy/backup.sh && deploy/restore_check.sh "$(ls -t backups/dastras-db-*.dump | head -1)"
docker compose pull
docker compose up -d --wait
docker compose ps -a                # migrate: Exited (0); web: healthy
```

Take the backup and run `restore_check.sh` before every deploy: some migrations delete or cancel rows and
cannot be undone. Keep `DASTRAS_IMAGE` in the server's `.env` (or `export` it as above) so a later
`docker compose up -d` or a reboot starts the same tag, not `dastras-backend:local`.

The first update that brings the fixed compose network (`172.29.77.0/24`) needs the containers recreated
once: `docker compose down && docker compose up -d --wait` (data volumes are kept).

### Rollback

1. Set `DASTRAS_IMAGE` back to the previous tag (see `docker compose images` or the deploy log) and
   `git checkout` its commit, then `docker compose up -d --wait`.
2. Migrations only go forward. If the failed release applied migrations, the old code runs against the
   new schema: that works only when the migrations were additive. Otherwise restore the backup taken
   just before the deploy (next section), start the previous tag, and expect to lose the orders placed
   since the backup.
3. `migrate` runs on every `up`; for the old tag it applies nothing and exits 0.

## Restore a backup

Stop the app, restore, start again (the dump is a custom-format archive, not SQL):

```bash
docker compose stop web worker beat
docker compose exec -T db psql -U dastras -d postgres -c "DROP DATABASE dastras" -c "CREATE DATABASE dastras"
docker compose exec -T db pg_restore -U dastras -d dastras --no-owner --exit-on-error < backups/dastras-db-YYYYMMDD-HHMM.dump
# media (uploaded photos and documents)
docker compose run --rm --no-deps -T web sh -c 'cd /app/media && tar xzf -' < backups/dastras-media-YYYYMMDD-HHMM.tar.gz
docker compose up -d --wait   # with the previous DASTRAS_IMAGE tag when rolling back
```

Pull a file back from off-site first with `rclone copy <remote>/dastras-db-....dump backups/`.

An encrypted copy (`*.age`) is decrypted with the private key on your own computer (or a separate restore server);
then copy the plain files to `backups/`. Do not store the key on the production server.

```bash
age -d -i dastras-backup.key -o dastras-db-YYYYMMDD-HHMM.dump dastras-db-YYYYMMDD-HHMM.dump.age
age -d -i dastras-backup.key -o dastras-media-YYYYMMDD-HHMM.tar.gz dastras-media-YYYYMMDD-HHMM.tar.gz.age
```

Where a stack and the key are both at hand (a restore rehearsal), the check reads the encrypted file directly:
`BACKUP_AGE_IDENTITY=dastras-backup.key deploy/restore_check.sh backups/dastras-db-YYYYMMDD-HHMM.dump.age`.
