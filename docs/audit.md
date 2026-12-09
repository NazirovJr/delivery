# Dastras code audit: architecture and best practices

> Archive: all phases are closed; this document is read to find the reason for an old decision.

Date: 07.12.2026. Snapshot: branch `feat/office` (PR #21), includes everything from `main` + #19, #20.
The audit is static (code reading); key findings were rechecked by hand and are marked ✔.

Levels: **🔴 critical**: a hole or loss of money/data, fix before production;
**🟠 high**: a bug under load or concurrency, breaks business logic;
**🟡 medium**: architectural debt, performance; **⚪ low**: hygiene.

---

## 1. Backend (Django + GraphQL)

### 🔴 Security

| # | Problem | Where | Why it is bad | Fix |
|---|---|---|---|---|
| B1 ✔ | The counter of wrong OTP attempts rolls back: `attempts += 1` and `raise OtpError` are inside one `transaction.atomic()`, so the exception rolls back the increment. The `OTP_MAX_ATTEMPTS` limit never triggers, and `verifyOtp` has no throttling | `apps/accounts/otp.py` `verify_code` | Guessing a 6-digit code is limited only by the 5-minute TTL: a real account takeover by phone number | Increment with `update(attempts=F("attempts")+1)` outside the rollback (or return a status and `raise` after `atomic`); throttling per IP and per phone through `cache`, as in login; a test "6 wrong → the 6th correct code is rejected" |
| B2 ✔ | Public queries return private fields: `Restaurant.notificationToken`, bank details `bussinessDetails`, wallets; for a courier: email, account number, documents, schedule | `serializers.restaurant()`, `serializers.rider()`; anonymous `nearByRestaurants`, `restaurant`, `topRatedVendors`; `rider(id)`, `order{rider}` | Leak of personal data and push tokens (one can send push to a store in its name through Expo). Also `restaurant_wallet` is computed on every public request: a DoS lever | Split serializers into "public" and "owner/office"; private fields → `None` if the caller is neither the owner nor staff. A test that an anonymous request does not see these fields |
| B3 ✔ | `require_restaurant`: any `is_staff` gets **all** restaurants, with no permission check, and without an id it takes `.first()` | `apps/api/auth.py` | A view-only staff member can change a merchant's bank account, create logins, withdraw money, accept an order | For staff require a specific permission (`catalog.change_restaurant`) and an explicit id; no `.first()`. Separate the store and office entry points |
| B4 | Unsafe defaults: `SECRET_KEY="dev-insecure-change-me"`, `JWT_SECRET` = `SECRET_KEY`, `CORS_ALLOW_ALL_ORIGINS=True`, `CELERY_TASK_ALWAYS_EAGER = not REDIS_URL`, no `SECURE_*`/HSTS ✔ | `config/settings.py:14,115,132` | If a variable is forgotten in production, the JWT is signed with a public key and anyone can forge a staff token; without Redis the timer alerts silently do not work | When `not DEBUG`: `ImproperlyConfigured` for the default secret, a separate required `JWT_SECRET`, CORS as a list, forbid `ALWAYS_EAGER`; `SECURE_PROXY_SSL_HEADER`, HSTS, nosniff |
| B5 | `seed_demo` sets known passwords (`admin-change-me` and others), resets them on a repeat run, and has no protection from production ✔ | `apps/core/management/commands/seed_demo.py` | One run in production = a public superuser | Refuse when `not DEBUG` without an explicit `--i-know-this-is-demo`; do not touch existing users |
| B6 ✔ | Tokens last 30 days for all roles, including staff; the `office` claim is issued but never checked; the websocket checks the token only on connect; `phoneExist`/`emailExist` have no throttling | `auth.py`, `ws.py`, `customer.py` | A revoked/fired employee keeps receiving subscriptions; enumeration of existing accounts | A short access token + refresh for staff; a "revoked-before" key in Redis and a check in subscriptions; throttling of existence checks |
| B7 | Upload: no Pillow decoding (polyglots pass), no EXIF stripping and no rate limit; `_image()` accepts **any** file from media, including `riders/` with photos of documents | `apps/api/upload.py`, `office.py:_image` | A courier's license photo can be made a store's image, and it becomes public | `Image.open().verify()`, restrict to the `office/` prefix, size limits in Django and Caddy |

### 🟠 Correctness of money and orders

| # | Problem | Where | Fix |
|---|---|---|---|
| B8 ✔ | Withdrawal is check-then-act: "is there no open request" → "is the balance enough" → `create`, with no lock and no constraints. Two parallel requests → two payouts of the full balance | `rider.py` `resolve_create_withdraw`, `delivery/models.py WithdrawRequest` | `atomic` + `select_for_update` of the owner; `UniqueConstraint(... condition=Q(status=REQUESTED))`, `CheckConstraint` rider XOR restaurant and `amount > 0` |
| B9 ✔ | A store can move a **delivery** order to PICKED without a courier (`merchant_handed_to_customer` → `pick`); after that only an office cancellation can close such an order. A store can also cancel an order already on its way with a courier | `orders/services.py:285`, `merchant_reject`, `models.py:101` | For non-pickup orders forbid `pick` without `rider_id` (a condition on the transition); a store can cancel only PENDING/ACCEPTED |
| B10 | `on_commit` side effects (`_fan_out`: Celery, push, SMS, auto_assign) have no try/except: if the broker is down, `placeOrder` returns an error although the order was created; the customer retries → a duplicate | `orders/events.py:30` | At least `on_commit(..., robust=True)`; the right way is one Celery fan-out task, queued on commit |
| B11 | `placeOrder` is not idempotent (a double tap/retry = two orders) | `customer.py` `placeOrder` | An idempotency key from the client (or a hash of cart + user for 60 s) + a unique index; throttling |
| B12 | Auto-dispatch race: two orders in the same second go to one "least loaded" courier beyond `max_rider_load`; `staff_assign` does not check zone/`is_active`/`available` (the check is only in the office resolver); `rider_take` ignores `available` and the limit | `orders/dispatch.py`, `services.py staff_assign/rider_take` | Check the load and assign in one transaction with `select_for_update` on the Rider row; admission rules go in `staff_assign`/`rider_take`, not in resolvers |
| B13 | Refunds: the amount of one refund is checked, not the accumulated amount; several refunds can exceed the order total; a record can be deleted in the admin | `orders/models.py Refund.clean` | Check the amount under the order lock, `CheckConstraint(amount>0)`, forbid deletion |
| B14 | The admin saves the whole order (`super().save_model`): an operator opened an order, the courier delivered it, the operator saved a reason: the status rolled back | `orders/admin.py save_model` | `save(update_fields=[...])` of editable fields only; status read-only, changes only through services |
| B15 | Money: prices in order snapshots as `float`, `Decimal(str(float))`, `payment_status` is a free string, `tipping` has no upper bound, `is_open` does not understand work after midnight | `services.py`, `orders/models.py` | Decimal strings in JSON, `TextChoices`, a tip limit, night windows in `is_open` |

### 🟡 Architecture

| # | Problem | Fix |
|---|---|---|
| B16 | **Business logic in resolvers.** Menu/merchant CRUD (~250 lines in `office.py`), addresses/favorites/tickets in `customer.py`, withdrawal/location in `rider.py`. The menu is duplicated between `office.py` and `store_menu.py`; modules import each other's `_private` helpers (`from .store_menu import _menu, _price`, `from .rider import _group_by_day`). The earnings calculation is spread over 3 places (`wallet.py`, `rider.py`/`store.py`, `reports.py`) | A service layer: `catalog/services.py` (menu, merchant), `delivery/services.py` (withdrawal, location, wallet), one earnings module. A resolver = parse → call a service → serialize |
| B17 | **The wallet is computed on the fly in Python with float**, with no journal: all delivered orders are loaded into memory on every request; the admin dashboard is O(couriers × history); earnings charts are paginated after loading everything | Aggregation in SQL (`Sum`); better, an append-only `WalletEntry`, written in the same transaction as delivery/refund/payout. Decimal inside, float only at the GraphQL boundary |
| B18 | Indexes: `Order` has only `(order_status, zone)`. No `(rider, order_status)`, `(restaurant, order_status, -created_at)`, `(user, -created_at)`, `delivered_at`. Unbounded lists: `officeRiders`, `officeMerchants`, `limit` without a ceiling in `riderOrders`/`restaurantOrders`, `page<=0` → 500 | Composite indexes; a hard cap in `common.page` and use it everywhere |
| B19 | N+1 in serializers (`officeRun` → `staff.all()`, `review_stats()`, `c.foods.filter()` for every category, lazy `rider/items/user` in order lists) | Consistent `prefetch_related` or dataloaders |
| B20 | Network calls synchronously in the request: push as one HTTP call per courier, N+1 `has_perm` in `_push_office`, Redis without `socket_timeout`, the Expo client without a timeout | Push only from Celery, batches of 100 (Expo API), timeouts on Redis and HTTP |
| B21 | Websocket: a new Redis connection for every subscription, `sync_to_async(thread_sensitive=True)` serializes all DB reads into one thread, no subscription limit | One connection + in-process fan-out, `thread_sensitive=False`, a limit of subscriptions per connection |
| B22 | Input validation: input types are registered as scalars, so the schema checks nothing; `input["id"]` → KeyError → 500; coordinates accept `nan/inf` (the check is only in `office._coords`); `@guarded` is applied inconsistently | Typed inputs or a validators module; one coordinate check function |
| B23 | Data model: JSON fields without a schema (working hours, details, documents); bank details in the same row as public data; `Rider.user` CASCADE + `Order.rider` SET_NULL: deleting a user breaks wallets and reports; `FSMField(protected=False)`; `next_order_id` via `count()+1`; no validators for percentages and coupon limits | `PROTECT` on `Order.rider`, validators, `clean()` with a JSON schema, a number counter on the restaurant, `protected=True` |
| B24 | Celery: no retry/`acks_late`/`time_limit`; `unassigned_alert` fires once; no beat → `OtpCode`/`Notification` grow forever; tasks with a countdown are lost on a Redis restart | Retry policies, beat for cleanup and repeated alerts; simplify the `_Scheduler` wrappers to functions |
| B25 | `deactivate` ignores email, does not anonymize data, does not cancel active orders; the phone stays taken forever | Anonymization/freeing the phone, a rule for open orders, a described retention policy |

### ⚪ Hygiene

- B26. Big modules: `office.py` 574 lines, `customer.py` 540, `serializers.py` 542. Duplicates of `_haversine_km` and `TWO = Decimal("0.01")` in 3 files. Enatega stubs (`CITIES`, empty stripe/amplitude, `orderId: 0`) are scattered → gather them in `compat.py`. Pagination in two conventions (offset/limit vs page/limit).
- B27. Tests: 73 tests, the office is covered well, but **there are no concurrency tests** (double accept/assign/withdraw, numbering), no tests for OTP attempts, wallet/refunds/reports, `dispatch` ordering, `is_open`, private field leaks. No coverage threshold; ruff only `E,F,W,I` → add `B`, `S`, `DJ`.
- B28. Logs have no format and no request id, no Sentry (although the config has Sentry fields for the apps), `/health` does not check the DB and Redis.

---

## 2. Infrastructure, CI, deploy

| # | Lvl | Problem | Fix |
|---|---|---|---|
| I1 | 🔴 | CI does not lint, type-check or test the apps, only the backend and the kit sync | `tsc --noEmit` + eslint over an apps matrix; bring the scripts (`jest --watchAll`, `prettier --write` in lint) to a CI form |
| I2 | 🔴 | Backups are local only, `set -eu` without `pipefail` (a failed `pg_dump` gives a "successful" empty gzip), media is not backed up, no monitoring ✔ | `set -euo pipefail`, an off-site copy, a media backup, a restore check, an alert on failure |
| I3 | 🔴 | No rate limit on GraphQL, `/admin` is open without throttling and 2FA, `FORWARDED_ALLOW_IPS="*"` ✔ | Limits in Caddy/Django, admin behind an IP allowlist or 2FA, trust proxy headers only from Caddy |
| I4 | 🟡 | `migrate` runs in the web container command on every start, 2 workers ✔ | A separate one-shot service/deploy step `migrate` |
| I5 | 🟡 | Deploy through `git pull` on the server, no staging and no registry | Build the image in CI → registry → deploy by tag; a staging environment |
| I6 | 🟡 | The contract extractor (`operations.graphql`) does not run in CI: only the committed file is checked | In CI extract again and compare (`--check`), in the future codegen of types for the TS apps |
| I7 | 🟡 | Actions are not pinned by SHA, no `permissions:`, no Dependabot | Pin by SHA, `permissions: contents: read`, dependabot for pip/npm/actions |
| I8 ✅ | 🟡 | App versions are inherited from Enatega, no EAS `autoIncrement` and no release process; different Expo SDKs (53/54) | Own versions, `autoIncrement`, a single SDK 54 |
| I9 | 🟡 | The design kit is copied into 4 apps (`sync.mjs`) instead of a shared package | npm workspaces / a local package `@dastras/kit`, then `sync --check` is not needed |
| I10 ✅ | ⚪ | No `.gitattributes` with mixed CRLF/LF; duplicate docs (`backend/docs/docs`, an outdated `plan.md`, `apps/README`); no LICENSE and no OFL for fonts; heavy binaries in the repo (`grocery-new.png` 10 MB, `login.gif` 8.8 MB, `splash-old.png`) | `.gitattributes` with `eol`, clean up docs, licenses, delete/compress assets |

---

## 3. Mobile apps

### 🔴/🟠 High

| # | Lvl | Problem | Where | Fix |
|---|---|---|---|---|
| A1 ✔ | 🔴 | **The Enatega production server is hardcoded as a fallback** `enatega-multivendor-api-production-9b09.up.railway.app` in single-vendor mode. A flag/mode error → tokens, phones and locations of our users go to someone else's server | `customer/environment.config.js:29`, `courier/environment.ts:25,32`, `store/environment.ts:32`; `customer/App.js` warms up this client when `VENDOR_MODE=TOGGLE` | Remove the whole single-vendor stack (A8) and the host everywhere |
| A2 ✔ | 🟠 | A release build without `EXPO_PUBLIC_API_URL` silently goes to `http://localhost:8000`; no `eas.json` sets the variable | `*/environment.ts`, `customer/environment.config.js` | Fail when `!__DEV__` without a URL; the URL in `env` of the staging/production profiles; require `https/wss` outside dev |
| A3 ✔ | 🟠 | Typecheck is broken/missing: in courier and store `"module": "commonjs"` on top of `moduleResolution: bundler` (TS5095); customer without `allowJs/checkJs`. Tests (courier 3, store 5) do not run in CI, and the `jest --watchAll` script will hang in CI | `courier/tsconfig.json:8`, `store/tsconfig.json:7`, `package.json`, `ci.yml` | Remove the `module` override, fix the errors; in the CI matrix `tsc --noEmit`, `eslint`, `jest --ci` |
| A4 ✔ | 🟠 | No offline handling and no retries in courier/store/admin: no timeout/RetryLink, the courier's location is "fire and forget" (`catch → console.log`); a failed subscription in the admin is not visible, so lists silently go stale | `courier/lib/context/global/location.context.tsx`, `background-location.ts`, `admin/lib/hooks/useOrderEvents` | A shared Apollo factory (A7) with a timeout and retry for queries only; a bounded queue for coordinates; a "no connection" banner |
| A5 | 🟠 | The admin (the dispatcher's tool) has no ErrorBoundary, no Sentry, no tests and no lint: a render error = a white screen | `apps/admin` | `export function ErrorBoundary` in `app/_layout.tsx`, Sentry by DSN from env, jest for pure functions (`fmt*`, `itemTotal`, `isExpiredJwt`) |
| A6 ✔ | 🟠 | The session is one JWT for 30 days without refresh; on day 30 the courier is thrown out in the middle of a delivery | clients + `settings.JWT_ACCESS_TTL_DAYS` | Together with B6: a refresh token in SecureStore and a single-flight refresh in the error link |

### 🟡 Architecture and quality

| # | Problem | Fix |
|---|---|---|
| A7 ✔ | **The Apollo client is copied 4 times** with different behavior (`isExpiredJwt`, `handleInvalidSession`, ws link; timeout/retry only in customer; `jwt-decode` vs `atob`) | A package `@dastras/apollo`: auth link, expiry check, error/ws link, timeout/retry, dispose; the app passes the token key and the login route |
| A8 | **Dead Enatega code**: `customer/src/singlevendor/` is 295 files, 3 MB, and goes into the bundle; Stripe/PayPal screens and dependencies; a git dependency `activity-controller` from enatega's github (supply chain); the `rider-mode`/`store-mode` modes; dead screens `About`, `CurrentLocation`, `MapSection`, `Reviews`; customer's cache policies in courier | Delete; the app will get noticeably lighter |
| A9 ✔ | **The courier's language does not reach the server**: the choice screen writes `enatega-language`, while the Apollo link, background location and the public token read `lang` (nobody writes it) → the server always gets `ru`/`en`, push and server texts ignore the Tajik choice | One key and one helper (or `i18next.language` in the link, as in customer) |
| A10 ✔ | Brand traces and demo data: the foreground-service notification "Enatega delivery tracking" (on the courier's screen all day, not translated), the user agent `Enatega-Rider-App`, prefilled `enategaRider@gmail.com / Enatega@123`, storage keys `@enatega/...`, a Microsoft Clarity id, an Amplitude key from the config | `i18next.t` + Dastras, delete credentials and trackers, rename keys with a migration |
| A11 | The kit is copied into 4 apps (4× diff on every change); `tokens.ts` is "generated from tokens.json", but there is no generator; the kit components have Russian default strings hardcoded ("Добавить", "Корзина", "Назад", "Поиск"…): tg/en users see Russian | The kit as a workspace package (together with I9); labels as required props; generate `tokens.ts` in CI |
| A12 ✔ | No GraphQL codegen: customer is JS with a 1362-line `queries.js`; in the admin the response types are written by hand "by eye" from `docs/office.md` | graphql-codegen (TypedDocumentNode) from the Django schema, a shared package; move customer to TS gradually | Done (APP-9): types are generated by `tools/codegen` (graphql-codegen, preset typescript + typescript-operations) into `apps/{admin,courier,store}/lib/gql/graphql.ts`; to rebuild: `cd tools/codegen && npm ci && npm run generate`, CI fails on a mismatch. customer stayed on JS. |
| A13 | Different Expo SDKs (53 vs 54), RN, reanimated 3 vs 4, react-navigation v6/v7, flash-list v1/v2, three Apollo versions; unused dependencies (`sentry-expo` together with `@sentry/react-native`, `stream@0.0.3`, polyfill packages in store, ripple/swiper in customer) | All on SDK 54, `expo-doctor` + `depcheck`, one Apollo version |
| A14 ✔ | `subscriptions-transport-ws` (an abandoned protocol) in all apps; backoff without a ceiling | Move to `graphql-ws`, together with the backend (Ariadne supports `GraphQLTransportWSHandler`) |
| A15 | Admin: permissions are checked only by tab visibility; the screens `merchant/[id]`, `menu`, `food`, `chat` open by deep link without `can()`; after the session expires `AuthProvider` stays in `status: "in"` | A `RequireCapability` wrapper on the group layout; the error link calls an `onSessionExpired` callback |
| A16 ✔ | The admin loads everything without pagination, and on every order event it re-requests all 3 queues; the menu is `ScrollView + map` | `limit/offset` in `officeOrders`, cache update by event, `SectionList/FlashList` |
| A17 ✔ | i18n: courier/customer have 33 languages each of Enatega's machine translation; phrase keys (`t("No phone number")`) vs proper namespaced ones (`common.noPhone`) in the admin; tg is machine-written and falls back to ru | Keep ru/tg/en; a CI script comparing key sets; review of tg by a native speaker |
| A18 ✔ | Dates and money use 4 different mechanisms; time is in the device time zone, not Asia/Dushanbe | One `format` module in the shared package, the business time zone |
| A19 ✔ | Duplicates between apps: `call-number`, push registration, chat (3 implementations on gifted-chat), upload | Into the shared package together with Apollo |
| A20 ✔ (except `Checkout.js` in customer: not split, risky without tests; `welldone.tsx` was removed as dead code) | Huge contexts and screens: 8 nested providers in courier; `order-details` 878 lines, `welldone.tsx` 2333 lines (inline SVG), `Checkout.js` 935; the location throttling logic is duplicated in foreground and background | Split the contexts (values / actions), memoization, a shared `location-throttle`, SVG into assets |
| A21 ✔ | `console.*`: 281 in customer, 50 in courier; whole error objects with query variables are logged | `logger` (no-op in release → Sentry), ESLint `no-console` |

### ⚪ Low

- A22. `atob` for base64url JWT in admin/store: one non-standard character in the claims → "expired" → throws the user out on every request. Use `jwt-decode`.
- A23. Accessibility outside the kit is weak (few `accessibilityLabel/Role`), check 44pt on small `IconButton`s.
- A24. The old theme system in customer sits next to the kit: legacy screens may not be ready for the dark theme; the admin has no manual switch.
- A25 (versions and `blockedPermissions` ✅, the rest is APP-12). `versionCode: 86` from Enatega in store; no `blockedPermissions` in courier/store/admin; three different lint configs, `lint` in courier does `prettier --write`; inline styles in the admin although NativeWind is set up.
- A26 ✅. CI installs dependencies with `--ignore-scripts` → `patch-package` is not applied, the CI bundle is not equal to the real build.

---

## 4. What was done well

- The order state machine (django-fsm), all transitions under `select_for_update`; `place_order` recomputes prices on the server and ignores the client's amounts.
- Login throttling per login+IP, `client_ip` does not trust forgeable headers; token versioning (`token_version`) revokes tokens on password change/deactivation.
- Subscriptions are authorized by channel; publications happen after commit and only with an id, and the subscriber rereads fresh data.
- `error_formatter` hides internal errors from the client but logs them; a batch limit.
- Money in models is `DecimalField`, UTC + `USE_TZ`, an audit event on every status change.
- The GraphQL contract is fixed and checked in CI; the design kit is synced with a check.
- Docker: non-root, healthchecks, required DB secrets; secrets are not in the repository.
- Apps: tokens in SecureStore in all four, on logout the Apollo cache and the push token are cleaned; the ws `connectionParams` rereads the token on reconnect; Apollo in customer is the reference (timeouts, retry only for queries).
- The admin is compact and typed, the contract is described in `docs/office.md`, events are debounced, a network error is distinguished from an invalid token; uniform `tj.dastras.*` ids and schemes.

---

## 5. Fix plan

Each item is a separate ticket for `ticket-worker` (one ticket, one call), no more than 3–4 in parallel.
Tickets in one phase are independent unless stated otherwise.

### Phase 0: security (before any production traffic) — ✅ done (branch `fix/phase0`)

| Ticket | Contents | Done when |
|---|---|---|
| SEC-1 | B1: OTP attempts + throttling of `verifyOtp`, `phoneExist`, `emailExist` | A test: 6 wrong → the correct code is rejected; a 429-like error on enumeration |
| SEC-2 | B2: public/private serializer of Restaurant and Rider | A test: an anonymous `restaurant`/`rider` does not see the token, details, wallet, personal data |
| SEC-3 | B3: staff in `require_restaurant` only with a permission and an explicit id | A test: staff without `change_restaurant` gets FORBIDDEN |
| SEC-4 | B4 + B5: fail-fast settings in production, protection of `seed_demo` | `manage.py check --deploy` is clean; `seed_demo` refuses when `DEBUG=False` |
| SEC-5 | B7: upload: Pillow verify, `office/` prefix, limits | A test: a `riders/...` path is rejected |
| SEC-6 | I3: rate limit of GraphQL/admin in Caddy, `FORWARDED_ALLOW_IPS` set to the proxy IP | Checked on the demo stack |

### Phase 1: correctness of money and orders — ✅ done (branch `fix/phase1`)

| Ticket | Contents | Dependencies |
|---|---|---|
| ORD-1 | B8: withdrawal: a lock + 3 constraints + a migration | none |
| ORD-2 | B9: `pick` without a courier, cancellation by a store only before ASSIGNED | none |
| ORD-3 | B12: auto-assign under a lock; admission rules in `staff_assign`/`rider_take` | none |
| ORD-4 | B10 + B20: fan-out as one Celery task on commit; push in batches, timeouts | after ORD-3 (the same `events.py`/`dispatch.py`) |
| ORD-5 | B11: idempotency of `placeOrder` (+ a field in the customer mutation) | none |
| ORD-6 | B13 + B14: cumulative refunds, `save_model` only for editable fields | none |
| ORD-7 | B27 (part): concurrency tests: double accept/assign/withdraw | after ORD-1, ORD-3 |

### Phase 2: data and performance — ✅ done (branch `fix/phase2`)

| Ticket | Contents |
|---|---|
| PERF-1 | B17: the `WalletEntry` journal + a data migration from history; wallet/earnings/report read the journal (one earnings module) |
| PERF-2 | B18: indexes + a shared pagination cap |
| PERF-3 | B19: prefetch/dataloaders in serializers, a query count test (`django_assert_max_num_queries`) |
| PERF-4 | B21: a shared Redis for subscriptions, `thread_sensitive=False`, limits |
| PERF-5 | B15 + B23: Decimal in snapshots, `TextChoices`, `PROTECT`, validators, an order number counter |

### Phase 3: architecture (without changing the contract) — ✅ done (branch `fix/phase3`)

| Ticket | Contents |
|---|---|
| ARCH-1 ✅ | B16: `catalog/services.py`: menu and merchant; `office.py` and `store_menu.py` use it, duplicates removed |
| ARCH-2 ✅ | B16: `delivery/services.py`: withdrawal, location, wallet; `rider.py`/`store.py` are thin |
| ARCH-3 ✅ | B22: typed input/validators, one coordinate check, `@guarded` everywhere |
| ARCH-4 ✅ | B24 + B25: Celery retry/beat/cleanup, a repeated alert; deactivation with anonymization |
| ARCH-5 ✅ | B26 + B28: `compat.py` for Enatega stubs, helper deduplication, JSON logs + request id + Sentry, a deep `/health` |

### Phase 0b: apps, urgent — ✅ done (branch `fix/phase0`)

| Ticket | Contents | Done when |
|---|---|---|
| APP-1 | A1 + A2: remove the Enatega host, a required `EXPO_PUBLIC_API_URL` in release, the URL in `eas.json` | `grep railway.app` is empty; a release build without a URL fails at start |
| APP-2 | A9 + A10: one language key in courier, a Dastras notification and user agent, remove demo credentials and Clarity/Amplitude | Choosing tg → the server gets `accept-language: tg` |
| APP-3 | A3: tsconfig of courier/store, `jest` without `--watchAll`; CI: `tsc`, `eslint`, `jest --ci` (also closes I1) | CI is green with the new steps |
| APP-4 | A5 + A15 + A22: ErrorBoundary + Sentry in the admin, `RequireCapability`, `onSessionExpired`, `jwt-decode` | A render error shows a screen with "Повторить" |

### Phase 2b: apps, architecture (after APP-3) — ✅ done: APP-5…APP-7 (branch `fix/apps-ops`), APP-8…APP-12 (branch `fix/phase4`)

| Ticket | Contents | Dependencies |
|---|---|---|
| APP-5 ✅ | A8: remove single-vendor, Stripe/PayPal, dead screens and dependencies | after APP-1 |
| APP-6 ✅ | A13: all apps on SDK 54, dependency cleanup | after APP-5 |
| APP-7 ✅ | A local package `@dastras/kit` (`file:`, without workspaces: own lock files and `npm ci` stay), generation of `tokens.ts` (A11, I9) | after APP-6 |
| APP-8 ✅ | Into the `@dastras/core` package (created in APP-12, only `logger` so far): an Apollo factory with timeout/retry/refresh (A4, A6, A7), `format` (A18), `call-number`/push/upload (A19) | after APP-7; refresh after B6 on the backend |
| APP-9 ✅ | A12: graphql-codegen from the schema, types in the admin and courier/store | after APP-7 |
| APP-10 ✅ | A16 + A20: pagination and cache update in the admin, splitting the courier contexts, a shared `location-throttle` (A20 without `Checkout.js`) | after APP-8 |
| APP-11 ✅ | A14: `graphql-ws` on the backend and in the clients | after APP-8 |
| APP-12 ✅ | A17 + A21: ru/tg/en, key check in CI, `logger` + `no-console` | none |

### Phase 4: CI and operations, in parallel with phases 1–3 — ✅ done (OPS-5 in branch `fix/phase4`)

| Ticket | Contents |
|---|---|
| OPS-1 ✅ | I6: a contract freshness check in CI (typecheck/lint of the apps is in APP-3) |
| OPS-2 ✅ | I2: off-site backups, `pipefail`, media, a restore test |
| OPS-3 ✅ | I4 + I5: a separate migration step, an image in a registry, staging |
| OPS-4 ✅ | I7 + B27 (ruff `B,S,DJ`, coverage): pin actions, permissions, Dependabot |
| OPS-5 ✅ | I8 + I9 + I10: versions/EAS, a single SDK, the kit as a package, `.gitattributes`, cleanup of docs and assets |

### Recommended order

1. **Week 1:** SEC-1…SEC-6, APP-1…APP-4: close the holes and leaks, turn on the app checks in CI.
2. **Week 2:** ORD-1…ORD-7 + OPS-2 (backups): money and orders are correct under concurrency.
3. **Weeks 3–4:** PERF-1…PERF-5, APP-5…APP-7, OPS-1/OPS-3/OPS-4.
4. **Later:** ARCH-1…ARCH-5, APP-8…APP-12, OPS-5, as features develop, each ticket without changing the GraphQL contract (except ORD-5 and APP-11, which change it in agreement with the apps).
