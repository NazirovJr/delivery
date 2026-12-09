# Architecture principles

Twelve rules the code stands on. Each has: the rule, what breaks without it, an example in code,
and how to check it. An example is a path and a name without line numbers: open it and repeat the
approach. The system map is in [`overview.md`](overview.md), the short list of prohibitions is in
[`CLAUDE.md`](../../CLAUDE.md). Violations that already live in the code are listed under exceptions:
do not copy them. `pytest` commands run from `backend/`.

## P1. The resolver is thin

**The resolver parses input, checks access, calls a service and serializes the result. It has no business rules.**

- Why: a rule in a resolver does not run when the action is called from the admin, a task or another resolver. Two places with one rule drift apart.
- Example: `backend/apps/api/resolvers/customer.py: resolve_place_order`. It checks the idempotency key, the limit and the phone, and hands the calculation and the write to `orders/services.py: place_order`.
- How to check: in review, ask whether the same action can be called without GraphQL. If not, the logic is not in a service.
- Exceptions: the access check and the request limit stay in the resolver (`Ctx.require_*` in `api/auth.py`, `rate_limit` in `resolvers/common.py`).

## P2. Business rules live in the `services.py` of their app

**Rules and database writes go in the app's service. An expected user error is an exception of its own class.**

- Why: a resolver turns only known classes into a GraphQL error. A foreign exception becomes "Internal server error" and goes to Sentry.
- Example: `backend/apps/orders/services.py` (`OrderError`) and `backend/apps/catalog/services.py` (`CatalogError`). They are wrapped by `guarded` from `api/resolvers/common.py` (it catches `CatalogError`, `OrderError`, `OtpError`, `UserError` and `ValidationError`).
- How to check: add a new error class to the tuple in `guarded`. `pytest tests/test_arch_services.py`.
- Exceptions: the office chat raises `ChatError` (`delivery/office_chat.py`), caught separately in `resolvers/office.py` and `office_chat_admin.py`. `delivery/services.py` uses `OrderError` from `orders`.

## P3. A state change is in a transaction and under a lock

**A function that changes an order is marked `@transaction.atomic` and first takes the order row through `_locked` (`select_for_update`).**

- Why: two couriers press "take" at the same time, both pass the check, and the order is assigned twice.
- Example: `backend/apps/orders/services.py: _locked`, used in `merchant_accept`, `rider_take`, `staff_assign`, `rider_set_status`. The transition is done by `_guard(order.accept, …)`: it turns `TransitionNotAllowed` into `OrderError`. The `order_status` field is declared as `FSMField(protected=True)`, so direct assignment fails.
- How to check: `pytest tests/test_ord_concurrency.py` (double accept, double rider_take, parallel withdrawals).
- Exceptions: `place_order` locks not the order but the store (`select_for_update` on `Restaurant`), because the order does not exist yet.

## P4. Side effects run after commit and do not harm the request

**Push, SMS and Redis publishing start in `transaction.on_commit` and are wrapped so that a failure is logged and does not cancel the order.**

- Why: the network can fail while the order is already saved. An exception inside the transaction would roll back an order that was already accepted.
- Example: `backend/apps/orders/events.py: order_changed` (registers `_after_commit` with `robust=True`). The heavy part is moved to Celery: `orders/tasks.py: fan_out_order_event`.
- How to check: `pytest tests/test_ord_fanout.py` (dead broker, dead Redis). A question for review: does the request handler make a network call?
- Exceptions: `/maps/*` calls Google directly in the request (`core/maps.py`), but that is a separate endpoint, not an order change; it has the timeout `GOOGLE_MAPS_TIMEOUT`.

## P5. A retry is safe

**Any operation that the app or Celery can repeat does not create a duplicate.**

- Why: the network in Panjakent is unstable, so the client repeats the request; Celery repeats the task. A duplicate is a second order or a double charge.
- Example: `place_order` looks for the earlier order by `idempotency_key`, and the unique constraint `order_user_idempotency_key_uniq` in `orders/models.py` catches the race. In the wallet — `delivery/wallet.py: _entry` (`get_or_create` by entry kind and owner).
- How to check: `pytest tests/test_ord_place_idempotency.py`, `pytest tests/test_arch_jobs.py` (reminders are not sent twice).
- Exceptions: none.

## P6. Money goes to the ledger, in the same transaction

**An accrual is written to the `WalletEntry` ledger in the same transaction as the state transition. The balance is the sum of the ledger.**

- Why: if the money record lags behind the status, a delivered order is unpaid for the courier, or paid twice.
- Example: `orders/services.py: _deliver` calls `delivery/wallet.py: record_delivery` before `order.save()`. The other events are `record_refund`, `record_payout`, `record_handin`.
- How to check: `pytest tests/test_perf_wallet.py`, `tests/test_arch_services.py`. A question for review: does the balance change anywhere except `record_*`?
- Exceptions: none. The courier's rate is fixed at the moment of delivery; changing the setting does not recalculate the past.

