# Окружения и переменные

Пять окружений бэкенда и приложений, единая таблица переменных и то, что должно совпадать или различаться между окружениями. Правила — [`rules.md`](rules.md) (ссылки вида I16), job CI — [`ci.md`](ci.md), выкат и откат — [`backend/docs/deploy.md`](../../backend/docs/deploy.md), релизы приложений — [`docs/release.md`](../release.md). Команды `docker compose` запускаются из `backend/`.

## Пять окружений

| | Локально | Demo | CI | Staging | Production |
|---|---|---|---|---|---|
| Чем поднимается | `uvicorn config.asgi:application --reload --port 8000` с локальными PostgreSQL/PostGIS и Redis (`backend/README.md`) | `backend/demo.sh` | job `backend`: `pytest` против service-контейнера; job `docker`: compose; job `demo`: `demo.sh` | `docker compose` на сервере, проект `dastras-staging`, образ по SHA | `docker compose` на сервере, образ по SHA |
| Compose-файлы | нет | `docker-compose.yml` + `docker-compose.demo.yml`, проект `dastras-demo`, `--env-file .env.demo` | `docker`: только `docker-compose.yml`; `demo`: как demo | только `docker-compose.yml` | только `docker-compose.yml` |
| `DJANGO_DEBUG` | `1` | `0` | `backend`: `1`; `docker`: не задан (`0`) | `0` | `0` |
| `DASTRAS_DEMO` | не нужен (хватает `DEBUG`) | `1` | `docker`: `1`; `backend`: нет | `1` только если нужны демо-данные | не задаётся (I16) |
| SMS | `SMS_BACKEND=console`: код в логе | `console`; фиксированный код для `OTP_TEST_NUMBERS` | `console` | `console` (I18) | `osonsms` или `failover`; `console` допустим, пока не подключён SMS-аккаунт |
| Push | `PUSH_BACKEND=console` | `console` | `console` | `console` (I18) | `expo` |
| Caddy и HTTPS | нет, HTTP | нет: сервис `caddy` в профиле `https`, порт 8000 открыт | `docker`: есть, `API_DOMAIN=localhost`, сертификат самоподписанный (смоук-тест с `--insecure`); `demo`: нет | есть, свой домен | есть, боевой домен, сертификат Caddy выпускает сам |
| Redis | необязателен: без `REDIS_URL` Celery работает inline (разрешено только при `DEBUG`) | сервис `redis` | `backend`: нет; `docker`: сервис `redis` | сервис `redis` | сервис `redis` |
| Данные | пустая база; `manage.py seed_demo` | `seed_demo --full` при каждом `./demo.sh`; `./demo.sh reset` удаляет тома | `docker`: `seed_demo`; `backend`: фикстуры тестов | пустая база или `seed_demo` при `DASTRAS_DEMO=1`; `createsuperuser` | боевые, настраиваются в админке (`deploy.md`, раздел 4) |

Дополнительно:

- Локально `.env` создают копией `.env.example`; с `DEBUG` секреты могут быть слабыми, CORS открыт (`CORS_ALLOW_ALL_ORIGINS` по умолчанию равен `DEBUG`), логи в текстовом формате.
- `demo.sh` сам пишет `.env.demo` со случайными секретами и `DJANGO_ALLOWED_HOSTS=*`, `SECURE_COOKIES=0`, `CORS_ALLOW_ALL_ORIGINS=1`. Этот файл только для демо. Боевой стенд так не поднимать (I16).
- Staging на том же сервере, что и production, получает свою подсеть и свой адрес Caddy (I18); на отдельном сервере — стандартные значения.
- Приложения берут адрес API по профилям EAS, см. «Переменные приложений».

## Переменные бэкенда

Колонки: «Где» — `settings.py` (читает Django, все процессы: `web`, `worker`, `beat`, `migrate`) либо файл, который её читает вместо Django. «Обяз.» — обязательна ли вне `DEBUG`: «да» — процесс не стартует или не работает без неё, «нет» — есть безопасное значение по умолчанию. Значений секретов в документе нет. Окружение: Л — локально, Д — demo, CI, С — staging, П — production. Переменные, которые есть в `.env.example`, помечены `*`.

### Ядро и безопасность

