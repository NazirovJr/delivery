# CI

Checks and the image are in `.github/workflows/ci.yml` (named `CI`); the dependency audit is in `.github/workflows/dependencies.yml`. Infrastructure rules: [`rules.md`](rules.md); deploy order and rollback: [`backend/docs/deploy.md`](../../backend/docs/deploy.md), app releases: [`docs/release.md`](../release.md). This document describes what CI checks and how to repeat it locally.

## When it runs

| Event | What runs |
|---|---|
| `pull_request` (any branch) | all jobs except `image` |
| `push` to `main` | all jobs, including `image` |
| `push` of a `v*` tag | all jobs, including `image`; the image gets a tag named after the git tag |

`concurrency` (`group: ci-${{ github.ref }}`, `cancel-in-progress: true`): a new run on the same branch cancels the previous one, including on `main`. A tag `<app>-v<version>` (for example `courier-v1.0.0`) does not match `v*`, so CI does not run on it.

## Jobs

| Job (`name`) | What it checks | Locally |
|---|---|---|
| `backend` ("Backend tests") | `ruff`, no forgotten migrations, translation compilation, that `backend/contract/*` is current, contract validity, tests with coverage of at least 87% | from `backend/`, see below |
| `docker` ("Docker stack + smoke test") | the `docker compose` stack with Caddy comes up (`--wait`), `tools/smoke_test.py` goes through an order over HTTPS and websocket, `backup.sh` and `restore_check.sh` work | from `backend/`, see below |
| `demo` ("One-command demo") | `./demo.sh` starts the demo without Caddy on port 8000, the smoke test, admin login over HTTP, the `/admin/reports/money/` report | from `backend/`: `./demo.sh`, then the smoke test |
| `image` ("Push backend image (GHCR)") | builds the image and pushes it to GHCR; not a check but a publication | not reproducible: `docker build backend` |
| `i18n` ("Translation keys (ru/tg/en)") | the same keys in ru/tg/en in every app; every relative link and backticked path in the docs points to an existing file | from the root: `node scripts/check-i18n.mjs`, `node scripts/check-doc-links.mjs` |
| `apps` ("App bundle (`<app>`)") | matrix `customer`, `courier`, `store`, `admin`: tokens, types, `console.*`, lint, tests, Android bundle export | from `apps/<app>/`, see below |

### `backend`

You need PostgreSQL with PostGIS (in CI the `db` service, image `postgis/postgis`, see `ci.yml`), and the packages `gdal-bin` and `gettext`. The working folder is `backend/`.

```bash
export DATABASE_URL=postgis://dastras:dastras@localhost:5432/dastras DJANGO_SECRET_KEY=ci-only-secret DJANGO_DEBUG=1
pip install -r requirements-dev.txt
ruff check .
lint-imports                 # layer boundaries (P8), contract in backend/.importlinter
python manage.py makemigrations --check --dry-run
python manage.py compilemessages --ignore=.venv
python tools/extract_enatega_ops.py --check ../apps contract
python tools/validate_contract.py
pytest --cov=apps --cov-report=term-missing:skip-covered --cov-fail-under=87
```

### `docker`

The working folder is `backend/`. In CI the "Test configuration" step writes test values to `.env`: `DJANGO_SECRET_KEY`, `JWT_SECRET`, `DJANGO_ALLOWED_HOSTS=localhost`, `DJANGO_CSRF_TRUSTED_ORIGINS`, `API_DOMAIN=localhost`, `PUBLIC_BASE_URL`, `POSTGRES_PASSWORD`, `SMS_BACKEND=console`, `PUSH_BACKEND=console`, `DASTRAS_DEMO=1`, `OTP_TEST_NUMBERS`. Locally, take `.env.example` as a base with the same replacements.

```bash
docker compose up -d --build --wait --wait-timeout 300
docker compose exec -T web python manage.py seed_demo
pip install httpx==0.28.1 websockets==17.4 graphql-core==3.3.2
python tools/smoke_test.py https://localhost --phone +992900000099 --code 123456 --insecure
! deploy/backup.sh                    # without BACKUP_RCLONE_REMOTE it must exit with an error
BACKUP_ALLOW_LOCAL_ONLY=1 deploy/backup.sh
deploy/restore_check.sh "$(ls -t backups/dastras-db-*.dump | head -1)"
```

The number and code in the smoke test match `OTP_TEST_NUMBERS` in `.env`. On failure CI prints `docker compose logs --tail 200`. Run these commands in Git Bash or WSL.

### `demo`

The working folder is `backend/`.

```bash
./demo.sh
python tools/smoke_test.py http://localhost:8000 --phone +992900000099 --code 123456
./demo.sh reset      # stop and delete the demo data
```

Admin login over HTTP and the money report are checked by the "Admin login works over plain HTTP" step (`curl` with a CSRF token, the demo account `admin`; exact commands are in `ci.yml`).

### `apps`

The working folder is `apps/<app>/`. The steps follow the CI order.

