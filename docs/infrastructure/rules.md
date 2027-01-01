# Infrastructure rules

Rules for everything that runs code outside the IDE: GitHub Actions, the backend image, `docker compose` with Caddy on one VPS, app builds in EAS. Each rule has: the wording, what breaks without it, where it lives in the configuration, how to check it. The deploy order, rollback and restore from a backup are in [`backend/docs/deploy.md`](../../backend/docs/deploy.md), app releases are in [`docs/release.md`](../release.md); they are not repeated here. The job list and run commands are in [`ci.md`](ci.md). Gaps between the rules and the files are collected at the end. `docker compose` commands run from `backend/`.

## I1. Actions are pinned by SHA, permissions are minimal

**Pin every `uses:` in `.github/workflows/` by the full commit SHA with a version comment. At the workflow level permissions are `contents: read`; raise them only in the job that needs them.**

- Why: an action tag can be rewritten, and foreign code would get the repository token. Wide `GITHUB_TOKEN` permissions increase the damage from such a failure.
- Where: `.github/workflows/ci.yml`, the top-level `permissions` key; `packages: write` only in the `image` job. Dependabot updates the SHA (the `github-actions` ecosystem in `.github/dependabot.yml`).
- How to check: `grep -n "uses:" .github/workflows/ci.yml` — every line has 40 hex characters and `# vX.Y.Z`.

## I2. Image: no root, no secrets, pinned dependencies

**Run the backend image as the `app` user. Do not put `.env`, keys or local data in the image. Keep Python dependencies in `requirements.txt` with exact `==` versions.**

- Why: root in the container widens the consequences of a `web` compromise; a secret in an image layer lands in GHCR; a floating version makes the image not reproducible.
- Where: `backend/Dockerfile` (`useradd --system app`, `USER app`, `pip install -r requirements.txt`); `backend/.dockerignore` (`.env`, `.env.*`, `!.env.example`, `backups/`, `media/`); `backend/requirements.txt`.
- How to check: `docker build backend` (the `docker` job does the same); in `requirements.txt` every package line contains `==`. There are no secrets in the image: `docker compose run --rm --no-deps web ls -a /app` does not show `.env`.

## I3. The base image and framework majors change manually

**Do not accept automatic updates of the `ubuntu` base image (LTS only, switch manually) and of major versions of Django, sentry-sdk and any npm package of the apps. Packages whose version the Expo SDK fixes (React, React Native, `react-native-maps`, `react-native-reanimated` and others) move only together with the SDK: `npx expo install --fix`. Keep `django-unfold` below 0.111 while the image is on Python 3.12.**

- Why: interim Ubuntu releases quickly go out of support, and 26.04 does not contain `python3.12`; a framework major breaks the code, the contract and the app builds; React Native is `0.x`, so a step to another SDK's version looks like a minor update.
- Where: `.github/dependabot.yml`, the `ignore` blocks of the `pip`, `docker` and `npm` ecosystems (`npm` is one block for the four apps, so they get one shared PR). The list of packages fixed by the SDK is `bundledNativeModules.json` in the `expo` package: compare it after an SDK upgrade.
- How to check: in review of a Dependabot PR; the Python version in the image and in CI is the same — see `ci.md`, section "Versions".

## I4. A compose service: restart, memory limit, log rotation

**Every long-running service in `docker-compose.yml` has `restart: unless-stopped`, `mem_limit` with a `DASTRAS_<SERVICE>_MEM` variable and `logging: *logging`. A service that others depend on has a `healthcheck`.**

- Why: without `mem_limit` the OOM killer will pick Postgres as the victim; without rotation logs fill the disk; without `healthcheck`, `depends_on: service_healthy` and `--wait` do not work.
- Where: `backend/docker-compose.yml`: the `x-logging` anchor (5 files of 10 MB), the services `db`, `redis`, `web`, `worker`, `beat`, `caddy`, `migrate`. `healthcheck` exists on `db`, `redis`, `web`. `migrate` has `restart: "no"` on purpose (rule I5).
- How to check: `docker compose config` — every service has `mem_limit` and `logging`.

## I5. Migrations are a separate one-off service

**Apply migrations only with the `migrate` service. `web`, `worker` and `beat` start after `migrate` with `condition: service_completed_successfully`. Do not run `migrate` inside `web` or `worker`.**