| Имя | Где | Обяз. | По умолчанию и смысл | Различается |
|---|---|---|---|---|
| `DJANGO_DEBUG`* | `settings.py` | нет | `0`. Включает слабые dev-секреты, inline Celery, открытый CORS, текстовые логи | `1` в Л и `backend`; `0` везде, где есть сервер |
| `DASTRAS_DEMO` | `settings.py`; `docker-compose.demo.yml` | нет | `0`. Разрешает `OTP_TEST_NUMBERS` и `seed_demo` вне `DEBUG` | `1` в Д, `docker`, при желании в С; не в П |
| `DJANGO_SECRET_KEY`* | `settings.py` | да | пусто. 32+ символа, не `change-me…`/`dev-insecure…`; иначе `ImproperlyConfigured` | свой в каждом окружении (I16, I18) |
| `JWT_SECRET`* | `settings.py` | да | пусто. Те же требования и **не равен** `DJANGO_SECRET_KEY` | свой в каждом окружении |
| `DJANGO_ALLOWED_HOSTS`* | `settings.py` | да по факту | `localhost,127.0.0.1`; `localhost` и `127.0.0.1` добавляются всегда (для healthcheck `web`) | домен окружения; `*` в Д |
| `DJANGO_CSRF_TRUSTED_ORIGINS`* | `settings.py` | да по факту | пусто. Нужен `https://<домен>`, иначе вход в админку по HTTPS отвергается | домен окружения |
| `SECURE_COOKIES` | `settings.py` | нет | `не DEBUG`. Cookies сессии и CSRF только по HTTPS | `0` в Д (HTTP) |
| `BEHIND_PROXY` | `settings.py` | нет | `1`. Доверять `X-Forwarded-Proto` от прокси | не меняется |
| `SECURE_HSTS_SECONDS`* | `settings.py` | нет | `0` (выключено). `31536000` в проде, когда HTTPS заведомо работает | П: включён; Д, Л: `0` |
| `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD` | `settings.py` | нет | `0`. Расширения HSTS | П по решению владельца |
| `SECURE_SSL_REDIRECT`* | `settings.py` | нет | `0`. Редирект на HTTPS; `/health` и `/livez` исключены | П: `1`; Д: `0` |
| `CORS_ALLOWED_ORIGINS`* | `settings.py` | нет | пусто. Нужен только для веб-сборок приложений: нативные не шлют `Origin` | по окружению |
| `CORS_ALLOW_ALL_ORIGINS` | `settings.py`; `docker-compose.demo.yml` | нет | равен `DEBUG`. Открыть CORS для всех | `1` в Д; не в П (I16) |
| `FORWARDED_ALLOW_IPS`* | `docker-compose.yml` (сервис `web`; читает `uvicorn`) | нет | `172.29.77.10`: адрес `caddy`. Только от него верим `X-Forwarded-For` | `127.0.0.1` в Д; в С на том же сервере равен `DASTRAS_PROXY_IP` (I8, I18) |

### База, Redis, Celery

| Имя | Где | Обяз. | По умолчанию и смысл | Различается |
|---|---|---|---|---|
| `DATABASE_URL`* | `settings.py`; в compose собирается из `POSTGRES_PASSWORD` для `migrate`, `web`, `worker`, `beat` | нет | `postgis://dastras:dastras@localhost:5432/dastras`. В compose задан сервисом, в `.env` не пишется | Л и `backend`: свой адрес |
| `DB_CONN_MAX_AGE` | `settings.py` | нет | `60` секунд жизни соединения | не меняется |
| `POSTGRES_PASSWORD`* | `docker-compose.yml` (`db` и `DATABASE_URL`) | да | без значения `docker compose` не стартует | свой в каждом окружении |
| `REDIS_URL`* | `settings.py`; в compose задан сервисом (`redis://redis:6379/0`) | да | пусто: кэш в памяти процесса, Celery inline, лимиты и живые обновления на процесс. Вне `DEBUG` без неё старта нет (см. `ALLOW_CELERY_EAGER`) | Л: свой Redis или пусто |
| `CELERY_BROKER_URL` | `settings.py` | нет | `REDIS_URL`, иначе `memory://` | не меняется |
| `CELERY_TASK_ALWAYS_EAGER` | `settings.py` | нет | `1`, если нет `REDIS_URL`: задачи выполняются в процессе `web` | `1` только в Л и `backend` |
| `ALLOW_CELERY_EAGER` | `settings.py` | нет | `0`. Разрешает inline Celery вне `DEBUG` | не задавать вне тестов |
| `DASTRAS_IMAGE` | `docker-compose.yml` (`x-app`) | да на сервере | `dastras-backend:local`: сборка из checkout. На сервере — `ghcr.io/<owner>/dastras-backend:<SHA>` (I9, I17) | Д, CI, Л: сборка; С и П: тег |
| `ENV_FILE` | `docker-compose.yml` (`x-app`) | нет | `.env`. Файл переменных для контейнеров | `.env.demo` в Д |
| `DASTRAS_DB_MEM`, `DASTRAS_REDIS_MEM`, `DASTRAS_WEB_MEM`, `DASTRAS_WORKER_MEM`, `DASTRAS_BEAT_MEM`, `DASTRAS_CADDY_MEM`, `DASTRAS_MIGRATE_MEM` | `docker-compose.yml` | нет | `mem_limit` сервиса: `1g`, `320m`, `768m`, `512m`, `256m`, `128m`, `512m`. Поднимая Redis, поднимай и `--maxmemory` (I7) | на большем сервере |
| `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP` | `docker-compose.yml` | нет | `172.29.77.0/24` и `172.29.77.10`. Подсеть проекта и фиксированный адрес `caddy` | второй стек на том же сервере: другие (I18) |
| `API_DOMAIN`* | `docker-compose.yml` (`caddy`; Caddyfile `{$API_DOMAIN}`) | да по факту | `localhost`: Caddy выпустит сертификат для `localhost` | домен окружения |

