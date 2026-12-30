# Tests

The backend is checked by `pytest` (folder `backend/tests/`), the apps by `jest` and the bundle build. Read this when you
add code that changes an order status, money, permissions, or database queries.

## Backend: how to run

From `backend/`. You need PostgreSQL with PostGIS: `DATABASE_URL` holds a string like
`postgis://dastras:dastras@localhost:5432/dastras` (in CI, the image `postgis/postgis:16-3.4`). SQLite does not work:
the tests use geo fields and `select_for_update`. Environment setup and `.env` are in `backend/README.md`.

```bash
pytest                                               # everything
pytest tests/test_ord_concurrency.py                 # one file
pytest -k double_accept                              # by name
pytest --cov=apps --cov-report=term-missing:skip-covered --cov-fail-under=87   # as in CI
```

- **Coverage threshold is 87%** (`--cov-fail-under=87` in the `backend` job of `.github/workflows/ci.yml`).
  Below the threshold CI is red. New code comes with tests, or the threshold cannot be held.
- **Config** is `backend/pytest.ini`: `DJANGO_SETTINGS_MODULE = config.settings`, files `test_*.py`.
- **Before the tests CI runs** `ruff check .`, `makemigrations --check --dry-run`, `compilemessages`,
  and the contract check. The full list is in `backend/CLAUDE.md`.

## Backend: how the tests are built

**There are no factories.** `tests/conftest.py` creates data through fixtures; the test creates the rest through the ORM or
a service. Do not add `factory_boy` or the like: use a fixture or write a local function in the test file.

| Fixture | What it gives |
|---|---|
| `_settings` (autouse) | No Redis, SMS and push go to the console, Celery in eager mode, test `JWT_SECRET`, clean cache |
| `api` | The `Api` client: `api(query, variables, token=None, expect_errors=False, ip=None)` |
| `zone`, `config` | The Panjakent zone (`PANJAKENT` is `(lng, lat)`), platform settings with fixed delivery |
| `store_user`, `restaurant`, `menu` | Owner, a store with a one-item menu with an add-on, a `food`/`variation`/`addon`/`option` dictionary |
| `rider`, `customer` | A courier online in the zone, a customer with a confirmed phone |
| `token_for(user, **extra)` | A function (not a fixture): an access token; for staff it adds the office claim |

- **The `Api` client** calls `/graphql` through the Django test `Client`. Without `expect_errors=True` it fails if
  the response has `errors`, and returns `data`; with it, it returns the whole response. The `ip` parameter sets
  `REMOTE_ADDR`: this is how login limits are tested.
- **Order helpers** live in `tests/test_office.py`: `place`, `accepted`, `make_rider`, `set_mode`;
  tests in other files import them (`from .test_office import place, accepted`). If you need a new one, add it there
  or in a local file, do not copy.
- **Service or GraphQL.** Check a rule and transitions by calling the service (`services.merchant_accept(...)`):
  it is fast and precise. Check permissions and response shape through `api` with a token of the right role.
- **Real threads** need `pytestmark = pytest.mark.django_db(transaction=True)`: without it, locks
  are not visible to the connections of other threads.
- **Test names are sentences**: `test_double_accept_succeeds_once`. The name tells what broke.

## File prefixes

| Prefix | What it checks | Examples |
|---|---|---|
| `test_ord_` | Order lifecycle: store rules, courier assignment, events, payouts, refunds, races | `test_ord_concurrency.py`, `test_ord_merchant_rules.py` |
| `test_sec_` | Security: private fields, sessions, staff permissions, login code, uploads | `test_sec_private_fields.py`, `test_sec_staff_scope.py` |
| `test_perf_` | Performance and data integrity: query count, pagination, wallet, subscriptions, models | `test_perf_queries.py`, `test_perf_wallet.py` |
| `test_arch…` | Service layer, background jobs, input parsing, observability (`test_arch_jobs.py`, `test_arch3_inputs.py`) | `test_arch_services.py` |
| `test_` without a prefix | End-to-end scenarios and separate modules: `test_order_flow.py`, `test_office.py`, `test_admin.py`, `test_contract_smoke.py` | |

