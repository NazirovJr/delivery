# Dastras

Food and goods delivery in Panjakent (Tajikistan). One repository holds a Django backend and four
Expo mobile apps. The customer, courier and store apps are a fork of Enatega (MIT): the backend
is written for their GraphQL contract and must keep it.

## Map

| Folder | What is inside |
|---|---|
| `backend/` | Django 5.2, GraphQL (Ariadne), PostGIS, Redis, Celery; the admin site is the back office |
| `backend/apps/` | `accounts`, `core`, `catalog`, `orders`, `delivery`, `support` — domain; `api` — GraphQL |
| `apps/customer/` | Customer app. JavaScript, React Navigation |
| `apps/courier/`, `apps/store/` | Courier and store apps. TypeScript, expo-router |
| `apps/admin/` | "Dastras Офис" — the dispatcher's mobile app, not a web admin |
| `packages/core/` | `@dastras/core`: Apollo client, session, formats, push, offline, `logger` |
| `design/` | `tokens.json` and the UI kit `@dastras/kit` (`design/kit/`) |
| `tools/codegen/` | Generates TypeScript types from the GraphQL schema |
| `scripts/` | Checks for translation keys |
| `docs/` | Documentation, table of contents — `docs/README.md` |

In code, `restaurant` means "store" and `rider` means "courier": these are Enatega names.

## Main rules

1. **GraphQL names are frozen.** `_id`, typos (`Bussiness`, `Availablity`), status strings
   (`CANCELLEDBYREST`) and the coordinate order `[lng, lat]` do not change. The contract
   changes by addition only. Otherwise already installed apps break.
2. **Order status changes only through the functions in `backend/apps/orders/services.py`.**
   They take a lock, check the transition, and write the event and the wallet. Assigning
   `order_status` raises an error (`protected=True`), and `.update()` skips all of this.
3. **Money is `Decimal`, rounded with `q()`** (`orders/services.py`). `float` appears only
   in the serializer (`S.money`). Amounts from the app are ignored: the server calculates prices.
4. **Push, SMS and Redis publishing happen after commit**, through `orders/events.py` and
   Celery. Request handling makes no network calls: an external service failure must not
   break an order.
5. **Generated files are not edited by hand** (table below). CI compares them with
   the source.
6. **A GraphQL change is one PR:** `schema.graphql` → parser in `api/inputs.py` →
   shape in `tools/codegen/codegen.ts` (`scalars`) → document in the app and types →
   contract. Steps 2 and 3 are needed if an input changed.
7. **A user-facing string goes in three languages at once:** ru, tg, en in the app; in the
   backend, the source in `gettext` and the translation in `backend/tools/translations.py` (`docs/development/i18n.md`).
8. **Secrets live only in the environment.** A new variable means a change to `config/settings.py`
   and `.env.example` in one PR. There are no defaults that are dangerous in production.
9. **Shared app logic goes in `@dastras/core`, shared UI in `@dastras/kit`.**
   Copying between apps is forbidden. `console.*` is forbidden; use `logger` from core.
10. **Names with `enatega` in storage keys and native resources are not renamed**
    (`enatega-language`, `@enatega/rider/…`). The push channel `new-order` and the sound `beep3.mp3`
    match in `packages/core/device/push.ts` and `backend/apps/accounts/push.py`.
11. **The resolver checks access** with the `Ctx.require_user/rider/office/restaurant` methods
    (`api/auth.py`). Private fields in `api/serializers.py` are returned through `_gated`.
12. **Migrations only add.** A migration cannot be rolled back on the server; the only way
    back is a backup restore.

## Read before you edit

| What you touch | Document |
|---|---|
| Anything, for the first time | `docs/architecture/overview.md`, `docs/architecture/principles.md` |
| GraphQL schema, resolvers, contract | `docs/architecture/graphql-contract.md` |
| Models, services, orders, money, Celery, subscriptions | `docs/architecture/backend.md` |
| App code, `packages/core`, session, push | `docs/architecture/apps.md` |
| Office operations, `apps/admin`, courier assignment | `docs/office.md` |
| Login, tokens, roles, private fields, limits | `docs/architecture/security.md`, `backend/docs/auth.md` |
| Any code: style, tests, step-by-step recipes, branches and PRs | `docs/development/code-style.md`, `testing.md`, `recipes.md`, `workflow.md` (same folder) |
| `Dockerfile`, `docker-compose*.yml`, `backend/deploy/`, `.github/` | `docs/infrastructure/rules.md`, `docs/infrastructure/ci.md`, `backend/docs/deploy.md` |
| Environment variables, a server failure | `docs/infrastructure/environments.md`, `docs/infrastructure/runbook.md` |
| `eas.json`, `app.config.js`, app versions and releases | `docs/release.md` |
| Screens, colors, components | `design/README.md` |
| The reason for an old decision or fix | `docs/architecture/decisions/`, `docs/audit.md`, `docs/plan.md` |

## Generated files

| File | Source | Command |
|---|---|---|
| `backend/contract/*` | gql documents in `apps/` and `packages/core` | from `backend/`: `python tools/extract_enatega_ops.py ../apps contract` |
| `apps/{admin,courier,store}/lib/gql/graphql.ts` | `backend/apps/api/schema.graphql` | from `tools/codegen/`: `npm ci && npm run generate` |
| `design/kit/tokens.ts` | `design/tokens.json` | from the root: `node design/gen-tokens.mjs` |
| `msgstr` in `backend/locale/*/LC_MESSAGES/django.po` | `backend/tools/translations.py` | from `backend/`: `python tools/translations.py` |

## Checks before committing

The same as in `.github/workflows/ci.yml`. Run them for the part you changed.

```bash
# backend/ (Python 3.12; tests need PostgreSQL with PostGIS in DATABASE_URL)
ruff check . && lint-imports
python manage.py makemigrations --check --dry-run
python tools/extract_enatega_ops.py --check ../apps contract
python tools/validate_contract.py
pytest --cov=apps --cov-fail-under=87

# apps/<app>/ (Node 22)
npx tsc --noEmit            # except customer: it is JavaScript
npm run lint:console
npm test -- --ci            # except customer: it has no tests
EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check

# root
node design/gen-tokens.mjs --check
node scripts/check-i18n.mjs && node scripts/check-doc-links.mjs
```

## Conventions

- Branches: `feat/…`, `fix/…`, `chore/…`, `docs/…`. Commit: "Area: what changed and why", one
  sentence in English: `Orders: auto-assign no longer takes over an order a courier already holds`.
- Update the document in the same PR as the code that changes it.
- Comments, messages in code and all documentation are in English.

## Known debt: do not copy

- Domain apps must not import `apps.api`. Today these do: `orders/events.py`,
  `delivery/services.py`, `delivery/office_chat.py`, `core/maps.py`, `accounts/signals.py`
  (allowlist in `backend/.importlinter`). Do not add new ones: `lint-imports` will fail.
- Push texts to couriers and the office (`orders/events.py`, `delivery/office_chat.py`, new complaint) are
  hardcoded in Russian, bypassing `gettext`. Customer pushes and SMS are translated.
- Colors in the apps' `tailwind.config.js` and in `customer/src/utils/themeColors.js`
  are copied by hand. Take a new color from the kit.
