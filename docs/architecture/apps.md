# Мобильные приложения: архитектура

Четыре приложения Expo в `apps/` и два общих пакета: `packages/core` (`@dastras/core`, не UI)
и `design/kit` (`@dastras/kit`, UI). Читай этот документ, когда меняешь приложение,
общий пакет или то, как они связаны. Запуск на телефоне и список изменений относительно
Enatega — в [apps/README.md](../../apps/README.md).

## 1. Четыре приложения

| | customer | courier | store | admin |
|---|---|---|---|---|
| Кто | клиент | курьер | заведение | диспетчер («Dastras Офис», мобильное, не веб) |
| Происхождение | форк Enatega | форк Enatega | форк Enatega | своё |
| Язык | JavaScript | TypeScript strict | TypeScript strict | TypeScript strict |
| Точка входа (`main`) | `node_modules/expo/AppEntry.js` → `App.js` | `expo-router/entry` → `app/` | `expo-router/entry` → `app/` | `expo-router/entry` → `app/` |
| Навигация | React Navigation 7 (`src/routes/index.js`, stack) | expo-router 6 | expo-router 6 | expo-router 6 |
| Стили | `StyleSheet` | NativeWind 4 | NativeWind 4 | NativeWind 4 |
| Состояние | Context (`src/context`) + кэш Apollo | Context (`lib/context`) + кэш Apollo | Context + кэш Apollo | Context + кэш Apollo |
| Тесты | нет | jest-expo | jest-expo | jest-expo |
| Имя в `package.json` | `dastras-customer-app` | `dastras-courier-app` | `dastras-store-app` | `dastras-office-app` |
| `name` / `slug` в `app.config.js` | Dastras / `dastras` | Dastras Courier / `dastras-courier` | Dastras Store / `dastras-store` | Dastras Офис / `dastras-office` |
| bundle id и `package` | `tj.dastras.customer` | `tj.dastras.courier` | `tj.dastras.store` | `tj.dastras.office` |
| Схема URL | `dastras` | `dastras-courier` | `dastras-store` | `dastras-office` |
| Конфиг | `app.config.js` | `app.config.js` | `app.config.js` | `app.config.js` |
| Expo | `^54.0.38` | `^54.0.35` | `~54.0.37` | `^54.0.35` |
| expo-router | — | `~6.0.24` | `~6.0.24` | `~6.0.15` |

Во всех четырёх React `19.1.0` и React Native `0.81.5`, `@apollo/client` 3.14. Источник версий — `package.json`
каждого приложения, не этот документ.

Раскладка папок:

| Приложение | Код | Что где |
|---|---|---|
| customer | `src/` | `apollo`, `api`, `components`, `context`, `mode`, `routes`, `screens`, `services`, `ui`, `utils`, `assets`; рядом `App.js`, `index.js`, `i18next.js`, `translations/` |
| courier | `app/` + `lib/` | `app/` — экраны expo-router (`(tabs)`, `chat`, `location`, `login`, `order-detail`); `lib/`: `api`, `apollo`, `context`, `gql`, `hooks`, `mode`, `services`, `ui`, `utils`, `assets` |
| store | `app/` + `lib/` | `app/(protected)`, `app/(un-protected)`; `lib/` как у courier, без `api` |
| admin | `app/` + `lib/` | `app/(app)`, `app/login.tsx`; `lib/`: `apollo`, `context`, `gql`, `hooks`, `ui`, `utils`, `assets` |

В трёх приложениях на expo-router алиас `@/*` ведёт в корень приложения (`tsconfig.json`).

## 2. Как подключены общие пакеты

- В `package.json` каждого приложения: `"@dastras/core": "file:../../packages/core"` и
  `"@dastras/kit": "file:../../design/kit"`. npm кладёт в `node_modules` симлинк на исходники.
- Metro: `metro.config.js` оборачивает конфиг в `@dastras/kit/metro` и `@dastras/core/metro`
  (`design/kit/metro.js`, `packages/core/metro.js`). Хелпер добавляет реальную папку пакета в
  `watchFolders` и подключает `node_modules` приложения, чтобы `react` и `react-native` брались из приложения.
- TypeScript: в `tsconfig.json` courier, store и admin стоит `preserveSymlinks: true`.
  В `apps/customer/tsconfig.json` его нет: там нет проверки типов.
