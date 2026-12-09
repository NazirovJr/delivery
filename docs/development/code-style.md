# Code style

Rules the linter does not catch, or catches only in part. Python linter: `ruff check .` from `backend/`
(config: `backend/ruff.toml`); app checks are in `apps/CLAUDE.md`.

## General

- **A comment answers "why", not "what".** If the names make the meaning clear, write no comment.
  Example: `client_ip` in `backend/apps/api/views.py` explains why `X-Forwarded-For` must not be read.
- **Keep a comment short: one line.** Do not stretch into a paragraph what fits in one line.
- **Comments, error messages, logs in code, and all documentation (`docs/`) are in English.**
- **Do not leave commented-out code.** History lives in git.
- **Extend the existing function instead of writing a new one beside it.** Extract a new one when the old one is
  already large or hard to extend: this keeps copies of logic out of the code.
- **The names `restaurant` (store) and `rider` (courier) are frozen** (root `CLAUDE.md`, rule 1).
  New code uses the same words; do not introduce synonyms.
- **A user-facing string goes in three languages at once** (root `CLAUDE.md`, rule 7). The backend procedure is
  in the "Python" section.

## Python

### Formatting and linter

- **Line length is 120** (`line-length` in `ruff.toml`). Rule `E501` is off so long lines do not
  break tests and data tables; in regular code keep to 120.
- **Rule set** (`select` in `ruff.toml`): `E`, `F`, `W` (pycodestyle and pyflakes), `I` (import order),
  `B` (flake8-bugbear), `S` (flake8-bandit, security), `DJ` (flake8-django).
- **Exceptions:** in `tests/**`, `assert` (`S101`) and test passwords (`S105`, `S106`) are allowed;
  `apps/core/management/commands/seed_demo.py` may have demo passwords (`S106`); `apps/*/migrations` are not checked.
- **`ruff format` is not configured.** Do not run it on whole files: the diff becomes unreadable. Edit only the
  lines you change.
- **`# noqa` comes with the rule code and an explanation.** Example: the `haversine_km` import in `backend/apps/orders/services.py`.
- **Import order is set by rule `I`:** standard library, third-party, `apps.*`, relative.
  The exception is an import inside a function where otherwise there is an `orders` <-> `delivery` cycle. Do not move it to the top
  (`docs/architecture/backend.md`, section 1).

### Naming

- Functions, variables, modules: `snake_case`; classes: `CamelCase`; constants: `UPPER_SNAKE`.
- Start module-internal names with `_`: `_locked`, `_guard`, `_entry`.
- A user error is a class `<Area>Error` that inherits `Exception`: `OrderError`, `CatalogError`, `OtpError`.
  Add a new class to the `except` tuple in `guarded` (`backend/apps/api/resolvers/common.py`), or the client
  gets an internal error instead of a clear message.
- Name service functions that change an order by role and action: `merchant_accept`, `rider_take`, `staff_cancel`
  (`backend/apps/orders/services.py`).
- Tests: file `test_<area>_<topic>.py`, function `test_<what_happens>` as a sentence, for example
  `test_double_accept_succeeds_once`. File prefixes are in [`testing.md`](testing.md).

### User-facing strings

- **English source, through `gettext`.** In services and resolvers:
  `from django.utils.translation import gettext as _`, then `raise OrderError(_("The cart is empty"))`.
  In models and admin, where the string is evaluated at import time, use `gettext_lazy`.
- **Do not build a phrase with an f-string inside `_()`.** Do substitutions after the `_()` call: otherwise the string
  is not found in the dictionary.
- **The translation lives in the `T` dictionary in `backend/tools/translations.py`:** the key is the English string, the value is a
  tuple (Russian, Tajik). The command `python tools/translations.py` (from `backend/`) puts them as
  `msgstr` into the existing entries of `backend/locale/*/LC_MESSAGES/django.po`; it does not add a new `msgid`,
  for the procedure see [`i18n.md`](i18n.md). Do not edit translations in `.po` by hand, the script overwrites them. Then
  `python manage.py compilemessages --ignore=.venv`: `.mo` files are not kept in git.
- **The request language is `tg` or `ru`** (`language_from` in `backend/apps/api/views.py`): the server reads the
  `X-App-Language` header, then `Accept-Language`; the apps send the second. There is no English translation on the server.
- **Known debt:** push texts in `backend/apps/orders/events.py` are hardcoded in Russian. Do not copy this.

### Money

- **Amounts are `Decimal`, not `float`.** From a number or string: `Decimal(str(v))`, not `Decimal(0.1)`.
- **Round only with `q()`** from `backend/apps/orders/services.py` (to 0.01, `ROUND_HALF_UP`). In
  `backend/apps/delivery/wallet.py` rounding is `quantize(TWO)` with the `TWO` constant from `backend/apps/core/utils.py`.
  Do not use the built-in `round()`: it rounds to even and will differ from the wallet by one cent.
- **`float` appears only in `S.money`** (`backend/apps/api/serializers.py`): the apps expect a number.
- **Ignore amounts from the app:** the server calculates the price (`price_lines`, `place_order` in `orders/services.py`).

### Examples

