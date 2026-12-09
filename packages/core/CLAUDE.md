# @dastras/core (packages/core)

Код без UI, общий для четырёх приложений: клиент Apollo и сессия, форматы, push, карты, сеть, `logger`.
Таблица модулей, цепочка link и таймауты Apollo — в [docs/architecture/apps.md](../../docs/architecture/apps.md), раздел 3.

## Что здесь должно быть и чего нет

- Только то, что нужно двум и более приложениям. Логика одного приложения остаётся в нём.
- Нет экранов и нет знания о конкретном приложении: ни импортов из `apps/`, ни ключей хранилища, ни имён
  приложений. Всё своё приложение передаёт параметром (пример: `createApolloClient` принимает `tokens`, `lockKey`,
  `onSessionExpired`; `callNumber` принимает ключи переводов). Почему: пакет собирается внутри каждого приложения.
- Тексты для пользователя не зашиты: подпись приходит пропсом, как `label` у `OfflineBanner` (`net/index.tsx`).
- Разрешён только мелкий служебный UI без собственных строк. Визуальные компоненты — в `design/kit`.
- Не зависит от `@dastras/kit`. Обратная зависимость есть: `design/kit/format.ts` берёт `formatMoney` из core.
- `console.*` запрещён и здесь. Исключение — сам `logger.ts`. Вместо него `logger` и `describeError`.
- Деньги и даты форматируй функциями из `format/` (даты в `Asia/Dushanbe`); не заводи копию в приложении.

## Как подключён

- В `package.json` приложения: `"@dastras/core": "file:../../packages/core"`. npm делает симлинк, workspaces нет,
  у каждого приложения свой `package-lock.json`. Правка в core видна приложению сразу, `npm ci` не нужен.
- `metro.config.js` приложения оборачивает конфиг в `@dastras/core/metro` (`packages/core/metro.js`): папка пакета
  попадает в `watchFolders`, `react` и `react-native` берутся из приложения. Не добавляй зависимости в
  `packages/core/package.json` вместо peer: второй экземпляр `react` ломает хуки.
- `tsc` в courier, store, admin идёт с `preserveSymlinks`, поэтому видит исходники core как часть приложения.

## Публичный экспорт

- Точка входа — `index.ts`; новый модуль добавляй туда через `export *` (папки — через их `index.ts`).
- `maps-config.js` не входит в экспорт: его подключает `app.config.js` по пути.
- Переименование, удаление или смена сигнатуры экспорта ломает приложения, а сам пакет ошибки не покажет.
  Проверка: `npx tsc --noEmit` в courier, store, admin и `npx expo export --platform android --output-dir .export-check`
  во всех четырёх (customer — на JavaScript, ему нужна только сборка бандла; `EXPO_PUBLIC_API_URL` с `https://`).
  Ищи использования во всех приложениях: `find_referencing_symbols` или `grep -rn "<имя>" apps`.

## Операции GraphQL

Общие операции (`REFRESH_TOKEN`, `REVOKE_REFRESH_TOKEN`) лежат в `apollo/operations.ts`. Экстрактор контракта
обходит `packages/core` (см. [graphql-contract.md](../../docs/architecture/graphql-contract.md), раздел 4а): после
новой операции пересоздай `backend/contract/`. Codegen типов для core не строит: тип ответа описывай рядом.

## Тесты

Своих тестов у пакета нет, jest-конфига здесь тоже. Код core проверяют тесты приложений:
`apps/admin/__tests__/core-apollo.test.ts`, `core-ws.test.ts`, `core-format.test.ts`, `logger.test.ts`
и `apps/courier/__tests__/location-throttle.test.ts`. Менял core — запусти `npm test -- --ci` в admin и courier.
Новую чистую функцию покрывай тестом в одном из них.

## Особо осторожно

- Параллельный обмен refresh-токена: `createAuthSession` (`apollo/session.ts`) делит один обмен по `lockKey`.
  Сервер считает второй параллельный обмен тем же токеном кражей и закрывает сессии. Не меняй логику `flights`
  без чтения [backend/docs/auth.md](../../backend/docs/auth.md).
- Мутации не повторяются (создание заказа): правило `retryLink` в `apollo/client.ts` менять нельзя.
- Канал `new-order` и звук `beep3.mp3` в `device/push.ts` совпадают с `backend/apps/accounts/push.py`; меняются вместе.