- Why: two `uvicorn` workers or a container restart would run migrations at the same time. A failed `migrate` must stop the deploy, not leave a running `web` on the old schema.
- Where: `backend/docker-compose.yml`, the `migrate` service (`command: python manage.py migrate --noinput`) and `depends_on` on `web`, `worker`, `beat`. Migrations are additive only: rule 12 in the root [`CLAUDE.md`](../../CLAUDE.md).
- How to check: `docker compose ps -a` after `up -d --wait`: `migrate` is in the `Exited (0)` state; the `docker` job in CI.

## I6. Exactly one `beat`

**Run one `beat` instance. Do not scale it (`--scale beat=2`) and do not add `-B` to `worker`.**

- Why: two schedulers duplicate periodic tasks: reminders, heartbeat, the daily cleanup.
- Where: `backend/docker-compose.yml`, the `beat` service (the schedule is in the one-off file `/tmp/celerybeat-schedule`); `CELERY_BEAT_SCHEDULE` in `backend/config/settings.py`; the "Background jobs and data retention" section in `deploy.md`.
- How to check: `docker compose ps beat` — one line.

## I7. Redis holds the queue: AOF and `noeviction`

**Do not turn off `--appendonly` on `redis` and do not change `--maxmemory-policy noeviction`. When you raise `DASTRAS_REDIS_MEM`, raise `--maxmemory` too.**

- Why: Redis is the Celery broker and the websocket pub/sub. An eviction policy silently deletes queue keys, and without AOF a restart loses tasks (push, SMS, reminders).
- Where: `backend/docker-compose.yml`, the `redis` service (`command`, the `redisdata` volume, `mem_limit`).
- How to check: `docker compose exec redis redis-cli config get maxmemory-policy` returns `noeviction`; `config get appendonly` returns `yes`.

## I8. Only 80 and 443 are open outside; the proxy is trusted only from Caddy

**Publish ports outside only on `caddy`. Do not add `ports` to the `web`, `db`, `redis` services. `FORWARDED_ALLOW_IPS` equals the fixed address of `caddy` (`DASTRAS_PROXY_IP`).**

- Why: a request straight to `web:8000` could forge `X-Forwarded-For` and bypass the login and SMS limits; an open Postgres and Redis is a direct path to the data.
- Where: `backend/docker-compose.yml`: `caddy.ports`, `caddy.networks.default.ipv4_address`, `web.environment.FORWARDED_ALLOW_IPS`, the network with the `DASTRAS_SUBNET` subnet; `backend/deploy/Caddyfile` (`reverse_proxy web:8000`, `request_body`). Port 8000 is published only by `docker-compose.demo.yml` (the local demo stack, rule I16).
- How to check: `docker compose config | grep -B3 "published"` shows only `caddy`; CI runs `tools/smoke_test.py` over HTTPS through Caddy.

## I9. Deploy: the image by SHA, staging first

**Deploy to the server the image `ghcr.io/<owner>/dastras-backend:<full SHA>` of a `main` commit with green CI. Staging first, then production — the same SHA. Do not deploy `:main`.**

- Why: `:main` changes under your feet, and a rollback by it is impossible. An image from a different commit than the checkout with `docker-compose.yml` gives a compose and code mismatch.
- Where: the `image` job in `ci.yml` (tags `type=sha,format=long`, `type=raw,value=main`, `type=ref,event=tag`); the `DASTRAS_IMAGE` variable in `backend/docker-compose.yml` (`x-app`); the order is in `deploy.md`, section "Deploy a tag".
- How to check: `docker compose images` on the server shows the SHA tag. Which jobs `image` waits for: see "Known debt".

## I10. Before a deploy: a backup and a restore check

**Before every deploy run `deploy/backup.sh` and `deploy/restore_check.sh` on a fresh dump. A backup without a copy off the server is considered incomplete; encrypt that copy (`BACKUP_AGE_RECIPIENT`); in production do not set `BACKUP_ALLOW_LOCAL_ONLY=1`.**

