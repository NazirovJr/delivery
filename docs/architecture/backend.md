# Backend: apps, layers, orders, money, tasks, realtime

Read this when you change `backend/`. Sign-in, tokens, roles and permissions: `backend/docs/auth.md`.
Deploy and environment: `backend/docs/deploy.md`. All paths below are relative to `backend/apps/` unless stated otherwise.

## 1. Django apps

| App | Responsible for | Main models | Key modules | Imports |
|---|---|---|---|---|
| `accounts` | Users, sign-in codes, push, SMS | `User`, `RefreshToken`, `Address`, `OtpCode`, `Notification` | `otp.py`, `push.py`, `sms.py`, `tasks.py`, `signals.py` | `api` (only `signals.py`, inside a function) |
| `core` | Platform settings, zones, office roles, map, reports | `Configuration`, `Zone`, `ShopType`, `Cuisine`, `Banner`, `Tipping`, `Section`, `LegalPage`, `FunnelDay` (visits per step of the customer app, sums only: `funnel.py`) | `models.py`, `roles.py`, `maps.py`, `reports.py`, `dashboard.py`, `validators.py`, `utils.py`, commands `seed_demo`, `check_stuck_orders` | `accounts`, `catalog`, `delivery`, `orders`, `api` (`maps.py`) |
| `catalog` | Stores, menus, coupons, reviews | `Restaurant`, `Category`, `Food`, `Variation`, `Addon`, `Option`, `Coupon`, `Review` | `models.py`, `services.py` | `core`, `orders` (`services.py`: `zone_for`) |
| `orders` | Order, its states, events, courier choice, reminders | `Order`, `OrderItem`, `OrderEvent`, `ChatMessage`, `Refund` | `models.py`, `services.py`, `events.py`, `dispatch.py`, `tasks.py` | `catalog`, `core`, `accounts`, `delivery`, `support`, `api` (`events.py`) |
| `delivery` | Couriers, wallet, payouts, cash, office chat | `Rider`, `WalletEntry`, `WithdrawRequest`, `CashHandIn`, `OfficeMessage` | `wallet.py`, `services.py`, `office_chat.py` | `core`, `orders`, `accounts`, `api` (`pubsub`) |
| `support` | Customer support requests | `SupportTicket`, `TicketMessage` | models and admin only | nothing |
| `api` | GraphQL: schema, resolvers, serializers, sign-in, websocket | none | `schema.graphql`, `schema.py`, `resolvers/`, `serializers.py`, `inputs.py`, `auth.py`, `ws.py`, `pubsub.py` | all apps |

Dependencies were checked with `grep -rn "from apps\." backend/apps` (without tests and migrations).

**The `orders` <-> `delivery` cycle.** `delivery/wallet.py` and `delivery/services.py` import `orders` at the top
of the module. The reverse imports are hidden inside functions: `orders/services.py` (`_deliver` takes `record_delivery`),
`orders/models.py` (`Refund.save` takes `record_refund`), `orders/events.py` (`_push_zone_riders` takes `Rider`).
Do not move these imports to the top: the modules would stop loading. `accounts/signals.py`
and `orders/events.py` use the same trick for `accounts.push`. `orders/dispatch.py` imports `delivery.models` at the top:
this is safe as long as `delivery/models.py` does not import `orders`.

The strings `restaurant` and `rider` in the code mean "store" and "courier" (Enatega names).

## 2. Layers: what goes where