Choose a new file by topic: order is `test_ord_`, protection is `test_sec_`, queries and money in the journal are `test_perf_`.
Do not create a new prefix.

## What must have a test

| What you change | What to check | Example |
|---|---|---|
| An order status transition | A valid transition passes; an invalid one raises `OrderError` and the status does not change | `tests/test_ord_merchant_rules.py`: `test_delivery_without_courier_cannot_be_picked_up`; direct assignment: `tests/test_perf_models.py`: `test_order_status_cannot_be_assigned_directly` |
| Money | Exact `Decimal` values, a journal entry written once, the past is not recalculated | `tests/test_perf_wallet.py`: `test_share_is_frozen_at_delivery`, `test_delivery_writes_entries_once` |
| Permissions | A foreign role and an anonymous user get a denial or `None` in private fields; the owner and the office can read | `tests/test_sec_private_fields.py`: `test_customer_and_foreign_store_cannot_read_restaurant_secrets` |
| Concurrency | Two threads at once: one wins, the other gets `OrderError`, the database has one record | `tests/test_ord_concurrency.py`: `race`, `test_double_accept_succeeds_once` |
| Query count | No more queries than with small data, however many rows there are | `tests/test_perf_queries.py`: `assert_flat`, `test_menu_query_count_is_flat` |

- **Status transition:** check both the order state after a denial and the `OrderEvent` event: an error must not
  leave half of the changes.
- **Money:** compare with `Decimal("…")`, not `float`. The `WalletEntry` journal is append-only, so check the number
  of rows after a repeated event.
- **Permissions:** check each role separately. Private fields return `None` (the resolver through `_gated`), not an error.
- **Concurrency:** use `race(...)` from `tests/test_ord_concurrency.py` and `wins`, `errors` from the same file.
  The file is marked `django_db(transaction=True)`.
- **Query count:** `assert_flat(grow, measure, ceiling)` grows the data and requires the count not to change.
  A new list without such a test easily turns into N+1.
- **GraphQL input:** a new parser in `apps/api/inputs.py` gets a test next to `tests/test_arch3_inputs.py`:
  bad input gives a readable error, not a crash.
- **Background job:** a repeat is safe. Example: `tests/test_arch_jobs.py`:
  `test_sweep_recovers_a_lost_merchant_sms_once`.

## Contract

`tests/contract.py` and `tests/test_contract_smoke.py` run every operation of the apps. The procedure for adding
an operation and tests is in [`graphql-contract.md`](../architecture/graphql-contract.md), section 8. It is not duplicated here.

## Apps

| App | What exists |
|---|---|
| `apps/courier`, `apps/store` | `jest` (preset `jest-expo`), `*.test.ts(x)` files next to the code in `lib/` and `i18next.test.ts` |
| `apps/admin` | `jest`, files `__tests__/*.test.ts` |
| `apps/customer` | No tests. The check is the bundle build (`npx expo export`) |

Commands (from the app folder):

```bash
npm test -- --ci                                         # courier, store, admin
npx expo export --platform android --output-dir .export-check   # all four apps
npm run lint:console                                     # ban on console.*; in customer also undefined names
```

- **What to cover with `jest`:** pure functions and logic without a screen: formats, session, cache, geolocation throttling.
  Examples: `apps/courier/lib/utils/session.test.ts`, `apps/admin/__tests__/order-cache.test.ts`.
- **Screens and navigation** are not checked by `jest`: `tsc --noEmit` and the bundle build catch them. Move screen logic into
  a function in `lib/` so it can be tested.
- **The bundle build** needs `EXPO_PUBLIC_API_URL` with `https://` (in CI, `https://api.example.invalid`).
- **`apps/customer`:** keep changes minimal, the check is `npx expo export`. There are no types or tests there.
- **Shared code** `@dastras/core` and `@dastras/kit` is checked through the tests of the apps that use it
  (`apps/admin/__tests__/core-apollo.test.ts`, `core-format.test.ts`, `core-ws.test.ts`).