- Why: some migrations delete or cancel rows and cannot be rolled back; a backup on the same disk disappears with the server; an unchecked dump may fail to restore.
- Where: `backend/deploy/backup.sh` (exit code 3 without `BACKUP_RCLONE_REMOTE`; `BACKUP_ALERT_URL`, `BACKUP_PING_URL`, `BACKUP_KEEP_DAYS`), `backend/deploy/restore_check.sh`; settings and cron are in `deploy.md`, section "Every day".
- How to check: the `docker` job, the "Backup and restore check" step: without a remote `backup.sh` must fail, with `BACKUP_ALLOW_LOCAL_ONLY=1` it must pass, and the dump passes `restore_check.sh`.

## I11. Files for Linux are stored with LF

**Keep scripts, `Dockerfile`, compose files, `Caddyfile` and `.env.example` with LF. Add a new file type that is read in a container or on the server to `.gitattributes` with `eol=lf`.**

- Why: CRLF after a checkout on Windows breaks `#!/usr/bin/env bash` (`bad interpreter`) and values in `.env`.
- Where: `.gitattributes`: the rules `*.sh`, `Dockerfile`, `docker-compose*.yml`, `Caddyfile`, `*.env.example`.
- How to check: `git ls-files --eol backend/deploy backend/Dockerfile backend/docker-compose.yml` — all show `i/lf`.

## I12. A new environment variable is described in `.env.example`

**When you add a variable to `backend/config/settings.py`, add it to `backend/.env.example` in the same PR. The default value is safe for production; for a secret there is no "safe value", and without it the process does not start.**

- Why: an undeclared variable surfaces only on the server. A weak default secret would go to production unnoticed.
- Where: `backend/.env.example`; startup checks in `settings.py` (`_require_secret` rejects secrets shorter than 32 characters and those starting with `change-me`; `ImproperlyConfigured` for `REDIS_URL` and `OTP_TEST_NUMBERS`). The variables `DASTRAS_*_MEM`, `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP`, `DASTRAS_IMAGE`, `ENV_FILE` are read by compose, not by Django. Rule 8 in the root `CLAUDE.md`.
- How to check: `grep -n "env(\|env\.[a-z]*(" backend/config/settings.py` and compare the names with `.env.example`; the `docker` job starts the stack with `DJANGO_DEBUG=0` (the default value).

## I13. A change to compose, Caddy, Dockerfile is checked by the `docker` and `demo` jobs

**Check any change to `docker-compose.yml`, `deploy/Caddyfile`, `Dockerfile`, `deploy/` scripts with the `docker` job (a stack with HTTPS and a full order) and `demo` (a stack without Caddy).**

- Why: an error in compose or Caddy is visible only when the stack starts; on the server it means downtime for orders.
- Where: `.github/workflows/ci.yml`, the `docker` job (`docker compose up -d --build --wait`, `tools/smoke_test.py https://localhost ... --insecure`) and `demo` (`./demo.sh`, `smoke_test.py http://localhost:8000`).
- How to check: the same commands locally — in [`ci.md`](ci.md).

## I14. Tags: `v*` builds the backend image, apps use `<app>-v<version>`

**The backend release tag is `v<version>`; it builds an image named after the tag. An app release tag is `<app>-v<version>` (`courier-v1.0.0`); CI does not run on it.**

- Why: an app tag without the `<app>-` prefix would start a build and publication of the backend image.
- Where: `.github/workflows/ci.yml`, `on.push.tags: ["v*"]`; app tags are in `docs/release.md`, the section on tags and CI.
- How to check: after `git push origin <tag>` the Actions tab shows no run for `courier-v1.0.0` and a run for `v1.0.0`.

## I15. EAS owns the build number; the API address and keys are in EAS environments

**Do not change `versionCode` and `buildNumber` by hand. Do not write the API address (`EXPO_PUBLIC_API_URL`) and Google Maps keys in code, `app.config.js` or `eas.json`: they come from the EAS environments `preview` and `production`. A release build accepts only `https://`.**

- Why: two sources of the build number cause a store rejection ("versionCode already used"); an address and key in code leak into the repository and tie the build to one server.
- Where: `apps/<app>/eas.json` (`cli.appVersionSource: "remote"`, `autoIncrement: true` in the `production` profile, the `environment` field in `staging` and `production`); the https check is in `apps/customer/environment.config.js` and `apps/{admin,courier,store}/environment.ts`; the order is in `docs/release.md`. `google-service-account*.json` is in the apps' `.gitignore`.
- How to check: `grep -rn "appVersionSource" apps/*/eas.json` — four matches; `grep -rn "EXPO_PUBLIC_API_URL" apps/*/eas.json` is empty. CI checks only the bundle export (`EXPO_PUBLIC_API_URL=https://api.example.invalid`).