### Публичные адреса и медиа

| Имя | Где | Обяз. | По умолчанию и смысл | Различается |
|---|---|---|---|---|
| `PUBLIC_BASE_URL`* | `settings.py` | да по факту | пусто. Адрес сервера для ссылок на медиа в ответах API | `https://<домен>`; `http://localhost:8000` в Д |
| `MEDIA_URL`, `MEDIA_ROOT` | `settings.py` | нет | `/media/` и `<backend>/media`. В compose медиа лежат в томе `media` (`/app/media`), Caddy отдаёт `/media/*` | не меняется |
| `GOOGLE_MAPS_SERVER_API_KEY`* | `settings.py` | нет | пусто: прокси `/maps` Google не вызывает, обратное геокодирование отвечает по зонам | серверный ключ, отдельный от ключей приложений |
| `GOOGLE_MAPS_TIMEOUT` | `settings.py` | нет | `5.0` секунд | не меняется |

### Вход, токены, SMS, push

| Имя | Где | Обяз. | По умолчанию и смысл | Различается |
|---|---|---|---|---|
| `JWT_ACCESS_TTL_STAFF_MINUTES`, `JWT_ACCESS_TTL_DAYS`, `JWT_REFRESH_TTL_DAYS`, `PUBLIC_TOKEN_TTL_HOURS` | `settings.py` | нет | `15` мин для сотрудников офиса, `1` день, `30` дней (скользящий), `12` часов | не меняются |
| `SMS_BACKEND`* | `settings.py` | нет | `console` (код в лог). Также `osonsms`, `budgetsms`, `failover` (OsonSMS, затем BudgetSMS) | `console` во всём, кроме П |
| `SMS_SENDER`* | `settings.py` | нет | `Dastras` | не меняется |
| `OSONSMS_LOGIN`*, `OSONSMS_TOKEN`* | `settings.py` | да при `osonsms`/`failover` | пусто | только П |
| `OSONSMS_BASE_URL` | `settings.py` | нет | `https://api.osonsms.com` | не меняется |
| `BUDGETSMS_USERNAME`*, `BUDGETSMS_USERID`*, `BUDGETSMS_HANDLE`* | `settings.py` | да при `budgetsms`/`failover` | пусто | только П |
| `OTP_LENGTH`, `OTP_TTL_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS_PER_WINDOW`, `OTP_SEND_WINDOW_MINUTES` | `settings.py` | нет | `6`, `5`, `5`, `3`, `10`: длина кода, срок, попытки ввода, отправки за окно, длина окна | не меняются |
| `OTP_TEST_NUMBERS`* | `settings.py` | нет | пусто. Формат `+992…:код`. Без `DEBUG` или `DASTRAS_DEMO` процесс не стартует (I16) | Д, `docker`: одно тестовое число; С: не нужны; П: запрещены |
| `PUSH_BACKEND`* | `settings.py` | нет | `console` (в лог). Или `expo` | `expo` только в П |
| `EXPO_ACCESS_TOKEN`* | `settings.py` | нет | пусто: запросы к Expo идут без заголовка `Authorization`; с токеном уходят как `Bearer` | только П |

### Лимиты, логи, мониторинг