| Layer | What it holds | Example |
|---|---|---|
| Model | Fields, DB constraints, FSM transitions, `clean` | `orders/models.py`: `Order` (`@transition`), `Refund._validate_against_order`; `delivery/models.py`: `Rider.clean` |
| Service | Business rules, transactions, locks. Its own error class with a user-facing text | `orders/services.py` (`OrderError`), `catalog/services.py` (`CatalogError`) |
| Events | Order side effects after commit: write `OrderEvent`, realtime, queue push | `orders/events.py`: `order_changed` |
| Celery task | Anything that calls the network or waits. A retry is safe | `orders/tasks.py`: `fan_out_order_event` |
| Resolver | Thin: check the role, call the service, serialize | `api/resolvers/store.py`: `resolve_accept` |
| Serializer | Model to a dict in the Enatega contract. Money becomes `float` only here | `api/serializers.py`: `order` |
| Admin | Calls the same services instead of editing fields | `orders/admin.py`: `OrderAdmin.cancel_orders`, `save_model` |

Rules:

- A resolver does not change an order itself. It calls a function from `orders/services.py` and is wrapped in `@guarded`.
- The admin also calls a service: `OrderAdmin.save_model` does not save the form but calls `staff_assign`
  (the form may hold a stale status and money). The "accept", "reject", "cancel" actions
  call `merchant_accept`, `merchant_reject`, `staff_cancel` with `restaurant=None`.
- Inherit a new user error type from `Exception` and add it to the `guarded` tuple
  (`api/resolvers/common.py`). It now holds `CatalogError`, `OrderError`, `OtpError`, `UserError`
  and Django's `ValidationError`. `ChatError` (`delivery/office_chat.py`) is not there:
  `resolvers/office.py` and `office_chat_admin.py` catch it themselves.
- `ATOMIC_REQUESTS` is off. The service opens the transaction with `@transaction.atomic`.

### Where there is no service layer

| Place | Fact | Rule for new code |
|---|---|---|
| `accounts` | `otp.py` plays the service role (`send_code`, code check, `OtpError`). Sessions and tokens are issued in `api/auth.py` | Add new logic that writes data or has several steps as a function in the app module, not in a resolver |
| `support` | Models and admin only. `resolvers/customer.py` creates tickets and messages with direct ORM | Do not grow the ORM in the resolver: create `support/services.py` |
| `core` | No services. The admin edits `Configuration` and `Zone`. `maps.py`, `reports.py`, `dashboard.py` are separate modules | Read settings with `Configuration.get()` |
| `api/resolvers/customer.py` | About 30 direct ORM calls: addresses, profile, review (`update_or_create`), chat message (`ChatMessage.objects.create` and `pubsub.publish` in `on_commit`), support tickets | Customer orders in this file go through `orders/services.py`. That is the example. Do not copy the direct ORM |

The `store_menu.py` and `office.py` modules already use `catalog/services.py` for menus and stores.

## 3. Order lifecycle

States: `OrderStatus` in `orders/models.py`. Active: `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED`
(the `ACTIVE_STATUSES` list). Closed: `DELIVERED`, `CANCELLED`, `CANCELLEDBYREST` (`CLOSED_STATUSES`).
The values are strings that the apps compare. The `order_status` field is declared `FSMField(protected=True)`:
direct assignment raises an exception, change it only through transitions.

