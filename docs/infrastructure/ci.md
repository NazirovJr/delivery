# CI

Единственный workflow — `.github/workflows/ci.yml` (имя `CI`). Правила инфраструктуры — [`rules.md`](rules.md); порядок выката и откат — [`backend/docs/deploy.md`](../../backend/docs/deploy.md), релизы приложений — [`docs/release.md`](../release.md). Здесь описано, что проверяет CI и как повторить это локально.

## Когда запускается

| Событие | Что идёт |
|---|---|
| `pull_request` (любая ветка) | все job, кроме `image` |
| `push` в `main` | все job, включая `image` |
| `push` тега `v*` | все job, включая `image`; образ получает тег с именем тега |

`concurrency` (`group: ci-${{ github.ref }}`, `cancel-in-progress: true`): новый запуск на той же ветке отменяет предыдущий, в том числе на `main`. Тег `<app>-v<версия>` (например `courier-v1.0.0`) под `v*` не подпадает, CI на него не идёт.

## Job

| Job (`name`) | Что проверяет | Локально |
|---|---|---|
| `backend` («Backend tests») | `ruff`, отсутствие забытых миграций, компиляцию переводов, актуальность `backend/contract/*`, валидность контракта, тесты с покрытием не ниже 87 % | из `backend/`, см. ниже |
| `docker` («Docker stack + smoke test») | стек `docker compose` с Caddy поднимается (`--wait`), `tools/smoke_test.py` проходит заказ по HTTPS и вебсокету, `backup.sh` и `restore_check.sh` работают | из `backend/`, см. ниже |
| `demo` («One-command demo») | `./demo.sh` поднимает демо без Caddy на порту 8000, смоук-тест, вход в админку по HTTP, отчёт `/admin/reports/money/` | из `backend/`: `./demo.sh`, затем смоук-тест |
| `image` («Push backend image (GHCR)») | собирает образ и пушит в GHCR; не проверка, а публикация | не воспроизводится: `docker build backend` |
| `i18n` («Translation keys (ru/tg/en)») | the same keys in ru/tg/en in every app; every relative link and backticked path in the docs points to an existing file | from the root: `node scripts/check-i18n.mjs`, `node scripts/check-doc-links.mjs` |
| `apps` («App bundle (`<app>`)») | матрица `customer`, `courier`, `store`, `admin`: токены, типы, `console.*`, lint, тесты, экспорт бандла Android | из `apps/<app>/`, см. ниже |

### `backend`

Нужен PostgreSQL с PostGIS (в CI — сервис `db`, образ `postgis/postgis`, см. `ci.yml`), пакеты `gdal-bin` и `gettext`. Рабочая папка — `backend/`.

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

Рабочая папка — `backend/`. В CI шаг «Test configuration» пишет в `.env` тестовые значения: `DJANGO_SECRET_KEY`, `JWT_SECRET`, `DJANGO_ALLOWED_HOSTS=localhost`, `DJANGO_CSRF_TRUSTED_ORIGINS`, `API_DOMAIN=localhost`, `PUBLIC_BASE_URL`, `POSTGRES_PASSWORD`, `SMS_BACKEND=console`, `PUSH_BACKEND=console`, `DASTRAS_DEMO=1`, `OTP_TEST_NUMBERS`. Локально возьми за основу `.env.example` с теми же заменами.

```bash
docker compose up -d --build --wait --wait-timeout 300
docker compose exec -T web python manage.py seed_demo
pip install httpx==0.28.1 websockets==17.4 graphql-core==3.3.2
python tools/smoke_test.py https://localhost --phone +992900000099 --code 123456 --insecure
! deploy/backup.sh                    # без BACKUP_RCLONE_REMOTE обязан завершиться с ошибкой
BACKUP_ALLOW_LOCAL_ONLY=1 deploy/backup.sh
deploy/restore_check.sh "$(ls -t backups/dastras-db-*.dump | head -1)"
```

Номер и код в смоук-тесте совпадают с `OTP_TEST_NUMBERS` в `.env`. При падении CI печатает `docker compose logs --tail 200`. Эти команды запускай в Git Bash или WSL.

### `demo`

Рабочая папка — `backend/`.

```bash
./demo.sh
python tools/smoke_test.py http://localhost:8000 --phone +992900000099 --code 123456
./demo.sh reset      # остановить и удалить данные демо
```

Вход в админку по HTTP и отчёт денег проверяются шагом «Admin login works over plain HTTP» (`curl` с CSRF-токеном, учётная запись демо `admin`; точные команды — в `ci.yml`).

### `apps`