| Имя | Где | Обяз. | По умолчанию и смысл | Различается |
|---|---|---|---|---|
| `THROTTLE_GRAPHQL_PER_MINUTE`* | `settings.py` | нет | `600` запросов в минуту на адрес | не меняется |
| `THROTTLE_REFRESH_PER_15MIN` | `settings.py` | нет | `120` обновлений токена за 15 минут на адрес | не меняется |
| `THROTTLE_ADMIN_LOGIN_PER_5MIN`* | `settings.py` | нет | `10` попыток входа в админку за 5 минут | не меняется |
| `GRAPHQL_WS_MAX_SUBSCRIPTIONS`, `GRAPHQL_WS_QUEUE_SIZE` | `settings.py` | нет | `20` подписок на соединение, `100` сообщений в очереди подписки | не меняются |
| `MAX_PAGE_SIZE`, `MAX_FEED_SIZE`, `OFFICE_LIST_CAP` | `settings.py` | нет | `100`, `200`, `500`: потолки списков GraphQL | не меняются |
| `UNASSIGNED_ALERT_MAX` | `settings.py` | нет | `6` напоминаний «нет курьера» на заказ | не меняется |
| `OTP_RETENTION_DAYS`, `NOTIFICATION_RETENTION_DAYS` | `settings.py` | нет | `7` и `90` дней хранения (`deploy.md`, «Background jobs and data retention») | не меняются |
| `LOG_FORMAT`* | `settings.py` | нет | `json`, при `DEBUG` — `text` | `text` в Л |
| `LOG_LEVEL`* | `settings.py` | нет | `INFO` | `DEBUG` разово при разборе |
| `SENTRY_DSN`* | `settings.py` | нет | пусто: Sentry выключен | свой проект на окружение или пусто |
| `SENTRY_ENVIRONMENT`*, `SENTRY_RELEASE`*, `SENTRY_TRACES_SAMPLE_RATE`* | `settings.py` | нет | пусто, пусто, `0.0` | `SENTRY_ENVIRONMENT` отличает С от П |
| `HEARTBEAT_PING_URL`* | `settings.py` | нет | пусто: heartbeat выключен. Пингует задача `heartbeat` каждые 5 минут | свой URL на окружение |
| `STUCK_ORDERS_PING_URL`* | `check_stuck_orders` (`apps/core/management/commands/`) | нет | пусто. Читается процессом команды, а не `settings.py`; из cron на хосте передавай `--ping-url` | свой URL на окружение |

### Скрипты `deploy/` (cron хоста, контейнеры их не читают)

| Имя | Где | Обяз. | По умолчанию и смысл | Различается |
|---|---|---|---|---|
| `BACKUP_RCLONE_REMOTE`* | `deploy/backup.sh` | да в П и С | пусто: бэкап неполный, код выхода 3 (I10) | П: настоящий remote |
| `BACKUP_ALLOW_LOCAL_ONLY` | `deploy/backup.sh` | нет | не задан. `1` принимает бэкап без remote | CI, тестовый стенд; в П не задавать |
| `BACKUP_ALERT_URL`*, `BACKUP_PING_URL`* | `deploy/backup.sh` | нет | пусто. POST при сбое; GET при успехе (и `/fail`) | свой URL на окружение |
| `BACKUP_KEEP_DAYS`* | `deploy/backup.sh` | нет | `14` дней (локально и на remote) | не меняется |
| `BACKUP_DIR`, `BACKUP_DB_USER`, `BACKUP_DB_NAME`, `BACKEND_DIR`, `COMPOSE` | `deploy/backup.sh`, `deploy/restore_check.sh` | нет | `<backend>/backups`, `dastras`, `dastras`, папка скрипта, `docker compose`. `COMPOSE` нужен, если стек запущен с `-p`, `--env-file` или `-f` | С на одном сервере с П: `COMPOSE="docker compose -p dastras-staging"` |

## Переменные приложений

`EXPO_PUBLIC_*` вшиваются в JS-бандл при сборке и видны любому, кто распаковал приложение: секретов там нет. Читаются в `apps/customer/environment.config.js` и `environment.js`, в `apps/{admin,courier,store}/environment.ts`, ключи карт — в `packages/core/maps-config.js` и `app.config.js` приложений. Переменные без префикса (`EAS_PROJECT_ID`, `EAS_OWNER`, `APPLE_TEAM_ID`, `GOOGLE_MAPS_API_KEY`) читает только `app.config.js` при сборке.

