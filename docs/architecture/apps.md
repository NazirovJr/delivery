# Mobile apps: architecture

Four Expo apps in `apps/` and two shared packages: `packages/core` (`@dastras/core`, not UI)
and `design/kit` (`@dastras/kit`, UI). Read this document when you change an app,
a shared package, or how they connect. Running on a phone and the list of changes relative to
Enatega are in [apps/README.md](../../apps/README.md).

## 1. The four apps

| | customer | courier | store | admin |
|---|---|---|---|---|
| Who | customer | courier | store | dispatcher ("Dastras Офис", mobile, not web) |
| Origin | Enatega fork | Enatega fork | Enatega fork | our own |
| Language | JavaScript | TypeScript strict | TypeScript strict | TypeScript strict |
| Entry point (`main`) | `node_modules/expo/AppEntry.js` -> `App.js` | `expo-router/entry` -> `app/` | `expo-router/entry` -> `app/` | `expo-router/entry` -> `app/` |
| Navigation | React Navigation 7 (`src/routes/index.js`, stack) | expo-router 6 | expo-router 6 | expo-router 6 |
| Styles | `StyleSheet` | NativeWind 4 | NativeWind 4 | NativeWind 4 |
| State | Context (`src/context`) + Apollo cache | Context (`lib/context`) + Apollo cache | Context + Apollo cache | Context + Apollo cache |
| Tests | none | jest-expo | jest-expo | jest-expo |
| Name in `package.json` | `dastras-customer-app` | `dastras-courier-app` | `dastras-store-app` | `dastras-office-app` |
| `name` / `slug` in `app.config.js` | Dastras / `dastras` | Dastras Courier / `dastras-courier` | Dastras Store / `dastras-store` | Dastras Офис / `dastras-office` |
| bundle id and `package` | `tj.dastras.customer` | `tj.dastras.courier` | `tj.dastras.store` | `tj.dastras.office` |
| URL scheme | `dastras` | `dastras-courier` | `dastras-store` | `dastras-office` |
| Config | `app.config.js` | `app.config.js` | `app.config.js` | `app.config.js` |
| Expo | `^54.0.38` | `^54.0.35` | `~54.0.37` | `^54.0.35` |
| expo-router | - | `~6.0.24` | `~6.0.24` | `~6.0.15` |

All four use React `19.1.0`, React Native `0.81.5` and `@apollo/client` 3.14. The source of versions is the `package.json`
of each app, not this document.

Folder layout:

| App | Code | What is where |
|---|---|---|
| customer | `src/` | `apollo`, `api`, `components`, `context`, `mode`, `routes`, `screens`, `services`, `ui`, `utils`, `assets`; next to it `App.js`, `index.js`, `i18next.js`, `translations/` |
| courier | `app/` + `lib/` | `app/` holds the expo-router screens (`(tabs)`, `chat`, `location`, `login`, `order-detail`); `lib/`: `api`, `apollo`, `context`, `gql`, `hooks`, `mode`, `services`, `ui`, `utils`, `assets` |
| store | `app/` + `lib/` | `app/(protected)`, `app/(un-protected)`; `lib/` as in courier, without `api` |
| admin | `app/` + `lib/` | `app/(app)`, `app/login.tsx`; `lib/`: `apollo`, `context`, `gql`, `hooks`, `ui`, `utils`, `assets` |

In the three expo-router apps the alias `@/*` points to the app root (`tsconfig.json`).

## 2. How the shared packages are connected

- In each app's `package.json`: `"@dastras/core": "file:../../packages/core"` and
  `"@dastras/kit": "file:../../design/kit"`. npm puts a symlink to the sources in `node_modules`.
- Metro: `metro.config.js` wraps the config in `@dastras/kit/metro` and `@dastras/core/metro`
  (`design/kit/metro.js`, `packages/core/metro.js`). The helper adds the real package folder to
  `watchFolders` and connects the app's `node_modules`, so that `react` and `react-native` come from the app.
- TypeScript: `tsconfig.json` of courier, store and admin has `preserveSymlinks: true`.
  `apps/customer/tsconfig.json` does not have it: there is no type checking there.
