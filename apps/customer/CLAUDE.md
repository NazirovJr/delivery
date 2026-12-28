# Customer app (apps/customer)

An Enatega fork in JavaScript: no types, no tests, navigation is React Navigation 7. General rules —
[apps/CLAUDE.md](../CLAUDE.md), structure — [docs/architecture/apps.md](../../docs/architecture/apps.md).

## Edits and checks

- Keep edits minimal and in the style of the neighboring code. Do not format whole files: `npm run format`
  and `npm run lint:fix` rewrite the whole project and produce a huge diff.
- There are no types, so `tsc` does not help. The checks are `npm run lint:console` and a bundle build:
  `EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check`.
  Only the build catches a broken import or a rename.
- The `check:*` scripts in `package.json` check narrow invariants (order, sign-in, iOS). Run the ones for the code you touched.
- `npm ci` runs `postinstall` (`patch-package`). The `patches/` folder holds fixes to third-party libraries
  (`@twotalltotems/react-native-otp-input`, `activity-controller`, `react-native-modalize`). Do not delete a
  patch; when you update a library, recreate it (`npx patch-package <package>`).

## Where things are

- Code is in `src/`: `apollo`, `api`, `components`, `context`, `mode`, `routes`, `screens`, `services`, `ui`, `utils`.
  Next to it: `App.js`, `i18next.js`, `translations/{ru,tg,en}.js`, `environment.js`.
- Routes — `src/routes/index.js` (`NavigationStack`, `LocationStack`). A new screen: a folder `src/screens/<Name>/`
  with a component `<Name>.js` (styles in `styles.js` next to it), then a `NavigationStack.Screen` in `routes/index.js`.
- GraphQL documents — `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`. Put a new document here or
  next to the screen: the contract extractor scans all of `src/`.
- The kit comes through `src/ui/dastras/index.js` (`stepperLabels` is there too). Colors — `src/utils/themeColors.js`
  (on Dastras tokens) and `useDastras().c`. Do not add a new hex.

## Entry point

In `package.json`, `main` points to `node_modules/expo/AppEntry.js`, which loads `App.js`. The `index.js`
file in the app root, with `registerRootComponent` and `registerLiveActivityBackgroundHandler`, is not part
of this chain: neither `package.json` nor `app.config.js` refers to it. Change the root component in
`App.js`; the code in `index.js` does not run.

## Unused

- The screens `Login`, `Register`, `ForgotPassword`, `SetYourPassword`, `EmailOtp`, `ForgotPasswordOtp` are
  registered in `src/routes/index.js`, but login is by phone only (`CreateAccount`, `PhoneNumber`, `PhoneOtp`).
  `useCreateAccount.android.js` and `.ios.js` still lead to `Login` and `Register`. Delete them only in
  a separate PR that checks every `navigate(...)`.

## Do not copy

- Large files: `src/screens/Menu/Menu.js`,
  `src/apollo/queries.js`. Do not grow them: move new logic to a hook or a separate component next to them.
- `splash_claud_assets/`, `AnimatedSplash`.

## Order status and time

What the customer reads about an order has one source: `utils/orderStatus.js` (title, hint, tracker steps) and
`utils/orderTime.js` (clock time from the server's ETA, late), checked by `npm run check:order-status`. Screens that show
them refresh with `utils/useFocusedNow`. Do not map `orderStatus` to texts in a screen.
Cancelling (the server rule), the refusal reason (`reasonCode`) and what is offered afterwards are in
`utils/orderCancel.js`, checked by `npm run check:order-cancel`.

## Delivery place

One screen chooses it: `screens/AddNewAddress` (route `AddNewAddress`, also the first screen while no place is
stored). Without params it adds a place, with `id` and the saved fields it edits one, `askLandmark` focuses the
words. `Addresses` is the only saved list; callers that only choose a place open it with `{ pick: true }`. Rules of
the address text are in `utils/address.js` (`check:address`): the point plus words, never coordinates.

## Checkout

Three parts, one button: `components/Checkout/{WhereSection,WhenSection,PaySection}`; `screens/Checkout` only wires
them. What stops an order, the change-from-banknote line (first line of `instructions`, always Russian) and the
`placeOrder` address are in `utils/checkoutFlow.js` (`check:checkout`). A chosen time is sent as `scheduledFor`,
for pickup too.

## Form errors

A wrong field is told next to it (`components/Checkout/FieldError`, read by TalkBack), not by a toast; toasts stay for
network and server errors. A submit button is not disabled for an empty field: a press shows what is missing and
`ui/hooks/useScrollToError` scrolls to the first one and focuses it. The message goes away once the field is right.

## Merchant screen

A cafe and a shop use one screen, route `Restaurant`; never pick a route by `shopType`. A dish or product is drawn by
`components/Restaurant/DishCard` (menu, its search, global search): it owns − 1 + and the question about another
cart. The list, subcategory headings and «popular» rules are in `utils/menu.js` (`check:menu`).

## Money in the cart

Cart sums have one source: `utils/orderPricing.js` (the server's rules), used through `ui/hooks/useCartPricing` and
`useCartSummary`. Do not add sums in screens. Only a server quote for a chosen address is shown as exact.

## Do not rename

Names with `enatega` are storage keys (`enatega-language`, `@enatega/multi/…` in `src/mode/storage.js`),
native resources (`enatega_logo`, `enatega_rider`) and the `enategamultivendor` scheme in `app.config.js`,
`plugins/with-rider-call-handler.js`, `src/utils/liveActivityService.js`. Token keys: `customer-token-multi`,
`customer-refresh-token` (`src/utils/secureToken.js`). A rename logs users out and resets settings on
installed devices; a migration is needed.

## Translations

Keys are camelCase (`dsNoConnection`), files `translations/{ru,tg,en}.js` and `support.js`; add a string
in all three languages at once, check with `node scripts/check-i18n.mjs`.

One thing has one word: «кафе» (food) / «магазин» (goods), or both when the type is unknown (`utils/storeCall.js`, the
`placeWord` suffixes), «промокод», «вопрос или жалоба», «Купим и привезём», «Заберу сам», «курьер» (tg «хаткашон»).
`npm run check:words` fails on the other words in the Russian texts and on duplicate keys.

On the first launch (no `enatega-language` stored, not signed in) `App.js` shows `components/LanguageQuestion`
instead of the app; its texts are fixed, one per language (`npm run check:first-language`).
