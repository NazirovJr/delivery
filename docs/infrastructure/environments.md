# Environments and variables

Five environments of the backend and apps, one table of variables, and what must match or differ between environments. Rules: [`rules.md`](rules.md) (references like I16), CI jobs: [`ci.md`](ci.md), deploy and rollback: [`backend/docs/deploy.md`](../../backend/docs/deploy.md), app releases: [`docs/release.md`](../release.md). `docker compose` commands run from `backend/`.

## Five environments

| | Local | Demo | CI | Staging | Production |
|---|---|---|---|---|---|
| How it starts | `uvicorn config.asgi:application --reload --port 8000` with local PostgreSQL/PostGIS and Redis (`backend/README.md`) | `backend/demo.sh` | job `backend`: `pytest` against a service container; job `docker`: compose; job `demo`: `demo.sh` | `docker compose` on the server, project `dastras-staging`, image by SHA | `docker compose` on the server, image by SHA |
| Compose files | none | `docker-compose.yml` + `docker-compose.demo.yml`, project `dastras-demo`, `--env-file .env.demo` | `docker`: only `docker-compose.yml`; `demo`: as demo | only `docker-compose.yml` | only `docker-compose.yml` |
| `DJANGO_DEBUG` | `1` | `0` | `backend`: `1`; `docker`: not set (`0`) | `0` | `0` |
| `DASTRAS_DEMO` | not needed (`DEBUG` is enough) | `1` | `docker`: `1`; `backend`: no | `1` only if demo data is needed | not set (I16) |
| SMS | `SMS_BACKEND=console`: the code is in the log | `console`; a fixed code for `OTP_TEST_NUMBERS` | `console` | `console` (I18) | `osonsms` or `failover`; `console` is acceptable until an SMS account is connected |
| Push | `PUSH_BACKEND=console` | `console` | `console` | `console` (I18) | `expo` |
| Caddy and HTTPS | no, HTTP | no: the `caddy` service is in the `https` profile, port 8000 is open | `docker`: yes, `API_DOMAIN=localhost`, self-signed certificate (smoke test with `--insecure`); `demo`: no | yes, its own domain | yes, the production domain, Caddy issues the certificate itself |
| Redis | optional: without `REDIS_URL` Celery runs inline (allowed only with `DEBUG`) | the `redis` service | `backend`: no; `docker`: the `redis` service | the `redis` service | the `redis` service |
| Data | an empty database; `manage.py seed_demo` | `seed_demo --full` on every `./demo.sh`; `./demo.sh reset` deletes the volumes | `docker`: `seed_demo`; `backend`: test fixtures | an empty database or `seed_demo` with `DASTRAS_DEMO=1`; `createsuperuser` | real data, set up in the admin (`deploy.md`, section 4) |

Also:

- Locally, `.env` is created as a copy of `.env.example`; with `DEBUG` secrets may be weak, CORS is open (`CORS_ALLOW_ALL_ORIGINS` defaults to `DEBUG`), logs are in text format.
- `demo.sh` writes `.env.demo` itself with random secrets and `DJANGO_ALLOWED_HOSTS=*`, `SECURE_COOKIES=0`, `CORS_ALLOW_ALL_ORIGINS=1`. This file is for the demo only. Do not start a production stack this way (I16).
- Staging on the same server as production gets its own subnet and its own Caddy address (I18); on a separate server it uses the standard values.
- The apps take the API address from EAS profiles, see "App variables".

## Backend variables

Columns: "Where" is `settings.py` (read by Django, all processes: `web`, `worker`, `beat`, `migrate`) or the file that reads it instead of Django. "Req." means whether it is required outside `DEBUG`: "yes" means the process does not start or does not work without it, "no" means there is a safe default. The document has no secret values. Environments: L is local, D is demo, CI, S is staging, P is production. Variables that are in `.env.example` are marked `*`.

### Core and security

