# Design and UI kit (design/)

`tokens.json` is the source of tokens, `kit/` is the `@dastras/kit` package (React Native). Style rules, colors and the kit
contents — [design/README.md](README.md); screen templates — [design/screens.md](screens.md). Read them when you draw a screen.
How the kit is connected to the apps — [docs/architecture/apps.md](../docs/architecture/apps.md), section 4.

## Tokens

- The source is `design/tokens.json`: colors of both themes, typography, spacing, radii, opacity.
- `design/kit/tokens.ts` is generated and is not edited by hand. After you change `tokens.json`, run from the repository root:
  ```bash
  node design/gen-tokens.mjs           # regenerate kit/tokens.ts
  node design/gen-tokens.mjs --check   # compare; CI does the same in the apps job
  ```
  Why: CI runs `--check`, and a mismatch fails the build.
- Differences between React Native and the web design live in `rnOverrides` in `design/gen-tokens.mjs` (now the `promo` size).
  Change them there, not in `tokens.ts` and not in `tokens.json`: the design file stays as in the design system.
- A new color is a token in `tokens.json` plus regeneration. Then copy it by hand to the `tailwind.config.js` of the apps
  with NativeWind and to `apps/customer/src/utils/themeColors.js`: these copies are not generated (known debt).

## Kit components

- Colors, spacing, radii and fonts come only from `tokens.ts`: color through `useDastras().c`, the rest through `space`,
  `radius`, `type`. There are no hex literals in `design/kit/*.tsx` except the default color of `Icon`; do not add new ones.
- Labels and texts are required props: `label` on `Button` and `IconButton`, `backLabel` on `AppBar` (with `onBack`),
  `addLabel` and `stepperLabels` on `ProductCard`, `placeholder` and `accessibilityLabel` on `SearchField`,
  `clearLabel` and `filterLabel` with `onClear` and `onFilter`. There are no Russian defaults: the app
  passes `t(...)`. Why: the app has three languages, and the kit does not know the language.
- Describe paired props as a union type: a handler and its label go together
  (`{ onAdd: () => void; addLabel: string }` or both `undefined`), as in the props of `ProductCard` (`cards.tsx`) and `SearchFieldProps` (`controls.tsx`).
  The compiler will not let you pass an action without a screen reader label.
- Units and words for formatting come as a parameter (`formatDistance(km, units)` in `format.ts`).
  `formatPrice` is `formatMoney` from `@dastras/core`; do not write your own price format.
- A new component: a file next to the existing ones (`controls.tsx` for controls, `cards.tsx` for cards),
  exported through `index.ts`, styled after `Button` in `controls.tsx`.
- The kit depends on `@dastras/core`, `react`, `react-native`, `react-native-svg` as peers. Do not add its own dependencies to
  `design/kit/package.json`: the apps will not install them.
- Icons come only from the `Icon.tsx` set, no emoji. Fonts are Onest and Exo 2 (`dastrasFonts` in `index.ts`).

## Checks

The kit does not build on its own and has no tests. If you changed the public exports or props, run `npx tsc --noEmit` in courier,
store, admin and `npx expo export --platform android --output-dir .export-check` in all four (customer has no
types), with `EXPO_PUBLIC_API_URL=https://api.example.invalid`.