- Workspaces нет. У каждого приложения свой `package-lock.json` и свой `npm ci`.
- Пакеты зависят от peer-зависимостей приложения (`react`, `react-native`, `@apollo/client`, `graphql-ws`).
  Кит зависит от core: `design/kit/format.ts` реэкспортирует `formatMoney` как `formatPrice`.

На практике: правка в `packages/core` или `design/kit` видна приложению сразу, переустановка не нужна.
Зато ни один пакет не собирается сам: ошибку покажет только сборка приложения. Поэтому изменение публичного
экспорта core или кита проверяется во всех четырёх: `npx tsc --noEmit` в трёх TypeScript-приложениях и
`npx expo export --platform android --output-dir .export-check` в каждом из четырёх (в customer типов нет).

## 3. `@dastras/core`

Точка входа — `packages/core/index.ts`. В core нет экранов и нет зависимостей от конкретного приложения.
Своих тестов у пакета нет: его проверяют `apps/admin/__tests__/core-*.test.ts`, `logger.test.ts` и
`apps/courier/__tests__/location-throttle.test.ts`.

| Модуль | Что экспортирует | Кто использует |
|---|---|---|
| `apollo/client.ts` | `createApolloClient`, `getAuthSession`, `wsBackoffMs`, типы `CreateApolloClientOptions`, `ApolloRuntime` | `lib/apollo/index.ts` у courier, store, admin; `src/apollo/index.js` у customer |
| `apollo/session.ts` | `createAuthSession`, `isSessionErrorCode`, `getJwtExpiryTime`, типы `AuthSession`, `RefreshResult` | клиент Apollo внутри `createApolloClient`; напрямую — `courier/lib/services/background-location.ts`; `getJwtExpiryTime` — customer |
| `apollo/tokens.ts` | `createSecureTokenStorage`, `secureKeyValueStore`, типы `TokenStorage`, `KeyValueStore`, `TokenPair` | admin, store; courier через `lib/services/rider-tokens.ts`; customer пишет в SecureStore сам (`src/utils/secureToken.js`) |
| `apollo/operations.ts` | `REFRESH_TOKEN`, `REVOKE_REFRESH_TOKEN` (gql-документы) | `session.ts`; экстрактор контракта обходит `packages/core`, обе мутации есть в `backend/contract/`, см. [`graphql-contract.md`](graphql-contract.md), раздел 4а |
| `format` | деньги (`formatMoney`, `formatAmount`, `formatCompact`), даты в `Asia/Dushanbe` (`fmtDate`, `fmtTime`, `fmtDateTime`, `fmtWhen`, `fmtRelative`), `isOpenAt`, `businessClock`, `parseTimestamp`, `normalizeLang` | customer (`fmtRelative`, `isOpenAt`), `@dastras/kit` (`formatMoney`), тесты admin |
| `device/push.ts` | `registerForPush`, `setupNotificationHandler`, `setupNewOrderChannel`, `NEW_ORDER_CHANNEL`, `NEW_ORDER_SOUND` | customer, admin, courier, store (см. раздел 7) |
| `device/maps.ts` | `mapsAvailable`, `mapsUrls` | customer, courier (`mapsAvailable`, `mapsUrls`), admin |
| `device/call-number.ts` | `callNumber(phone, keys)`: звонок через `tel:`, ключи переводов передаёт приложение | customer, courier, admin |
| `device/upload.ts` | `pickAndUploadImage`, `PermissionDenied` | admin |
| `net/index.tsx` | `OfflineBanner`, `useIsOnline`, `useOnReconnect`, `subscribeReconnect`, `isOnlineState` | баннер — во всех четырёх; `useOnReconnect` — admin, courier |
| `net/queue.ts` | `createBoundedQueue` | courier (`lib/services/location-queue.ts`) |
| `net/location-throttle.ts` | `shouldSendFix`, `distanceMeters`, пороги `LOCATION_*` | courier: `location.context.tsx` и `background-location.ts` |
| `logger.ts` | `logger`, `setLogSink`, `createSentrySink`, `describeError` | везде; `console.*` запрещён, исключение — только этот файл |
| `maps-config.js` | функция проверки ключа Google Maps для `app.config.js` | `app.config.js` customer, courier, admin |

`createApolloClient` собирает цепочку link в таком порядке: `errorLink` → `authLink` → разветвление.
Подписки идут в `quietWsLink` (graphql-ws), остальное — `retryLink` → таймаут → `httpLink`.

