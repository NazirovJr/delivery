# Дизайн и UI-кит (design/)

`tokens.json` — источник токенов, `kit/` — пакет `@dastras/kit` (React Native). Правила оформления, цвета и состав
кита — [design/README.md](README.md); шаблоны экранов — [design/screens.md](screens.md). Читай их, когда рисуешь экран.
Как кит подключён к приложениям — [docs/architecture/apps.md](../docs/architecture/apps.md), раздел 4.

## Токены

- Источник — `design/tokens.json`: цвета обеих тем, типографика, отступы, радиусы, прозрачность.
- `design/kit/tokens.ts` генерируется и руками не правится. Изменил `tokens.json` — из корня репозитория:
  ```bash
  node design/gen-tokens.mjs           # пересоздать kit/tokens.ts
  node design/gen-tokens.mjs --check   # сверить; то же делает CI в job apps
  ```
  Почему: в CI запускается `--check`, расхождение роняет сборку.
- Отличия React Native от веб-дизайна живут в `rnOverrides` в `design/gen-tokens.mjs` (сейчас размер `promo`).
  Правь их там, а не в `tokens.ts` и не в `tokens.json`: файл дизайна остаётся как в дизайн-системе.
- Новый цвет — токен в `tokens.json` и перегенерация. Затем руками скопируй его в `tailwind.config.js` приложений
  с NativeWind и в `apps/customer/src/utils/themeColors.js`: эти копии не генерируются (известный долг).

## Компоненты кита

- Цвета, отступы, радиусы, шрифты — только из `tokens.ts`: цвет через `useDastras().c`, остальное через `space`,
  `radius`, `type`. В `design/kit/*.tsx` hex-литералов нет, кроме цвета по умолчанию у `Icon`; новых не вноси.
- Подписи и тексты — обязательные пропсы: `label` у `Button` и `IconButton`, `backLabel` у `AppBar` (при `onBack`),
  `addLabel` и `stepperLabels` у `ProductCard`, `placeholder` и `accessibilityLabel` у `SearchField`,
  `clearLabel` и `filterLabel` при `onClear` и `onFilter`. Значений по умолчанию на русском нет: приложение
  передаёт `t(...)`. Почему: приложение на трёх языках, а кит не знает языка.
- Парные пропсы описывай как объединение типов: обработчик и его подпись идут вместе
  (`{ onAdd: () => void; addLabel: string }` или оба `undefined`), как в пропсах `ProductCard` (`cards.tsx`) и `SearchFieldProps` (`controls.tsx`).
  Компилятор не даст передать действие без подписи для скринридера.
- Единицы и слова для форматирования приходят параметром (`formatDistance(km, units)` в `format.ts`).
  `formatPrice` — это `formatMoney` из `@dastras/core`; свой формат цены не пиши.
- Новый компонент: файл рядом с существующими (`controls.tsx` для управления, `cards.tsx` для карточек),
  экспорт через `index.ts`, оформление по образцу `Button` в `controls.tsx`.
- Кит зависит от `@dastras/core`, `react`, `react-native`, `react-native-svg` как от peer. Свои зависимости в
  `design/kit/package.json` не добавляй: приложения их не поставят.
- Иконки — только набор `Icon.tsx`, без эмодзи. Шрифты — Onest и Exo 2 (`dastrasFonts` в `index.ts`).

## Проверка

Кит не собирается сам и тестов не имеет. Менял публичный экспорт или пропсы — `npx tsc --noEmit` в courier,
store, admin и `npx expo export --platform android --output-dir .export-check` во всех четырёх (в customer типов
нет), с `EXPO_PUBLIC_API_URL=https://api.example.invalid`.
