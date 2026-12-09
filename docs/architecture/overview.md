# Dastras architecture: system overview

A document for someone who sees the repository for the first time. The rules that must not be broken are in
[`CLAUDE.md`](../../CLAUDE.md) and [`principles.md`](principles.md). Running and deploying are in
[`backend/README.md`](../../backend/README.md) and [`backend/docs/deploy.md`](../../backend/docs/deploy.md).

## 1. Parts of the system

```mermaid
flowchart LR
    subgraph Phones[Phones]
        C[customer]
        R[courier]
        S[store]
        A[admin: Dastras Офис]
    end
    C & R & S & A -->|HTTPS, wss /graphql| Caddy
    Caddy -->|/media| Media[(media volume)]
    Caddy -->|reverse_proxy| Web[uvicorn: config.asgi]
    Web --> DB[(PostgreSQL + PostGIS)]
    Web -->|publish, subscribe| Redis[(Redis)]
    Web -->|tasks .delay| Redis
    Redis --> Worker[Celery worker]
    Beat[Celery beat] -->|schedule| Redis
    Worker --> DB
    Worker -->|publish| Redis
    Worker --> Expo[Expo push]
    Worker --> SMS[OsonSMS / BudgetSMS]
    Web -->|proxy /maps/*| Google[Google Maps]
    Web -.-> Sentry
    Worker -.-> Sentry
```

`backend/docker-compose.yml` starts all the parts: `db`, `redis`, `migrate` (once), `web`,
`worker`, `beat`, `caddy`. There is one backend; there are no other servers.

| Part | What it does | Where in code |
|---|---|---|
| Apps | The four Expo apps talk to the backend only through GraphQL. Subscriptions go over websocket to the same address | `apps/*`, the shared client `packages/core/apollo/client.ts` |
| Caddy | Terminates HTTPS, serves `/media/*` from disk, proxies the rest to `web:8000`. Limits the request body to 12 MB | `backend/deploy/Caddyfile` |
| uvicorn | One ASGI entry: a websocket goes to `apps/api/ws.py`, the rest to Django | `backend/config/asgi.py` |
| PostgreSQL + PostGIS | The only source of truth: orders, wallets, catalog, zones | `backend/apps/*/models.py` |
| Redis | Celery broker, pub/sub for subscriptions, cache, limit counters. Without `REDIS_URL` everything runs in process (tests, local run); this is not allowed in production | `config/settings.py` (`REDIS_URL`, `CACHES`, `CELERY_*`) |
| Celery worker | Push, SMS, reminders, courier assignment. Tasks are retried with a delay and acknowledged after they finish | `apps/orders/tasks.py`, `apps/accounts/tasks.py` |
| Celery beat | Exactly one instance. Sweeps lost reminders once a minute, heartbeat every 5 minutes, cleans old rows once a day | `CELERY_BEAT_SCHEDULE` in `config/settings.py` |
| External services | Expo push, SMS (`console`, `osonsms`, `budgetsms`, `failover`), Google Maps, Sentry. A request does not call them, except `/maps/*` | `apps/accounts/push.py`, `apps/accounts/sms.py`, `apps/core/maps.py`, `config/observability.py` |

The Django admin (`/admin/`) and the office screens (`/admin/reports/money/`, `/admin/couriers/map/`,
`/admin/couriers/chats/`) live in the same `web` process. The URLs are in `backend/config/urls.py`.
The office mobile app and the dispatcher's operations are in [`docs/office.md`](../office.md).

## 2. The path of one order

Example: a customer places an order paid in cash, the store accepts it, a courier delivers it.

