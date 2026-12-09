# Dastras apps

| Folder | App | Who uses it | Sign-in |
|---|---|---|---|
| `customer/` | Dastras | Customers | Phone number + SMS code |
| `courier/` | Dastras Courier | Couriers | Username + password from the admin |
| `store/` | Dastras Store | Restaurant / shop staff | Username + password from the admin |
| `admin/` | Dastras Офис | Dispatchers and office staff | Office staff account, see [../docs/office.md](../docs/office.md) |

Customer, courier and store are based on the open-source Enatega apps (MIT licence, see
[LICENSE-enatega](LICENSE-enatega)), imported from
`github.com/enatega/food-delivery-multivendor` at commit `d9eb29e`
(7 Oct 2026). `admin` is our own. All four are React Native + Expo (SDK 54) apps and talk to our
backend in `../backend` over GraphQL. Node 22 (`.nvmrc`). Rules for changing the apps:
[CLAUDE.md](CLAUDE.md).

## Run an app on a phone (development)

1. Start the backend (see `../backend/README.md`) and note the computer's
   address on the Wi-Fi, for example `192.168.1.20`.
2. In the app folder:
   ```bash
   cp .env.example .env        # set EXPO_PUBLIC_API_URL=http://192.168.1.20:8000
   npm ci
   npx expo start
   ```
3. Open the project in Expo Go or a development build on an Android phone.

Demo accounts after `python manage.py seed_demo` in the backend:
courier `demo-rider` / `demo-rider-123`, store `demo-store` / `demo-store-123`.
Customers sign in with any phone number; with `SMS_BACKEND=console` the code
is printed in the backend log.

## GraphQL types

Types for admin, courier and store are generated from `backend/apps/api/schema.graphql` into
`apps/<app>/lib/gql/graphql.ts` (do not edit). After changing a GraphQL document or the schema:
`cd tools/codegen && npm ci && npm run generate`. CI fails if the committed files differ.

## What we changed from Enatega

- **Backend address:** one setting, `EXPO_PUBLIC_API_URL`, in each app
  (`customer/environment.config.js`, `courier/environment.ts`, `store/environment.ts`).
- **Multi-vendor only:** the single-vendor mode is switched off in code and in `eas.json`.
- **Customer sign-in:** the first screen offers only "Continue with phone
  number" (and guest browsing). The app sends an SMS code, `verifyOtp` returns
  a session, and a new customer is asked for a name.
  (`src/screens/CreateAccount`, `PhoneNumber`, `Otp/Phone`.)
- **Payment:** cash on delivery only; card and PayPal options are hidden.
- **Languages:** Tajik (`tg`), Russian (`ru`, default) and English. The
  courier and store apps are fully in Tajik; the customer app has Tajik for
  the main screens and falls back to Russian elsewhere. All Tajik text was
  machine-written and needs review by a native speaker.
- **Phone numbers:** the customer app's phone field starts with +992.
- **Our identity:** app names, bundle ids (`tj.dastras.customer`,
  `tj.dastras.courier`, `tj.dastras.store`) and URL schemes. Enatega's
  Firebase files, Expo project ids, Apple/Google accounts and the courier
  app's Sentry address were removed. About / Terms / Privacy links open
  `EXPO_PUBLIC_WEBSITE_URL` (`/terms`, `/privacy`).

## Before a store build

1. Create an Expo account and run `eas init` in each app folder; set
   `EAS_PROJECT_ID` and `EAS_OWNER` (or let `eas init` write them).
2. Create a Firebase project with three Android apps (the bundle ids above),
   download each `google-services.json` into its app folder, and upload the FCM
   key to Expo (`eas credentials`). Push notifications go through Expo.
   The customer app needs this file to build (it uses Firebase messaging).
3. Create Google Maps keys (Android and iOS) and set
   `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID` / `_IOS`.
4. Set `EXPO_PUBLIC_API_URL` for the build:
   `eas env:create --name EXPO_PUBLIC_API_URL --value https://api.your-domain.tj`.
   The `staging` and `production` profiles in each `eas.json` use the EAS
   `preview` and `production` environments, so create the variable in both
   (`--environment preview --environment production`). Release builds
   (and `expo export` with NODE_ENV=production) fail at startup/build if it is
   missing or not `https://`; only dev builds fall back to `http://localhost:8000`.
   Single-vendor URLs default to this same API.
   For a local release build against a plain-http demo backend, also set
   `EXPO_PUBLIC_ALLOW_HTTP_API=1`; never set it for store builds.
5. `eas build -p android --profile staging` gives an APK to install directly.

## Checks done

`npx expo export --platform android` bundles all four apps. The customer
app's sign-in documents are covered by the backend tests
(`backend/tests/test_order_flow.py::test_customer_app_phone_sign_in`), and
`backend/tools/validate_contract.py` checks every GraphQL document in these
folders against the backend schema.