| Имя | Где читается | Смысл и значение при отсутствии |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `environment.*` всех четырёх приложений | Адрес бэкенда без `/graphql`. Без значения в dev-сборке (`__DEV__`) берётся `http://localhost:8000`. В релизной сборке без значения или без `https://` приложение при запуске бросает ошибку |
| `EXPO_PUBLIC_ALLOW_HTTP_API` | `environment.*` | `1` разрешает `http://` в релизной сборке (локальный бэкенд). В EAS не задавать |
| `EXPO_PUBLIC_GRAPHQL_URL`, `EXPO_PUBLIC_WS_GRAPHQL_URL`, `EXPO_PUBLIC_SINGLE_VENDOR_GRAPHQL_URL`, `EXPO_PUBLIC_SINGLE_VENDOR_WS_GRAPHQL_URL` | `courier`, `store` (`environment.ts`) | Переопределяют адреса. По умолчанию `<API_URL>/graphql` и `ws…/graphql`; одиночный режим тоже уходит на наш API |
| `EXPO_PUBLIC_VENDOR_MODE` | `courier`, `store` (`lib/mode/`) | `MULTI`; значение задано в каждом профиле `eas.json` |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID`, `…_IOS` | `app.config.js`, `environment.*`, `packages/core/maps-config.js` | Ключи карт. Без Android-ключа сборки `staging` и `production` падают; локально предупреждение и текстовая замена карты (`docs/release.md`, «Ключ Google Maps») |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `…_ANDROID_CLIENT_ID`, `…_IOS_CLIENT_ID`, `…_IOS_REVERSED_CLIENT_ID` | `customer` (`environment.js`, `app.config.js`) | Вход через Google; без `WEB` и платформенного id экран регистрации не запускает вход через Google (`useCreateAccount.*.js`) |
| `EXPO_PUBLIC_SENTRY_DSN` | `courier`, `admin` | Пусто — отправки нет |
| `EXPO_PUBLIC_WEBSITE_URL`, `EXPO_PUBLIC_IOS_APP_STORE_ID` | `customer` | Ссылки «О нас», «Условия», «Приватность»; id приложения для принудительного обновления |
| `APP_ENV` | `customer` (`eas.json`, `app.config.js`) | `development`, `staging`, `production`; задан в `env` профиля |
| `EAS_PROJECT_ID`, `EAS_OWNER`, `APPLE_TEAM_ID` | `app.config.js` | Идентификаторы EAS и Apple; не секреты, но не в коде (`docs/release.md`, «Нужно один раз») |

### Откуда значения в профилях EAS

| Профиль в `eas.json` | Окружение EAS (`environment`) | Адрес API | Назначение |
|---|---|---|---|
| `development` | не задано | из локального `.env` приложения (`.env.example` → `http://localhost:8000` или адрес компьютера в Wi-Fi); в `eas.json` только `EXPO_PUBLIC_VENDOR_MODE` / `APP_ENV` | dev-клиент (APK), канал `development` |
| `staging` | `preview` | из окружения EAS `preview`; адрес staging-сервера | APK для проверки, канал `staging` |
| `production` | `production` | из окружения EAS `production`; боевой адрес | AAB в стор, `autoIncrement` |

Окружение EAS с именем `preview` питает профиль `staging`. Адрес и ключи создаются командой `eas env:create` (`docs/release.md`) и в `eas.json` и код не пишутся (I15). Профиль `staging` нацеливай на staging-сервер (бэкенд с `console` для SMS и push, I18): иначе тестовая сборка пойдёт в боевую базу. CI проверяет только экспорт бандла с `EXPO_PUBLIC_API_URL=https://api.example.invalid`.

## Что совпадает и что различается

Должно **совпадать** во всех окружениях, иначе проверка на staging ничего не доказывает:

- Образ бэкенда: staging и production получают один и тот же `ghcr.io/<owner>/dastras-backend:<SHA>` (I9).
- Версии служб в `docker-compose.yml` (`postgis/postgis:16-3.4`, `redis:7-alpine`, `caddy:2`), версия Python, `Caddyfile`, лимиты `mem_limit` на сопоставимом сервере.
- Набор переменных: каждая переменная из `settings.py` описана в `.env.example` (I12); в С и П задаются одни и те же имена.
- Расписание `CELERY_BEAT_SCHEDULE`, лимиты `THROTTLE_*`, `OTP_*`, `JWT_*`: значения по умолчанию не переопределяются выборочно в одном окружении.
- Контракт GraphQL: приложение любой сборки работает с бэкендом любого окружения (правило 1 корневого [`CLAUDE.md`](../../CLAUDE.md)).