| Transition (`Order` method) | From | Function in `orders/services.py` | Who calls it | What happens |
|---|---|---|---|---|
| `accept` | `PENDING` | `merchant_accept` | Store; office and the admin action (with `restaurant=None`) | Sets `accepted_at`, the ready time (1-240 minutes, default is the store's `delivery_time`), `is_ringed=False`, and the arrival `completion_time` = ready time + `Order.ride_time`. Event `update` |
| `reject` | `PENDING` | `merchant_reject` | Store, office | Status `CANCELLEDBYREST`, reason, `cancelled_at`. Event `remove` |
| `cancel` | `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED` | `merchant_reject` on `ACCEPTED` (store) or on any active order (office) | Store, office | Status `CANCELLED`. A store cannot cancel an order that already has a courier |
| `cancel` | same | `customer_cancel` | Customer, own order in `PENDING`, or `ACCEPTED` for a time and not yet released | Reason `cancelled by customer` |
| `cancel` | same | `staff_cancel` | Office, admin action | Any active order |
| `cancel` | same | `deactivate_account` | Customer deletes the account | Cancels open orders except `PICKED`: an order in transit blocks the deletion |
| `assign` | `ACCEPTED` | `rider_take` | Courier (mode is not `RECOMMEND`, own zone, online, order is not pickup) | `rider`, `assigned_at`, `is_rider_ringed=False`. The first wins: the others see `ASSIGNED` |
| `assign` | `ACCEPTED` | `staff_assign` | Office, auto-assign `dispatch.auto_assign` (actor `None`) | Same. Event and push to the courier (`events.rider_assigned`) |
| (no transition) | `ASSIGNED` | `staff_assign(reassign=True)` | Office only, explicitly | Changes the courier without a status change. The previous courier gets `events.rider_unassigned` |
| `pick` | `ACCEPTED`, `ASSIGNED` | `rider_set_status("PICKED")` | Assigned courier | `picked_at`. Condition: pickup or a courier is set |
| `pick` | same | `merchant_handed_to_customer` | Store, office | A delivery order needs a courier, otherwise `OrderError` |
| `deliver` | `PICKED`, `ACCEPTED` | `rider_set_status("DELIVERED")` | Assigned courier | `paid_amount=order_amount`, `payment_status=PAID`, wallet entry. Event `remove` |
| `deliver` | same | `merchant_handed_to_customer` | Store, office, pickup order | Same, straight from `ACCEPTED` |

`Order.reason` is free text in the language of whoever tapped. `orders/reasons.py` recognises the fixed texts of the
customer flow, the store app and the office app and returns them as `reasonCode` in GraphQL; a new or changed preset
needs its text there (`tests/test_ord_reason_codes.py` checks the language files).

Special cases:

- **Arrival estimate** (`eta` in `api/serializers.py` shows `completion_time` +10 / -5 min): `Order.ride_time` is the straight-line
  store-to-customer distance at `RIDE_KMH` (20) plus `RIDE_BUFFER_MIN` (5), not the store's `delivery_time` (that is the default
  preparation time). `completion_time` is recalculated as `ready_at + ride_time` in `merchant_ready` and `picked_at + ride_time`
  in `pick`. A scheduled order keeps `completion_time = scheduled_for`.

- **Pickup** (`is_picked_up`): no courier, `deliver` goes from `ACCEPTED` through `merchant_handed_to_customer`.
  Delivery costs 0, the zone comes from the store.
- **A courier on `ASSIGNED`** cannot set `DELIVERED` right away: the transition is allowed from `PICKED` and `ACCEPTED`.
- **A refund** (`Refund`) is not a transition: the order is already `DELIVERED`, see section 4.
- **`_locked(order_id)`** fetches the order under `select_for_update(of=("self",))` together with the store, courier and customer.
  Every status function starts with it. A bad id or a missing order gives `OrderError`.
- **`_guard(callable_, *args)`** calls the transition and turns `TransitionNotAllowed` into `OrderError`
  with a clear text. Do not call `order.accept()` and other transitions without it.
- Function template: `@transaction.atomic` -> `_locked` -> access and rule checks -> `_guard(order.<transition>)` ->
  `order.save()` -> `events.order_changed(order, origin, actor, note)`.
- A new transition: a method with `@transition` in `Order`, a new function in `services.py` following the template, a test next to
  `tests/test_order_flow.py`. Every `note` string goes into `OrderEvent` (up to 255 characters).