| Step | Where | What happens |
|---|---|---|
| 1. Mutation `placeOrder` | `apps/api/resolvers/customer.py: resolve_place_order` | Checks the user (`Ctx.require_user`), the idempotency key format, the request limit and the confirmed phone. The customer's amounts are ignored. Then it calls the service |
| 2. Order creation | `apps/orders/services.py: place_order` | One transaction. A repeated key returns the earlier order. Locks the store, checks working hours, the zone, the minimum amount. The server calculates prices, discount, delivery, tax and the total (`price_lines`, `delivery_fee`, `q`) |
| 3. Event | `apps/orders/events.py: order_changed` | Writes an `OrderEvent` row in the same transaction and registers the work for commit (`transaction.on_commit`) |
| 4. Response to the customer | `apps/api/serializers.py` | The order is serialized (`S.order`), money goes out as `float` |
| 5. After commit | `events._after_commit` | Publishes the order id to Redis at once (`events._publish_realtime`) and queues the task `fan_out_order_event` |
| 6. Fan-out | `apps/orders/tasks.py: fan_out_order_event` → `events._fan_out` | In the worker: push to the store and the customer, SMS to the store (fallback channel), choosing a courier by the mode `Configuration.dispatch_mode` (`apps/orders/dispatch.py`) |
| 7. The store accepts | `services.merchant_accept` | `_locked` takes a lock on the order row, `_guard(order.accept, …)` makes the transition PENDING → ACCEPTED, then `order_changed` |
| 8. A courier is assigned | `services.rider_take` or `services.staff_assign` (dispatcher, auto-assign) | Transition ACCEPTED → ASSIGNED, `order_changed` again |
| 9. The courier picks up | `services.rider_set_status` with status `PICKED` | Transition ASSIGNED → PICKED |
| 10. Delivery | `services.rider_set_status` with status `DELIVERED` → `_deliver` | Transition to DELIVERED and `apps/delivery/wallet.py: record_delivery` in the same transaction |
| 11. Wallet | `wallet.record_delivery` → `_entry` | `WalletEntry` rows: the courier's earnings, the cash the courier received, the store's earnings. A repeated event does not create a duplicate |

For a pickup order, the store closes it: `services.merchant_handed_to_customer` calls the same
`_deliver`. Cancellations are `customer_cancel`, `merchant_reject`, `staff_cancel`. All functions from
`orders/services.py` take a lock, check the transition and write the event in the same way. The Django admin
calls the same functions (`apps/orders/admin.py`). Assigning `order_status` directly is forbidden by
the field itself: it is `protected=True` (`apps/orders/models.py`).

What is not on the request path: push, SMS, courier assignment and reminder timers. Their failure does not
cancel the order (see [principles](principles.md), P4).

## 3. The path of an event to the screen

```mermaid
sequenceDiagram
    participant S as services.*
    participant E as events.order_changed
    participant DB as PostgreSQL
    participant R as Redis pub/sub
    participant H as pubsub._Hub (web process)
    participant Sub as resolvers/subscriptions.py
    participant App as App
    S->>E: state transition inside a transaction
    E->>DB: OrderEvent, then COMMIT
    DB-->>E: on_commit
    E->>R: publish(channel, {order: id, origin})
    R->>H: message
    H->>Sub: subscriber queue
    Sub->>DB: reread the order with the viewer's rights
    Sub->>App: data over websocket
```

1. The service changes the order and calls `events.order_changed`. Nothing is published before commit.
2. After commit, `events._publish_realtime` sends `{"order": id, "origin": "new"|"update"|"remove"}` to the channels
   `pubsub.ch_order`, `ch_user_orders`, `ch_restaurant_orders`, `ch_rider_assign`, `ch_office_orders`.
   The channel names are the `ch_*` functions in `apps/api/pubsub.py`. The message has no order data.
3. Each `web` process holds one Redis connection and one reader task (`pubsub._Hub`).
   It hands messages out to the bounded queues of subscribers. A slow subscriber loses the oldest
   message: a message only means "reread".
4. The subscription resolver (`apps/api/resolvers/subscriptions.py`) receives the message, reads the order from the database
   (`_load_order`) and serializes it with `S.order` for this viewer. Access to the order is checked by the subscription
   source (`_can_see_order`) when it opens.
5. Before each event, the transport rechecks the connection token (`apps/api/ws.py: _Checked`).
   An expired session ends the subscription with the code `UNAUTHENTICATED`.
6. The app gets the subscription through `GraphQLWsLink` from `packages/core/apollo/client.ts`.

The limit of subscriptions per connection is `GRAPHQL_WS_MAX_SUBSCRIPTIONS`. Publishing to Redis is best effort:
if Redis fails, an error is logged, and the apps also poll the server. Without `REDIS_URL` an in-process
broker runs; it delivers only to subscribers of the same process.

## 4. Folder map: the next level

