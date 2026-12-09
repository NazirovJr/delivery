# Dastras: pilot launch plan for Panjakent

> **Status as of 8 December 2026, evening.** The code is almost ready for the pilot: the audit
> and the fixes for it (phases 0–4, [audit.md](audit.md)) are done, PRs #22–#25 are merged, #26 and #27 wait
> for merge. The main blockers are no longer in the code: accounts (SMS, Firebase, maps, Google Play),
> the server, texts and a test week on phones (section 4). Closed items are marked ✅.

The plan was written on 6 December and replaces the earlier research "what to fork, what to build
ourselves" (`research.txt`): it recommended Spring Boot + Flutter, but the project went
another way. Below is what exists in fact, what was corrected in the old plan, and what
is left before the pilot.

## 1. What exists now

| Part | Stack | Where |
|---|---|---|
| Backend and API | Python 3.12, Django 5.2, GraphQL (Ariadne), websocket subscriptions (graphql-transport-ws) over Redis pub/sub, Celery worker and beat | `backend/` |
| Database | PostgreSQL 16 + PostGIS (delivery zones as polygons) | `backend/docker-compose.yml` |
| Back office | Django admin (django-unfold): orders, zones on a map, menu, tariffs, office roles, money report, live courier map on OSM, audit log | `backend/apps/*/admin.py` |
| Customer app | Enatega customer (MIT), React Native + Expo SDK 54 | `apps/customer/` |
| Courier app | Enatega rider (MIT), Expo SDK 54, background location through `expo-location` + `expo-task-manager` | `apps/courier/` |
| Restaurant app | Enatega store (MIT), Expo SDK 54 | `apps/store/` |
| Office app "Dastras Офис" | Our own, Expo SDK 54, TypeScript: orders, courier dispatch, chats, stores and menus | `apps/admin/`, spec in `docs/office.md` |
| Shared packages | `@dastras/kit` (design kit), `@dastras/core` (Apollo client with token refresh, formats, push, offline) | `design/kit/`, `packages/core/` |
| Server | One VPS: uvicorn, Celery worker and beat, PostGIS, Redis, Caddy (HTTPS); image in a registry, a separate migration step, staging | `backend/docs/deploy.md` |
| CI | GitHub Actions: ruff, migrations, GraphQL contract check, pytest with a coverage threshold, a full order through Docker + HTTPS; for the apps: tsc, jest, `no-console`, bundle builds, codegen freshness, translation keys | `.github/workflows/ci.yml` |

