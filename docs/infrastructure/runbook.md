# Runbook: что делать, когда сломалось

Формат: симптом, проверка, действие, чего делать нельзя. Для дежурного и для агента с доступом к серверу. Все команды `docker compose` запускаются на сервере из `backend/` боевого стека (`/srv/delivery/backend`); staging — из своей папки или с `-p dastras-staging`. Правила — [`rules.md`](rules.md) (I1…I18), переменные — [`environments.md`](environments.md), выкат, откат и восстановление — [`backend/docs/deploy.md`](../../backend/docs/deploy.md).

## Прежде чем что-то менять на сервере

1. Сделай бэкап: `deploy/backup.sh`; убедись, что он завершился с кодом 0 (код 3 — копии вне сервера нет, I10). Дамп проверяет `deploy/restore_check.sh <файл>`.
2. Перед правкой `.env` сохрани копию (`cp .env .env.bak-$(date +%Y%m%d-%H%M)`); правь только нужную строку. Секреты в чат и логи не копируй.
3. Сначала читай: `docker compose ps -a`, `docker compose logs --since 30m <сервис>`. Перезапуск без причины стирает улики и обрывает вебсокеты.
4. Только с явного разрешения владельца, письменно в этой задаче: `docker compose down -v`, `docker volume rm`, `docker system prune --volumes`, `FLUSHALL`/`FLUSHDB` в Redis, `DROP DATABASE`, восстановление из дампа поверх боевой базы, откат миграций, правка строк в БД руками, смена `DJANGO_SECRET_KEY` или `JWT_SECRET` (разлогинит всех).
5. Не запускай второй `beat` и не добавляй `-B` к `worker` (I6). Не публикуй порт 8000 (I8).
6. Записывай, что сделал и во сколько: для разбора и для следующего дежурного.

## Где смотреть

- Логи: `docker compose logs -f --since 15m web worker beat`; отдельно `migrate`, `db`, `redis`, `caddy`. Формат — JSON, по строке на объект (`ts`, `level`, `logger`, `msg`, `request_id`, `exc`); ротация 5 файлов по 10 МБ на контейнер.
- Request id: каждый ответ несёт заголовок `X-Request-ID`. Задачи, поставленные из запроса, пишут тот же id в `worker`: `docker compose logs --since 24h web worker | grep <id>`.
- Sentry (если задан `SENTRY_DSN`): события с тегом `request_id`.
- Состояние: `docker compose ps -a`, `docker compose images` (какой тег запущен), `docker stats --no-stream`.

## `/health` красный или сайт недоступен

Эндпоинтов здоровья два (`backend/apps/api/views.py`, маршруты в `config/urls.py`):

| Эндпоинт | Что проверяет | Ответ |
|---|---|---|
| `GET /livez` | процесс отвечает; больше ничего. По нему работает healthcheck `web` | `200 {"ok": true}` |
| `GET /health` | БД (`SELECT 1`) и, если задан `REDIS_URL`, Redis (`PING`) | `200 {"ok": true}` или `503 {"ok": false, "failed": ["db"\|"redis"]}` |

Оба исключены из HTTPS-редиректа. Внешний монитор смотрит на `/health`; доступность Celery и застрявшие заказы отслеживают отдельные сигналы (`deploy.md`, раздел «Monitoring»).

- Проверка: `curl -s -w ' %{http_code}\n' https://<домен>/health`. Изнутри: `docker compose exec -T web python -c "import urllib.request as u; print(u.urlopen('http://localhost:8000/health').read())"` (при 503 Python покажет `HTTPError`).
- Нет ответа вообще: `docker compose ps -a`; `caddy` и `web` должны быть `Up`, `web` — `healthy`. Затем `docker compose logs --since 15m caddy web`.
- `failed: ["db"]`: `docker compose ps db`, `docker compose logs --since 15m db`, `docker compose exec -T db pg_isready -U dastras -d dastras`. Часто это диск (см. ниже) или нехватка памяти: `docker stats --no-stream`, `docker inspect -f '{{.State.OOMKilled}}' <контейнер>`.
- `failed: ["redis"]`: раздел «Redis».
- `web` не `healthy` или перезапускается: `docker compose logs --tail 100 web`. Старт отвергают настройки (`ImproperlyConfigured`: слабые или совпадающие `DJANGO_SECRET_KEY`/`JWT_SECRET`, `OTP_TEST_NUMBERS` без `DASTRAS_DEMO`, нет `REDIS_URL`): исправь `.env` (с копией) и `docker compose up -d --wait`.
- Действие: перезапуск упавшего сервиса `docker compose restart <сервис>`; после смены `.env` — `docker compose up -d --wait`.
- Нельзя: публиковать 8000 «чтобы проверить»; запускать `docker compose down -v`; выкатывать новую версию как лечение, пока причина неизвестна.
- Ошибки 429 у всех клиентов сразу: лимиты считаются по адресу клиента, а `FORWARDED_ALLOW_IPS` у `web` должен совпадать с адресом `caddy` (`DASTRAS_PROXY_IP`, по умолчанию `172.29.77.10`). Сверь `docker compose config | grep -E "FORWARDED_ALLOW_IPS|ipv4_address"` (I8).

