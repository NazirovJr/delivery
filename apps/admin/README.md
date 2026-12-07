# Dastras Офис

Mobile app for office staff (dispatchers): orders and assigning couriers, couriers, chats with
couriers, dispatch settings. Contract with the backend: `docs/office.md`.

```
cp .env.example .env     # set EXPO_PUBLIC_API_URL
npm ci
npx expo start           # or: npx expo run:android
npm test                 # jest
```

Crash reports go to Sentry only when `EXPO_PUBLIC_SENTRY_DSN` is set (release builds).

The UI kit in `lib/ui/dastras` is a copy of `design/kit`; never edit it here, run `node design/sync.mjs`.