## P7. The GraphQL contract is the boundary, and the client is not trusted

**GraphQL names and shapes are frozen and change by addition only. The server calculates prices itself and checks all values from the client.**

- Why: installed apps cannot be updated by force. A rename breaks them, and trusting client amounts lets someone order for zero.
- Example: `backend/tests/test_contract_smoke.py` runs all app operations against the schema. `place_order` takes prices from the catalog (`price_lines`) and ignores client amounts. Input is parsed in `api/inputs.py`.
- How to check: from `backend/` — `python tools/extract_enatega_ops.py --check ../apps contract`, `python tools/validate_contract.py`, `pytest`.
- Exceptions: none.

## P8. Domain apps do not import `apps.api`

**`accounts`, `core`, `catalog`, `orders`, `delivery`, `support` do not import `apps.api`. The dependency goes one way: `api` knows the domain, the domain does not know `api`.**

- Why: otherwise the domain cannot be used and tested without GraphQL, and import cycles break startup.
- Example: `backend/apps/catalog/services.py` and `backend/apps/support/` do not import `apps.api`.
- How to check: from `backend/` — `lint-imports` (the contract and the `ignore_imports` allowlist are in `backend/.importlinter`, the step is in CI). A new `apps.api` import from the domain fails the check; do not add an entry to the allowlist.
- Exceptions (known debt, do not add new ones; do not copy these files):

| File | What it imports |
|---|---|
| `backend/apps/orders/events.py` | `apps.api.pubsub` |
| `backend/apps/delivery/services.py` | `apps.api.pubsub` |
| `backend/apps/delivery/office_chat.py` | `apps.api.pubsub` |
| `backend/apps/core/maps.py` | `apps.api.views.client_ip` |
| `backend/apps/accounts/signals.py` | `apps.api.auth.drop_session_state` (inside a function) |

## P9. The event carries only an id, the subscriber reads the data

**A pub/sub message carries an id and `origin`. The subscriber reads the data from the database itself, for its own viewer.**

- Why: a message with an order snapshot goes stale while it sits in the queue, and can expose fields that belong to someone else. Rereading gives fresh data and applies the viewer's rights.
- Example: `orders/events.py: _publish_realtime` publishes `{"order", "origin"}` to the `ch_*` channels from `api/pubsub.py`. It is read by `api/resolvers/subscriptions.py: order_resolve` through `_load_order`, and rights are checked by `_can_see_order`.
- How to check: `pytest tests/test_perf_subscriptions.py`, `tests/test_ws_transport.py`.
- Exceptions: none. The chat and the courier's coordinates (`ch_chat`, `ch_rider_location`) work the same way.

## P10. Configuration comes from the environment, an unsafe value fails startup

**Secrets and addresses come from environment variables. A weak value outside `DEBUG` stops the app from starting.**

- Why: a default secret in production is a token signed by someone else.
- Example: `backend/config/settings.py: _require_secret` (at least 32 characters, the prefixes `change-me` and `dev-insecure` are rejected). A `JWT_SECRET` equal to `DJANGO_SECRET_KEY` is rejected too, and so is one built into the Celery process without explicit permission.
- How to check: `pytest tests/test_sec_settings.py`. A new variable means a change to `settings.py` and `.env.example` in one PR.
- Exceptions: `DEBUG` allows development values; `demo.sh` turns on demo mode explicitly.

## P11. The resolver checks access, private data goes through `_gated`

**The role is checked at the start of the resolver with the `Ctx.require_*` methods. A private serializer field is computed only for those who are allowed.**

- Why: GraphQL returns any requested field. Without a check, a client reads a courier's phone or a store's keys.
- Example: `backend/apps/api/auth.py` (`require_user`, `require_rider`, `require_office`, `require_restaurant`) and `backend/apps/api/serializers.py: _gated`.
- How to check: `pytest tests/test_sec_private_fields.py`, `tests/test_sec_staff_scope.py`.
- Exceptions: public catalog queries (the menu, the list of stores) run without login and return only public fields.

## P12. Shared app code goes in a package, generated files are compared in CI

**Logic shared by the apps lives in `@dastras/core`, shared UI in `@dastras/kit`. Generated files are not edited by hand, and CI compares them with the source.**

- Why: a copy across four apps drifts apart within a month. An edit to a generated file is lost on the next generation.
- Example: `packages/core/apollo/client.ts` (one client for all apps), `design/kit/tokens.ts` (from `design/tokens.json`). CI checks the contract (`extract_enatega_ops.py --check`), types (`tools/codegen`), tokens (`node design/gen-tokens.mjs --check`), translations (`node scripts/check-i18n.mjs`) — the jobs `backend`, `apps`, `i18n` in `.github/workflows/ci.yml`.
- How to check: the commands from `CLAUDE.md`, section "Checks before committing". A question for review: is there a function copied from another app?
- Exceptions: colors in the apps' `tailwind.config.js` and `apps/customer/src/utils/themeColors.js` are copied by hand (known debt, take a new color from the kit).