## Заказы застряли в статусе

- Проверка: `docker compose exec -T web python manage.py check_stuck_orders`. Код выхода 1 и список заказов: `PENDING` дольше 15 минут (заведение не ответило), `ACCEPTED` без курьера дольше 20, `ASSIGNED`/`PICKED` без смены статуса дольше 90. Пороги — `--pending-minutes`, `--accepted-minutes`, `--transit-minutes`. Команда читает только БД и работает при упавших Redis и Celery.
- Если застряло много заказов сразу, виновата инфраструктура, а не люди: `docker compose ps worker beat redis`, `docker compose logs --since 30m worker beat`. Напоминания и SMS заведению ставят задачи Celery; раз в минуту `beat` пересоздаёт потерянные (`sweep_reminders_task`).
- Если один заказ: открой его в офисе или админке (`docs/office.md`), смотри журнал событий, позвони заведению или курьеру. «Нет курьера» — напоминание офису повторяется до `UNASSIGNED_ALERT_MAX` раз.
- Действие: смена статуса, переназначение курьера и отмена — только через офис или админку: они вызывают функции `backend/apps/orders/services.py` (блокировка, проверка перехода, событие, кошелёк). Если `worker` или `beat` лежали — подними (`docker compose up -d --wait`), через минуту `beat` досрочно подберёт напоминания.
- Нельзя: `UPDATE orders_order SET order_status…` или правка через `manage.py shell` в обход `services.py` (правило 2 корневого [`CLAUDE.md`](../../CLAUDE.md)): пропускаются блокировка, события и кошелёк. Запускать второй `beat`. Чистить Redis «чтобы пересоздать напоминания».

## Push не уходят

- Проверка 1, режим: `grep PUSH_BACKEND .env`. `console` пишет `PUSH …` в лог и никуда не отправляет: на staging так и задумано (I18), на проде это ошибка конфигурации.
- Проверка 2, логи: `docker compose logs --since 30m worker | grep -i push`. Строки `push batch of N failed` — сбой Expo (сеть, лимит, токен); `could not queue push` — не удалось поставить задачу (Redis). Задача `send_pushes_task` повторяется до 5 раз с нарастающей паузой.
- Проверка 3, очередь: раздел «Redis». Если `worker` не `Up`, push копятся в очереди и уйдут после его старта.
- Проверка 4, адресат: приложение зарегистрировало Expo push-токен пользователя; у курьера и заведения канал `new-order` и звук `beep3.mp3` (правило 10).
- Действие: `PUSH_BACKEND=expo` и при необходимости `EXPO_ACCESS_TOKEN` в `.env` (с копией), затем `docker compose up -d --wait`.
- Нельзя: на staging включать `expo` (уйдёт настоящим клиентам, I18). Отправлять push из `shell` при живых клиентах.

## SMS не уходят (нет кодов входа)

- Проверка 1, режим: `grep -E "SMS_BACKEND|OSONSMS|BUDGETSMS" .env | sed 's/=.*/=…/'` (значения не показывай). `console` печатает `SMS to <номер>: <текст>` в лог вместо отправки: `docker compose logs --since 10m web worker | grep "SMS to"`.
- Проверка 2, сбой провайдера: `docker compose logs --since 30m web worker | grep -i "sms via"`; строка `SMS via <провайдер> failed` — ответ провайдера; при `failover` затем идёт второй провайдер, и ошибка выбрасывается, если упали оба. Проверь баланс и логин/токен в кабинете провайдера.
- Проверка 3, лимиты: клиент получил отказ «слишком много» — `OTP_MAX_SENDS_PER_WINDOW` (3 за `OTP_SEND_WINDOW_MINUTES`, 10) и `OTP_MAX_ATTEMPTS` (5 попыток ввода). Это защита, не сбой. Коды хранятся `OTP_RETENTION_DAYS` (7).
- Действие: исправить ключи в `.env` (с копией), `docker compose up -d --wait`. Временный обход при сбое одного провайдера: `SMS_BACKEND=failover` (нужны ключи обоих).
- Нельзя: включать `OTP_TEST_NUMBERS` в проде: сервер не стартует, а будучи обойдённым, даст вход любому (I16). Включать `DASTRAS_DEMO=1` как обход.