Обязано **различаться** (I16–I18):

- `DJANGO_SECRET_KEY`, `JWT_SECRET`, `POSTGRES_PASSWORD`, пароль админа: у каждого окружения свои; утечка из staging не должна открывать production.
- Домен: `API_DOMAIN`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`, `PUBLIC_BASE_URL`.
- SMS и push: настоящие только в production (`SMS_BACKEND`, `PUSH_BACKEND`, ключи провайдеров); staging шлёт `console`.
- Подсеть, адрес `caddy`, `FORWARDED_ALLOW_IPS`, порты и имя проекта compose, если staging на одном сервере с production.
- Тома `pgdata`, `redisdata`, `media`, `caddy_data` не общие: отдельный проект compose даёт отдельные тома.
- `DASTRAS_DEMO` и `OTP_TEST_NUMBERS`: не в production; в staging допустимы только для демо-данных.
- Адреса мониторинга (`HEARTBEAT_PING_URL`, `STUCK_ORDERS_PING_URL`, `BACKUP_*_URL`) и `SENTRY_DSN`/`SENTRY_ENVIRONMENT`: чтобы сигнал со staging не гасил тревогу production.

## Известный долг

- Переменные из `settings.py`, которых нет в `.env.example` (нарушение I12): `DASTRAS_DEMO` (упомянута только в комментарии), `SECURE_COOKIES`, `BEHIND_PROXY`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`, `DB_CONN_MAX_AGE`, `MEDIA_URL`, `MEDIA_ROOT`, `CORS_ALLOW_ALL_ORIGINS`, `GOOGLE_MAPS_TIMEOUT`, `CELERY_BROKER_URL`, `CELERY_TASK_ALWAYS_EAGER`, `ALLOW_CELERY_EAGER`, `UNASSIGNED_ALERT_MAX`, `OTP_RETENTION_DAYS`, `NOTIFICATION_RETENTION_DAYS`, `JWT_ACCESS_TTL_STAFF_MINUTES`, `JWT_ACCESS_TTL_DAYS`, `JWT_REFRESH_TTL_DAYS`, `PUBLIC_TOKEN_TTL_HOURS`, `OSONSMS_BASE_URL`, `OTP_LENGTH`, `OTP_TTL_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS_PER_WINDOW`, `OTP_SEND_WINDOW_MINUTES`, `GRAPHQL_WS_MAX_SUBSCRIPTIONS`, `GRAPHQL_WS_QUEUE_SIZE`, `THROTTLE_REFRESH_PER_15MIN`, `MAX_PAGE_SIZE`, `MAX_FEED_SIZE`, `OFFICE_LIST_CAP`. Их значения по умолчанию описаны в этом документе.
- Переменные из `.env.example`, которые `settings.py` не читает: `API_DOMAIN`, `POSTGRES_PASSWORD`, `FORWARDED_ALLOW_IPS`, `DASTRAS_SUBNET`, `DASTRAS_PROXY_IP` (compose, `uvicorn`), `BACKUP_RCLONE_REMOTE`, `BACKUP_ALERT_URL`, `BACKUP_PING_URL`, `BACKUP_KEEP_DAYS` (скрипт `backup.sh`), `STUCK_ORDERS_PING_URL` (команда `check_stuck_orders`). Это не ошибка, но файл смешивает три потребителя. В `.env.example` нет и `DASTRAS_*_MEM`, `DASTRAS_IMAGE`, `ENV_FILE`, `BACKUP_ALLOW_LOCAL_ONLY`: их описывает `deploy.md`.
- `.env.example` задаёт `POSTGRES_PASSWORD=change-me`: compose не проверяет его слабость, в отличие от секретов Django.
- Комментарий в `.env.example` пишет, что Sentry шлёт события из `web` и `worker`; `beat` читает тот же `.env` и тоже отправляет (`deploy.md`).
- `eas.json` приложений не единообразны: `courier` и `store` задают `EXPO_PUBLIC_VENDOR_MODE`, `customer` — `APP_ENV`, `admin` — ни того ни другого, а у `admin` нет секции `submit`. Не копируй профиль из одного приложения в другое без сверки.
- У `apps/customer` нет `environment.ts`: проверка `https://` лежит в `environment.config.js` и ориентируется на `NODE_ENV`, а не на `__DEV__`, как в остальных трёх.
