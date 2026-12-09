# Правила инфраструктуры

Правила для всего, что запускает код вне IDE: GitHub Actions, образ бэкенда, `docker compose` с Caddy на одном VPS, сборки приложений в EAS. Каждое правило: формулировка, что сломается без него, где оно в конфигурации, как проверить. Порядок выката, откат и восстановление из бэкапа — в [`backend/docs/deploy.md`](../../backend/docs/deploy.md), релизы приложений — в [`docs/release.md`](../release.md); здесь они не повторяются. Состав job и команды запуска — в [`ci.md`](ci.md). Расхождения между правилами и файлами собраны в конце. Команды `docker compose` запускаются из `backend/`.

## I1. Actions закреплены по SHA, права минимальные

**Каждый `uses:` в `.github/workflows/` указывай по полному SHA коммита с комментарием версии. На уровне workflow права — `contents: read`; повышай их только в job, которому они нужны.**

- Почему: тег action можно переписать, и чужой код получит токен репозитория. Широкие права `GITHUB_TOKEN` увеличивают ущерб от такого сбоя.
- Где: `.github/workflows/ci.yml`, ключ `permissions` на верхнем уровне; `packages: write` только в job `image`. Обновляет SHA Dependabot (экосистема `github-actions` в `.github/dependabot.yml`).
- Как проверить: `grep -n "uses:" .github/workflows/ci.yml` — у каждой строки 40 hex-символов и `# vX.Y.Z`.

## I2. Образ: без root, без секретов, зависимости закреплены

**Образ бэкенда запускай от пользователя `app`. В образ не клади `.env`, ключи и локальные данные. Зависимости Python держи в `requirements.txt` с точными версиями `==`.**

- Почему: root в контейнере расширяет последствия взлома `web`; секрет в слое образа попадает в GHCR; плавающая версия делает образ невоспроизводимым.
- Где: `backend/Dockerfile` (`useradd --system app`, `USER app`, `pip install -r requirements.txt`); `backend/.dockerignore` (`.env`, `.env.*`, `!.env.example`, `backups/`, `media/`); `backend/requirements.txt`.
- Как проверить: `docker build backend` (то же делает job `docker`); в `requirements.txt` каждая строка с пакетом содержит `==`. Секретов в образе нет: `docker compose run --rm --no-deps web ls -a /app` не показывает `.env`.

## I3. Базовый образ и мажоры фреймворков меняются вручную

**Не принимай автоматически обновление базового образа `ubuntu` (только LTS, переход вручную) и мажорных версий Django, sentry-sdk, Expo, React Native, React. `django-unfold` держи ниже 0.111, пока образ на Python 3.12.**

- Почему: промежуточные релизы Ubuntu быстро уходят из поддержки, а 26.04 не содержит `python3.12`; мажор фреймворка ломает код, контракт и сборки приложений.
- Где: `.github/dependabot.yml`, блоки `ignore` экосистем `pip`, `docker` и четырёх `npm` (`/apps/customer`, `/apps/courier`, `/apps/store`, `/apps/admin`).
- Как проверить: на ревью PR от Dependabot; версия Python в образе и в CI одна — см. `ci.md`, раздел «Версии».

## I4. Сервис compose: перезапуск, лимит памяти, ротация логов

**Каждый долгоживущий сервис в `docker-compose.yml` имеет `restart: unless-stopped`, `mem_limit` с переменной `DASTRAS_<СЕРВИС>_MEM` и `logging: *logging`. Сервис, от которого зависят другие, имеет `healthcheck`.**

- Почему: без `mem_limit` OOM-killer выберет жертвой Postgres; без ротации логи заполнят диск; без `healthcheck` не работают `depends_on: service_healthy` и `--wait`.
- Где: `backend/docker-compose.yml`: якорь `x-logging` (5 файлов по 10 МБ), сервисы `db`, `redis`, `web`, `worker`, `beat`, `caddy`, `migrate`. `healthcheck` есть у `db`, `redis`, `web`. У `migrate` `restart: "no"` намеренно (правило I5).
- Как проверить: `docker compose config` — у каждого сервиса есть `mem_limit` и `logging`.

## I5. Миграции — отдельный одноразовый сервис

**Миграции применяй только сервисом `migrate`. `web`, `worker` и `beat` стартуют после `migrate` с `condition: service_completed_successfully`. Не запускай `migrate` внутри `web` или `worker`.**

