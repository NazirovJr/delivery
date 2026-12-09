# Dastras screens

Screen templates of the design system, top to bottom. Components come from `design/kit` (in the app, `ui/dastras`). Screen margins are `space[4]` (16), between sections `space[5]`–`space[6]`. Texts in quotes are examples of interface strings.

## Welcome (WelcomeScreen) — first launch and login

- The top ~60% of the screen is the atlas `Atlas kind="abr"` (`scale` 1.3), under the status bar.
- Over the fabric, in the center, is a `navy` plate (`radius.lg`, `shadow.float`, padding 16×24) with the mark `Wordmark size="lg" tone="saffron"` and the caption "Panjakent trusts".
- Below is a `surface` sheet with `radius.xl` rounding on top, padding 32/20: `h1` "Хуш омадед!" (Tajik, "Welcome!"), `bodyLg` (`inkMuted`) "Food, groceries, medicine and parcels across Panjakent — delivered in 30 minutes.", a row of `StatusPill`: `blue`+`clock` "25–35 min", `blue`+`cash` "Cash to the courier".
- At the bottom `Button primary lg block` "Sign in with a phone number" and `Button ghost block` "Look at the menu first".

## Home (HomeScreen)

In order: address → search → four services → quick filters → one promo card → "Popular nearby" in two columns.

- `AppBar location` — the title is the address ("Rudaki st., 12"), the subtitle "Delivery · Panjakent", on the right `IconButton chat` "Support".
- `SearchField` (on tap — the search screen).
- Four `CategoryTile` in a row, equal width, gap `space[2]`: Food `bowl`, Groceries `basket`, Pharmacy `pharmacy`, Parcels `parcel`.
- A row of `Chip`: `clock` "Under 30 min", `scooter` "Delivery 0 somoni", `star` "4.5 and above", `tag` "Discounts".
- `PromoCard` (navy, atlas on the right): kicker "Today only", title "Plov for the whole family −15%", button "Order". Several promos — a horizontal pager.
- `SectionHead` "Popular nearby" + a link "All"; a 2-column grid, gap `space[3]`, `ProductCard` with a `StatusPill glass star` badge (rating) or `saffron` (discount).
- `CartBar` floats at `space[4]` above the bottom navigation while the cart is not empty: counter, "Cart", "Delivery 25–35 min", total.
- `BottomNav`: Home `home`, Search `search`, Orders `bag`, Profile `user`. The cart is not a tab but the `CartBar`.

## Dish (DishScreen)

- A full-width photo of ~330px on top (`PhotoSlot`, no rounding), over it `IconButton chevron-left` "Back" and `IconButton heart` "Favorite".
- A `surface` sheet overlaps the photo (`radius.xl` on top), padding 24/20: a row of `StatusPill neutral` — rating "4.9 · 320 ratings", time "25–35 min", `blue check` "Open"; `h1` name; `bodyLg` (`inkMuted`) description and restaurant; `h3` "Portion" and `Chip` options (the selected one is `ink`); add-ons — `OptionRow multiple` with `trailing` "+5 somoni".
- The bottom bar `surfaceRaised` + `shadow.float`: `QuantityStepper size="lg" tone="quiet"` and `Button primary lg` "Add to cart" with the total in `trailing`.

## Cart (CartScreen)

- `AppBar` with "Back", title "Cart", subtitle "Restaurant · 25–35 min", on the right `Button ghost sm` "Clear".
- Items — `ProductCard layout="row"` with the stepper right in the row.
- `h3` "Where to" and `OptionRow pin` with the address ("entrance 2, apt. 14 · change").
- `h3` "Payment" and `OptionRow cash` "Cash to the courier" / "Have change ready" (our only method, selected).
- Totals in a `surfaceRaised` card with a `line` outline: "Dishes", "Delivery", "Total" (`price`).
- Bottom: `Button primary lg block` "Place order" with the total in `trailing`.

## Tracking (TrackingScreen)

- `AppBar` "Back", "Order № 4821", "Chaikhana "Sarazm" · 2 items".
- A map of ~270px with 16 margins and `radius.lg`; the route is `blue`, 44px markers: restaurant (`surfaceRaised` + `bowl`), courier (`saffron` + `scooter`), home (`blue` + `home`).
- A `surfaceRaised` sheet (`radius.xl` on top, `shadow.float`) with a thin ribbon `SheetRibbon` (6px khan atlas) along the top edge.
- The estimate row: `caption` "Courier is on the way", `h1` "Arrives at 12:31", on the right `StatusPill saffron scooter` "≈ 7 min".
- The courier card `saffronSoft`: a `saffron` circle avatar with `user`, name `h3`, "Scooter · 7161 SS", `IconButton chat` "Message the courier", `IconButton phone blue` "Call the courier".
- `OrderTracker`: Order accepted → Being prepared → Courier on the way → Delivered; done steps are blue with a check, the current one is `saffron` with a halo, estimates have "≈".

## Courier and restaurant

There are no separate mockups — the same rules and components. Courier: a list of orders as cards (`Card`, `StatusPill blue` with the status, the amount to collect in cash — `price`), one main action button at the bottom (`Button primary lg block`: "Accept order", "Picked up the order", "Delivered"), the `blue` route on the map, markers as on the tracking screen. Restaurant: new orders — a `Card` with a timer and `Button primary` "Accept", statuses — `StatusPill`, the menu — `ProductCard layout="row"`. Tabs — `BottomNav` with an active `saffron` pill.