- Таймауты: запрос 15 с, мутация 30 с (`queryTimeoutMs`, `mutationTimeoutMs`), запрос на обновление токена 10 с.
- Повтор: до 3 раз, только для запросов (`query`). Мутацию (например, создание заказа) не повторяют никогда; ответы 4xx не повторяются.
- 401 или код `UNAUTHENTICATED` / `TOKEN_EXPIRED` / `INVALID_TOKEN`: `errorLink` обновляет токен через сессию и один раз повторяет операцию. Если сессия кончилась, вызывается `onSessionExpired` (не чаще раза в секунду).
- Сокет: ленивый, переподключение с экспоненциальной паузой, токен берётся заново при каждом подключении, после обновления токена сокет переоткрывается (`reconnectSocket`). `closeSocket` завершает подписки тихо (выход из аккаунта).
- Приложение передаёт свои настройки: адреса, `tokens`, `cache`, `getLanguage`, `extraHeaders`, `isAnonymousOperation`, `isSessionError`, `onOtherError`, `onSessionExpired`, `lockKey`.

## 4. `@dastras/kit`

| Файл | Что |
|---|---|
| `tokens.ts` | токены дизайна (цвета, типографика, отступы). Генерируется из `design/tokens.json` командой `node design/gen-tokens.mjs`, руками не правится |
| `theme.tsx` | `DastrasThemeProvider`, `useDastras`, `DText` |
| `controls.tsx`, `cards.tsx` | `Button`, `IconButton`, `AppBar`, `Chip`, `StatusPill`, `QuantityStepper`, `Card`, `ProductCard`, `OrderTracker`, `BottomNav` и др. |
| `Icon.tsx`, `Atlas.tsx`, `BottomSheetModal.tsx` | иконки, фон «атлас», нижняя шторка |
| `format.ts` | тени, `formatPrice`, `formatRating`, `formatDistance` |
| `fonts/`, `index.ts` | шрифты Onest и Exo 2; `dastrasFonts` для `useFonts` |

Приложения не импортируют кит напрямую, а через файл-реэкспорт: `lib/ui/dastras/index.ts` в courier, store
и admin, `src/ui/dastras/index.js` в customer (там же `stepperLabels`). Шрифты грузит корневой компонент:
`app/_layout.tsx` в трёх приложениях и `App.js` в customer. Правила оформления, цвета и компоненты —
в [design/README.md](../../design/README.md).

## 5. GraphQL в приложении

