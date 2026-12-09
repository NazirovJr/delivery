# Архитектура Dastras: обзор системы

Документ для того, кто видит репозиторий впервые. Правила, которые нельзя нарушать, — в
[`CLAUDE.md`](../../CLAUDE.md) и [`principles.md`](principles.md). Запуск и деплой — в
[`backend/README.md`](../../backend/README.md) и [`backend/docs/deploy.md`](../../backend/docs/deploy.md).

## 1. Части системы

```mermaid
flowchart LR
    subgraph Phones[Телефоны]
        C[customer]
        R[courier]
        S[store]
        A[admin: Dastras Офис]
    end
    C & R & S & A -->|HTTPS, wss /graphql| Caddy
    Caddy -->|/media| Media[(том media)]
    Caddy -->|reverse_proxy| Web[uvicorn: config.asgi]
    Web --> DB[(PostgreSQL + PostGIS)]
    Web -->|publish, subscribe| Redis[(Redis)]
    Web -->|задачи .delay| Redis
    Redis --> Worker[Celery worker]
    Beat[Celery beat] -->|расписание| Redis
    Worker --> DB
    Worker -->|publish| Redis
    Worker --> Expo[Expo push]
    Worker --> SMS[OsonSMS / BudgetSMS]
    Web -->|прокси /maps/*| Google[Google Maps]
    Web -.-> Sentry
    Worker -.-> Sentry
```

Все части поднимает `backend/docker-compose.yml`: `db`, `redis`, `migrate` (один раз), `web`,
`worker`, `beat`, `caddy`. Бэкенд один; других серверов нет.

| Часть | Что делает | Где в коде |
|---|---|---|
| Приложения | Четыре Expo-приложения говорят с бэкендом только через GraphQL. Подписки идут по websocket на тот же адрес | `apps/*`, общий клиент `packages/core/apollo/client.ts` |
| Caddy | Терминирует HTTPS, отдаёт `/media/*` с диска, остальное проксирует на `web:8000`. Ограничивает тело запроса 12 МБ | `backend/deploy/Caddyfile` |
| uvicorn | Один ASGI-вход: websocket уходит в `apps/api/ws.py`, остальное — в Django | `backend/config/asgi.py` |
| PostgreSQL + PostGIS | Единственный источник правды: заказы, кошельки, каталог, зоны | `backend/apps/*/models.py` |
| Redis | Брокер Celery, pub/sub для подписок, кэш, счётчики лимитов. Без `REDIS_URL` всё работает в процессе (тесты, локальный запуск), на проде так нельзя | `config/settings.py` (`REDIS_URL`, `CACHES`, `CELERY_*`) |
| Celery worker | Push, SMS, напоминания, назначение курьера. Задачи повторяются с задержкой, подтверждаются после выполнения | `apps/orders/tasks.py`, `apps/accounts/tasks.py` |
| Celery beat | Ровно один экземпляр. Раз в минуту подметает потерянные напоминания, раз в 5 минут heartbeat, раз в сутки чистит старые строки | `CELERY_BEAT_SCHEDULE` в `config/settings.py` |
| Внешние сервисы | Expo push, SMS (`console`, `osonsms`, `budgetsms`, `failover`), Google Maps, Sentry. Из запроса к ним не ходят, кроме `/maps/*` | `apps/accounts/push.py`, `apps/accounts/sms.py`, `apps/core/maps.py`, `config/observability.py` |

Админка Django (`/admin/`) и экраны офиса (`/admin/reports/money/`, `/admin/couriers/map/`,
`/admin/couriers/chats/`) живут в том же процессе `web`. Адреса — `backend/config/urls.py`.
Мобильное приложение офиса и операции диспетчера — в [`docs/office.md`](../office.md).

## 2. Путь одного заказа

Пример: клиент оформляет заказ с наличной оплатой, заведение принимает, курьер доставляет.