```bash
node ../../design/gen-tokens.mjs --check                         # kit tokens.ts matches design/tokens.json
npm ci --ignore-scripts --no-audit --no-fund
if [ -d patches ]; then npx patch-package --error-on-fail; fi   # install scripts are off, patches are applied explicitly
npx tsc --noEmit                                                 # except customer
npm run lint:console
npm run lint --if-present
npm test --if-present -- --ci
EXPO_PUBLIC_API_URL=https://api.example.invalid CI=1 npx expo export --platform android --output-dir .export-check
```

For `admin` there is one more step before the install, "GraphQL types are up to date (tools/codegen)": from `tools/codegen/` run `npm ci --ignore-scripts --no-audit --no-fund && npm run generate`, then `git diff --exit-code -- ../../apps/admin/lib/gql ../../apps/courier/lib/gql ../../apps/store/lib/gql` — the types of the three apps must not change. The token check runs in every matrix instance. The npm cache is taken from `apps/<app>/package-lock.json`.

Not every app has tests and lint: `customer` has no `lint` and `test` scripts, `--if-present` skips them; `tsc` does not run there.

## What does not block

- The `Lint` step in the `apps` job for `courier` and `store`: `continue-on-error: ${{ matrix.app == 'courier' || matrix.app == 'store' }}` (in `ci.yml` next to it is a `TODO`: the eslint errors are left over from Enatega). A failure of `npm run lint` in these two apps does not give a red status.
- `matrix.fail-fast: false` in the `apps` job: a failure of one app does not cancel the others, but the whole job stays red.
- `docker compose logs` in `docker` and `demo` runs only on failure (`if: failure()`) and does not affect the result.
- Which checks are required to merge a PR is not described in the repository: these are branch protection settings on GitHub.

## What CI does not do

- It does not build native apps: no `eas build`, Gradle, Xcode, iOS builds. Only `expo export --platform android` (the JS bundle) is checked.
- It does not run the apps on a device or emulator; there is no e2e for mobile screens.
- It does not publish the apps: no `eas submit`, `eas update`, store uploads. `<app>-v<version>` tags start nothing.
- It does not deploy the backend to a server and does not update staging: the image is only published to GHCR.
- It does not check anchors inside documents or external links; relative links and backticked paths are checked by `scripts/check-doc-links.mjs`.
- `CI` does not scan dependencies (see "Dependency audit"), the image and secrets, and does not run `shellcheck` and `hadolint`.
- It does not run `tools/smoke_test.py` against a real server: only against the stack inside the job.
- It does not check `design/kit` and `packages/core` in separate jobs (their `package.json` has no `test` and `lint` scripts): they are checked only through `tsc` and the tests of the apps.
- It does not compare `backend/locale/*/LC_MESSAGES/django.po` with `backend/tools/translations.py` (only `compilemessages`).

## Dependency audit

`.github/workflows/dependencies.yml` runs every Monday and on demand (Actions → "Dependency audit" → "Run workflow"), not on pull requests: a new advisory must not turn unrelated PRs red.

| Job | Fails when | Locally |
|---|---|---|
| `npm` (per app) | a **critical** advisory in a production dependency | from `apps/<app>/`: `npm audit --package-lock-only --omit=dev --audit-level=critical` |
| `python` | any advisory for `backend/requirements.txt` and what it pulls in | `pip install pip-audit==2.10.1 && pip-audit -r backend/requirements.txt --ignore-vuln CVE-2026-137940` |

- High and moderate npm advisories that remain need a new Expo SDK or another major version; do not run `npm audit fix --force`.
- A lock-file fix that changes the version of a package with native code needs a new app build: leave it for the next one.
- `CVE-2026-137940` (Pillow `ImageMath`, unused by the backend, no fixed release when added) is ignored: remove the flag once Dependabot brings a fixed Pillow.

## Backend image

The `image` job runs when `github.event_name == 'push'` (that is, on `main` and on `v*` tags), after the `docker` and `demo` jobs (`needs: [docker, demo]`). Name: `ghcr.io/<owner>/dastras-backend`. Tags are set by `docker/metadata-action`: the full commit SHA, `main` (only for the `main` branch) and the git tag name. The build context is `backend`, the layer cache is `type=gha`. The `packages: write` permission is given only to this job. How the image gets to the server: `deploy.md`, section "Releases: images, staging, production".

## What runs on tags

- `v*` — the whole workflow, including `image` with an image tag equal to the tag name.
- `<app>-v<version>` — nothing; the tag is only a marker of an app release (`docs/release.md`, the section on tags and CI). The build and submission are done manually through `eas`.

## Versions

| What | Version | Where |
|---|---|---|
| Runner | `ubuntu-24.04` | `runs-on` of every job |
| Python | 3.12 | `actions/setup-python`, `python-version` in `backend`, `docker`, `demo`; in the image, `python3.12` from Ubuntu 24.04 (`backend/Dockerfile`) |
| Node | 22 | `actions/setup-node`, `node-version` in `i18n` and `apps` |
| PostGIS for tests | the image tag of the `db` service | `ci.yml`, the `backend` job; matches `db` in `backend/docker-compose.yml` |

Action versions are pinned by SHA (rule I1) and updated by Dependabot (`.github/dependabot.yml`).
