# Мобильные приложения (apps/)

Четыре приложения Expo SDK 54: `customer` (JS), `courier`, `store`, `admin` (TypeScript strict).
Устройство, раскладка папок, сессия, push, конфигурация — в [docs/architecture/apps.md](../docs/architecture/apps.md).
Читай его, когда меняешь связь приложения с `@dastras/core` или `@dastras/kit`.

## Команды

Из папки приложения. У каждого приложения свой `package-lock.json`, workspaces нет.

| Команда | Приложения |
|---|---|
| `npm ci` | все |
| `npx tsc --noEmit` | courier, store, admin (у admin есть и `npm run typecheck`) |
| `npm run lint:console` | все |
| `npm test -- --ci` | courier, store, admin (в customer нет скрипта `test`) |
| `EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check` | все |

- `expo export` без `https://`-адреса падает: релизная проверка адреса в `environment.*`.
- `npm run lint` в CI идёт с `--if-present`; у courier и store он не блокирует (известные ошибки),
  у customer скрипта нет.
- Из корня: `node scripts/check-i18n.mjs`, `node design/gen-tokens.mjs --check`.
- Точный набор проверок CI — job `apps` и `i18n` в `.github/workflows/ci.yml`.

Версия Node: CI собирает на 22, а `.nvmrc` во всех четырёх приложениях содержит `v20.16.0`.
Для проверок перед коммитом бери Node 22, как в CI.

## GraphQL-документы

Операция должна лежать там, где её видят экстрактор контракта и codegen, иначе она останется без контракта или без типов.

| Приложение | Папки |
|---|---|
| customer | `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; есть документы рядом с экранами и в `src/context` |
| courier | `lib/apollo/queries/`, `lib/apollo/mutations/`, `lib/apollo/subscriptions.ts`, `lib/api/graphql/` |
| store | `lib/apollo/queries/`, `lib/apollo/mutations/`, `lib/apollo/subscriptions.ts` |
| admin | `lib/apollo/documents.ts` |

- Новая операция или поле: перегенерируй типы (`tools/codegen`) и контракт (`backend/`), закоммить результат.
  Порядок и команды — в [graphql-contract.md](../docs/architecture/graphql-contract.md), разделы 4 и 5.
- Документ начинается со слова `query`, `mutation`, `subscription` или `fragment` и не собирается через `${...}`.
  Иначе экстрактор его молча пропустит.
- Типы операций в TypeScript-приложениях бери из `lib/gql/graphql.ts` (сгенерирован, руками не правится);
  `lib/gql/strict.ts` — рукописный `Strict<T>`.
- Операции `REFRESH_TOKEN` и `REVOKE_REFRESH_TOKEN` лежат в `packages/core/apollo/operations.ts`;
  экстрактор обходит `packages/core`, но codegen типов для них не строит.

## Переводы

- Строка для пользователя добавляется сразу в ru, tg, en. Файлы: customer — `translations/{ru,tg,en}.js`;
  courier, store — `languages/{ru,tg,en}.js`; admin — `languages/{ru,tg,en}.ts`.
- Стиль ключей у каждого приложения свой, бери по соседним ключам файла (описание — в `apps.md`, раздел 9).
- Проверка: `node scripts/check-i18n.mjs` из корня. Таджикский перевод машинный: новые строки заноси в `docs/i18n-review.md`.

## Правила

- Цвета и отступы — из `@dastras/kit` (`useDastras().c`, `space`, `radius`), не новым hex.
  Новый цвет — токен в `design/tokens.json` ([design/CLAUDE.md](../design/CLAUDE.md)).
  Классы NativeWind в `tailwind.config.js` скопированы с токенов вручную: правь их вместе с токеном.
- `console.*` запрещён, пользуйся `logger` из `@dastras/core`. Почему: `lint:console` в CI падает, а `logger` можно подключить к приёмнику ошибок (`setLogSink`).
- Общий код — в `packages/core`, общий UI — в `design/kit`. Не копируй между приложениями.
- Приложения не импортируют кит напрямую: courier, store, admin берут его из `lib/ui/dastras/index.ts`,
  customer — из `src/ui/dastras/index.js`.
- Имена из Enatega: `restaurant` — заведение, `rider` — курьер. Они зашиты в схему GraphQL, в ключи
  хранилища (`enatega-language`, `@enatega/rider/…`, `enatega-rider-multi-*`) и в нативные ресурсы
  (`enatega_logo`, схема `enategamultivendor`). Не переименовывай: установленные приложения разлогинятся.
  Полный список — `apps.md`, раздел 10.
- Courier и store — две расходящиеся копии одного кода (`apps.md`, раздел 11). Правя общее место,
  проверь соседа; новую общую логику не копируй, а выноси в core.

## Не копировать

- `splash_claud_assets/`, `AnimatedSplash` (customer, courier): остатки Enatega.
- `Colors` и `themeColors.js` со старыми палитрами: цвета берут из кита.