`order_changed` writes `OrderEvent` inside the transaction, and in `transaction.on_commit(..., robust=True)` it queues
the Redis publish and the `fan_out_order_event` task. `origin` values: `new` (created), `update`, `remove`
(the order left the active lists). What `_fan_out` does: push to the customer with the `CUSTOMER_MESSAGES` text, for
`new` a push to the store and a plan for the SMS reminder (or, for an order the office accepts itself, a push to the
office and a plan for the repeated office reminder), for an accepted
order without a courier, `_dispatch` by the `Configuration.dispatch_mode` mode: `SELF` (notify the zone's couriers),
`RECOMMEND` (notify the office), `AUTO` (`dispatch.auto_assign`, otherwise the zone's couriers and the office).

## 4. Money

- Amounts are `Decimal`. Round only with `q()` from `orders/services.py` (to 0.01, `ROUND_HALF_UP`). In `wallet.py`
  `quantize(TWO)` from `core/utils.py` rounds. `float` exists only in `S.money` (`api/serializers.py`).
- The server computes everything itself (`price_lines`, `delivery_fee`, `place_order`). Total: items - coupon discount + delivery
  + store tax on (items - discount + delivery) + tip (up to `MAX_TIP`). Amounts from the app are ignored.
  The commission percentage is written to `Order.commission_rate` when the order is created.
- Payout formulas (`delivery/wallet.py`): the courier gets `rider_earning` = delivery x courier share
  (`Configuration.rider_share_of_delivery_fee`) + tip; the store gets `store_earning` = items - discount + tax -
  `store_commission`. The rest stays with the platform. Payment is cash only (`COD`).

The `WalletEntry` ledger (`delivery/models.py`) is append-only: `save` on an existing row raises
`ValueError`. Wallets are sums over the ledger (`rider_wallet`, `restaurant_wallet`). The sign of the amount stores the direction.

| Entry | Function | When it is written | Transaction |
|---|---|---|---|
| `EARNING` to the courier and the store, `CASH_COLLECTED` | `record_delivery` | On `DELIVERED` | Together with the order status: `_deliver` in `orders/services.py` |
| `REFUND` (negative, only if the store pays) | `record_refund` | `Refund` is created | `Refund.save`: the check under the order lock, the save and the entry in one `atomic` |
| `PAYOUT` (negative) | `record_payout` | `WithdrawRequest` status became `TRANSFERRED` | `WithdrawRequest.save` in `atomic`; the admin holds the row locks |
| `CASH_HANDIN` (negative) | `record_handin` | `CashHandIn` is created | `CashHandIn.save` in `atomic` |

In common: all `record_*` go through `_entry`, and it goes through `get_or_create`. Repeating the same event does not
add a row. The safety net is the partial unique constraints in `WalletEntry.Meta.constraints`.
The courier share is fixed at delivery: changing the setting does not recalculate the past. An order cancelled before
`DELIVERED` writes nothing to the ledger.

- **Cash held by a courier:** `cash_held` = `CASH_COLLECTED` + `CASH_HANDIN`. The courier brings cash to the office, the dispatcher
  creates `CashHandIn`. `cash_held_by_rider()` returns all couriers at once in one query.
- **Payment by transfer** (`orders/transfers.py`, off by default): the mark records `order_amount` only. `Order.cash_due`
  (GraphQL `cashDue`) is what the customer still pays in cash: `amount_to_collect` minus a transfer that is not rejected, so a
  shopping errand keeps its purchase in cash. Customer pushes, the recipient SMS and the apps ask for that sum only.
  Ship the courier and customer apps with this rule before switching transfers on: older ones ask nothing for the purchase.
- **Payable balance:** `current` = earned + refunds + payouts - open request. `cash_lock` blocks a payout request
  when the cash on hand is the obstacle, not the balance.
- **Payout:** `request_withdraw` (`delivery/services.py`) locks the courier or store row with
  `select_for_update`, checks the open request, the balance and `cash_lock`, then creates `WithdrawRequest`.
  A unique constraint guarantees one open request per owner. The office marks a payout in the admin
  (`mark_transferred`, `mark_cancelled`).
- **Refund** (`Refund`): only after `DELIVERED`, the sum of all refunds is at most `order_amount`.
  The office creates it in the admin. Whose money it is: `charged_to` (`merchant` reduces the store wallet, `platform` is a platform expense, not in the ledger).
- `CashHandIn` and `Refund` cannot be edited in the admin after creation: fix a mistake with a new record.

### Changes the customer confirms

`OrderChange` (REPLACE, REMOVE, EXTRA_COST; PENDING, ACCEPTED, DECLINED, CANCELLED) with `propose_change` (the
order's courier, its merchant or the office), `answer_change` (the customer only; repeating the same answer does
nothing) and `cancel_change` (the proposer or the office). All take the order lock; one PENDING per order (also a
DB constraint); only on an active order; delivering or cancelling withdraws a pending one. No timers.

- Accepting a menu-order change edits the lines (the replacement or extra is a new `OrderItem` without `food`; the old
  line stays in the `OrderEvent` note and on the change) and recalculates with `order_totals`, the function
  `place_order` uses. Tip, commission rate and the full delivery price stay; free delivery is re-checked against
  the new goods total. The minimum order is not re-checked.
- A SHOPPING errand takes only EXTRA_COST: it raises `errand_budget` (capped by `errand_max_purchase`); order money
  does not change, the courier still enters `purchase_amount`. PARCEL orders take no changes.
- Refused: an order marked as paid by transfer (unless rejected), and an order whose stored money can no longer be
  reproduced from the current coupon, store tax and free-delivery threshold.
- Wallet entries are written at delivery from the order's fields, so nothing fixed at PICKED is left behind.

## 5. Concurrency and idempotency

| What | Where | How |
|---|---|---|
| Status change | `orders/services.py`: `_locked` | `select_for_update(of=("self",))` on the order: two couriers, or a customer and a store, line up in a queue |
| Order number and creation | `place_order` | Locks the store row (`select_for_update`), the number comes from `next_order_id` of the store's `order_seq` counter |
| Repeated checkout | `place_order`, `Order.idempotency_key` | The customer sends a key with every attempt. The same `(user, key)` returns the earlier order. The unique constraint `order_user_idempotency_key_uniq` and `IntegrityError` in a savepoint close the race. The customer app keeps the key in storage until the server confirms the order and reuses it for the same choices for 30 minutes (`apps/customer/src/utils/orderKey.js`) |
| Auto-assign | `dispatch.auto_assign` | Transactional advisory lock `pg_advisory_xact_lock` per zone: the load is read and the order is assigned under it |
| Payout | `request_withdraw` | Lock on the wallet owner plus the unique constraints `withdraw_one_open_per_*` |
| Refund | `Refund._validate_against_order` | Order lock until the refund is saved |
| Reminders | `orders/tasks.py` | The task first "claims" the work with a conditional `.filter(...).update(...)` and only then sends |

Claiming work in tasks: `merchant_sms_fallback_task` updates `merchant_sms_sent_at` with the condition `IS NULL`;
if sending fails it sets `NULL` back so that a retry sends. `unassigned_alert_task` does a
compare-and-swap on the `unassigned_alerts` counter (the countdown task and the sweep cannot both pass), and
`office_reminder_task` does the same on `office_reminders`.

## 6. Background tasks

| Task | File | When | What it does |
|---|---|---|---|
| `fan_out_order_event` | `orders/tasks.py` | Queued by `events.order_changed` on commit | Push, SMS, notification, courier assignment |
| `merchant_sms_fallback_task` | `orders/tasks.py` | `countdown` after a new order | SMS to the store if the order is still `PENDING` |
| `office_reminder_task` | `orders/tasks.py` | `countdown` while an order only the office can accept (merchant without staff, errand) is `PENDING` | Push to the office and SMS to the dispatcher (or office) phone, every `unaccepted_alert_minutes`, up to `OFFICE_REMINDER_MAX`. A scheduled order starts after the "not accepted" warning before its time. A failed SMS is not retried: the next repeat sends again |
| `courier_marked_task` | `orders/tasks.py` | On commit of `rider_mark` | "At the address" / "no answer": push to the customer, SMS to the recipient of somebody else's order with the sum they owe, office alert |
| `unassigned_alert_task` | `orders/tasks.py` | `countdown` after an order is accepted without a courier | Reminder to the zone's couriers or the office, SMS to the dispatcher. The first one also tells the customer (`Order.courierSearchLong`). Repeats up to `UNASSIGNED_ALERT_MAX` |
| `sweep_reminders_task` | `orders/tasks.py` | Beat, every 60 s | Queues overdue reminders (up to `SWEEP_BATCH`=200 per pass) |
| `send_pushes_task` | `accounts/tasks.py` | `send_push` when `PUSH_BACKEND == "expo"` | The HTTP call to Expo from a worker, not from a request |
| `cleanup_task` | `accounts/tasks.py` | Beat, 03:30 every day | Deletes old codes, notifications, tokens, sessions (in chunks) |
| `purge_voice_notes_task` | `orders/tasks.py` | Beat, 03:45 every day | Deletes voice notes about a house nobody needs (`orders/voice.py: purge`) |
| `heartbeat_task` | `accounts/tasks.py` | Beat, every 300 s | Pings `HEARTBEAT_PING_URL`: beat, Redis and the worker are alive |

- **Retries:** order tasks use `RETRY` from `orders/tasks.py`: any exception except
  `ObjectDoesNotExist`, a delay from 10 to 300 s with jitter, up to 5 retries. `cleanup_task` has 3 retries at 60 s,
  `heartbeat_task` does not retry: the next tick is the retry. Globally in `config/settings.py`:
  `CELERY_TASK_ACKS_LATE`, `CELERY_TASK_REJECT_ON_WORKER_LOST`, soft limit 60 s, hard limit 90 s.
  So a task may run twice: write it idempotent.
- **Schedule:** `CELERY_BEAT_SCHEDULE` in `config/settings.py` is static, the time zone is `CELERY_TIMEZONE`.
- **Why the sweep runs every minute:** a `countdown` task lives only in Redis and is lost when Redis restarts
  or if it was not queued in time. `sweep_reminders_task` finds overdue orders in the database and queues
  the reminders again. The work claim rules out a repeated send (section 5).
- **Without `REDIS_URL`:** `CELERY_TASK_ALWAYS_EAGER` is on by default, tasks run at once in the process, the broker
  is `memory://`. the `schedule_*` functions in `orders/tasks.py` queue nothing in this mode:
  the SMS will not go out instantly. In non-DEBUG mode `settings.py` refuses to start until `REDIS_URL`
  or `ALLOW_CELERY_EAGER=1` is set.
- **Commands:** `python manage.py seed_demo [--full]` creates demo data through the same services; it works with
  `DEBUG` or `DASTRAS_DEMO=1`. `python manage.py check_stuck_orders` reads only the database, without Celery and Redis:
  it exits 1 with a list if there are stuck orders (thresholds `--pending-minutes`, `--accepted-minutes`,
  `--transit-minutes`). It runs from the host's cron, details in `backend/docs/deploy.md`.

## 7. Realtime

| Module | Role |
|---|---|
| `api/pubsub.py` | `publish()` (synchronous, from any code) and `subscribe()` (an async generator). Channel names are the `ch_*` functions at the end of the file |
| `api/ws.py` | Websocket handler for `/graphql`: protocol choice, authentication, token re-check |
| `api/resolvers/subscriptions.py` | Subscription sources: check permissions, listen to the channel, reload the data on every message |
| `api/dbasync.py` | The `db_async` decorator: synchronous ORM code runs in a thread pool with connection cleanup |

- **Two protocols** are chosen by `_Both.handle` from the subprotocol: `graphql-transport-ws` (current) and legacy
  `subscriptions-transport-ws` (deprecated, needed by app builds from before the migration). Do not extend the legacy branch.
- **The message holds only the id and `origin`** (for example `{"order": 5, "origin": "update"}`). The resolver
  reads the data from the database again, so a subscriber never gets a stale order. Do not put order content in the message.
- **Publish after commit:** `transaction.on_commit(lambda: pubsub.publish(...))`, otherwise a subscriber sees rolled-back data.
  A publish error is only logged: realtime is best effort, the apps poll the server themselves.
- **Limits:** `GRAPHQL_WS_MAX_SUBSCRIPTIONS` (20) subscriptions per connection, otherwise the error `TOO_MANY_SUBSCRIPTIONS`.
  The subscriber queue is capped by `GRAPHQL_WS_QUEUE_SIZE` (100): a slow receiver loses the oldest messages.
- **Redis:** one `_Hub` per process holds one connection and reads messages, handing them out to subscriber queues,
  with reconnect and ping.
- **Without `REDIS_URL`:** the fallback in-process broker (`_local_queues`) delivers only to subscribers of the same process.
  For tests and local runs. It does not work with several workers, `config/asgi.py` warns in the log.
- **A new subscription:** a `ch_*` function in `pubsub.py`, `publish` in `orders/events.py` or a service,
  a source and resolver in `subscriptions.py`, a permission check before `pubsub.subscribe`, a field in `schema.graphql`
  (see the contract rule in the root `CLAUDE.md`).

## 8. Other things you must know

**Customer search** (`searchCatalog`) looks only at the merchants of the listing (`nearby_qs`). Names are compared
in Python after `catalog/search.py: normalise` (letter case, spaces, "ё" and the Tajik letters typed as Russian
ones, "дж"); the app repeats the same rules in `utils/searchText.js` for search inside a menu, so change both.
A city catalogue is a few thousand names, so there is no normalised column (`bulk_create` and `update` would leave
it stale) and no `pg_trgm` (not installed). It is public and limited only by the `/graphql` request limit.

- **Singletons:** `Configuration.get()` and `Tipping.get()` (`core/models.py`) do `get_or_create(pk=1)`. Always
  read settings this way, not with `objects.first()`. Values are not cached: in one pass, read once and pass it on.
- **Coordinates:** `Point(x=lng, y=lat)`. The client sends `latitude`, `longitude`: parse them with `parse_point`
  (`core/validators.py`, returns `Point(lng, lat, srid=4326)`). Distance: `haversine_km` from `core/utils.py`.
  Point fields are `geography=True`.
- **Time:** `TIME_ZONE = "Asia/Dushanbe"`, `USE_TZ = True`. The current time is `timezone.now()` (aware), not `datetime.now()`.
  For "today", the weekday and store working windows, convert to local time: `timezone.localtime` (`is_open` in `orders/services.py`).
- **Auditlog:** models with money and permissions are registered in `core/apps.py` (`CoreConfig.ready`): `Configuration`, `Zone`,
  `Restaurant`, `Food`, `Variation`, `Coupon`, `Order`, `Rider`, `CashHandIn`, `WithdrawRequest`, `Refund` and `User`
  (without `password` and `last_login`). Add a new such model to this list. `WalletEntry` is not registered: the ledger is immutable itself.
- **Pagination:** `window()` and `paginate()` in `api/resolvers/common.py`. The cap is `settings.MAX_PAGE_SIZE` (100);
  the courier and store order feeds pass `maximum=settings.MAX_FEED_SIZE` (200), office lists have their own caps (`ORDER_LIMIT`, `settings.OFFICE_LIST_CAP`). Do not build a `limit` from the client without these functions.
- **`@guarded`:** `api/resolvers/common.py`. Wrap every resolver that can raise a user error
  in it. It turns the exceptions from the list in section 2 into a `GraphQLError` with the code `BAD_USER_INPUT`.
- **Translations:** error texts in services are `gettext` with an English source. Push texts in `orders/events.py`
  are still hardcoded in Russian (known debt, see the root `CLAUDE.md`).
- **GraphQL input** is parsed by the `api/inputs.py` parsers; details and the schema are in the root `CLAUDE.md` (rule 6).