- Почему: два воркера `uvicorn` или перезапуск контейнера запустили бы миграции одновременно. Упавший `migrate` должен остановить выкат, а не оставить работающий `web` на старой схеме.
- Где: `backend/docker-compose.yml`, сервис `migrate` (`command: python manage.py migrate --noinput`) и `depends_on` у `web`, `worker`, `beat`. Миграции только добавляющие — правило 12 в корневом [`CLAUDE.md`](../../CLAUDE.md).
- Как проверить: `docker compose ps -a` после `up -d --wait`: `migrate` в состоянии `Exited (0)`; job `docker` в CI.

## I6. `beat` ровно один

**Запускай один экземпляр `beat`. Не масштабируй его (`--scale beat=2`) и не добавляй `-B` к `worker`.**

- Почему: два планировщика дублируют периодические задачи: напоминания, heartbeat, суточную очистку.
- Где: `backend/docker-compose.yml`, сервис `beat` (расписание в одноразовом файле `/tmp/celerybeat-schedule`); `CELERY_BEAT_SCHEDULE` в `backend/config/settings.py`; раздел «Background jobs and data retention» в `deploy.md`.
- Как проверить: `docker compose ps beat` — одна строка.

## I7. Redis держит очередь: AOF и `noeviction`

**Не отключай `--appendonly` у `redis` и не меняй `--maxmemory-policy noeviction`. Поднимая `DASTRAS_REDIS_MEM`, поднимай и `--maxmemory`.**

- Почему: Redis — брокер Celery и pub/sub вебсокетов. Политика вытеснения молча удалит ключи очереди, а без AOF перезапуск теряет задачи (push, SMS, напоминания).
- Где: `backend/docker-compose.yml`, сервис `redis` (`command`, том `redisdata`, `mem_limit`).
- Как проверить: `docker compose exec redis redis-cli config get maxmemory-policy` возвращает `noeviction`; `config get appendonly` — `yes`.

## I8. Наружу открыты только 80 и 443; прокси доверяем только Caddy

**Публикуй наружу порты только у `caddy`. Не добавляй `ports` сервисам `web`, `db`, `redis`. `FORWARDED_ALLOW_IPS` равен фиксированному адресу `caddy` (`DASTRAS_PROXY_IP`).**

- Почему: запрос напрямую в `web:8000` мог бы подделать `X-Forwarded-For` и обойти лимиты входа и SMS; открытые Postgres и Redis — прямой путь к данным.
- Где: `backend/docker-compose.yml`: `caddy.ports`, `caddy.networks.default.ipv4_address`, `web.environment.FORWARDED_ALLOW_IPS`, сеть с подсетью `DASTRAS_SUBNET`; `backend/deploy/Caddyfile` (`reverse_proxy web:8000`, `request_body`). Порт 8000 публикует только `docker-compose.demo.yml` (локальный демо-стенд, правило I16).
- Как проверить: `docker compose config | grep -B3 "published"` показывает только `caddy`; CI проходит `tools/smoke_test.py` по HTTPS через Caddy.

## I9. Деплой: образ по SHA, сначала staging

**Выкатывай на сервер образ `ghcr.io/<owner>/dastras-backend:<полный SHA>` коммита `main` с зелёным CI. Сначала staging, потом прод — тот же SHA. Не выкатывай `:main`.**

- Почему: `:main` меняется под ногами, откат по нему невозможен. Образ другого коммита, чем checkout с `docker-compose.yml`, даёт несовпадение compose и кода.
- Где: job `image` в `ci.yml` (теги `type=sha,format=long`, `type=raw,value=main`, `type=ref,event=tag`); переменная `DASTRAS_IMAGE` в `backend/docker-compose.yml` (`x-app`); порядок — `deploy.md`, раздел «Deploy a tag».
- Как проверить: `docker compose images` на сервере показывает тег-SHA. Какие job ждёт `image` — см. «Известный долг».

## I10. Перед деплоем — бэкап и проверка восстановления

**Перед каждым выкатом выполни `deploy/backup.sh` и `deploy/restore_check.sh` на свежем дампе. Бэкап без копии вне сервера считается неполным; в проде не ставь `BACKUP_ALLOW_LOCAL_ONLY=1`.**

- Почему: часть миграций удаляет или отменяет строки и откату не подлежит; бэкап на том же диске пропадёт вместе с сервером; непроверенный дамп может не восстановиться.
- Где: `backend/deploy/backup.sh` (код выхода 3 без `BACKUP_RCLONE_REMOTE`; `BACKUP_ALERT_URL`, `BACKUP_PING_URL`, `BACKUP_KEEP_DAYS`), `backend/deploy/restore_check.sh`; настройки и cron — `deploy.md`, раздел «Every day».
- Как проверить: job `docker`, шаг «Backup and restore check»: без remote `backup.sh` обязан упасть, с `BACKUP_ALLOW_LOCAL_ONLY=1` пройти, и дамп проходит `restore_check.sh`.

