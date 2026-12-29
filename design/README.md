# Dastras design

The source is the Dastras design system (the "Dastras" artifact: a blue atlas and one accent, the courier's yellow). This folder is its port to React Native for the four apps.

- `tokens.json` — tokens from the design system as they are (colors of the light and dark themes, fonts, spacing, radii, shadows).
- `kit/` — the UI kit on React Native: `tokens.ts` (the same tokens), `DText`, `Icon` (24px line set), `Atlas` (the abr and khan atlas), `Button`, `IconButton`, `AppBar`, `SearchField`, `Chip`, `StatusPill`, `QuantityStepper`, `Card`, `CategoryTile`, `PromoCard`, `PhotoSlot`, `ProductCard`, `CartBar`, `OptionRow`, `OrderTracker`, `BottomNav`, `StartScreen`, `formatPrice`.
- `kit/fonts/` — Onest (interface: Regular, Medium, SemiBold, Bold) and Exo 2 Black Italic (only the DASTRAS mark and the promo title). Built from the variable fonts of the design system: Latin, Cyrillic and extended Cyrillic, the letters ҳ ӯ қ ғ ҷ ӣ are included. Both are under SIL OFL 1.1.

The kit is the local package `@dastras/kit` (`design/kit`). Each app connects it as `"@dastras/kit": "file:../../design/kit"` (npm makes a symlink, each app has its own `package-lock.json`); `lib/ui/dastras` (in the customer app `src/ui/dastras`) holds only the re-export `export * from "@dastras/kit"`. Metro picks up the kit through `@dastras/kit/metro` (`metro.config.js`), `tsc` through `preserveSymlinks`. React and react-native are peerDependencies, taken from the app.

`kit/tokens.ts` is generated from `tokens.json`: `node design/gen-tokens.mjs` (CI runs `--check`). Do not edit it by hand; the differences of RN from the web design (the `promo` size) live in `rnOverrides` of the generator.

Labels and texts in kit components (`addLabel`, `backLabel`, `clearLabel`, the stepper labels, the search `placeholder` and `accessibilityLabel`) are required props: the app passes `t(...)`, there are no Russian defaults.

## How it is connected

Each app wraps its root once in `DastrasThemeProvider scheme="light|dark"` (by its own theme) and loads `dastrasFonts` through expo-font. The old app palettes (`themeColors.js` in the customer app, `Colors` in the courier and restaurant apps) are moved to Dastras tokens, so screens not yet rewritten on the kit get the same colors.

## Rules, in short

- Two colors. Blue is the brand, navigation, the selected state and statuses. Yellow (`saffron`) is only the main action and what leads to payment: the main button, the "+" on a card, the cart, the active tab, a discount. Everything else is neutral `surface`, `ink`, `line`. Red is only for errors and cancellation.
- One main button per screen, large and at the bottom. Touch targets are at least 48px (by size or `hitSlop`; on Android `hitSlop` does not reach past the parent view). Never turn font scaling off; `maxFontSizeMultiplier` (1.3 or more) only where the place cannot grow (tab bar, badges).
- The atlas is a material, not a background: never under text, no more than one piece of fabric per screen.
- Prices: "45 somoni" through `formatPrice`. Time "25–35 min", estimate "≈ 12:31". No emoji, only icons from the set.
- Buttons: verb first — "Add to cart", "Place order", "Call the courier".
- A selected chip is `ink` with `surface` text; a selected row has a 2px `blue` outline.
- Payment is cash to the courier only: the line "Cash to the courier" is always visible next to the total.