- There are no workspaces. Each app has its own `package-lock.json` and its own `npm ci`.
- The packages depend on the app's peer dependencies (`react`, `react-native`, `@apollo/client`, `graphql-ws`).
  The kit depends on core: `design/kit/format.ts` re-exports `formatMoney` as `formatPrice`.

In practice: a change in `packages/core` or `design/kit` is visible to the app at once, no reinstall is needed.
But no package builds on its own: only an app build shows the error. So a change to the public
exports of core or the kit is checked in all four: `npx tsc --noEmit` in the three TypeScript apps and
`npx expo export --platform android --output-dir .export-check` in each of the four (customer has no types).

## 3. `@dastras/core`

The entry point is `packages/core/index.ts`. Core has no screens and no dependencies on a specific app.
The package has no tests of its own: `apps/admin/__tests__/core-*.test.ts`, `logger.test.ts` and
`apps/courier/__tests__/location-throttle.test.ts` check it.

| Module | What it exports | Who uses it |
|---|---|---|
| `apollo/client.ts` | `createApolloClient`, `getAuthSession`, `wsBackoffMs`, types `CreateApolloClientOptions`, `ApolloRuntime` | `lib/apollo/index.ts` in courier, store, admin; `src/apollo/index.js` in customer |
| `apollo/session.ts` | `createAuthSession`, `isSessionErrorCode`, `getJwtExpiryTime`, types `AuthSession`, `RefreshResult` | the Apollo client inside `createApolloClient`; directly: `courier/lib/services/background-location.ts`; `getJwtExpiryTime`: customer |
| `apollo/tokens.ts` | `createSecureTokenStorage`, `secureKeyValueStore`, types `TokenStorage`, `KeyValueStore`, `TokenPair` | admin, store; courier through `lib/services/rider-tokens.ts`; customer writes to SecureStore itself (`src/utils/secureToken.js`) |
| `apollo/operations.ts` | `REFRESH_TOKEN`, `REVOKE_REFRESH_TOKEN` (gql documents) | `session.ts`; the contract extractor walks `packages/core`, both mutations are in `backend/contract/`, see [`graphql-contract.md`](graphql-contract.md), section 4a |
| `format` | money (`formatMoney`, `formatAmount`, `formatCompact`), dates in `Asia/Dushanbe` (`fmtDate`, `fmtTime`, `fmtDateTime`, `fmtWhen`, `fmtRelative`), `isOpenAt`, `nextOpening`, `businessClock`, `parseTimestamp`, `normalizeLang` | customer (`fmtRelative`, `isOpenAt`, `nextOpening`), `@dastras/kit` (`formatMoney`), admin tests |
| `device/push.ts` | `registerForPush`, `setupNotificationHandler`, `setupNewOrderChannel`, `NEW_ORDER_CHANNEL`, `NEW_ORDER_SOUND` | customer, admin, courier, store (see section 7) |
| `device/maps.ts` | `mapsAvailable`, `mapsUrls` | customer, courier (`mapsAvailable`, `mapsUrls`), admin |
| `device/call-number.ts` | `callNumber(phone, keys)`: a call through `tel:`, the app passes the translation keys | customer, courier, admin |
| `device/upload.ts` | `pickAndUploadImage`, `PermissionDenied` | admin |
| `net/index.tsx` | `OfflineBanner`, `useIsOnline`, `useOnReconnect`, `subscribeReconnect`, `subscribeOnline`, `isOnlineState`. For "is our API reachable" use these, not `NetInfo.addEventListener`: on Android its `isInternetReachable` can stay `false` after a network switch | the banner: all four; `useOnReconnect`: admin, courier, customer; `useIsOnline`: customer (`OfflineNote`) |
| `net/reachability.ts` | `configureReachability`, `livezUrl`, `onApiAnswer`: NetInfo checks the internet with `GET /livez` on our API, not with Google; `useNativeReachability: false` is what makes Android use this check | `createApolloClient`, so all four |
| `net/queue.ts` | `createBoundedQueue` | courier (`lib/services/location-queue.ts`) |
| `net/location-throttle.ts` | `shouldSendFix`, `distanceMeters`, the `LOCATION_*` thresholds | courier: `location.context.tsx` and `background-location.ts` |
| `logger.ts` | `logger`, `setLogSink`, `createSentrySink`, `describeError` | everywhere; `console.*` is forbidden, the only exception is this file |
| `maps-config.js` | the Google Maps key check function for `app.config.js` | `app.config.js` of customer, courier, admin |

