# Dastras (customer app)

The app customers use to browse stores, order and track delivery. Based on the Enatega customer app; sign-in by phone number and SMS code.

- Package: `dastras-customer-app`, bundle id `tj.dastras.customer`.
- Stack: Expo SDK 54, React Native, Apollo Client over GraphQL; shared code in `@dastras/core`, UI in `@dastras/kit`.
- JavaScript (no types or tests), React Navigation. Builds: `npm run build:staging`, `npm run build:production` (EAS).
- Needs Node 22 (`.nvmrc`) and npm; native builds need a development build, not Expo Go.

Run: copy `.env.example` to `.env`, set `EXPO_PUBLIC_API_URL`, then `npm ci` and `npx expo start`
(or `npm run android`). Details, demo accounts and the checklist before a store build: [../README.md](../README.md).

Rules for changing the app: [../CLAUDE.md](../CLAUDE.md) and [CLAUDE.md](CLAUDE.md). Structure: [docs/architecture/apps.md](../../docs/architecture/apps.md).
