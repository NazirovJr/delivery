# Releasing the mobile apps

The four apps (`apps/customer`, `courier`, `store`, `admin`) are built and published through EAS. The backend is released separately (`backend/docs/deploy.md`).

## Versions

- The app version (`version` in `app.config.js` and `package.json`) is its own semantic version; the first release is `1.0.0`. Change it by hand when something changes for the user: patch for fixes, minor for new features.
- EAS manages the build number (Android `versionCode`, iOS `buildNumber`): every `eas.json` has `cli.appVersionSource: "remote"` and `autoIncrement: true` in the `production` profile. The `versionCode: 1` / `buildNumber: "1"` values in the config are only initial; do not raise them by hand.
- To set the number by hand (for example, after the first upload to a store): `eas build:version:set -p android`.

## One-time setup

1. `eas init` in each app folder; `EAS_PROJECT_ID` and `EAS_OWNER` come from the environment (see `apps/README.md`, section "Before a store build").
2. Firebase files (`google-services.json`), Google Maps keys and FCM/APNs credentials: as described in the same place.
3. The Google Play service account key in `google-service-account.json` next to `eas.json` (not in git) for `eas submit`.

## API address

The apps read `EXPO_PUBLIC_API_URL`. In the `staging` and `production` profiles it comes from the EAS environments `preview` and `production`:

```bash
eas env:create --name EXPO_PUBLIC_API_URL --value https://api.example.tj --environment preview --environment production
```

A release build fails if the address is not set or is not `https://`. In development the value comes from `.env` (`.env.example`). Do not copy the address into code or `app.config.js`.

## Google Maps key

Customer, courier and admin take the Android key from `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID` (courier and admin also from `GOOGLE_MAPS_API_KEY`). Set it in EAS: `eas env:create --name EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID --value <key> --environment preview --environment production`. Without the key, a `staging`/`production` build fails; locally `app.config.js` prints a warning, and the screens show a text fallback instead of an empty map.

## Tags and CI

An app release is marked with the tag `<app>-v<version>`, for example `courier-v1.0.0`. Put the tag on a `main` commit that passed CI (CI builds the bundles of all apps, and the `patch-package` patches are applied). A `v*` tag without an app name starts the backend image build (see `.github/workflows/ci.yml`), so apps use a prefix.

```bash
git tag courier-v1.0.0 && git push origin courier-v1.0.0
```

## Build and submit

In the app folder:

| Goal | Command |
|---|---|
| Dev client on a device | `eas build -p android --profile development` |
| APK for testing (`staging` channel) | `eas build -p android --profile staging` |
| Release (AAB for the store, build number +1) | `eas build -p android --profile production` |
| Submit to Google Play (`internal` track) | `eas submit -p android --profile production --latest` |

iOS: the same commands with `-p ios` (needs an Apple Developer account; `APPLE_TEAM_ID` is in the environment).

Release order: build `staging`, check the APK on a phone, then `production`, `submit` to `internal`, check, and promote the track in the Play console. Updates without a new binary: `eas update --channel production` (the `runtimeVersion` policy in customer: `sdkVersion`).

The customer voice note ("how to find my house") adds the native module `expo-audio`: it needs a new binary.
An update sent to an older build does not crash it, the field is just not shown there (`components/VoiceNote`).

## Android permissions

In `courier`, `store` and `admin`, these are blocked in `android.blockedPermissions` (customer blocks `SYSTEM_ALERT_WINDOW` and writing to external storage; it records the voice note about the house, so `RECORD_AUDIO` is allowed there):

- `RECORD_AUDIO`: the Expo template and `expo-audio` add it, but these apps do not record sound (playback only).
- `SYSTEM_ALERT_WINDOW`: the Expo template adds it by default; windows over other apps are not needed (tapjacking risk).
- `CAMERA`: `expo-image-picker` declares it, but the apps only pick photos from the gallery (`launchCameraAsync` is never called).

Kept on purpose: for `courier`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` (background location, the `expo-location` plugin); for `store`, location and Bluetooth (thermal printer); `READ/WRITE_EXTERNAL_STORAGE`, which `requestMediaLibraryPermissionsAsync` requests on Android below 13. Add a new permission only together with the feature that uses it.