## I11. Файлы для Linux хранятся с LF

**Скрипты, `Dockerfile`, compose-файлы, `Caddyfile` и `.env.example` держи с LF. Новый тип файла, который читается в контейнере или на сервере, добавь в `.gitattributes` с `eol=lf`.**

- Почему: CRLF после чекаута на Windows ломает `#!/usr/bin/env bash` (`bad interpreter`) и значения в `.env`.
- Где: `.gitattributes`: правила `*.sh`, `Dockerfile`, `docker-compose*.yml`, `Caddyfile`, `*.env.example`.
- Как проверить: `git ls-files --eol backend/deploy backend/Dockerfile backend/docker-compose.yml` — у всех `i/lf`.

## I12. Новая переменная окружения описана в `.env.example`

**Добавляя переменную в `backend/config/settings.py`, добавь её в `backend/.env.example` в том же PR. Значение по умолчанию безопасно для прода; для секрета «безопасного значения» нет, без него процесс не стартует.**

- Почему: непрописанная переменная всплывёт только на сервере. Слабый секрет по умолчанию уйдёт в прод незамеченным.
- Где: `backend/.env.example`; проверки старта в `settings.py` (`_require_secret` отвергает секреты короче 32 символов и начинающиеся с `change-me`; `ImproperlyConfigured` для `REDIS_URL` и `OTP_TEST_NUMBERS`). Переменные `DASTRAS_*_MEM`, `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP`, `DASTRAS_IMAGE`, `ENV_FILE` читает compose, а не Django. Правило 8 в корневом `CLAUDE.md`.
- Как проверить: `grep -n "env(\|env\.[a-z]*(" backend/config/settings.py` и сверь имена с `.env.example`; job `docker` стартует стек с `DJANGO_DEBUG=0` (значение по умолчанию).

## I13. Изменение compose, Caddy, Dockerfile проверяют job `docker` и `demo`

**Любую правку `docker-compose.yml`, `deploy/Caddyfile`, `Dockerfile`, скриптов `deploy/` проверяй job `docker` (стек с HTTPS и полный заказ) и `demo` (стек без Caddy).**

- Почему: ошибка в compose или Caddy видна только при старте стека; на сервере это простой для заказов.
- Где: `.github/workflows/ci.yml`, job `docker` (`docker compose up -d --build --wait`, `tools/smoke_test.py https://localhost ... --insecure`) и `demo` (`./demo.sh`, `smoke_test.py http://localhost:8000`).
- Как проверить: те же команды локально — в [`ci.md`](ci.md).

## I14. Теги: `v*` собирает образ бэкенда, приложения — `<app>-v<версия>`

**Тег релиза бэкенда — `v<версия>`, он собирает образ с именем тега. Тег релиза приложения — `<app>-v<версия>` (`courier-v1.0.0`), CI на него не запускается.**

- Почему: тег приложения без префикса `<app>-` запустил бы сборку и публикацию образа бэкенда.
- Где: `.github/workflows/ci.yml`, `on.push.tags: ["v*"]`; теги приложений — `docs/release.md`, раздел «Теги и CI».
- Как проверить: после `git push origin <тег>` во вкладке Actions для `courier-v1.0.0` нет запуска, для `v1.0.0` есть.

## I15. Номер сборки ведёт EAS; адрес API и ключи — в окружениях EAS

**Не меняй вручную `versionCode` и `buildNumber`. Адрес API (`EXPO_PUBLIC_API_URL`) и ключи Google Maps не пиши в код, `app.config.js` и `eas.json`: они приходят из окружений EAS `preview` и `production`. Релизная сборка принимает только `https://`.**

- Почему: два источника номера сборки дают отказ стора («versionCode уже использован»); адрес и ключ в коде утекают в репозиторий и привязывают сборку к одному серверу.
- Где: `apps/<app>/eas.json` (`cli.appVersionSource: "remote"`, `autoIncrement: true` в профиле `production`, поле `environment` в `staging` и `production`); проверка https — `apps/customer/environment.config.js` и `apps/{admin,courier,store}/environment.ts`; порядок — `docs/release.md`. `google-service-account*.json` лежит в `.gitignore` приложений.
- Как проверить: `grep -rn "appVersionSource" apps/*/eas.json` — четыре совпадения; `grep -rn "EXPO_PUBLIC_API_URL" apps/*/eas.json` пусто. CI проверяет только экспорт бандла (`EXPO_PUBLIC_API_URL=https://api.example.invalid`).

