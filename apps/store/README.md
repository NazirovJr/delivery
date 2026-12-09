# Dastras Store

The app store and restaurant staff use to accept orders and manage the menu. Based on the Enatega store app.

- Package: `dastras-store-app`, bundle id `tj.dastras.store`.
- Stack: Expo SDK 54, React Native, Apollo Client over GraphQL; shared code in `@dastras/core`, UI in `@dastras/kit`.
- TypeScript, expo-router, NativeWind. Checks: `npm test`, `npm run lint:console`.
- Needs Node 22 (`.nvmrc`) and npm; native builds need a development build, not Expo Go.

Run: copy `.env.example` to `.env`, set `EXPO_PUBLIC_API_URL`, then `npm ci` and `npx expo start`
(or `npm run android`). Details, demo accounts and the checklist before a store build: [../README.md](../README.md).

Rules for changing the app: [../CLAUDE.md](../CLAUDE.md). Structure: [docs/architecture/apps.md](../../docs/architecture/apps.md).
