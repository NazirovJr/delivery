# @dastras/core (packages/core)

UI-free code shared by the four apps: Apollo client and session, formats, push, maps, network, `logger`.
The module table, the link chain and the Apollo timeouts — in [docs/architecture/apps.md](../../docs/architecture/apps.md), section 3.

## What belongs here and what does not

- Only what two or more apps need. Logic of a single app stays in that app.
- No screens and no knowledge of a specific app: no imports from `apps/`, no storage keys, no app
  names. The app passes everything as a parameter (example: `createApolloClient` takes `tokens`, `lockKey`,
  `onSessionExpired`; `callNumber` takes translation keys). Why: the package is built inside each app.
- No user-facing text is hardcoded: the label comes as a prop, like `label` in `OfflineBanner` (`net/index.tsx`).
- Only small helper UI without its own strings is allowed. Visual components go in `design/kit`.
- It does not depend on `@dastras/kit`. The reverse dependency exists: `design/kit/format.ts` takes `formatMoney` from core.
- `console.*` is forbidden here too. The exception is `logger.ts` itself. Use `logger` and `describeError` instead.
- Format money and dates with the functions from `format/` (dates in `Asia/Dushanbe`); do not make a copy in an app.

## How it is connected

- In the app's `package.json`: `"@dastras/core": "file:../../packages/core"`. npm makes a symlink, there are no workspaces,
  each app has its own `package-lock.json`. A change in core is visible to the app at once; `npm ci` is not needed.
- The app's `metro.config.js` wraps the config in `@dastras/core/metro` (`packages/core/metro.js`): the package folder
  goes into `watchFolders`, and `react` and `react-native` come from the app. Do not add dependencies to
  `packages/core/package.json` instead of peers: a second `react` instance breaks hooks.
- `tsc` in courier, store, admin runs with `preserveSymlinks`, so it sees the core sources as part of the app.

## Public exports

- The entry point is `index.ts`; add a new module there with `export *` (folders through their `index.ts`).
- `maps-config.js` is not exported: `app.config.js` loads it by path.
- Renaming, removing or changing the signature of an export breaks the apps, and the package itself will not show the error.
  Check: `npx tsc --noEmit` in courier, store, admin and `npx expo export --platform android --output-dir .export-check`
  in all four (customer is JavaScript, it only needs the bundle build; `EXPO_PUBLIC_API_URL` with `https://`).
  Look for usages in all apps: `find_referencing_symbols` or `grep -rn "<name>" apps`.

## GraphQL operations

Shared operations (`REFRESH_TOKEN`, `REVOKE_REFRESH_TOKEN`) live in `apollo/operations.ts`. The contract extractor
walks `packages/core` (see [graphql-contract.md](../../docs/architecture/graphql-contract.md), section 4a): after
a new operation, regenerate `backend/contract/`. Type codegen does not build types for core: describe the response type next to it.

## Tests

The package has no tests of its own, and no jest config here. App tests check the core code:
`apps/admin/__tests__/core-apollo.test.ts`, `core-ws.test.ts`, `core-format.test.ts`, `logger.test.ts`
and `apps/courier/__tests__/location-throttle.test.ts`. If you changed core, run `npm test -- --ci` in admin and courier.
Cover a new pure function with a test in one of them.

## Be extra careful

- Parallel refresh-token exchange: `createAuthSession` (`apollo/session.ts`) shares one exchange per `lockKey`.
  The server treats a second parallel exchange of the same token as theft and closes the sessions. Do not change the `flights` logic
  without reading [backend/docs/auth.md](../../backend/docs/auth.md).
- Mutations are not retried (order creation): do not change the `retryLink` rule in `apollo/client.ts`.
- The `new-order` channel and the `beep3.mp3` sound in `device/push.ts` match `backend/apps/accounts/push.py`; change them together.