Done (PR #1–#6): all GraphQL operations that the apps call; customer login
by SMS code (OsonSMS, BudgetSMS as a fallback); cash payment only; Russian by
default, Tajik and English; demo data for Panjakent with one command
(`backend/demo.sh`); refunds, office roles, dashboard; SMS reminders to the restaurant and
the office when an order has no courier.

Next (PR #7–#27): holes in login and courier tracking closed; Dastras design in all
apps; the office app with dispatch modes; a code audit and the fixes for
it: security, money and orders under concurrency, performance, a service layer
and input validation, background tasks and account deletion, JSON logs,
Sentry, backups, short tokens with refresh. Details are in [audit.md](audit.md).

Checked on the demo stack and in a release APK on an emulator: a full order from the customer to
delivery, statuses over websocket, token refresh, the office.

Never done: **no app has run on a real phone**, iOS builds
have not been made.

## 2. Why this path, and not Fleetbase or Spring

The research compared three options and did not consider a fourth, which is the one chosen:
**open Enatega apps (MIT) + our own backend instead of their paid one**. The main
argument of the research against Enatega ("it does not work without the paid backend") is gone, because the
backend was rewritten for their GraphQL contract.

- Three ready apps (customer, courier, restaurant) instead of 3–4 months on Flutter.
- MIT license: no AGPL copyleft as with Fleetbase, no FCL at $15–25k.
- Django gives the admin, GeoDjango and migrations out of the box; the back office does not need to be written.
- The price: the backend is tied to the Enatega contract (field names, formats). Any
  update of the apps from upstream must be run through `tools/validate_contract.py`.
  Do not update the apps from upstream without need: this is already our fork.

## 3. What was wrong in the old plan

| In `research.txt` | In fact / correction |
|---|---|
| Core on Spring Boot 3 + Kafka + Keycloak | The backend is Django. Kafka and Keycloak are not needed: events go through Redis pub/sub, delayed tasks through Celery, login through our own OTP and JWT. Spring Boot 3 itself would already be an outdated choice for a new project at the end of 2026 (the 4.x branch is current) |
| Mobile apps on Flutter, 7–10 weeks | Ready Enatega apps on React Native + Expo; the work came down to adaptation |
| Enatega "do not take" | The MIT frontends are taken, the backend is our own. Enatega branding, Firebase files and accounts are removed, the license file is kept (`apps/LICENSE-enatega`) |
| Traccar + OSRM + VROOM | Not needed for the pilot. Courier coordinates go straight to the backend. Delivery cost is computed as a straight line (as in the customer app). OSRM makes sense only if "straight line" starts to differ noticeably from real routes |
| Transistor Soft license for $399 | Not needed: background location on the free `expo-location`. The risk remains: on Xiaomi/Redmi/Tecno with aggressive battery saving tracking may die. Check on couriers' phones |
| Maps on OSM instead of Google | The admin is on OSM, but the apps (`react-native-maps`) need Google Maps keys: without them the map screens are empty. See section 5 |
| Alif: 2–3 weeks in one version, "Alif + SMS + push in 2–3 weeks" in another | The contradiction is resolved: SMS and push are already done. Alif is a separate stage after the pilot (section 6), 2–3 weeks of code plus the time for the bank contract |
| OsonSMS: "protocol v2.0.2" and the `sendsms_v1.php` endpoint | Not a contradiction: in the v2.0.2 protocol documentation the endpoint is named exactly that. Implemented in `backend/apps/accounts/sms.py` |
| No restaurant app | There is one: the store app with menu, staff, working hours and pause |
| MVP in 4–6 months | The code is built; what remains before the pilot is mostly non-code tasks (section 4) |

## 4. Before the pilot: blockers (P0)

The order is approximate, a lot goes in parallel. Items 3–11 are not solved with code: they need
accounts, money, people and the owner's decisions (section 9).

1. ✅ **Security.** PR #7 is merged, and so is audit phase 0 (SEC-1…6). The websocket
   rechecks the token on every event, a revoked token no longer lives until
   reconnection.
2. ✅ **One Expo SDK version.** All four apps are on SDK 54, target API 36.
3. **A week on real phones in Panjakent.** The full cycle: order → restaurant
   accepted → courier picked up → delivered, on cheap Android phones, with weak mobile
   internet, with the courier's screen off. Special attention: background location,
   the new-order sound in the restaurant app, websocket reconnection. Scenarios and criteria: [`docs/test-week.md`](test-week.md).
4. **SMS.** An OsonSMS account, registration of the sender "Dastras", a whitelist of the
   server IP, a delivery check on Tcell, MegaFon, ZET-Mobile, Babilon. BudgetSMS as a
   fallback.
5. **Push.** An Expo account, a Firebase project with Android apps, a real
   `google-services.json`, an FCM key in Expo. Without it the restaurant, courier and office do not
   get notifications in the background; for a local customer build a
   stub is used now.
6. **Maps.** Google Maps keys (Android, iOS) with a payment card attached and
   a restriction by bundle id, or a move of the apps to OSM tiles (section 5).
   Right now the builds have a stub key.
7. **Server.** The code is ready: image, a separate migration step, staging, backups
   (`deploy/backup.sh` with an off-server copy through rclone, restore check
   `deploy/restore_check.sh`), all described in `backend/docs/deploy.md`.
   What remains: a VPS (2 CPU, 4 GB), a domain, `.env` with secrets, cron for backups, storage
   for the copies, one trial dump and restore.
8. **Error monitoring.** The code is ready: Sentry in Django and Celery is enabled by the variable
   `SENTRY_DSN`, `/health` checks the database and Redis, `/livez` is for the healthcheck; Sentry
   is in the customer, courier and office apps (not in store). What remains: create a Sentry project (or GlitchTip), a DSN and an external
   check of `/health`.
9. **Legal.** Business registration (sole proprietor/LLC), contracts with restaurants and
   couriers, texts for the `/terms` and `/privacy` pages (the pages exist on the backend, the texts
   are with the lawyer). Check the requirements of the law of Tajikistan on personal data for storing the data of
   citizens (if the server is abroad).
10. **Tajik text.** All the Tajik was written by machine: review by a native speaker in the
    apps, API messages and SMS. The strings for review are collected in
    `docs/i18n-review.md`.
11. **Stores.** Google Play Console (an organization account, closed-track testing
    — new personal accounts have mandatory closed testing with
    testers before publishing), an EAS project (versions and build numbers —
    `docs/release.md`), the declaration of the courier's background location
    (`apps/courier/GOOGLE_PLAY_BACKGROUND_LOCATION_SUBMISSION.md`), a test number
    with a fixed code for the reviewer (`OTP_TEST_NUMBERS`). iOS comes after Android.

## 5. Technical improvements (P1, can be done during the pilot)

- ✅ **Tokens.** The staff access token lives 15 minutes, the others 1 day; the refresh token
  lasts 30 days and is replaced on every use (`backend/docs/auth.md`).
- ✅ **CORS** is closed by default outside `DEBUG`; allowed origins are in
  `CORS_ALLOWED_ORIGINS`.
- ✅ **Behind a proxy:** `SECURE_PROXY_SSL_HEADER` is on by default (`BEHIND_PROXY`).
  HSTS is set by `SECURE_HSTS_SECONDS`: set it in production once the domain and HTTPS are checked.
- ✅ **Staging** is described in `backend/docs/deploy.md`; bring it up together with production (section 4, item 7).
- **Maps without Google** (if the keys turn out to be expensive or inconvenient): in
  `react-native-maps` connect OSM tiles through `UrlTile`, keep address choice as
  a pin. Nominatim is weak for Panjakent: do not rely on addresses, address = pin +
  landmark + comment.
- ✅ **Storing courier tracks:** there is no history, only the courier's last point is stored.
  SMS codes, notifications and expired refresh tokens are cleaned by a nightly task.
- ✅ **Dispatch:** the SELF / RECOMMEND / AUTO modes with a hint of the nearest
  free couriers (`docs/office.md`).
- **Small code leftovers:** split the customer's `Checkout.js`; on the customer's map screens the
  `customMapStyle` import does not match the export; some courier and store operations have no
  generated types; the store dev scripts `check:single-vendor-*` use the old websocket
  protocol.

## 6. After the pilot (P2)

- **Card payment through Alif Acquiring.** There is no Python SDK: write a client from the
  docs.acquiring.alif.tj documentation (redirect/WebCheckout, signature, callback,
  refunds); the community PHP SDK (TexhubPro/alif-pay) is only a reference. In the
  customer app bring back the hidden payment choice and build a WebView screen. 2–3
  weeks of code; the acquiring contract with the bank is separate and may take longer.
  Compare with a move to wallets/QR (Alif Mobi, Dushanbe City and others): maybe
  simpler and cheaper to start.
- **Delivery cost by roads** (OSRM on an OSM extract of Tajikistan), if "straight
  line" systematically underestimates the price.
- **Payouts to restaurants and couriers** from the money report: accounting exists now,
  payouts are manual.
- **iOS versions** in the App Store.

## 7. Approximate schedule

Counting from 8 December 2026.

| Weeks | What |
|---|---|
| 1 | Merge #26 and #27; applications for OsonSMS, Expo/Firebase, Google Play Console, map keys, Sentry; server and domain |
| 2 | Production and staging on the server, backups in cron with an off-server copy, a trial restore; APK builds with real keys |
| 3 | Install on the team's phones, run a full order on staging |
| 4 | Test week in Panjakent: 2–3 restaurants, 2–3 couriers, our own orders |
| 5–6 | Fixes after the results, review of the Tajik, legal texts, Google Play closed track |
| 7+ | Pilot with real customers, Android only, cash only |

Does not depend on the code and may move the dates: Google Play moderation and closed
testing, SMS sender registration, contracts with restaurants.

## 8. Risks

| Risk | What we do |
|---|---|
| The apps have never run on a phone | A test week before any customers |
| Background location dies on cheap Android phones | An instruction for the courier on turning off battery saving; on failure, the paid Transistor plugin (exists for Expo/RN too) |
| Enatega contract: upstream changes the apps | Do not pull upstream without need; `validate_contract.py` and codegen in CI |
| One server is one point of failure | Off-server backups, restore check, instructions in `deploy.md` |
| Cash held by couriers | Accounting of "cash on hand" in `apps/delivery/wallet.py`; a daily check by the office |
| Machine-written Tajik | Review by a native speaker before the pilot (`docs/i18n-review.md`) |

## 9. Questions for the owner

1. Where will the server be: in Tajikistan or abroad? It affects latency, the law
   on personal data and the IP whitelist at OsonSMS.
2. Google Maps with a payment card, or OSM in the apps right away?
3. Who reviews the Tajik and the legal texts?
4. Which restaurants and couriers do we use for the test week?
5. Who creates the accounts (OsonSMS, Firebase/Expo, Google Play, Sentry) and for which legal entity?
6. Small-city features (orders by phone call, villages, "buy and bring", payment by transfer,
   stores with their own delivery, ratings and complaints): what do we turn on for the pilot? See `docs/city-features.md`.