## I16. Демо-режим и фиксированные коды не попадают в прод

**Не задавай `DASTRAS_DEMO`, `OTP_TEST_NUMBERS` и `CORS_ALLOW_ALL_ORIGINS` в `.env` боевого сервера. Не поднимай прод с `docker-compose.demo.yml`.**

- Почему: известный номер и код дают вход под чужой учётной записью; демо-стек публикует порт 8000 без Caddy и открывает CORS.
- Где: `backend/config/settings.py` (`DEMO_MODE`; отказ старта при `OTP_TEST_NUMBERS` без `DEBUG` или `DASTRAS_DEMO`); `backend/docker-compose.demo.yml`; `backend/demo.sh` (свой `.env.demo`, проект `dastras-demo`).
- Как проверить: на сервере `grep -E "DASTRAS_DEMO|OTP_TEST_NUMBERS|CORS_ALLOW_ALL" backend/.env` пусто. Для staging с демо-данными `DASTRAS_DEMO=1` допустим (см. `deploy.md`).

## I17. Сервер запускает тот же тег после перезагрузки

**Держи `DASTRAS_IMAGE` в `.env` сервера, а не только в `export`. После смены тега проверь `docker compose images`.**

- Почему: без переменной `docker compose up -d` после перезагрузки или правки `.env` соберёт `dastras-backend:local` из checkout и запустит не тот код, что прошёл staging.
- Где: `backend/docker-compose.yml`, `x-app.image: ${DASTRAS_IMAGE:-dastras-backend:local}`; `deploy.md`, раздел «Deploy a tag».
- Как проверить: `docker compose images` — у `web`, `worker`, `beat`, `migrate` один и тот же тег-SHA.

## I18. Staging изолирован от прода

**Второй стек на том же сервере запускай отдельным проектом compose (`-p dastras-staging`) со своими `.env`, `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP`, `FORWARDED_ALLOW_IPS` и портами. Staging шлёт `SMS_BACKEND=console` и `PUSH_BACKEND=console`.**

- Почему: общие подсеть или тома смешают данные; настоящие SMS и push со staging уйдут клиентам.
- Где: `backend/docker-compose.yml` (`networks.default.ipam`, `caddy.networks.default.ipv4_address`), `backend/.env.example` (`DASTRAS_SUBNET`, `DASTRAS_PROXY_IP`); раздел «Staging» в `deploy.md`.
- Как проверить: `docker network ls` показывает две сети; `docker compose -p dastras-staging config | grep -E "SMS_BACKEND|PUSH_BACKEND"`.

## Известный долг

Расхождения правил с текущей конфигурацией. Брать за образец нельзя.

- I4: `worker`, `beat`, `caddy` без `healthcheck`; `migrate` без `restart: unless-stopped` (по замыслу, I5). В `Dockerfile` нет `HEALTHCHECK`, проверка есть только в compose у `web`.
- I2/I3: образы `postgis/postgis`, `redis`, `caddy` и `ubuntu` указаны тегом, не digest. Dependabot (`docker`) смотрит только `backend/Dockerfile`; образы в `docker-compose.yml` и service-контейнер `postgis/postgis` в `ci.yml` обновляются вручную. Транзитивные зависимости Python не закреплены (lock-файла нет).
- I3: в `dependabot.yml` нет `packages/core`, `design/kit` и `tools/codegen`, хотя у них свои `package.json`.
- I9: job `image` ждёт только `docker` и `demo` (не `backend`, `i18n`, `apps`), поэтому образ публикуется и при падении тестов. `concurrency.cancel-in-progress` может отменить прогон предыдущего коммита `main`, и образа для него не будет. `deploy.md` пишет, что образ появляется только после зелёного CI: это не гарантировано.
- I15: у `apps/admin/eas.json` нет секции `submit`; у остальных приложений она есть (`track: internal`).
- I11: `git ls-files --eol` показывает `backend/deploy/restore_check.sh` как `-text` (в `q()` внутри файла стоит символ возврата каретки в `tr -d`), поэтому Git не применяет к нему `eol=lf`.
- I11: `.gitattributes` не задаёт `eol=lf` для `*.yml`, кроме `docker-compose*.yml` (в том числе `.github/workflows/*.yml`), и для `*.py`.
