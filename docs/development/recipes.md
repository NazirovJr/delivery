# Recipes for common changes

Step-by-step procedures for frequent changes. The rules they rest on are described in other documents and are not
repeated here: [root `CLAUDE.md`](../../CLAUDE.md), [`backend/CLAUDE.md`](../../backend/CLAUDE.md),
[GraphQL contract](../architecture/graphql-contract.md), [backend](../architecture/backend.md),
[apps](../architecture/apps.md). Branches, commits and readiness: [`workflow.md`](workflow.md); tests: [`testing.md`](testing.md).
Backend commands run from `backend/`, app commands from the app folder.

## 1. A field in a GraphQL type (output)

The order and what CI catches: [graphql-contract.md, 5.1](../architecture/graphql-contract.md).

1. `backend/apps/api/schema.graphql` -> the field in the right `type`, nullable.
2. `backend/apps/api/serializers.py` -> the key in the serializer dictionary of this type; a private field goes through `_gated`.
3. The gql document of the app that reads the field -> add the field to the selection.
4. From `tools/codegen/`: `npm run generate`. From `backend/`: `python tools/extract_enatega_ops.py ../apps contract`.
5. A test in `backend/tests/` that reads the field through `api(...)` (a fixture from `tests/conftest.py`).

Check: `python tools/validate_contract.py && pytest tests/test_contract_smoke.py tests/test_order_flow.py`.

Example: the `instructions` field of type `Order`: `schema.graphql`, the key `"instructions"` in the `order` function (`serializers.py`),
checked in `test_full_order_flow` (`tests/test_order_flow.py`).
Do not: rename or change the type of an existing field; edit `contract/*` and `lib/gql/graphql.ts` by hand.

## 2. A mutation with a service and a test

The order for an operation and for an input shape: [graphql-contract.md, 5.2 and 5.3](../architecture/graphql-contract.md).

1. `schema.graphql` -> the mutation in `type Mutation` (ours goes in the "Dastras additions" block or `extend type`).
   A new input is `scalar XxxInput`.
2. The rule is a service function (for orders, `apps/orders/services.py`): `@transaction.atomic`, lock, check,
   an `OrderError` with text through `_()`. The resolver contains no logic.
3. The resolver in `apps/api/resolvers/<role>.py`: `@mutation.field("name")`, then `@guarded`; the first line is the access
   check (`ctx(info).require_user()` etc.); the result is `S.<type>(...)`.
4. Input scalar: a parser in `apps/api/inputs.py` and an entry in `PARSERS`; the shape in `scalars` of
   `tools/codegen/codegen.ts` exactly as in the parser (CI does not check this). The resolver reads the cleaned dictionary.
5. The gql document in the app (folders: [`apps/CLAUDE.md`](../../apps/CLAUDE.md), "GraphQL documents");
   `npm run generate` in `tools/codegen/`, then `python tools/extract_enatega_ops.py ../apps contract`.
6. Tests: the service directly, the operation through `api(...)`, the parser next to `tests/test_arch3_inputs.py`.

Check: `python tools/validate_contract.py && pytest tests/test_ord_merchant_rules.py tests/test_arch3_inputs.py tests/test_order_flow.py`.

Example without input: `acceptOrder` -> `resolve_accept` (`apps/api/resolvers/store.py`) -> `merchant_accept`
(`orders/services.py`); tests `test_full_order_flow` (`tests/test_order_flow.py`) and
`test_pickup_order_still_completes` (`tests/test_ord_merchant_rules.py`).
Example with input: `reviewOrder` -> `ReviewInput` in `schema.graphql`, `review_input` in `inputs.py`, `ReviewInput` in `scalars`
(`codegen.ts`), `resolve_review` (`resolvers/customer.py`), the `reviewOrder` document in
`apps/courier/lib/apollo/mutations/order.mutation.ts`, the parser test `test_parser_rejects` (`tests/test_arch3_inputs.py`).
Do not: trust amounts and prices from the input; leave a resolver without `@guarded` and without `require_*`.

## 3. A model and a migration

1. A class in `apps/<app>/models.py`, labels through `gettext_lazy`. A model with money or permissions goes into the
   `auditlog.register` loop in `CoreConfig.ready` (`apps/core/apps.py`).
2. From `backend/`: `python manage.py makemigrations <app> -n <name>`. The migration is additive only: a new table,
   a new field with `null=True` or `default`, an index. Deleting and renaming do not belong in this PR.
3. A data move is a separate `RunPython` migration, repeatable and with a reverse function.
4. Admin is `apps/<app>/admin.py`; an action checks the permission ([security.md](../architecture/security.md)).
5. A test for the new constraint or index.

Check: `python manage.py makemigrations --check --dry-run && pytest tests/test_perf_pagination.py`.