| Name | Where | Req. | Default and meaning | Differs |
|---|---|---|---|---|
| `DJANGO_DEBUG`* | `settings.py` | no | `0`. Turns on weak dev secrets, inline Celery, open CORS, text logs | `1` in L and `backend`; `0` everywhere there is a server |
| `DASTRAS_DEMO` | `settings.py`; `docker-compose.demo.yml` | no | `0`. Allows `OTP_TEST_NUMBERS` and `seed_demo` outside `DEBUG` | `1` in D, `docker`, optionally in S; not in P |
| `DJANGO_SECRET_KEY`* | `settings.py` | yes | empty. 32+ characters, not `change-me…`/`dev-insecure…`; otherwise `ImproperlyConfigured` | its own in each environment (I16, I18) |
| `JWT_SECRET`* | `settings.py` | yes | empty. The same requirements and **not equal** to `DJANGO_SECRET_KEY` | its own in each environment |
| `DJANGO_ALLOWED_HOSTS`* | `settings.py` | yes in practice | `localhost,127.0.0.1`; `localhost` and `127.0.0.1` are always added (for the `web` healthcheck) | the environment's domain; `*` in D |
| `DJANGO_CSRF_TRUSTED_ORIGINS`* | `settings.py` | yes in practice | empty. `https://<domain>` is needed, otherwise admin login over HTTPS is rejected | the environment's domain |
| `SECURE_COOKIES` | `settings.py` | no | `not DEBUG`. Session and CSRF cookies only over HTTPS | `0` in D (HTTP) |
| `BEHIND_PROXY` | `settings.py` | no | `1`. Trust `X-Forwarded-Proto` from the proxy | does not change |
| `SECURE_HSTS_SECONDS`* | `settings.py` | no | `0` (off). `31536000` in production when HTTPS surely works | P: on; D, L: `0` |
| `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD` | `settings.py` | no | `0`. HSTS extensions | P at the owner's decision |
| `SECURE_SSL_REDIRECT`* | `settings.py` | no | `0`. Redirect to HTTPS; `/health` and `/livez` are excluded | P: `1`; D: `0` |
| `CORS_ALLOWED_ORIGINS`* | `settings.py` | no | empty. Needed only for web builds of the apps: native ones do not send `Origin` | per environment |
| `CORS_ALLOW_ALL_ORIGINS` | `settings.py`; `docker-compose.demo.yml` | no | equals `DEBUG`. Open CORS for everyone | `1` in D; not in P (I16) |
| `FORWARDED_ALLOW_IPS`* | `docker-compose.yml` (the `web` service; read by `uvicorn`) | no | `172.29.77.10`: the address of `caddy`. We trust `X-Forwarded-For` only from it | `127.0.0.1` in D; in S on the same server it equals `DASTRAS_PROXY_IP` (I8, I18) |

### Database, Redis, Celery

| Name | Where | Req. | Default and meaning | Differs |
|---|---|---|---|---|
| `DATABASE_URL`* | `settings.py`; in compose it is built from `POSTGRES_PASSWORD` for `migrate`, `web`, `worker`, `beat` | no | `postgis://dastras:dastras@localhost:5432/dastras`. In compose it is set by the service, not written in `.env` | L and `backend`: its own address |
| `DB_CONN_MAX_AGE` | `settings.py` | no | `60` seconds of connection life | does not change |
| `POSTGRES_PASSWORD`* | `docker-compose.yml` (`db` and `DATABASE_URL`) | yes | without a value `docker compose` does not start | its own in each environment |
| `REDIS_URL`* | `settings.py`; in compose set by the service (`redis://redis:6379/0`) | yes | empty: in-process cache, Celery inline, limits and live updates per process. Outside `DEBUG` there is no start without it (see `ALLOW_CELERY_EAGER`) | L: its own Redis or empty |
| `CELERY_BROKER_URL` | `settings.py` | no | `REDIS_URL`, otherwise `memory://` | does not change |
| `CELERY_TASK_ALWAYS_EAGER` | `settings.py` | no | `1` if there is no `REDIS_URL`: tasks run in the `web` process | `1` only in L and `backend` |
| `ALLOW_CELERY_EAGER` | `settings.py` | no | `0`. Allows inline Celery outside `DEBUG` | do not set outside tests |
| `DASTRAS_IMAGE` | `docker-compose.yml` (`x-app`) | yes on the server | `dastras-backend:local`: a build from the checkout. On the server: `ghcr.io/<owner>/dastras-backend:<SHA>` (I9, I17) | D, CI, L: build; S and P: tag |
| `ENV_FILE` | `docker-compose.yml` (`x-app`) | no | `.env`. The variables file for the containers | `.env.demo` in D |
| `DASTRAS_DB_MEM`, `DASTRAS_REDIS_MEM`, `DASTRAS_WEB_MEM`, `DASTRAS_WORKER_MEM`, `DASTRAS_BEAT_MEM`, `DASTRAS_CADDY_MEM`, `DASTRAS_MIGRATE_MEM` | `docker-compose.yml` | no | the service's `mem_limit`: `1g`, `320m`, `768m`, `512m`, `256m`, `128m`, `512m`. When you raise Redis, raise `--maxmemory` too (I7) | on a bigger server |
| `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP` | `docker-compose.yml` | no | `172.29.77.0/24` and `172.29.77.10`. The project subnet and the fixed address of `caddy` | a second stack on the same server: different ones (I18) |
| `API_DOMAIN`* | `docker-compose.yml` (`caddy`; Caddyfile `{$API_DOMAIN}`) | yes in practice | `localhost`: Caddy issues a certificate for `localhost` | the environment's domain |