## `migrate` упал при выкате

- Проверка: `docker compose ps -a` (`migrate` не `Exited (0)`), `docker compose logs migrate`. Пока `migrate` не завершился с 0, `web`, `worker` и `beat` не стартуют (I5): сайт может работать на старом контейнере или лежать, смотри `docker compose ps`.
- Причины: БД недоступна или нет места (`docker compose logs db`, `df -h`); ошибка в самой миграции; конфликт с данными. Проверь, что `DASTRAS_IMAGE` и checkout — один и тот же SHA (`docker compose images`, `git rev-parse HEAD`, I17).
- Действие: исправь причину (место, БД) и повтори `docker compose up -d --wait`; `migrate` перезапустится сам. Если причина в миграции — верни прежний тег и коммит по разделу [Rollback](../../backend/docs/deploy.md#rollback) в `deploy.md`; если миграция уже частично применилась и она не только добавляющая — восстановление из бэкапа, взятого перед выкатом (раздел [Restore a backup](../../backend/docs/deploy.md#restore-a-backup)), только с разрешения владельца.
- Нельзя: откатывать миграции (`manage.py migrate <app> <номер>`, `--fake`): миграции только добавляющие, откат не поддерживается (правило 12 корневого `CLAUDE.md`). Запускать `migrate` в `web` или `worker` вручную параллельно с выкатом. Править таблицу `django_migrations`.

## Диск заполнен

- Проверка: `df -h /`; `docker system df`; `du -sh backups`; `docker volume ls`; `docker compose logs db --tail 50`. Рост даёт: `backups/` (14 дней дампов и медиа, `BACKUP_KEEP_DAYS`), образы старых тегов, том `media`, БД. Логи контейнеров ограничены (5 × 10 МБ) и диск не заполняют (I4).
- Действие по порядку безопасности: (1) убедись, что последний бэкап есть на remote (`rclone lsd <remote>:`), удали старые локальные дампы из `backups/` вручную, оставив последние; (2) `docker image prune` без `-a` убирает только образы без тегов; (3) образы старых тегов нужны для отката: оставь предыдущий и текущий, остальные удаляй по одному `docker image rm <тег>`; (4) расширь диск у хостинга.
- Нельзя: `docker system prune -a --volumes`, `docker volume rm` (`pgdata`, `redisdata`, `media`, `caddy_data` содержат данные и сертификаты), удалять файлы внутри `/var/lib/docker`, очищать том `pgdata` «чтобы освободить место». Если БД остановилась из-за места — освободи место и `docker compose up -d --wait`, а не восстанавливай базу.

## Redis недоступен или переполнен

Redis — очередь Celery и pub/sub вебсокетов. `/health` при этом отдаёт 503 с `failed: ["redis"]`, а `web` остаётся `healthy` (его проверка — `/livez`).

- Проверка: `docker compose ps redis`; `docker compose exec redis redis-cli ping`; `docker compose exec redis redis-cli info memory | grep -E "used_memory_human|maxmemory_human"`; `docker compose exec redis redis-cli llen celery` (длина очереди); политика: `config get maxmemory-policy` должна быть `noeviction`, `config get appendonly` — `yes` (I7).
- Недоступен: `docker compose logs --tail 100 redis`, `docker inspect -f '{{.State.OOMKilled}}' $(docker compose ps -q redis)`. Действие: `docker compose up -d redis`. Данные восстанавливаются из AOF в томе `redisdata`; потерянные напоминания `beat` пересоздаёт в течение минуты. Затем `docker compose restart web worker` (переподключение вебсокет-подписок), `/health` снова 200.
- Переполнен (`used_memory` у `maxmemory`, ошибки `OOM command not allowed` в логах `web` и `worker`): почти всегда копится очередь, потому что `worker` лежит или не успевает. Подними `worker`, проверь `docker compose logs worker`; очередь разберётся сама. Если памяти не хватает всерьёз — подними `DASTRAS_REDIS_MEM` в `.env` и `--maxmemory` в `docker-compose.yml` вместе (раздел «What you need» в `deploy.md`).
- Нельзя: `FLUSHALL` и `FLUSHDB` (теряются push, SMS, напоминания), менять `maxmemory-policy` на вытесняющую, отключать `--appendonly`, удалять том `redisdata`, `docker compose down -v`.

## Вебсокеты не подключаются

Подписки идут на `wss://<домен>/graphql` через Caddy (`reverse_proxy web:8000`).

- Проверка 1: `docker compose ps web caddy`; `docker compose logs --since 15m caddy | tail -50`. Проверка 2: смоук-тест проходит заказ с подпиской: `python tools/smoke_test.py https://<домен> --phone <номер> --code <код>` (на проде нужны реальные учётные записи, см. `deploy.md`, раздел 5; создаёт заказ — только на staging или с согласия владельца).
- Подключение закрывается кодом 4403: токен недействителен (истёк, пользователь отключён, сменён `token_version`). Клиент должен обновить токен; это не сбой сервера. Подписка завершается ошибкой `UNAUTHENTICATED`/`Session expired`: то же, токен перестал быть валидным.
- События не доходят, хотя соединение есть: Redis (pub/sub) — раздел «Redis»; затем `docker compose logs web | grep "realtime publish failed"`. Лимиты: `GRAPHQL_WS_MAX_SUBSCRIPTIONS` (20 на соединение), `GRAPHQL_WS_QUEUE_SIZE` (100).
- Не подключается только у части клиентов: у мобильных операторов бывают обрывы; приложение переподключается само. Если все получают 429 — см. `FORWARDED_ALLOW_IPS` выше.
- Нельзя: публиковать порт 8000 в обход Caddy, отключать проверку токена, увеличивать лимиты подписок «на глаз».

## Сертификат Caddy не выпускается

- Проверка: `docker compose logs --since 30m caddy | grep -i -E "error|obtain|acme|certificate"`. Условия выпуска: A-запись `API_DOMAIN` указывает на IP сервера (`dig +short <домен>`), порты 80 и 443 открыты снаружи (файрвол хостинга и `ufw`), домен в `.env` совпадает с реальным, образ `caddy` отвечает (`docker compose ps caddy`).
- Действие: исправить DNS или файрвол и `docker compose restart caddy`; Caddy повторит выпуск сам. Сертификаты и ключи лежат в томе `caddy_data`.
- Нельзя: удалять том `caddy_data` (повторный выпуск упрётся в лимиты центра сертификации), менять `API_DOMAIN` на `localhost`, публиковать другие порты вместо 443. На staging за тем же сервером домен staging должен быть другим и иметь свою A-запись.

## Откат версии

Порядок — [`deploy.md`, раздел «Rollback»](../../backend/docs/deploy.md#rollback): вернуть `DASTRAS_IMAGE` и коммит, `docker compose up -d --wait`. Миграции назад не идут; когда старый код не работает на новой схеме, нужно восстановление из бэкапа.

- Перед откатом: узнай предыдущий тег (`docker compose images`, журнал выката), сделай бэкап текущего состояния (`deploy/backup.sh`), сообщи владельцу, что заказы после последнего выката при восстановлении будут потеряны.
- После: `docker compose ps -a` (`migrate` — `Exited (0)`, `web` — `healthy`), `docker compose images` (у `web`, `worker`, `beat`, `migrate` один тег, I17), `/health`.
- Нельзя: откатывать на `:main` или `dastras-backend:local` (I9); откатывать миграции; откатывать production, не проверив тот же тег на staging, если время позволяет.

## Восстановление из бэкапа

Порядок — [`deploy.md`, раздел «Restore a backup»](../../backend/docs/deploy.md#restore-a-backup): остановить `web`, `worker`, `beat`, пересоздать БД, `pg_restore`, развернуть медиа, поднять стек. Файл с remote возвращают `rclone copy`.

- До начала, обязательно: письменное разрешение владельца (операция заменяет боевую базу); бэкап текущего состояния, даже испорченного (`deploy/backup.sh`); проверка выбранного дампа `deploy/restore_check.sh backups/<файл>.dump` (восстанавливает его во временную БД и сразу удаляет); понимание, что заказы после времени дампа пропадут.
- Репетиция: на staging или на отдельном сервере, не на проде.
- После: `docker compose up -d --wait` с прежним тегом `DASTRAS_IMAGE`, `/health`, `docker compose exec -T web python manage.py check_stuck_orders`, проверка последних заказов в админке.
- Нельзя: восстанавливать «поверх» работающих `web`/`worker`/`beat`; восстанавливать дамп, не прошедший `restore_check.sh`; восстанавливать staging-дамп в прод или наоборот; удалять исходный дамп до подтверждения, что система работает.