Example: the `WalletEntry` model (`apps/delivery/models.py`) and the migration `apps/delivery/migrations/0004_wallet_entry.py`;
fields on an existing model: `apps/orders/migrations/0008_order_reminder_state.py`; a migration test:
`test_migration_adds_the_indexes` (`tests/test_perf_pagination.py`).
Do not: edit an applied migration; add `NOT NULL` without `default` to an existing table.

## 4. A side effect of an order status change

The status is changed only by functions in `apps/orders/services.py`; they call `events.order_changed` ([backend.md](../architecture/backend.md)).

1. An effect needed on every change (push, SMS, publish) goes in `_fan_out` (`apps/orders/events.py`) with a condition on
   `origin` or `order.order_status`. This is the body of the `fan_out_order_event` task: it runs after commit.
2. A delayed effect is a task in `apps/orders/tasks.py` and a `schedule_...` function next to it, called from `_fan_out`;
   recovery after Redis loss is in `sweep_reminders_task`.
3. A DB write together with the status change (wallet, journal) goes in the service function itself, in its transaction.
4. A new transition is a method in `Order` (`apps/orders/models.py`, `@transition`) and a service function modeled on
   `merchant_accept`: `_locked`, `_guard`, `save`, `events.order_changed`.

Check: `pytest tests/test_ord_fanout.py tests/test_arch_jobs.py tests/test_ord_concurrency.py`.

Example: an SMS to the store if it did not react is the `origin == "new"` branch in `_fan_out`, `schedule_merchant_sms_fallback`
and `merchant_sms_fallback_task` (`orders/tasks.py`); tests `test_sweep_recovers_a_lost_merchant_sms_once`
(`tests/test_arch_jobs.py`) and `test_new_order_pushes_use_the_loud_channel` (`tests/test_ord_fanout.py`).
Do not: call `send_push`, SMS and `pubsub.publish` from a service or resolver inside a transaction; assign
`order_status` or change the status through `.update()`.

## 5. A Celery task

1. A function with `@shared_task` in the app's `tasks.py` (retry parameters: `RETRY` in `apps/orders/tasks.py`, in
   `apps/accounts/tasks.py` they are in the decorator itself). Import models inside the function. The task is idempotent: a repeat
   does not send a second time (claiming the work is a conditional `update`, as in `merchant_sms_fallback_task`).
2. Call from code with `.delay(...)` or `.apply_async(..., countdown=...)`, after commit (`transaction.on_commit`).
   Pass `pk` in the arguments, not ORM objects.
3. Periodic: an entry in `CELERY_BEAT_SCHEDULE` (`config/settings.py`):
   `{"task": "apps.<app>.tasks.<name>", "schedule": seconds or crontab(...)}`. Modules are found automatically
   (`autodiscover_tasks` in `config/celery.py`).
4. Test: call the function directly (without `REDIS_URL` Celery runs inline). Add a new periodic task to
   the expected set in `test_tasks_retry_and_celery_is_acks_late_with_limits`: the test checks the whole `CELERY_BEAT_SCHEDULE`.

Check: `pytest tests/test_arch_jobs.py tests/test_ops_monitor.py`.

Example: periodic is `cleanup_task` (`apps/accounts/tasks.py`, entry `cleanup-old-rows`, test
`test_cleanup_drops_old_codes_and_notifications`); one-off with retries is `merchant_sms_fallback_task`.
Do not: write a task without a retry on an external service failure; call network code while handling a request.

## 6. Push

1. Backend: `send_push`, `send_pushes` or `notify_user` from `apps/accounts/push.py`. Call from `_fan_out` or from
   `transaction.on_commit`: network only after commit (rule 4 of the root `CLAUDE.md`).
2. In `data`: `type` and an identifier (`orderId`); the loud new-order sound is the fifth element of the tuple, `NEW_ORDER`.
3. The title is `_()` under `override("ru")`, as in `_push_restaurant_new_order`; Russian text without `gettext` is known
   debt, do not add more.
4. App: a handler by `data.type` in the app context or in `packages/core/device/`; the channel and sound are shared
   (`NEW_ORDER_CHANNEL`, `NEW_ORDER_SOUND` in `packages/core/device/push.ts`).
5. Test: `push.console_outbox` (`PUSH_BACKEND=console`) contains a message with the right `type`.

Check: `pytest tests/test_ord_fanout.py tests/test_ord_dispatch.py`.

Example: `_push_restaurant_new_order` (`orders/events.py`) and `test_new_order_pushes_use_the_loud_channel`
(`tests/test_ord_fanout.py`).
Do not: change the `new-order` channel or the `beep3.mp3` sound on only one side; call `send_push` in a request outside `on_commit`.

## 7. An environment variable