## I16. Demo mode and fixed codes do not reach production

**Do not set `DASTRAS_DEMO`, `OTP_TEST_NUMBERS` and `CORS_ALLOW_ALL_ORIGINS` in the `.env` of a production server. Do not start production with `docker-compose.demo.yml`.**

- Why: a known number and code give a login to someone else's account; the demo stack publishes port 8000 without Caddy and opens CORS.
- Where: `backend/config/settings.py` (`DEMO_MODE`; startup refusal on `OTP_TEST_NUMBERS` without `DEBUG` or `DASTRAS_DEMO`); `backend/docker-compose.demo.yml`; `backend/demo.sh` (its own `.env.demo`, project `dastras-demo`).
- How to check: on the server `grep -E "DASTRAS_DEMO|OTP_TEST_NUMBERS|CORS_ALLOW_ALL" backend/.env` is empty. For staging with demo data `DASTRAS_DEMO=1` is allowed (see `deploy.md`).

## I17. The server runs the same tag after a reboot

**Keep `DASTRAS_IMAGE` in the server's `.env`, not only in `export`. After changing the tag, check `docker compose images`.**

- Why: without the variable, `docker compose up -d` after a reboot or an `.env` edit will build `dastras-backend:local` from the checkout and run different code than what passed staging.
- Where: `backend/docker-compose.yml`, `x-app.image: ${DASTRAS_IMAGE:-dastras-backend:local}`; `deploy.md`, section "Deploy a tag".
- How to check: `docker compose images` — `web`, `worker`, `beat`, `migrate` have the same SHA tag.

## I18. Staging is isolated from production

**Run the second stack on the same server as a separate compose project (`-p dastras-staging`) with its own `.env`, `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP`, `FORWARDED_ALLOW_IPS` and ports. Staging sends `SMS_BACKEND=console` and `PUSH_BACKEND=console`.**

- Why: a shared subnet or volumes would mix data; real SMS and push from staging would reach customers.
- Where: `backend/docker-compose.yml` (`networks.default.ipam`, `caddy.networks.default.ipv4_address`), `backend/.env.example` (`DASTRAS_SUBNET`, `DASTRAS_PROXY_IP`); the "Staging" section in `deploy.md`.
- How to check: `docker network ls` shows two networks; `docker compose -p dastras-staging config | grep -E "SMS_BACKEND|PUSH_BACKEND"`.

## Known debt

Gaps between the rules and the current configuration. Do not take them as an example.

- I4: `worker`, `beat`, `caddy` have no `healthcheck`; `migrate` has no `restart: unless-stopped` (by design, I5). The `Dockerfile` has no `HEALTHCHECK`; the check exists only in compose on `web`.
- I2/I3: the images `postgis/postgis`, `redis`, `caddy` and `ubuntu` are given by tag, not digest. Dependabot (`docker`) looks only at `backend/Dockerfile`; the images in `docker-compose.yml` and the `postgis/postgis` service container in `ci.yml` are updated manually. Transitive Python dependencies are not pinned (there is no lock file).
- I3: `dependabot.yml` has no `packages/core`, `design/kit` and `tools/codegen`, although they have their own `package.json`.
- I9: the `image` job waits only for `docker` and `demo` (not `backend`, `i18n`, `apps`), so the image is published even if the tests fail. `concurrency.cancel-in-progress` may cancel the run of the previous `main` commit, and there will be no image for it. `deploy.md` says the image appears only after green CI: this is not guaranteed.
- I15: `apps/admin/eas.json` has no `submit` section; the other apps have it (`track: internal`).
- I11: `git ls-files --eol` shows `backend/deploy/restore_check.sh` as `-text` (in `q()` inside the file there is a carriage return character in `tr -d`), so Git does not apply `eol=lf` to it.
- I11: `.gitattributes` does not set `eol=lf` for `*.yml` except `docker-compose*.yml` (including `.github/workflows/*.yml`), and for `*.py`.