| Приложение | Где документы | Настройка Apollo |
|---|---|---|
| customer | `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; часть документов лежит рядом с экранами и в `src/context` | `src/apollo/index.js`, `setupApollo` |
| courier | `lib/apollo/queries/`, `mutations/`, `subscriptions.ts`; также `lib/api/graphql/` и `lib/services/` (в `background-location.ts` мутация внутри строки) | `lib/apollo/index.ts`, `setupApollo` |
| store | `lib/apollo/queries/`, `mutations/`, `subscriptions.ts`; `lib/services/public-access-token.service.ts` | `lib/apollo/index.ts`, `setupApollo` |
| admin | `lib/apollo/documents.ts` | `lib/apollo/index.ts`, `setupApollo` (кэш — `createCache`) |

- Типы courier, store и admin лежат в `lib/gql/graphql.ts` (сгенерирован, руками не правится) и
  `lib/gql/strict.ts` с типом `Strict<T>`: он убирает `null` из списков и делает `_id` обязательным. Нужен там,
  где резолвер гарантирует значения. У customer типов нет.
- Конвейеры контракта и генерация типов описаны в разделе «GraphQL types» файла
  [apps/README.md](../../apps/README.md); здесь не дублируются.
- Кэш: у customer `InMemoryCache` с политиками в `src/apollo/index.js`; у courier `createCache()`; у store
  `new InMemoryCache()` без политик; у admin `createCache()` с постраничным слиянием офисных списков.

## 6. Сессия и фоновые процессы

- Токены лежат в SecureStore (`createSecureTokenStorage`). Ключи:

| Приложение | Access / refresh | Откуда ключ |
|---|---|---|
| customer | `customer-token-multi` / `customer-refresh-token` | `src/utils/secureToken.js` |
| courier | `enatega-rider-multi-token` / `enatega-rider-multi-refresh-token` | `getRiderTokenKey`, `getRiderRefreshKey` в `lib/mode/rider-mode.ts` |
| store | `enatega-store-multi-token` / `enatega-store-multi-refresh-token` | `getStoreTokenKey`, `getStoreRefreshKey` в `lib/mode/store-mode.ts` |
| admin | `office_token` / `office_refresh_token` | `lib/apollo/index.ts` |

- Обновление токена идёт «одним полётом»: параллельные вызовы с одним `lockKey` ждут один обмен
  (`flights` в `apollo/session.ts`). Сервер считает второй параллельный `refreshToken` с тем же токеном
  повторным использованием и закрывает всю цепочку сессий ([backend/docs/auth.md](../../backend/docs/auth.md)).
- Courier и store передают `lockKey: tokenKey`. Фоновая задача геолокации курьера
  (`apps/courier/lib/services/background-location.ts`) создаёт свою `createAuthSession` с
  `lockKey: config.tokenKey`: это тот же ключ, что у клиента Apollo (`lib/apollo/index.ts`), и тот же
  `createRiderTokens`. Пока приложение живо, оба делят один обмен. Если ключи разойдутся, клиент и задача
  обменяют один refresh-токен параллельно, сервер сочтёт это кражей и разлогинит курьера.
- Фоновая задача при провале сессии ничего не показывает (`onSessionExpired: () => {}`).
- Очередь координат: `locationQueue` (`courier/lib/services/location-queue.ts`) — `createBoundedQueue` на
  30 точек, старые вытесняются. В очередь попадают только точки, на которые не пришёл ответ
  (`isNetworkFailure`). Её сбрасывают `location.context.tsx` (при переподключении `useOnReconnect` и после
  успешной отправки) и `background-location.ts`. Что слать, решает `shouldSendFix`: точность до 50 м,
  не чаще 8 с и не ближе 20 м к прошлой точке.
- У customer `lockKey` не задан: для него обмен делится только внутри одного клиента.

## 7. Push

| Приложение | Регистрация токена |
|---|---|
| customer | `src/mode/ModeNotificationRegistration.js`: `registerForPush({ askPermission: false, androidChannel: false })`, токен уходит мутацией `pushToken`; экраны входа и `Settings.js` сами вызывают `getExpoPushTokenAsync` |
| courier | `lib/utils/methods/permission.ts` (`getNotificationToken` → `registerForPush`); канал создаёт `lib/context/global/chat-notification.context.tsx` через `setupNewOrderChannel` |
| store | свой код в `lib/hooks/useNotification.ts` и `useLogin.ts` (не `registerForPush`); канал — `setupNewOrderChannel` |
| admin | `lib/utils/push.ts` (`setupNotificationHandler`, `registerForPush`), вызов из `lib/context/auth.tsx` и `app/login.tsx` |

- Android-канал `new-order` (`NEW_ORDER_CHANNEL`) и звук `beep3.mp3` (`NEW_ORDER_SOUND`) заданы в
  `packages/core/device/push.ts` и обязаны совпадать с `NEW_ORDER` в `backend/apps/accounts/push.py`.
  Файл звука лежит в `lib/assets/sound/beep3.mp3` у courier и store и подключён плагином `expo-notifications`
  в их `app.config.js`.
- Id канала менять нельзя: Android замораживает звук канала при создании. Новый звук или важность —
  это новый id канала, а старый остаётся у установленных приложений. Поэтому и сервер, и клиент меняются вместе.
- Токен выдаётся только на физическом устройстве и при заданном `extra.eas.projectId`; иначе
  `registerForPush` возвращает `null`.

## 8. Конфигурация

- `EXPO_PUBLIC_API_URL` — единственная настройка адреса. Читают `environment.config.js` и `environment.js`
  (customer), `environment.ts` (courier, store, admin). Дописывается `/graphql`, для сокета `http` → `ws`.
  Без значения dev-сборка идёт на `http://localhost:8000`.
- Релизная сборка падает при старте, если адрес не `https://`. Исключение — `EXPO_PUBLIC_ALLOW_HTTP_API=1`
  (только для локального релиза, в сторы не ставить). У customer проверка по `NODE_ENV === 'production'`, у
  остальных по `!__DEV__`; `expo export` в CI идёт с `NODE_ENV=production`, поэтому ему нужен `https://`-адрес.