| Шаг | Где | Что происходит |
|---|---|---|
| 1. Мутация `placeOrder` | `apps/api/resolvers/customer.py: resolve_place_order` | Проверка пользователя (`Ctx.require_user`), формата ключа идемпотентности, лимита запросов и подтверждённого телефона. Суммы клиента игнорируются. Дальше вызов сервиса |
| 2. Создание заказа | `apps/orders/services.py: place_order` | Одна транзакция. Повторный ключ возвращает прежний заказ. Блокирует заведение, проверяет часы работы, зону, минимальную сумму. Цены, скидку, доставку, налог и итог считает сервер (`price_lines`, `delivery_fee`, `q`) |
| 3. Событие | `apps/orders/events.py: order_changed` | Пишет строку `OrderEvent` в той же транзакции и регистрирует работу на коммит (`transaction.on_commit`) |
| 4. Ответ клиенту | `apps/api/serializers.py` | Заказ сериализуется (`S.order`), деньги выходят как `float` |
| 5. После коммита | `events._after_commit` | Сразу публикует id заказа в Redis (`events._publish_realtime`) и ставит задачу `fan_out_order_event` |
| 6. Рассылка | `apps/orders/tasks.py: fan_out_order_event` → `events._fan_out` | В worker: push заведению и клиенту, SMS заведению (запасной канал), выбор курьера по режиму `Configuration.dispatch_mode` (`apps/orders/dispatch.py`) |
| 7. Заведение принимает | `services.merchant_accept` | `_locked` берёт строку заказа под блокировку, `_guard(order.accept, …)` делает переход PENDING → ACCEPTED, затем `order_changed` |
| 8. Курьер назначен | `services.rider_take` или `services.staff_assign` (диспетчер, автоназначение) | Переход ACCEPTED → ASSIGNED, снова `order_changed` |
| 9. Курьер забрал | `services.rider_set_status` со статусом `PICKED` | Переход ASSIGNED → PICKED |
| 10. Доставка | `services.rider_set_status` со статусом `DELIVERED` → `_deliver` | Переход в DELIVERED и `apps/delivery/wallet.py: record_delivery` в той же транзакции |
| 11. Кошелёк | `wallet.record_delivery` → `_entry` | Строки `WalletEntry`: заработок курьера, наличные, которые он получил, заработок заведения. Повтор события дубля не создаёт |

Заказ самовывозом закрывает заведение: `services.merchant_handed_to_customer` вызывает тот же
`_deliver`. Отмены — `customer_cancel`, `merchant_reject`, `staff_cancel`. Все функции из
`orders/services.py` одинаково берут блокировку, проверяют переход и пишут событие. Админка Django
вызывает те же функции (`apps/orders/admin.py`). Прямое присваивание `order_status` запрещено
самим полем: оно `protected=True` (`apps/orders/models.py`).

Что не лежит на пути запроса: push, SMS, назначение курьера и таймеры напоминаний. Их сбой не
отменяет заказ (см. [принципы](principles.md), P4).

## 3. Путь события до экрана

```mermaid
sequenceDiagram
    participant S as services.*
    participant E as events.order_changed
    participant DB as PostgreSQL
    participant R as Redis pub/sub
    participant H as pubsub._Hub (процесс web)
    participant Sub as resolvers/subscriptions.py
    participant App as Приложение
    S->>E: переход состояния внутри транзакции
    E->>DB: OrderEvent, затем COMMIT
    DB-->>E: on_commit
    E->>R: publish(канал, {order: id, origin})
    R->>H: сообщение
    H->>Sub: очередь подписчика
    Sub->>DB: перечитать заказ с правами зрителя
    Sub->>App: данные по websocket
```

1. Сервис меняет заказ и вызывает `events.order_changed`. До коммита ничего не публикуется.
2. После коммита `events._publish_realtime` шлёт `{"order": id, "origin": "new"|"update"|"remove"}` в каналы
   `pubsub.ch_order`, `ch_user_orders`, `ch_restaurant_orders`, `ch_rider_assign`, `ch_office_orders`.
   Имена каналов — функции `ch_*` в `apps/api/pubsub.py`. Данных заказа в сообщении нет.
3. Каждый процесс `web` держит одно соединение с Redis и одну задачу-читателя (`pubsub._Hub`).
   Она раздаёт сообщения в ограниченные очереди подписчиков. Медленный подписчик теряет самое старое
   сообщение: сообщение значит только «перечитай».
4. Резолвер подписки (`apps/api/resolvers/subscriptions.py`) получает сообщение, читает заказ из базы
   (`_load_order`) и сериализует через `S.order` для этого зрителя. Права на заказ проверяет источник
   подписки (`_can_see_order`) при открытии.
5. Перед каждым событием транспорт перепроверяет токен соединения (`apps/api/ws.py: _Checked`).
   Просроченная сессия завершает подписку с кодом `UNAUTHENTICATED`.
6. Приложение получает подписку через `GraphQLWsLink` из `packages/core/apollo/client.ts`.

Лимит подписок на одно соединение — `GRAPHQL_WS_MAX_SUBSCRIPTIONS`. Публикация в Redis — «по возможности»:
при сбое Redis пишется ошибка, а приложения дополнительно опрашивают сервер. Без `REDIS_URL` работает
брокер внутри процесса, он доставляет только подписчикам того же процесса.

## 4. Карта папок: следующий уровень