The top level of the map is in [`CLAUDE.md`](../../CLAUDE.md#map). Here is what is inside.

### Backend

| Folder | Responsibility |
|---|---|
| `backend/config/` | `settings.py` (everything from the environment), `asgi.py`, `urls.py`, `celery.py`, `observability.py` (request id, JSON logs, Sentry) |
| `backend/apps/accounts/` | User, addresses, refresh tokens, one-time codes (`otp.py`), SMS (`sms.py`), Expo push (`push.py`), cleanup tasks |
| `backend/apps/core/` | `Configuration` (one settings row), zones, banners, legal pages; the `/maps/*` proxy (`maps.py`), the money report, the live courier map, office roles (`roles.py`), demo data |
| `backend/apps/catalog/` | Stores, menu (categories, dishes, variants, add-ons), coupons, reviews; rules in `services.py` |
| `backend/apps/orders/` | The order and its state machine (`models.py`), services for transitions and price calculation (`services.py`), events (`events.py`), courier assignment (`dispatch.py`), reminder tasks (`tasks.py`) |
| `backend/apps/delivery/` | Courier, wallet (`wallet.py`, the `WalletEntry` ledger), payouts and cash handover (`services.py`), the courier's chat with the office (`office_chat.py`) |
| `backend/apps/support/` | Support requests and their messages |
| `backend/apps/api/` | GraphQL: `schema.graphql`, `schema.py`, `resolvers/` (by role: `customer`, `rider`, `store`, `store_menu`, `office`, `catalog`, `config`, `subscriptions`), `inputs.py`, `serializers.py`, `auth.py`, `pubsub.py`, `ws.py`, `views.py`, `compat.py` (values that Enatega expects) |
| `backend/tests/` | pytest on a real PostGIS. `conftest.py` — fixtures, `contract.py` — app operations for `test_contract_smoke.py` |
| `backend/tools/` | `extract_enatega_ops.py` and `validate_contract.py` (contract), `translations.py` (translation dictionary, fills `.po`), `smoke_test.py` (end-to-end check of the stack) |
| `backend/contract/` | The generated contract: `operations.graphql`, `fields.json`, `v1-compact.txt`. Not edited by hand |
| `backend/deploy/` | `Caddyfile` and deploy files ([`backend/docs/deploy.md`](../../backend/docs/deploy.md)) |
| `backend/locale/` | `.po` files for ru and tg (English is the source in code); `tools/translations.py` fills in the translations, the procedure is in `docs/development/i18n.md` |

### Apps and shared code

| Folder | Responsibility |
|---|---|
| `apps/customer/`, `apps/courier/`, `apps/store/`, `apps/admin/` | The four apps. Each has its own `package.json`, `app.config.js`, `eas.json` and translation dictionaries ru, tg, en |
| `packages/core/apollo/` | Apollo client with a websocket link, session and token refresh (`session.ts`, `tokens.ts`), the shared list of operations (`operations.ts`) |
| `packages/core/device/` | Push registration and the `new-order` channel (`push.ts`), file upload, calling, maps link |
| `packages/core/format/` | Formatting of money and dates, language (`ru`, `tg`, `en`), the business time zone, working hours |
| `packages/core/net/` | Network state and the offline banner (`index.tsx`), a bounded queue (`queue.ts`), throttling of coordinate sending (`location-throttle.ts`) |
| `packages/core/logger.ts` | `logger` instead of `console.*` |
| `design/` | `tokens.json` (source), `gen-tokens.mjs` (generator), `screens.md` |
| `design/kit/` | `@dastras/kit`: `tokens.ts` (generated), `theme.tsx`, components (`controls.tsx`, `cards.tsx`, `Icon.tsx`, `Atlas.tsx`, `BottomSheetModal.tsx`), fonts. Description — [`design/README.md`](../../design/README.md) |
| `tools/codegen/` | `codegen.ts` and `package.json`: TypeScript types from `schema.graphql` into `apps/{admin,courier,store}/lib/gql/graphql.ts`. Input scalar shapes are in `codegen.ts` |
| `scripts/` | `check-i18n.mjs`: the same ru, tg, en keys in each app |
| `.github/workflows/ci.yml` | Jobs `backend`, `docker`, `demo`, `image`, `i18n`, `apps` (a matrix by app) |

## 5. What to read next

| You need | Document |
|---|---|
| The rules the code is written by | [`principles.md`](principles.md) |
| Running, environment variables, the GraphQL contract | [`backend/README.md`](../../backend/README.md) |
| Login, tokens, sessions | [`backend/docs/auth.md`](../../backend/docs/auth.md) |
| The office and courier assignment | [`docs/office.md`](../office.md) |
| The reasons for old decisions | [`docs/audit.md`](../audit.md) |
