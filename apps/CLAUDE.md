# Mobile apps (apps/)

Four Expo SDK 54 apps: `customer` (JS), `courier`, `store`, `admin` (TypeScript strict).
Structure, folder layout, session, push, configuration — in [docs/architecture/apps.md](../docs/architecture/apps.md).
Read it when you change how an app connects to `@dastras/core` or `@dastras/kit`.

## Commands

Run from the app folder. Each app has its own `package-lock.json`; there are no workspaces.

| Command | Apps |
|---|---|
| `npm ci` | all |
| `npx tsc --noEmit` | courier, store, admin (admin also has `npm run typecheck`) |
| `npm run lint:console` | all |
| `npm test -- --ci` | courier, store, admin (customer has no `test` script) |
| `EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check` | all |

- `expo export` fails without an `https://` address: the release check of the address in `environment.*`.
- `npm run lint` runs in CI with `--if-present`; for courier and store it does not block (known
  errors), customer has no such script.
- From the root: `node scripts/check-i18n.mjs`, `node design/gen-tokens.mjs --check`.
- The exact set of CI checks is the `apps` and `i18n` jobs in `.github/workflows/ci.yml`.

## GraphQL documents

An operation must live where the contract extractor and codegen can see it, otherwise it ends up
without a contract or without types.

| App | Folders |
|---|---|
| customer | `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; there are also documents next to screens and in `src/context` |
| courier | `lib/apollo/queries/`, `lib/apollo/mutations/`, `lib/apollo/subscriptions.ts`, `lib/api/graphql/` |
| store | `lib/apollo/queries/`, `lib/apollo/mutations/`, `lib/apollo/subscriptions.ts` |
| admin | `lib/apollo/documents.ts` |

- A new operation or field: regenerate the types (`tools/codegen`) and the contract (`backend/`), and
  commit the result. The order and commands are in
  [graphql-contract.md](../docs/architecture/graphql-contract.md), sections 4 and 5.
- A document starts with the word `query`, `mutation`, `subscription` or `fragment` and is not built
  with `${...}`. Otherwise the extractor skips it silently.
- In the TypeScript apps, take operation types from `lib/gql/graphql.ts` (generated, not edited by
  hand); `lib/gql/strict.ts` is the handwritten `Strict<T>`.
- The `REFRESH_TOKEN` and `REVOKE_REFRESH_TOKEN` operations live in `packages/core/apollo/operations.ts`;
  the extractor walks `packages/core`, but type codegen does not build types for them.

## Translations

- Add a user-facing string in ru, tg and en at once. Files: customer — `translations/{ru,tg,en}.js`;
  courier, store — `languages/{ru,tg,en}.js`; admin — `languages/{ru,tg,en}.ts`.
- Each app has its own key style; follow the neighboring keys in the file (described in `apps.md`, section 9).
- Check: `node scripts/check-i18n.mjs` from the root. The Tajik translation is machine-made: add new
  strings to `docs/i18n-review.md`.

## Rules

- Colors and spacing come from `@dastras/kit` (`useDastras().c`, `space`, `radius`), not a new hex.
  A new color is a token in `design/tokens.json` ([design/CLAUDE.md](../design/CLAUDE.md)).
  The NativeWind classes in `tailwind.config.js` are copied from the tokens by hand: change them
  together with the token.
- `console.*` is forbidden; use `logger` from `@dastras/core`. Why: `lint:console` fails in CI, and
  `logger` can be connected to an error sink (`setLogSink`).
- Shared code goes in `packages/core`, shared UI in `design/kit`. Do not copy between apps.
- Apps do not import the kit directly: courier, store and admin take it from `lib/ui/dastras/index.ts`,
  customer from `src/ui/dastras/index.js`.
- Enatega names: `restaurant` is the store, `rider` is the courier. They are built into the GraphQL
  schema, storage keys (`enatega-language`, `@enatega/rider/…`, `enatega-rider-multi-*`) and native
  resources (`enatega_logo`, the `enategamultivendor` scheme). Do not rename them: installed apps
  will log users out. Full list — `apps.md`, section 10.
- Courier and store are two diverging copies of the same code (`apps.md`, section 11). When you
  change a shared place, check the other one; do not copy new shared logic, move it to core.

## Do not copy

- `splash_claud_assets/` (courier), `AnimatedSplash` (customer, courier): Enatega leftovers.
- `Colors` and `themeColors.js` with the old palettes: take colors from the kit.