Рабочая папка — `apps/<app>/`. Шаги идут в порядке CI.

```bash
node ../../design/gen-tokens.mjs --check                         # kit tokens.ts совпадает с design/tokens.json
npm ci --ignore-scripts --no-audit --no-fund
if [ -d patches ]; then npx patch-package --error-on-fail; fi   # скрипты при установке выключены, патчи применяются явно
npx tsc --noEmit                                                 # кроме customer
npm run lint:console
npm run lint --if-present
npm test --if-present -- --ci
EXPO_PUBLIC_API_URL=https://api.example.invalid CI=1 npx expo export --platform android --output-dir .export-check
```

Для `admin` перед установкой есть ещё шаг «GraphQL types are up to date (tools/codegen)»: из `tools/codegen/` выполни `npm ci --ignore-scripts --no-audit --no-fund && npm run generate`, затем `git diff --exit-code -- ../../apps/admin/lib/gql ../../apps/courier/lib/gql ../../apps/store/lib/gql` — типы трёх приложений не должны измениться. Проверка токенов идёт в каждом экземпляре матрицы. Кэш npm берётся из `apps/<app>/package-lock.json`.

Тесты и lint есть не у всех: в `customer` нет скриптов `lint` и `test`, `--if-present` их пропускает; `tsc` там не запускается.

## Что не блокирует

- Шаг `Lint` в job `apps` для `courier` и `store`: `continue-on-error: ${{ matrix.app == 'courier' || matrix.app == 'store' }}` (в `ci.yml` рядом `TODO`: ошибки eslint остались от Enatega). Падение `npm run lint` в этих двух приложениях красного статуса не даёт.
- `matrix.fail-fast: false` в job `apps`: падение одного приложения не отменяет остальные, но job целиком остаётся красным.
- `docker compose logs` в `docker` и `demo` идёт только при падении (`if: failure()`) и не влияет на результат.
- Какие проверки обязательны для слияния PR, в репозитории не описано: это настройки защиты ветки на GitHub.

## Чего CI не делает

- Не собирает нативные приложения: нет `eas build`, Gradle, Xcode, iOS-сборок. Проверяется только `expo export --platform android` (JS-бандл).
- Не запускает приложения на устройстве или эмуляторе, нет e2e мобильных экранов.
- Не публикует приложения: нет `eas submit`, `eas update`, загрузки в сторы. Теги `<app>-v<версия>` ничего не запускают.
- Не деплоит бэкенд на сервер и не обновляет staging: образ только публикуется в GHCR.
- Не проверяет Markdown-ссылки и документацию.
- Не сканирует зависимости, образ и секреты, не запускает `shellcheck` и `hadolint`.
- Не прогоняет `tools/smoke_test.py` против настоящего сервера: только против стека внутри job.
- Не проверяет `design/kit` и `packages/core` отдельными job (в их `package.json` нет скриптов `test` и `lint`): они попадают в проверку только через `tsc` и тесты приложений.
- Не сверяет `backend/locale/*/LC_MESSAGES/django.po` с `backend/tools/translations.py` (только `compilemessages`).

## Образ бэкенда

Job `image` запускается при `github.event_name == 'push'` (то есть на `main` и на тегах `v*`), после job `docker` и `demo` (`needs: [docker, demo]`). Имя: `ghcr.io/<owner>/dastras-backend`. Теги задаёт `docker/metadata-action`: полный SHA коммита, `main` (только для ветки `main`) и имя git-тега. Контекст сборки — `backend`, кэш слоёв — `type=gha`. Права `packages: write` выданы только этому job. Как образ попадает на сервер — `deploy.md`, раздел «Releases: images, staging, production».

## Что запускается по тегам

- `v*` — весь workflow, включая `image` с тегом образа, равным имени тега.
- `<app>-v<версия>` — ничего; тег лишь маркер релиза приложения (`docs/release.md`, «Теги и CI»). Сборку и отправку выполняют вручную через `eas`.

## Версии

| Что | Версия | Где |
|---|---|---|
| Runner | `ubuntu-24.04` | `runs-on` каждого job |
| Python | 3.12 | `actions/setup-python`, `python-version` в `backend`, `docker`, `demo`; в образе — `python3.12` из Ubuntu 24.04 (`backend/Dockerfile`) |
| Node | 22 | `actions/setup-node`, `node-version` в `i18n` и `apps` |
| PostGIS для тестов | тег образа сервиса `db` | `ci.yml`, job `backend`; совпадает с `db` в `backend/docker-compose.yml` |

Версии Actions закреплены по SHA (правило I1), их обновляет Dependabot (`.github/dependabot.yml`).
