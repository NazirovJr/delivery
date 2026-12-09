## TypeScript (courier, store, admin, core, kit)

- **`strict` включён** в `tsconfig.json` courier, store, admin. Проверка: `npx tsc --noEmit` в приложении.
  Core и кит собираются внутри приложений, отдельного `tsconfig` у них нет.
- **Без `any` в новом коде.** Для неизвестного значения бери `unknown` и сужай тип; ошибку описывай через
  `describeError` из `@dastras/core`. Почему: типы GraphQL и кита ловят ошибки только пока цепочка не разорвана `any`.
- **Типы операций берутся из `lib/gql/graphql.ts`** (сгенерирован, руками не правится) и связываются с документом
  через `TypedDocumentNode`. Образец: `OFFICE_ORDERS` в `apps/admin/lib/apollo/documents.ts`. Тип данных не пиши руками.
- **`Strict<T>` из `lib/gql/strict.ts`** оборачивает тип ответа там, где резолвер не отдаёт `null` в списках и
  объектах без `_id`: `TypedDocumentNode<Strict<G.OfficeOrdersQuery>, G.OfficeOrdersQueryVariables>`.
  Для извлечения элемента: `Strict<OfficeRidersQuery>["officeRiders"][number]` (`apps/admin/lib/hooks/useOffice.ts`).
- **Цвета, отступы, шрифты — из токенов.** В admin: `useDastras().c`, `space`, `radius`, `type` из
  `@/lib/ui/dastras` в `StyleSheet` или `style` (образец: `Screen` в `apps/admin/lib/ui/common.tsx`).
  В courier и store стили задаёт NativeWind (`className`, цвета из `tailwind.config.js`); цвет бери из
  существующих классов или токенов, не пиши новый hex. Новый цвет — токен в `design/tokens.json`.
- **Без новых inline-hex.** Литерал `#RRGGBB` в `style` или `className` не добавляй. Старые вхождения не копируй:
  например, `Colors` в `apps/courier/lib/utils/constants/colors.ts`.
- **Имена файлов и компонентов — как рядом.** Компонент — `PascalCase` функция с именованным экспортом
  (`Screen`, `ErrorState` в `apps/admin/lib/ui/common.tsx`). Хук — `useCamelCase` (`useOffice` в
  `apps/admin/lib/hooks/useOffice.ts`). Утилиты — `kebab-case.ts` (`apps/admin/lib/utils/call-number.ts`,
  `apps/courier/lib/services/location-queue.ts`). Контекст в courier и store — `<имя>.context.tsx`
  (`apps/courier/lib/context/global/location.context.tsx`). Экран — файл в `app/` по правилам expo-router
  (`apps/admin/app/(app)/(tabs)/orders.tsx`, динамический — `[id].tsx`).
- **Общее — в core и kit.** Деньги, даты и логирование — из `@dastras/core` (`formatMoney`, `fmtDateTime`, `logger`);
  общий UI — из `@dastras/kit` через `@/lib/ui/dastras`. `console.*` запрещён.
- **Строки в UI — через `t(...)`** и сразу в трёх языках; комментарии и сообщения в коде — на английском.
- **Форматирование:** `prettier` в courier и store (`npm run format`); в admin строй код по соседним файлам:
  двойные кавычки, точки с запятой.

## JavaScript (customer)

- **Стиль существующего файла.** Приложение на JavaScript, ни типов, ни тестов. Ориентир — `standard` без точек с
  запятой, одинарные кавычки, пробел после имени функции не ставится (`.eslintrc.json`,
  `apps/customer/.prettierrc.js`, `printWidth: 800`). В некоторых файлах стиль иной (например, `App.js` местами с `;`):
  придерживайся стиля файла, который правишь.
- **Без массового переформатирования.** `npm run format` и `npm run lint:fix` затрагивают весь проект: не запускай,
  дифф должен содержать только твою правку.
- **Новый код — в той же структуре:** экран `src/screens/<Имя>/<Имя>.js` со `styles.js` рядом, компонент в
  `src/components/<Имя>/`, хук и логика — в соседний файл, а не в экран. Образец: `src/screens/Checkout/`
  (структура, но не размер `Checkout.js`).
- **Цвета и общий UI** — из `src/utils/themeColors.js` и кита через `src/ui/dastras/index.js`; нового hex нет.
- **Операции GraphQL** — в `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; документ начинается со слова
  `query`, `mutation`, `subscription` или `fragment`, без `${...}` внутри.
- **Строки — через `t(...)`**, ключ camelCase, сразу ru, tg, en (`translations/`).
- **`console.*` запрещён**, пользуйся `logger` из `@dastras/core`. Проверка: `npm run lint:console`.
- **Проверка** — сборка бандла (`npx expo export --platform android --output-dir .export-check`): типов нет.