`createApolloClient` builds the link chain in this order: `errorLink` -> `authLink` -> a split.
Subscriptions go to `quietWsLink` (graphql-ws), everything else goes `retryLink` -> timeout -> `httpLink`.

- Timeouts: a query 15 s, a mutation 30 s (`queryTimeoutMs`, `mutationTimeoutMs`), a token refresh request 10 s.
- Retry: up to 3 times, for queries (`query`) only. A mutation (for example, creating an order) is never retried; 4xx responses are not retried.
- 401 or the code `UNAUTHENTICATED` / `TOKEN_EXPIRED` / `INVALID_TOKEN`: `errorLink` refreshes the token through the session and retries the operation once. If the session is over, `onSessionExpired` is called (at most once a second).
- Socket: lazy, reconnects with exponential backoff, the token is read again on every connect, after a token refresh the socket reopens (`reconnectSocket`). `closeSocket` ends subscriptions quietly (sign-out).
- The app passes its own settings: URLs, `tokens`, `cache`, `getLanguage`, `extraHeaders`, `isAnonymousOperation`, `isSessionError`, `onOtherError`, `onSessionExpired`, `lockKey`.
- `extraHeaders` without an `operation` builds the headers of the token refresh and of the socket. Do not wait there for anything that sends its own request through the client: in courier and store the public token request waits in `authLink` for that same refresh, and the app hung on the splash screen. So the public token goes only on operations.

## 4. `@dastras/kit`

| File | What |
|---|---|
| `tokens.ts` | design tokens (colors, typography, spacing). Generated from `design/tokens.json` with `node design/gen-tokens.mjs`, not edited by hand |
| `theme.tsx` | `DastrasThemeProvider`, `useDastras`, `DText` |
| `controls.tsx`, `cards.tsx` | `Button`, `IconButton`, `AppBar`, `Chip`, `StatusPill`, `QuantityStepper`, `Card`, `ProductCard`, `OrderTracker`, `BottomNav` and others |
| `Icon.tsx`, `Atlas.tsx`, `BottomSheetModal.tsx` | icons, the "atlas" background, the bottom sheet |
| `format.ts` | shadows, `formatPrice`, `formatRating`, `formatDistance` |
| `fonts/`, `index.ts` | the Onest and Exo 2 fonts; `dastrasFonts` for `useFonts` |

Apps do not import the kit directly but through a re-export file: `lib/ui/dastras/index.ts` in courier, store
and admin, `src/ui/dastras/index.js` in customer (`stepperLabels` is there too). The root component loads the fonts:
`app/_layout.tsx` in the three apps and `App.js` in customer. Styling rules, colors and components are
in [design/README.md](../../design/README.md).

## 5. GraphQL in the app