### Public addresses and media

| Name | Where | Req. | Default and meaning | Differs |
|---|---|---|---|---|
| `PUBLIC_BASE_URL`* | `settings.py` | yes in practice | empty. The server address for media links in API responses | `https://<domain>`; `http://localhost:8000` in D |
| `MEDIA_URL`, `MEDIA_ROOT` | `settings.py` | no | `/media/` and `<backend>/media`. In compose, media lives in the `media` volume (`/app/media`), Caddy serves `/media/*` | does not change |
| `GOOGLE_MAPS_SERVER_API_KEY`* | `settings.py` | no | empty: the `/maps` proxy does not call Google, reverse geocoding answers by zones | a server key, separate from the app keys |
| `GOOGLE_MAPS_TIMEOUT` | `settings.py` | no | `5.0` seconds | does not change |
| `GOOGLE_MAPS_DAILY_LIMIT` | `settings.py` | no | `2000` calls to Google per day, cached answers excluded; past it the address search answers "unavailable". `0` stops all calls | set it to the daily budget of the Google key |

### Login, tokens, SMS, push

| Name | Where | Req. | Default and meaning | Differs |
|---|---|---|---|---|
| `JWT_ACCESS_TTL_STAFF_MINUTES`, `JWT_ACCESS_TTL_DAYS`, `JWT_REFRESH_TTL_DAYS`, `PUBLIC_TOKEN_TTL_HOURS` | `settings.py` | no | `15` min for office staff, `1` day, `30` days (sliding), `12` hours | do not change |
| `SMS_BACKEND`* | `settings.py` | no | `console` (the code goes to the log; without `DEBUG` and `DASTRAS_DEMO` the system check `accounts.W001` warns, also on staging). Also `osonsms`, `budgetsms`, `failover` (OsonSMS, then BudgetSMS) | `console` everywhere except P |
| `SMS_SENDER`* | `settings.py` | no | `Dastras` | does not change |
| `SMS_ANDROID_APP_HASH` | `settings.py` | no | empty (no line). 11-character hash of the Android app build, last line of the code SMS | the same in every environment that serves the same app build |
| `OSONSMS_LOGIN`*, `OSONSMS_TOKEN`* | `settings.py` | yes with `osonsms`/`failover` | empty | P only |
| `OSONSMS_BASE_URL` | `settings.py` | no | `https://api.osonsms.com` | does not change |
| `BUDGETSMS_USERNAME`*, `BUDGETSMS_USERID`*, `BUDGETSMS_HANDLE`* | `settings.py` | yes with `budgetsms`/`failover` | empty | P only |
| `OTP_LENGTH`, `OTP_TTL_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS_PER_WINDOW`, `OTP_SEND_WINDOW_MINUTES` | `settings.py` | no | `6`, `5`, `5`, `3`, `10`: code length, lifetime, entry attempts, sends per window, window length | do not change |
| `SMS_ALLOWED_PREFIXES`* | `settings.py` | no | `+992,+7` country codes that may receive SMS; empty means the default | the same everywhere |
| `SMS_MAX_PER_HOUR`*, `SMS_MAX_PER_DAY`* | `settings.py` | no | `300` and `2000` code SMS over all numbers; `0` = no cap | P: by the expected sign-ins and the SMS budget |
| `CHAT_CLOSE_HOURS`* | `settings.py` | no | `24` hours after delivery or cancellation the order chat closes; `0` = never | do not change |
| `OTP_TEST_NUMBERS`* | `settings.py` | no | empty. Format `+992…:code`. Without `DEBUG` or `DASTRAS_DEMO` the process does not start (I16) | D, `docker`: one test number; S: not needed; P: forbidden |
| `PUSH_BACKEND`* | `settings.py` | no | `console` (to the log). Or `expo` | `expo` only in P |
| `EXPO_ACCESS_TOKEN`* | `settings.py` | no | empty: requests to Expo go without the `Authorization` header; with a token they go as `Bearer` | P only |