The rule is I12 in [`rules.md`](../infrastructure/rules.md); the tables are in [`environments.md`](../infrastructure/environments.md).

1. `backend/config/settings.py` -> `env(...)`, `env.int(...)` or `env.bool(...)` with a production-safe
   default; a secret goes through `_require_secret`, with no default.
2. `backend/.env.example` -> a line with an explanation (compose reads the whole `.env`: `env_file` in `docker-compose.yml`).
3. `docs/infrastructure/environments.md` -> a row in the right table: the name, where it is read, whether it is required, the
   default value, how it differs between environments.
4. If security depends on the value, add a test modeled on `tests/test_sec_settings.py`.

Check: `pytest tests/test_sec_settings.py`.

Example: `HEARTBEAT_PING_URL`: `settings.py`, `.env.example`, a row in `environments.md`.
Do not: read `os.environ` outside `settings.py`; set a default that is dangerous in production.

## 8. A translation string

The full procedure is in [`i18n.md`](i18n.md): backend is section 2, apps are section 4.

- Backend: `_("English source")`, an entry in the `T` dictionary in `backend/tools/translations.py`, then from `backend/`
  `python tools/translations.py` and `python manage.py compilemessages --ignore=.venv`. The script fills only
  existing `.po` entries: how a new `msgid` gets into it is in `i18n.md`, section 2, step 3.
- Apps: the key in `ru`, `tg`, `en` of the same app at once, then `t(...)` on the screen;
  `node scripts/check-i18n.mjs` from the root. New Tajik text goes in `docs/i18n-review.md`.

Example: backend is `"Order not found"` in `T` and `_("Order not found")` in `orders/services.py`; app is the keys
`riders.*` in `apps/admin/languages/{ru,tg,en}.ts`, calls in `apps/admin/app/(app)/(tabs)/couriers.tsx`.
Do not: edit `django.po` by hand; add a key only in `ru`.

## 9. A screen in courier, store or admin

Routes are the `app/` folder (expo-router); the alias `@/*` points to the app root.

1. The route file: courier is `app/(tabs)/…` or a route folder; store is `app/(protected)/…`; admin is `app/(app)/…`
   (a tab is `app/(app)/(tabs)/<name>.tsx`). The default export is a component; role access is `withCapability(...)`.
2. An admin tab: an entry in `TABS` of the file `app/(app)/(tabs)/_layout.tsx` and a `nav.<name>` key in the three translation files.
3. Data: a gql document in the app folder ([`apps/CLAUDE.md`](../../apps/CLAUDE.md), "GraphQL documents"): admin is
   `lib/apollo/documents.ts`; courier and store are `lib/apollo/queries/` or `mutations/`. Then `npm run generate` in
   `tools/codegen/` and `python tools/extract_enatega_ops.py ../apps contract` in `backend/`. Types come from `lib/gql/graphql.ts`.
4. The query hook goes in `lib/hooks/` (admin: `useOffice.ts`); the screen only displays.
5. Layout comes from `lib/ui/dastras` (`AppBar`, `Card`, `DText`, `space`, `useDastras`), colors are tokens, no hex.
6. Strings: recipe 8. Logging: `logger`, not `console.*`.

Check:

```bash
npx tsc --noEmit && npm run lint:console && npm test -- --ci
EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check
node scripts/check-i18n.mjs   # from the root
```

Example: the admin "Couriers" tab is `apps/admin/app/(app)/(tabs)/couriers.tsx`, the `OFFICE_RIDERS` document
(`lib/apollo/documents.ts`), the `useRiders` hook (`lib/hooks/useOffice.ts`), the `couriers` entry in `TABS`.
Do not: copy a component between apps (shared code goes in `@dastras/kit` and `@dastras/core`); build a
gql document through `${...}`: the extractor skips it.

## 10. A design token

Kit rules and the move into the apps: [`design/CLAUDE.md`](../../design/CLAUDE.md).

1. `design/tokens.json` -> a new item in `color.tokens` (`light` and `dark` values, `usage`) or in a neighboring group
   (`spacing`, `radius`, `opacity`).
2. From the root: `node design/gen-tokens.mjs`; commit `design/kit/tokens.ts`.
3. Copy a new color by hand into `tailwind.config.js` of the apps with NativeWind and into `apps/customer/src/utils/themeColors.js`.
4. In code: `useDastras().c.<nameInCamelCase>`.

Check: `node design/gen-tokens.mjs --check`, then `npx tsc --noEmit` in courier, store, admin.

Example: the token `surface-sunken` in `design/tokens.json` and the key `surfaceSunken` in `design/kit/tokens.ts`.
Do not: edit `design/kit/tokens.ts` by hand; put platform differences in `tokens.json` (they are in `rnOverrides` in `design/gen-tokens.mjs`).
