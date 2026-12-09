# ADR-0008: Общие пакеты подключаются через `file:`, без npm workspaces

Статус: Принято

## Контекст

Дизайн-кит копировался в четыре приложения скриптом `sync.mjs`, копии расходились (`docs/audit.md`, I9).
Аудит предложил npm workspaces или локальный пакет. Выбран локальный пакет через `file:`, «без workspaces —
свои lock-файлы и `npm ci` остаются» (`docs/audit.md`, тикет APP-7). В сообщении коммита тот же довод:
у каждого приложения остаются свои lock-файлы и `npm ci`. Тот же приём применён к `@dastras/core`.

## Решение

- В `package.json` каждого из четырёх приложений: `"@dastras/core": "file:../../packages/core"` и
  `"@dastras/kit": "file:../../design/kit"`; npm кладёт в `node_modules` симлинк.
- Корневого `package.json` нет, у каждого приложения свой `package-lock.json`.
- Metro подключает пакеты через `design/kit/metro.js` и `packages/core/metro.js`; в `tsconfig.json`
  courier, store и admin стоит `preserveSymlinks: true`.

## Последствия

- Правка в `packages/core` или `design/kit` видна приложению без переустановки.
- Пакеты сами не собираются: ошибку покажет только сборка приложения, поэтому изменение публичного
  экспорта проверяют во всех четырёх приложениях (`npx tsc --noEmit`, `npx expo export`).
- Пакеты зависят от peer-зависимостей приложения (`react`, `react-native`, `@apollo/client`, `graphql-ws`).
- Нельзя копировать общую логику между приложениями (правило 9); новые общие вещи кладут в core или kit.

## Когда пересмотреть

Документы условий не задают.

## Связанное

- Принципы: P12 ([`principles.md`](../principles.md)).
- [`apps.md`](../apps.md), раздел 2; [`docs/audit.md`](../../audit.md), I9, APP-7.
- [`CLAUDE.md`](../../../CLAUDE.md), правило 9; `design/kit/package.json`, `packages/core/package.json`.