### Limits, logs, monitoring

| Name | Where | Req. | Default and meaning | Differs |
|---|---|---|---|---|
| `THROTTLE_GRAPHQL_PER_MINUTE`* | `settings.py` | no | `600` requests per minute per address | does not change |
| `THROTTLE_REFRESH_PER_15MIN` | `settings.py` | no | `120` token refreshes per 15 minutes per address | does not change |
| `THROTTLE_ADMIN_LOGIN_PER_5MIN`* | `settings.py` | no | `10` admin login attempts per 5 minutes | does not change |
| `GRAPHQL_WS_MAX_SUBSCRIPTIONS`, `GRAPHQL_WS_QUEUE_SIZE` | `settings.py` | no | `20` subscriptions per connection, `100` messages in a subscription queue | do not change |
| `MAX_PAGE_SIZE`, `MAX_FEED_SIZE`, `OFFICE_LIST_CAP` | `settings.py` | no | `100`, `200`, `500`: GraphQL list ceilings | do not change |
| `UNASSIGNED_ALERT_MAX` | `settings.py` | no | `6` "no courier" reminders per order | does not change |
| `OFFICE_REMINDER_MAX` | `settings.py` | no | `6` repeated push and SMS to the office per order it has not accepted | does not change |
| `OTP_RETENTION_DAYS`, `NOTIFICATION_RETENTION_DAYS` | `settings.py` | no | `7` and `90` days of retention (`deploy.md`, "Background jobs and data retention") | do not change |
| `AUDIT_RETENTION_DAYS` | `settings.py` | no | `365` days of change history, `0` = forever (`deploy.md`, "Background jobs and data retention") | as long as disputes may need it |
| `LOG_FORMAT`* | `settings.py` | no | `json`, with `DEBUG` it is `text` | `text` in L |
| `LOG_LEVEL`* | `settings.py` | no | `INFO` | `DEBUG` once during troubleshooting |
| `SENTRY_DSN`* | `settings.py` | no | empty: Sentry is off | its own project per environment or empty |
| `SENTRY_ENVIRONMENT`*, `SENTRY_RELEASE`*, `SENTRY_TRACES_SAMPLE_RATE`* | `settings.py` | no | empty, empty, `0.0` | `SENTRY_ENVIRONMENT` tells S from P |
| `VOICE_RETENTION_DAYS`, `VOICE_URL_TTL_MINUTES` | `settings.py` | no | `30` days a voice note stays with an ended order; a signed link lives `60` minutes | keep the defaults |
| `HEARTBEAT_PING_URL`* | `settings.py` | no | empty: heartbeat is off. The `heartbeat` task pings it every 5 minutes | its own URL per environment |
| `STUCK_ORDERS_PING_URL`* | `check_stuck_orders` (`apps/core/management/commands/`) | no | empty. Read by the command process, not by `settings.py`; from host cron pass `--ping-url` | its own URL per environment |

### `deploy/` scripts (host cron, the containers do not read them)

| Name | Where | Req. | Default and meaning | Differs |
|---|---|---|---|---|
| `BACKUP_RCLONE_REMOTE`* | `deploy/backup.sh` | yes in P and S | empty: the backup is incomplete, exit code 3 (I10) | P: a real remote |
| `BACKUP_AGE_RECIPIENT`* | `deploy/backup.sh` | no | empty. age public key: the off-site copy is encrypted to it; without it (and without a `crypt` remote) a warning. Needs `age` installed | P: set; the private key is never on a server |
| `BACKUP_AGE_IDENTITY` | `deploy/restore_check.sh` | for `.age` files | not set. Path to the age private key | only where a restore is rehearsed |
| `BACKUP_ALLOW_LOCAL_ONLY` | `deploy/backup.sh` | no | not set. `1` accepts a backup without a remote | CI, a test stack; do not set in P |
| `BACKUP_ALERT_URL`*, `BACKUP_PING_URL`* | `deploy/backup.sh` | no | empty. POST on failure; GET on success (and `/fail`) | its own URL per environment |
| `BACKUP_KEEP_DAYS`* | `deploy/backup.sh` | no | `14` days (locally and on the remote) | does not change |
| `BACKUP_DIR`, `BACKUP_DB_USER`, `BACKUP_DB_NAME`, `BACKEND_DIR`, `COMPOSE` | `deploy/backup.sh`, `deploy/restore_check.sh` | no | `<backend>/backups`, `dastras`, `dastras`, the script folder, `docker compose`. `COMPOSE` is needed if the stack runs with `-p`, `--env-file` or `-f` | S on the same server as P: `COMPOSE="docker compose -p dastras-staging"` |