| App | Where the documents are | Apollo setup |
|---|---|---|
| customer | `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; some documents sit next to the screens and in `src/context` | `src/apollo/index.js`, `setupApollo` |
| courier | `lib/apollo/queries/`, `mutations/`, `subscriptions.ts`; also `lib/api/graphql/` and `lib/services/` (in `background-location.ts` the mutation is inside a string) | `lib/apollo/index.ts`, `setupApollo` |
| store | `lib/apollo/queries/`, `mutations/`, `subscriptions.ts`; `lib/services/public-access-token.service.ts` | `lib/apollo/index.ts`, `setupApollo` |
| admin | `lib/apollo/documents.ts` | `lib/apollo/index.ts`, `setupApollo` (cache: `createCache`) |

- The types of courier, store and admin are in `lib/gql/graphql.ts` (generated, not edited by hand) and
  `lib/gql/strict.ts` with the `Strict<T>` type: it removes `null` from lists and makes `_id` required. It is needed where
  the resolver guarantees the values. Customer has no types.
- The contract pipelines and type generation are described in the "GraphQL types" section of
  [apps/README.md](../../apps/README.md); they are not duplicated here.
- Cache: customer has an `InMemoryCache` with policies in `src/apollo/index.js`; courier has `createCache()`; store has
  `new InMemoryCache()` without policies; admin has `createCache()` with page-by-page merging of office lists.
- Offline in customer: the cache is kept on disk for 7 days (12 hours by default) and erased on logout. Cart, the cafe
  screens, MyOrders, OrderDetail and Checkout show the saved data with `OfflineNote` (time of the last fetch,
  `src/apollo/dataTimes.js`) instead of the app-wide banner; `ErrorView` replaces a screen only when nothing is saved.
  A cache over the size limit forgets the menus visited longest ago (`persist.shrink`, `packages/core/apollo/shrink.ts`).
  `useRestaurant` shows a saved menu at once and asks the server again unless it was fetched in the last minute.
- Customer pictures share one disk cache (`src/utils/mediaCache.js`); the kit's `PhotoSlot` uses it through `PhotoUriContext`.

## 6. Session and background processes

- Tokens are kept in SecureStore (`createSecureTokenStorage`). Keys:

| App | Access / refresh | Where the key comes from |
|---|---|---|
| customer | `customer-token-multi` / `customer-refresh-token` | `src/utils/secureToken.js` |
| courier | `enatega-rider-multi-token` / `enatega-rider-multi-refresh-token` | `getRiderTokenKey`, `getRiderRefreshKey` in `lib/mode/rider-mode.ts` |
| store | `enatega-store-multi-token` / `enatega-store-multi-refresh-token` | `getStoreTokenKey`, `getStoreRefreshKey` in `lib/mode/store-mode.ts` |
| admin | `office_token` / `office_refresh_token` | `lib/apollo/index.ts` |

- The token refresh is "single flight": parallel calls with the same `lockKey` wait for one exchange
  (`flights` in `apollo/session.ts`). The server treats a second parallel `refreshToken` with the same token as
  reuse and closes the whole session chain ([backend/docs/auth.md](../../backend/docs/auth.md)).
- Courier and store pass `lockKey: tokenKey`. The courier's background location task
  (`apps/courier/lib/services/background-location.ts`) creates its own `createAuthSession` with
  `lockKey: config.tokenKey`: this is the same key as the Apollo client's (`lib/apollo/index.ts`), and the same
  `createRiderTokens`. While the app is alive, both share one exchange. If the keys diverge, the client and the task
  exchange one refresh token in parallel, the server takes it for theft and signs the courier out.
- When the session fails, the background task shows nothing (`onSessionExpired: () => {}`).
- The coordinate queue: `locationQueue` (`courier/lib/services/location-queue.ts`) is a `createBoundedQueue` of
  30 points, old ones are pushed out. Only points that got no response go into the queue
  (`isNetworkFailure`). `location.context.tsx` (on `useOnReconnect` reconnect and after a
  successful send) and `background-location.ts` flush it. `shouldSendFix` decides what to send: accuracy up to 50 m,
  no more often than every 8 s and no closer than 20 m to the previous point.
- Customer has no `lockKey`: its exchange is shared only within one client.
- Customer sign-in is by phone and SMS code only: `CreateAccount` (the guest view of the orders tab), `PhoneNumber`,
  `PhoneOtp`, then `EditName` for a new person.
- Customer sign-in screens are pushed over the screen the person came from. After sign-in `leaveSignIn`
  (`src/utils/leaveSignIn.js`) removes them, so no screen passes a return address. The navigator is remounted only on
  sign-out (`src/routes/index.js`): signing in keeps the open screens and the text typed on them.
- The customer errand form (`screens/Errand`) is filled without an account; its draft is kept per kind on the device
  (`utils/errandDraft.js`) until the order is placed or the person signs out.
- The voice note about the house (`components/VoiceNote`, rules in `utils/voiceNote.js`) is shown when the server flag
  `voiceLandmarkEnabled` is on and the build has `expo-audio`. It replaces the required words on the address screen,
  checkout and errand. The order gets it by the saved address `_id` sent with the address. The courier plays it in the order sheet.
- Sign-in errors are worded by `otpErrorText` (`src/utils/signInFlow.js`) from `extensions.reason`.

## 7. Push

| App | Token registration |
|---|---|
| customer | `src/mode/ModeNotificationRegistration.js`: `registerForPush({ askPermission: false, androidChannel: false })`, the token goes out with the `pushToken` mutation; `screens/Settings/useOrderStatusPush.js` asks for the permission when the person turns the order status on; the sign-in screens call `getExpoPushTokenAsync` themselves |
| courier | `lib/utils/methods/permission.ts` (`getNotificationToken` -> `registerForPush`); the channel is created by `lib/context/global/chat-notification.context.tsx` through `setupNewOrderChannel` |
| store | its own code in `lib/hooks/useNotification.ts` and `useLogin.ts` (not `registerForPush`); the channel is `setupNewOrderChannel` |
| admin | `lib/utils/push.ts` (`setupNotificationHandler`, `registerForPush`), called from `lib/context/auth.tsx` and `app/login.tsx` |

- Customer: the first launch asks for the language before anything else (`components/LanguageQuestion`); signed-in users and saved choices skip it.
- Customer: `src/mode/useLanguageSync.js` sends `updateLanguage` for a signed-in user at start, after sign-in and on a language change, so pushes and SMS come in that language.
- The Android channel `new-order` (`NEW_ORDER_CHANNEL`) and the sound `beep3.mp3` (`NEW_ORDER_SOUND`) are set in
  `packages/core/device/push.ts` and must match `NEW_ORDER` in `backend/apps/accounts/push.py`.
  The sound file is in `lib/assets/sound/beep3.mp3` in courier and store and is connected by the `expo-notifications` plugin
  in their `app.config.js`.
- Never change the channel id: Android freezes a channel's sound at creation. A new sound or importance
  means a new channel id, and the old one stays on installed apps. So the server and the client change together.
- Customer: `useNotificationTap` in `src/routes/index.js` opens the screen from `TAP_TARGETS` by `data.type`: `order` (`OrderDetail`), `chat` (`ChatWithRider`), `complaint` (`MyComplaints`). `OrderDetail` and the chat load the order by id if it is not in the lists.
  It runs inside `MainNavigator` and waits for `isAuthLoaded`, so a cold start does not lose the tap; a guest's tap is dropped.
- A token is issued only on a physical device and with `extra.eas.projectId` set; otherwise
  `registerForPush` returns `null`.

## 8. Configuration

- `EXPO_PUBLIC_API_URL` is the only address setting. `environment.config.js` and `environment.js`
  (customer) and `environment.ts` (courier, store, admin) read it. `/graphql` is appended, for the socket `http` -> `ws`.
  Without a value, a dev build goes to `http://localhost:8000`.