- `.env.example` лежит в каждом приложении. Секреты и ключи — только в окружении (EAS).
- Google Maps: `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_ANDROID` / `_IOS`. `app.config.js` customer, courier и admin
  вызывает `packages/core/maps-config.js`: без ключа профили EAS `staging` и `production` падают, остальные
  печатают предупреждение. Флаг `extra.googleMapsAndroid` читает `mapsAvailable()`: на Android без ключа карта
  пустая, поэтому экраны проверяют его до показа карты. У store карт нет.
- `eas.json` — профили `development`, `staging`, `production`; у courier и store в них задан
  `EXPO_PUBLIC_VENDOR_MODE=MULTI`. Выпуск, профили и переменные EAS — в [docs/release.md](../release.md).

## 9. Переводы

- Файлы: customer — `translations/{ru,tg,en}.js` и `support.js`; courier, store — `languages/{ru,tg,en}.js`;
  admin — `languages/{ru,tg,en}.ts`. Нужны все три языка.
- Стиль ключей разный. customer: идентификаторы camelCase (`dsNoConnection`, `sessionRefreshFailed`). courier и
  store: английская фраза как ключ (`"No connection"`, `"New orders"`). admin: вложенные пространства (`common.save`).
- Проверка: `node scripts/check-i18n.mjs` из корня сверяет ключи ru, tg и en во всех приложениях.

## 10. Наследие Enatega: не трогать вслепую

| Что | Где | Почему осталось | Менять? |
|---|---|---|---|
| Имена `restaurant`, `rider` | GraphQL-типы и поля, `lib/context/global/restaurant.tsx` и `lib/mode/rider-mode.ts` | схема GraphQL заморожена, имена в операциях | нет |
| Ключи хранилища с `enatega` | `enatega-language` (courier, customer), `@enatega/rider/…`, `enatega-rider-multi-*`, `enatega-store-multi-*`, `@enatega/store/server-mode`, `@enatega/multi/…` в `customer/src/mode/storage.js`, `enatega-live-activity-session-v2` | переименование разлогинит и сбросит настройки на установленных устройствах | нет; нужна миграция |
| Нативные ресурсы `enatega_logo`, `enatega_rider`, схема `enategamultivendor` | `customer/app.config.js`, `customer/plugins/with-rider-call-handler.js`, `src/utils/liveActivityService.js` | имена ресурсов и схема связаны с нативной частью Live Activity | нет |
| Режим single-vendor | `lib/mode/rider-mode.ts`, `store-mode.ts` (`SINGLE`, `EXPO_PUBLIC_VENDOR_MODE`), `EXPO_PUBLIC_SINGLE_VENDOR_*` в `environment.ts`; в customer следы в `themeColors.js` (`singleVendor*`) | режим всегда `MULTI`; код и миграции старых ключей живут | не удалять без проверки миграции ключей |
| Экраны входа по email, паролю и Google/Apple в customer | `src/routes/index.js`: `Login`, `Register`, `ForgotPassword`, `EmailOtp`; `screens/CreateAccount/useCreateAccount.*.js` | экран `CreateAccount` показывает только вход по телефону; хук остаётся, `Login` открывает только `CustomerSupport` | можно удалять отдельным PR с проверкой маршрутов |
| `patch-package` и `patches/` | `apps/customer/package.json` (`postinstall`), `customer/patches/` (`@twotalltotems+react-native-otp-input`, `activity-controller`, `react-native-modalize`) | правки сторонних библиотек, применяются при `npm ci` | не удалять; при обновлении библиотеки патч пересоздают |
| `splash_claud_assets/`, `AnimatedSplash` | `customer`, `courier` | остатки оформления Enatega | не нужны для сборки; не копировать |

## 11. Дублирование между courier и store

Эти приложения выросли из одного кода Enatega и остались двумя копиями. Из 154 одноимённых `.ts`/`.tsx` файлов
в `lib/` 41 совпадает байт в байт (в основном `ui/useable-components/svg`, типы, интерфейсы, enum). Остальные
разошлись: `apollo/index.ts`, контексты (`auth`, `user`, `configuration`, `sound`, `theme`), сервисы
(`secure-storage.ts`, `public-access-token.service.ts`), `hooks/useLogin.ts`, слой `ui/`. `lib/mode/rider-mode.ts` и
`store-mode.ts` построены одинаково. Это известный долг, не образец.

Правило: новая общая логика идёт в `@dastras/core`, общий UI — в `@dastras/kit`. Не делай третью копию (в admin
или в новом приложении) и не расширяй расхождение копий без причины.