| What | Where |
|---|---|
| Order status function: `@transaction.atomic` -> `_locked` -> checks -> `_guard` -> `save` -> event | `backend/apps/orders/services.py`: `merchant_accept` |
| User error with translation | `backend/apps/orders/services.py`: `OrderError`, `_locked` |
| Idempotent journal entry | `backend/apps/delivery/wallet.py`: `_entry`, `record_delivery` |
| Thin resolver: role, service, `@guarded` | `backend/apps/api/resolvers/store.py`: `resolve_accept` |
| Page ceiling for the client | `backend/apps/api/resolvers/common.py`: `window`, `paginate` |
| Side effects after commit | `backend/apps/orders/events.py`: `order_changed` |
| Short "why" comment | `backend/apps/api/views.py`: `client_ip` |

## TypeScript (courier, store, admin, core, kit)

- **`strict` is on** in the `tsconfig.json` of courier, store, admin. Check: `npx tsc --noEmit` in the app.
  Core and kit are built inside the apps and have no separate `tsconfig`.
- **No `any` in new code.** For an unknown value use `unknown` and narrow the type; describe an error with
  `describeError` from `@dastras/core`. Why: GraphQL and kit types catch errors only while the chain is not broken by `any`.
- **Operation types come from `lib/gql/graphql.ts`** (generated, not edited by hand) and are tied to the document
  through `TypedDocumentNode`. Example: `OFFICE_ORDERS` in `apps/admin/lib/apollo/documents.ts`. Do not write the data type by hand.
- **`Strict<T>` from `lib/gql/strict.ts`** wraps the response type where the resolver does not return `null` in lists and
  objects without `_id`: `TypedDocumentNode<Strict<G.OfficeOrdersQuery>, G.OfficeOrdersQueryVariables>`.
  To extract an item: `Strict<OfficeRidersQuery>["officeRiders"][number]` (`apps/admin/lib/hooks/useOffice.ts`).
- **Colors, spacing, fonts come from tokens.** In admin: `useDastras().c`, `space`, `radius`, `type` from
  `@/lib/ui/dastras` in `StyleSheet` or `style` (example: `Screen` in `apps/admin/lib/ui/common.tsx`).
  In courier and store, styles are set by NativeWind (`className`, colors from `tailwind.config.js`); take a color from
  the existing classes or tokens, do not write a new hex. A new color is a token in `design/tokens.json`.
- **No new inline hex.** Do not add a `#RRGGBB` literal to `style` or `className`. Do not copy old occurrences:
  for example, `Colors` in `apps/courier/lib/utils/constants/colors.ts`.
- **File and component names follow the neighbors.** A component is a `PascalCase` function with a named export
  (`Screen`, `ErrorState` in `apps/admin/lib/ui/common.tsx`). A hook is `useCamelCase` (`useOffice` in
  `apps/admin/lib/hooks/useOffice.ts`). Utilities are `kebab-case.ts` (`apps/admin/lib/utils/call-number.ts`,
  `apps/courier/lib/services/location-queue.ts`). A context in courier and store is `<name>.context.tsx`
  (`apps/courier/lib/context/global/location.context.tsx`). A screen is a file in `app/` by expo-router rules
  (`apps/admin/app/(app)/(tabs)/orders.tsx`, dynamic: `[id].tsx`).
- **Shared code goes in core and kit.** Money, dates and logging come from `@dastras/core` (`formatMoney`, `fmtDateTime`, `logger`);
  shared UI comes from `@dastras/kit` through `@/lib/ui/dastras`. `console.*` is forbidden.
- **UI strings go through `t(...)`** and in three languages at once; comments and messages in code are in English.
- **Formatting:** `prettier` in courier and store (`npm run format`); in admin follow the neighboring files:
  double quotes, semicolons.

## JavaScript (customer)

- **Follow the style of the existing file.** The app is JavaScript, with no types and no tests. The guide is `standard` without
  semicolons, single quotes, no space after the function name (`.eslintrc.json`,
  `apps/customer/.prettierrc.js`, `printWidth: 800`). Some files use another style (for example, `App.js` has `;` in places):
  follow the style of the file you edit.
- **No mass reformatting.** `npm run format` and `npm run lint:fix` touch the whole project: do not run them,
  the diff must contain only your change.
- **New code goes in the same structure:** a screen `src/screens/<Name>/<Name>.js` with `styles.js` beside it, a component in
  `src/components/<Name>/`, a hook and logic in a neighboring file, not in the screen. Example: `src/screens/Checkout/`
  (the structure, but not the size of `Checkout.js`).
- **Colors and shared UI** come from `src/utils/themeColors.js` and the kit through `src/ui/dastras/index.js`; no new hex.
- **GraphQL operations** go in `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; a document starts with the word
  `query`, `mutation`, `subscription` or `fragment`, with no `${...}` inside.
- **Strings go through `t(...)`**, camelCase key, ru, tg, en at once (`translations/`).
- **`console.*` is forbidden**, use `logger` from `@dastras/core`. Check: `npm run lint:console`.
- **Check** is the bundle build (`npx expo export --platform android --output-dir .export-check`): there are no types.
