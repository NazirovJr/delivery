# Feature status (5 December 2026)

Checked against the original four-app requirements. **Built** means the code
exists and automated tests pass: every GraphQL operation the three apps send is
run against the backend in `tests/test_contract_smoke.py`, a full order runs
end to end in CI, and each app bundles for Android. **No app has run on a real
phone yet**, so every app line below is still "not tried on a device".

## Customer app (Enatega customer, our changes)

| Feature | Status | Note |
|---|---|---|
| Phone sign-in with SMS code | Built | Real SMS needs the OsonSMS/BudgetSMS account |
| Merchants near me, menus, search | Built | Search screen is the app's own over loaded merchants |
| Cart, add-ons, coupon, checkout | Built | Cash on delivery only (decision) |
| Live order tracking (status) | Built | Status over websocket tested in CI |
| Courier on the map, address picking | Needs Google Maps key | Map screens are blank without it |
| Address search (/maps proxy) | Built | Without GOOGLE_MAPS_SERVER_API_KEY: zone-based address, no text search |
| Ratings and reviews | Built | |
| Support tickets, chat with courier | Built | |
| Push notifications | Needs Expo/Firebase project | Sent through Expo push; logged only until then |
| Tajik and Russian | Built | Tajik is machine-written: needs a native speaker |

## Courier app (Enatega rider)

| Feature | Status | Note |
|---|---|---|
| Login, online/offline | Built | Logins created by the office |
| New-order offers, take order, picked up, delivered | Built | First courier to take it wins (zone broadcast) |
| Navigation | Built | Opens Google/Apple Maps; in-app map needs the Maps key |
| Location sharing | Built | Background location not tried on a phone |
| Earnings, cash held, payout request | Built | Same formulas as the money report |
| Chat with customer | Built | |

## Merchant app (Enatega store)

| Feature | Status | Note |
|---|---|---|
| Login, new-order alert, accept with prep time, reject | Built | SMS to merchant if not accepted in time |
| Order history, earnings, payout request | Built | |
| Opening hours, pause taking orders | Built | |
| Several staff logins per merchant | Built | "Staff" screen: list, add, remove logins (also in the admin) |
| Menu editing in the app | Built | "Menu" screen: in stock, shown, prices, new items and categories; photos and add-ons stay in the admin |
| Push alerts | Needs Expo/Firebase project | |

## Admin (Django back office)

| Feature | Status | Note |
|---|---|---|
| Approve merchants and couriers | Built | "Approved" switches; no self-sign-up form (office creates them) |
| Zones on a map | Built | |
| Delivery fees, courier share, commissions | Built | Settings and per merchant |
| Promotions | Built | Coupons, banners, home sections, crossed-out prices |
| Refunds after delivery | Built | Charged to merchant or platform, in the money report |
| Complaints / disputes | Built | Support tickets linked to orders, plus refunds |
| Office roles | Built | Dispatcher, accountant, support, content manager |
| Dashboard, money report, CSV | Built | Daily charts of orders and cash, numbers-by-day table |
| Audit log | Built | Orders, money, menus, settings |
| Live map of couriers | Built | OpenStreetMap, refreshes every 15 s; no Google key needed |

## Small-city features (9 December 2026)

Built and covered by tests, not tried on a phone. Set-up, owner decisions and
known limits are in `docs/city-features.md` (Russian).

| Feature | Status | Note |
|---|---|---|
| Phone orders taken by the office, order for a relative | Built | Customer found or created by phone; separate recipient |
| Order for a set time | Built | 45 minutes to 7 days ahead; released to merchant and couriers in advance |
| Delivery areas, village runs, free delivery from a total | Built | Areas drawn in the admin; none drawn: the old price |
| Merchant's own delivery, owner and cashier roles | Built | Merchant takes the cash and owes the commission |
| Payment by transfer (QR) | Built, off | `transfer_enabled` in settings; pilot stays cash only |
| Courier cash on hand, hand-in at the office, cash limit | Built | Over the limit a courier cannot take orders |
| Buy-and-deliver and parcels | Built, off until set up | Needs the service merchant chosen in settings |
| Ratings and complaints between customer, courier and merchant | Built | Office reviews complaints |
| Order flow marks, office alerts, lighter images, menu link | Built | Ready, arrived, customer not answering, courier release |

## What needs the owner

Server and domain; Expo and Firebase projects (push, builds, store listings);
Google Maps keys; SMS provider account; a native Tajik review; a lawyer for
/terms and /privacy; then a test week on real phones in Panjakent.
