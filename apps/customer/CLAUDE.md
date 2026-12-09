# Клиентское приложение (apps/customer)

Форк Enatega на JavaScript: ни типов, ни тестов, навигация — React Navigation 7. Общие правила — [apps/CLAUDE.md](../CLAUDE.md),
устройство — [docs/architecture/apps.md](../../docs/architecture/apps.md).

## Правки и проверка

- Правь минимально, по стилю соседнего кода. Не форматируй файлы целиком: `npm run format` и `npm run lint:fix`
  переписывают весь проект и дадут огромный дифф.
- Типов нет, `tsc` не помогает. Проверка — `npm run lint:console` и сборка бандла:
  `EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check`.
  Свежий импорт или переименование ловит только она.
- Скрипты `check:order-pricing`, `check:ios-privacy`, `check:multivendor-design` проверяют узкие инварианты заказа и iOS.
- `npm ci` выполняет `postinstall` (`patch-package`). Папка `patches/` — правки сторонних библиотек
  (`@twotalltotems/react-native-otp-input`, `activity-controller`, `react-native-modalize`). Не удаляй патч; при
  обновлении библиотеки пересоздай его (`npx patch-package <пакет>`).

## Где что лежит

- Код в `src/`: `apollo`, `api`, `components`, `context`, `mode`, `routes`, `screens`, `services`, `ui`, `utils`.
  Рядом `App.js`, `i18next.js`, `translations/{ru,tg,en}.js`, `environment.js`.
- Маршруты — `src/routes/index.js` (`NavigationStack`, `LocationStack`). Новый экран: папка `src/screens/<Имя>/`
  с компонентом `<Имя>.js` (стили — `styles.js` рядом), затем `NavigationStack.Screen` в `routes/index.js`.
- GraphQL-документы — `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`. Новый документ кладётся сюда или
  рядом с экраном: экстрактор контракта сканирует всё `src/`.
- Кит — через `src/ui/dastras/index.js` (там же `stepperLabels`). Цвета — `src/utils/themeColors.js` (на токенах
  Dastras) и `useDastras().c`. Новый hex не добавляй.

## Точка входа

В `package.json` `main` указывает на `node_modules/expo/AppEntry.js`, он грузит `App.js`. Файл `index.js` в
корне приложения с `registerRootComponent` и `registerLiveActivityBackgroundHandler` в этой цепочке не участвует:
на него не ссылается ни `package.json`, ни `app.config.js`. Корневой компонент правь в `App.js`; код из `index.js` не выполняется.

## Неиспользуемое

- Экраны `Login`, `Register`, `ForgotPassword`, `SetYourPassword`, `EmailOtp`, `ForgotPasswordOtp` зарегистрированы
  в `src/routes/index.js`, но вход идёт только по телефону (`CreateAccount`, `PhoneNumber`, `PhoneOtp`).
  `useCreateAccount.android.js` и `.ios.js` ещё ведут на `Login` и `Register`. Удалять их можно только
  отдельным PR с проверкой всех `navigate(...)`.

## Не брать за образец

- Крупные файлы: `src/screens/Checkout/Checkout.js`, `src/screens/Menu/Menu.js`,
  `src/components/SubCategoryPage/SubCategoryPage.js`, `src/screens/Restaurant/Restaurant.js`,
  `src/apollo/queries.js`. Не разрастай их: новую логику выноси в хук или отдельный компонент рядом.
- `splash_claud_assets/`, `AnimatedSplash`.

## Не переименовывать

Имена с `enatega` — ключи хранилища (`enatega-language`, `@enatega/multi/…` в `src/mode/storage.js`), нативные
ресурсы (`enatega_logo`, `enatega_rider`) и схема `enategamultivendor` в `app.config.js`,
`plugins/with-rider-call-handler.js`, `src/utils/liveActivityService.js`. Ключи токенов: `customer-token-multi`,
`customer-refresh-token` (`src/utils/secureToken.js`). Переименование разлогинит и сбросит настройки на
установленных устройствах; нужна миграция.

## Переводы

Ключи — camelCase (`dsNoConnection`), файлы `translations/{ru,tg,en}.js` и `support.js`; строку добавляй сразу в три
языка, проверка — `node scripts/check-i18n.mjs`.
