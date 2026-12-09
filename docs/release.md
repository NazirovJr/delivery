# Выпуск мобильных приложений

Четыре приложения (`apps/customer`, `courier`, `store`, `admin`) собираются и публикуются через EAS. Бэкенд выпускается отдельно (`backend/docs/deploy.md`).

## Версии

- Версия приложения (`version` в `app.config.js` и `package.json`) — своя, семантическая; первый выпуск `1.0.0`. Меняется вручную при изменении для пользователя: патч — исправления, минор — новые функции.
- Номер сборки (Android `versionCode`, iOS `buildNumber`) ведёт EAS: в каждом `eas.json` стоит `cli.appVersionSource: "remote"` и `autoIncrement: true` в профиле `production`. Значения `versionCode: 1` / `buildNumber: "1"` в конфиге — только начальные; руками их не поднимают.
- Чтобы задать номер вручную (например, после первой загрузки в стор): `eas build:version:set -p android`.

## Нужно один раз

1. `eas init` в каждой папке приложения; `EAS_PROJECT_ID` и `EAS_OWNER` берутся из окружения (см. `apps/README.md`, раздел «Before a store build»).
2. Файлы Firebase (`google-services.json`), ключи Google Maps и учётные данные FCM/APNs — как описано там же.
3. Ключ сервис-аккаунта Google Play в `google-service-account.json` рядом с `eas.json` (в git не идёт) для `eas submit`.

## Адрес API

Приложения читают `EXPO_PUBLIC_API_URL`. В профилях `staging` и `production` он приходит из окружений EAS `preview` и `production`:

```bash
eas env:create --name EXPO_PUBLIC_API_URL --value https://api.example.tj --environment preview --environment production
```

Релизная сборка падает, если адрес не задан или не `https://`. Для разработки значение берётся из `.env` (`.env.example`). Не копируйте адрес в код или `app.config.js`.

## Ключ Google Maps

Customer, courier и admin берут Android-ключ из `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID` (courier и admin также из `GOOGLE_MAPS_API_KEY`). Задать его в EAS: `eas env:create --name EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID --value <ключ> --environment preview --environment production`. Без ключа сборка `staging`/`production` падает; локально `app.config.js` пишет предупреждение, а экраны показывают текстовый запасной вид вместо пустой карты.

## Теги и CI

Релиз приложения помечается тегом `<app>-v<версия>`, например `courier-v1.0.0`. Тег ставится на коммит `main`, который прошёл CI (бандлы всех приложений собираются в CI, патчи `patch-package` применяются). Тег `v*` без имени приложения запускает сборку образа бэкенда (см. `.github/workflows/ci.yml`), поэтому для приложений используется префикс.

```bash
git tag courier-v1.0.0 && git push origin courier-v1.0.0
```

## Сборка и отправка

В папке приложения:

| Цель | Команда |
|---|---|
| Dev-клиент на устройство | `eas build -p android --profile development` |
| APK для проверки (канал `staging`) | `eas build -p android --profile staging` |
| Релиз (AAB в стор, номер сборки +1) | `eas build -p android --profile production` |
| Отправка в Google Play (трек `internal`) | `eas submit -p android --profile production --latest` |

iOS: те же команды с `-p ios` (нужен аккаунт Apple Developer; `APPLE_TEAM_ID` — в окружении).

Порядок релиза: собрать `staging`, проверить APK на телефоне, затем `production`, `submit` в `internal`, проверка, перевод трека выше в консоли Play. Обновления без нового бинарника — `eas update --channel production` (политика `runtimeVersion` в customer: `sdkVersion`).

## Разрешения Android

В `courier`, `store`, `admin` в `android.blockedPermissions` закрыты (у customer уже были закрыты первые два плюс запись во внешнее хранилище):

- `RECORD_AUDIO` — шаблон Expo и `expo-audio` добавляют его, но ни одно приложение не записывает звук (только воспроизведение).
- `SYSTEM_ALERT_WINDOW` — шаблон Expo добавляет его по умолчанию; окна поверх других приложений не нужны (риск tapjacking).
- `CAMERA` — его объявляет `expo-image-picker`, но приложения только выбирают фото из галереи (`launchCameraAsync` нигде не вызывается).

Оставлено намеренно: у `courier` — `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` (фоновая геолокация, плагин `expo-location`); у `store` — геолокация и Bluetooth (термопринтер); `READ/WRITE_EXTERNAL_STORAGE` — их запрашивает `requestMediaLibraryPermissionsAsync` на Android до 13. Новое разрешение добавляется только вместе с функцией, которая его использует.