## App variables

`EXPO_PUBLIC_*` are baked into the JS bundle at build time and are visible to anyone who unpacks the app: there are no secrets there. They are read in `apps/customer/environment.config.js` and `environment.js`, in `apps/{admin,courier,store}/environment.ts`; map keys are in `packages/core/maps-config.js` and the apps' `app.config.js`. Variables without the prefix (`EAS_PROJECT_ID`, `EAS_OWNER`, `APPLE_TEAM_ID`, `GOOGLE_MAPS_API_KEY`) are read only by `app.config.js` at build time.

| Name | Where it is read | Meaning and the value when absent |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `environment.*` of all four apps | The backend address without `/graphql`. Without a value, a dev build (`__DEV__`) uses `http://localhost:8000`. In a release build, without a value or without `https://` the app throws an error at startup |
| `EXPO_PUBLIC_ALLOW_HTTP_API` | `environment.*` | `1` allows `http://` in a release build (a local backend). Do not set in EAS |
| `EXPO_PUBLIC_GRAPHQL_URL`, `EXPO_PUBLIC_WS_GRAPHQL_URL`, `EXPO_PUBLIC_SINGLE_VENDOR_GRAPHQL_URL`, `EXPO_PUBLIC_SINGLE_VENDOR_WS_GRAPHQL_URL` | `courier`, `store` (`environment.ts`) | Override the addresses. Defaults are `<API_URL>/graphql` and `ws…/graphql`; the single mode also goes to our API |
| `EXPO_PUBLIC_VENDOR_MODE` | `courier`, `store` (`lib/mode/`) | `MULTI`; the value is set in each `eas.json` profile |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID`, `…_IOS` | `app.config.js`, `environment.*`, `packages/core/maps-config.js` | Map keys. Without the Android key the `staging` and `production` builds fail; locally a warning and a text replacement of the map (`docs/release.md`, "Google Maps key") |
| `EXPO_PUBLIC_SENTRY_DSN` | `courier`, `admin` | Empty means nothing is sent |
| `EXPO_PUBLIC_WEBSITE_URL`, `EXPO_PUBLIC_IOS_APP_STORE_ID` | `customer` | Links "About us", "Terms", "Privacy"; the app id for a forced update |
| `APP_ENV` | `customer` (`eas.json`, `app.config.js`) | `development`, `staging`, `production`; set in the profile's `env` |
| `EAS_PROJECT_ID`, `EAS_OWNER`, `APPLE_TEAM_ID` | `app.config.js` | EAS and Apple identifiers; not secrets, but not in code (`docs/release.md`, "One-time setup") |

### Where values in EAS profiles come from

| Profile in `eas.json` | EAS environment (`environment`) | API address | Purpose |
|---|---|---|---|
| `development` | not set | from the app's local `.env` (`.env.example` -> `http://localhost:8000` or the computer's Wi-Fi address); `eas.json` has only `EXPO_PUBLIC_VENDOR_MODE` / `APP_ENV` | dev client (APK), channel `development` |
| `staging` | `preview` | from the EAS environment `preview`; the staging server address | APK for testing, channel `staging` |
| `production` | `production` | from the EAS environment `production`; the production address | AAB for the store, `autoIncrement` |

The EAS environment named `preview` feeds the `staging` profile. The address and keys are created with `eas env:create` (`docs/release.md`) and are not written in `eas.json` or code (I15). Point the `staging` profile at the staging server (a backend with `console` for SMS and push, I18): otherwise a test build goes to the production database. CI checks only the bundle export with `EXPO_PUBLIC_API_URL=https://api.example.invalid`.

## What matches and what differs

Must **match** in all environments, otherwise a check on staging proves nothing:

- The backend image: staging and production get the same `ghcr.io/<owner>/dastras-backend:<SHA>` (I9).
- Service versions in `docker-compose.yml` (`postgis/postgis:16-3.4`, `redis:7-alpine`, `caddy:2`), the Python version, `Caddyfile`, `mem_limit` limits on a comparable server.
- The set of variables: every variable from `settings.py` is described in `.env.example` (I12); in S and P the same names are set.
- The `CELERY_BEAT_SCHEDULE` schedule, the `THROTTLE_*`, `OTP_*`, `JWT_*` limits: default values are not overridden selectively in one environment.
- The GraphQL contract: an app of any build works with the backend of any environment (rule 1 of the root [`CLAUDE.md`](../../CLAUDE.md)).