- A release build fails at start if the address is not `https://`. The exception is `EXPO_PUBLIC_ALLOW_HTTP_API=1`
  (for a local release only, never put it in the stores). Customer checks `NODE_ENV === 'production'`, the
  others check `!__DEV__`; `expo export` in CI runs with `NODE_ENV=production`, so it needs an `https://` address.
- `.env.example` is in every app. Secrets and keys go only in the environment (EAS).
- Google Maps: `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID` / `_IOS`. `app.config.js` of customer, courier and admin
  calls `packages/core/maps-config.js`: without a key the EAS profiles `staging` and `production` fail, the others
  print a warning. `mapsAvailable()` reads the flag `extra.googleMapsAndroid`: on Android without a key the map
  is empty, so screens check it before showing a map. Store has no maps.
- `eas.json` has the profiles `development`, `staging`, `production`; in courier and store they set
  `EXPO_PUBLIC_VENDOR_MODE=MULTI`. Releases, profiles and EAS variables are in [docs/release.md](../release.md).

## 9. Translations

- Files: customer - `translations/{ru,tg,en}.js` and `support.js`; courier, store - `languages/{ru,tg,en}.js`;
  admin - `languages/{ru,tg,en}.ts`. All three languages are required.
- The key style differs. customer: camelCase identifiers (`dsNoConnection`, `sessionRefreshFailed`). courier and
  store: an English phrase as the key (`"No connection"`, `"New orders"`). admin: nested namespaces (`common.save`).