Верхний уровень карты — в [`CLAUDE.md`](../../CLAUDE.md#карта). Здесь то, что внутри.

### Бэкенд

| Папка | Ответственность |
|---|---|
| `backend/config/` | `settings.py` (всё из окружения), `asgi.py`, `urls.py`, `celery.py`, `observability.py` (request id, JSON-логи, Sentry) |
| `backend/apps/accounts/` | Пользователь, адреса, refresh-токены, одноразовые коды (`otp.py`), SMS (`sms.py`), Expo push (`push.py`), задачи очистки |
| `backend/apps/core/` | `Configuration` (одна строка настроек), зоны, баннеры, юридические страницы; карта `/maps/*` (`maps.py`), отчёт по деньгам, живая карта курьеров, роли офиса (`roles.py`), демо-данные |
| `backend/apps/catalog/` | Заведения, меню (категории, блюда, варианты, добавки), купоны, отзывы; правила в `services.py` |
| `backend/apps/orders/` | Заказ и его конечный автомат (`models.py`), сервисы переходов и расчёта цен (`services.py`), события (`events.py`), назначение курьера (`dispatch.py`), задачи напоминаний (`tasks.py`) |
| `backend/apps/delivery/` | Курьер, кошелёк (`wallet.py`, журнал `WalletEntry`), выплаты и сдача наличных (`services.py`), чат курьера с офисом (`office_chat.py`) |
| `backend/apps/support/` | Обращения в поддержку и сообщения в них |
| `backend/apps/api/` | GraphQL: `schema.graphql`, `schema.py`, `resolvers/` (по ролям: `customer`, `rider`, `store`, `store_menu`, `office`, `catalog`, `config`, `subscriptions`), `inputs.py`, `serializers.py`, `auth.py`, `pubsub.py`, `ws.py`, `views.py`, `compat.py` (значения, которых ждёт Enatega) |
| `backend/tests/` | pytest на настоящем PostGIS. `conftest.py` — фикстуры, `contract.py` — операции приложений для `test_contract_smoke.py` |
| `backend/tools/` | `extract_enatega_ops.py` и `validate_contract.py` (контракт), `translations.py` (словарь переводов, заполняет `.po`), `smoke_test.py` (сквозная проверка стека) |
| `backend/contract/` | Сгенерированный контракт: `operations.graphql`, `fields.json`, `v1-compact.txt`. Руками не правится |
| `backend/deploy/` | `Caddyfile` и файлы деплоя ([`backend/docs/deploy.md`](../../backend/docs/deploy.md)) |
| `backend/locale/` | Файлы `.po` для ru и tg (английский — исходник в коде); переводы в них подставляет `tools/translations.py`, порядок — `docs/development/i18n.md` |

### Приложения и общий код

| Папка | Ответственность |
|---|---|
| `apps/customer/`, `apps/courier/`, `apps/store/`, `apps/admin/` | Четыре приложения. У каждого свой `package.json`, `app.config.js`, `eas.json` и словари переводов ru, tg, en |
| `packages/core/apollo/` | Apollo-клиент с websocket-ссылкой, сессия и обновление токенов (`session.ts`, `tokens.ts`), общий список операций (`operations.ts`) |
| `packages/core/device/` | Push-регистрация и канал `new-order` (`push.ts`), загрузка файлов, звонок, ссылка на карты |
| `packages/core/format/` | Форматирование денег и дат, язык (`ru`, `tg`, `en`), часовой пояс бизнеса, часы работы |
| `packages/core/net/` | Состояние сети и плашка офлайн (`index.tsx`), ограниченная очередь (`queue.ts`), ограничение частоты отправки координат (`location-throttle.ts`) |
| `packages/core/logger.ts` | `logger` вместо `console.*` |
| `design/` | `tokens.json` (источник), `gen-tokens.mjs` (генератор), `screens.md` |
| `design/kit/` | `@dastras/kit`: `tokens.ts` (сгенерирован), `theme.tsx`, компоненты (`controls.tsx`, `cards.tsx`, `Icon.tsx`, `Atlas.tsx`, `BottomSheetModal.tsx`), шрифты. Описание — [`design/README.md`](../../design/README.md) |
| `tools/codegen/` | `codegen.ts` и `package.json`: типы TypeScript из `schema.graphql` в `apps/{admin,courier,store}/lib/gql/graphql.ts`. Шаблоны скаляров ввода — в `codegen.ts` |
| `scripts/` | `check-i18n.mjs`: одинаковые ключи ru, tg, en в каждом приложении |
| `.github/workflows/ci.yml` | Задачи `backend`, `docker`, `demo`, `image`, `i18n`, `apps` (матрица по приложениям) |

## 5. Что читать дальше

| Нужно | Документ |
|---|---|
| Правила, по которым написан код | [`principles.md`](principles.md) |
| Запуск, переменные окружения, GraphQL-контракт | [`backend/README.md`](../../backend/README.md) |
| Вход, токены, сессии | [`backend/docs/auth.md`](../../backend/docs/auth.md) |
| Офис и распределение курьеров | [`docs/office.md`](../office.md) |
| Причины старых решений | [`docs/audit.md`](../audit.md) |