Must **differ** (I16–I18):

- `DJANGO_SECRET_KEY`, `JWT_SECRET`, `POSTGRES_PASSWORD`, the admin password: each environment has its own; a leak from staging must not open production.
- The domain: `API_DOMAIN`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`, `PUBLIC_BASE_URL`.
- SMS and push: real only in production (`SMS_BACKEND`, `PUSH_BACKEND`, provider keys); staging sends `console`.
- The subnet, the `caddy` address, `FORWARDED_ALLOW_IPS`, ports and the compose project name, if staging is on the same server as production.
- The volumes `pgdata`, `redisdata`, `media`, `caddy_data` are not shared: a separate compose project gives separate volumes.
- `DASTRAS_DEMO` and `OTP_TEST_NUMBERS`: not in production; in staging allowed only for demo data.
- Monitoring addresses (`HEARTBEAT_PING_URL`, `STUCK_ORDERS_PING_URL`, `BACKUP_*_URL`) and `SENTRY_DSN`/`SENTRY_ENVIRONMENT`: so a signal from staging does not silence a production alarm.

## Known debt

- Variables from `settings.py` that are not in `.env.example` (a violation of I12): `DASTRAS_DEMO` (mentioned only in a comment), `SECURE_COOKIES`, `BEHIND_PROXY`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`, `DB_CONN_MAX_AGE`, `MEDIA_URL`, `MEDIA_ROOT`, `CORS_ALLOW_ALL_ORIGINS`, `GOOGLE_MAPS_TIMEOUT`, `CELERY_BROKER_URL`, `CELERY_TASK_ALWAYS_EAGER`, `ALLOW_CELERY_EAGER`, `UNASSIGNED_ALERT_MAX`, `OTP_RETENTION_DAYS`, `NOTIFICATION_RETENTION_DAYS`, `JWT_ACCESS_TTL_STAFF_MINUTES`, `JWT_ACCESS_TTL_DAYS`, `JWT_REFRESH_TTL_DAYS`, `PUBLIC_TOKEN_TTL_HOURS`, `OSONSMS_BASE_URL`, `OTP_LENGTH`, `OTP_TTL_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS_PER_WINDOW`, `OTP_SEND_WINDOW_MINUTES`, `GRAPHQL_WS_MAX_SUBSCRIPTIONS`, `GRAPHQL_WS_QUEUE_SIZE`, `THROTTLE_REFRESH_PER_15MIN`, `MAX_PAGE_SIZE`, `MAX_FEED_SIZE`, `OFFICE_LIST_CAP`. Their default values are described in this document.
- Variables from `.env.example` that `settings.py` does not read: `API_DOMAIN`, `POSTGRES_PASSWORD`, `FORWARDED_ALLOW_IPS`, `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP` (compose, `uvicorn`), `BACKUP_RCLONE_REMOTE`, `BACKUP_ALERT_URL`, `BACKUP_PING_URL`, `BACKUP_KEEP_DAYS`, `BACKUP_AGE_RECIPIENT` (the `backup.sh` script), `STUCK_ORDERS_PING_URL` (the `check_stuck_orders` command). This is not an error, but the file mixes three consumers. `.env.example` also lacks `DASTRAS_*_MEM`, `DASTRAS_IMAGE`, `ENV_FILE`, `BACKUP_ALLOW_LOCAL_ONLY`: they are described by `deploy.md`.
- `.env.example` sets `POSTGRES_PASSWORD=change-me`: compose does not check its weakness, unlike the Django secrets.
- A comment in `.env.example` says Sentry sends events from `web` and `worker`; `beat` reads the same `.env` and sends too (`deploy.md`).
- The apps' `eas.json` files are not uniform: `courier` and `store` set `EXPO_PUBLIC_VENDOR_MODE`, `customer` sets `APP_ENV`, `admin` sets neither, and `admin` has no `submit` section. Do not copy a profile from one app to another without checking.
- `apps/customer` has no `environment.ts`: the `https://` check is in `environment.config.js` and relies on `NODE_ENV`, not on `__DEV__` as in the other three.