- Check: `node scripts/check-i18n.mjs` from the root compares the ru, tg and en keys in all apps.

## 10. Enatega legacy: do not touch blindly

| What | Where | Why it stayed | Change it? |
|---|---|---|---|
| Names `restaurant`, `rider` | GraphQL types and fields, `lib/context/global/restaurant.tsx` and `lib/mode/rider-mode.ts` | the GraphQL schema is frozen, the names are in operations | no |
| Storage keys with `enatega` | `enatega-language` (courier, customer), `@enatega/rider/...`, `enatega-rider-multi-*`, `enatega-store-multi-*`, `@enatega/store/server-mode`, `@enatega/multi/...` in `customer/src/mode/storage.js`, `enatega-live-activity-session-v2` | renaming signs people out and resets settings on installed devices | no; a migration is needed |
| Order card on the lock screen (Live Activity, `LiveActivityService.initiateForOrder`) | `customer/src/utils/liveActivityService.js`, `customer/targets/widget`, the `activity-controller` module | nothing starts it: the server does not implement `registerLiveActivitySession`, so the card stayed on "Pending" for ever, in English and with the Enatega logo, and could not be swiped away | start it again only together with the server updates, ru/tg texts and the Dastras logo |
| Native resources `enatega_logo`, `enatega_rider`, the scheme `enategamultivendor` | `customer/app.config.js`, `customer/plugins/with-rider-call-handler.js`, `src/utils/liveActivityService.js` | resource names and the scheme are tied to the native Live Activity part | no |
| Single-vendor mode | `lib/mode/rider-mode.ts`, `store-mode.ts` (`SINGLE`, `EXPO_PUBLIC_VENDOR_MODE`), `EXPO_PUBLIC_SINGLE_VENDOR_*` in `environment.ts`; in customer traces in `themeColors.js` (`singleVendor*`) | the mode is always `MULTI`; the code and the migrations of old keys live on | do not delete without checking the key migration |
| `patch-package` and `patches/` | `apps/customer/package.json` (`postinstall`), `customer/patches/` (`@twotalltotems+react-native-otp-input`, `activity-controller`, `react-native-modalize`) | fixes to third-party libraries, applied on `npm ci` | do not delete; when a library is updated, recreate the patch |
| App icons and the start screen: replaced, no Enatega pictures left | `icon.png` and `adaptive-icon.png` in `customer/assets`, `lib/assets/images` of the others; the wordmark `design/kit/images/splashWordmark.png` (customer: `assets/splashWordmark.png`) | working versions drawn from the design font until there is an official logo. The "D" is the same, the colors tell the apps apart: customer saffron on navy, courier navy on saffron, store white on blue, office blue on white. Courier and store draw the start screen with `StartScreen` from the kit, customer with `AnimatedSplashScreen.js` | yes: replace the files under the same names; a new background goes to `adaptiveIcon`, a new splash color or size to `expo-splash-screen` in `app.config.js` and to the start screen component. Needs a new native build |

## 11. Duplication between courier and store

These apps grew from one Enatega codebase and stayed as two copies. Of 154 same-named `.ts`/`.tsx` files
in `lib/`, 41 match byte for byte (mostly `ui/useable-components/svg`, types, interfaces, enums). The rest
diverged: `apollo/index.ts`, contexts (`auth`, `user`, `configuration`, `sound`, `theme`), services
(`secure-storage.ts`, `public-access-token.service.ts`), `hooks/useLogin.ts`, the `ui/` layer. `lib/mode/rider-mode.ts` and
`store-mode.ts` are built the same way. This is known debt, not an example.

The rule: new shared logic goes in `@dastras/core`, shared UI goes in `@dastras/kit`. Do not make a third copy (in admin
or in a new app) and do not widen the divergence of the copies without a reason.
