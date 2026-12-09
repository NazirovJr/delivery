# Dastras: small-city features (December 2026)

What was added in the `feat/city-features` branch, what to configure before turning it on, and what
is not checked yet. Everything builds and is covered by automated tests, but **none of these features
has run on a phone**: that is a task for the test week (`docs/test-week.md`).

## 1. What was added

| Feature | Where it shows | In short |
|---|---|---|
| Order by phone call | Office | The operator finds the customer by phone (or creates one), builds the order, sees the delivery price. The customer does not need the app |
| Order for relatives | Customer, office | The order has a separate recipient: a name and a phone. The courier calls the recipient |
| Order for a set time | All four apps | A time from 45 minutes to 7 days ahead. The store and the couriers get the order in advance, not at the moment it is placed |
| Price by area and village | Admin site, customer, office, courier | Delivery areas on the map, each with its own price and its own free-delivery threshold |
| Runs to villages | The same | An area can have run times (for example 11:00 and 17:00); the order goes on the nearest run |
| Free delivery from an amount | Customer, office | A threshold in the settings; the platform pays the difference to the courier |
| Delivery by the store itself | Store, customer, office | The store delivers with its own courier at its own price and takes the money from the customer itself |
| Store owner role | Store | A cashier does not see money and does not edit the menu or the staff |
| Payment by transfer with a QR code | Customer, courier, office | **Off by default.** The customer transfers to the company wallet, the courier marks it, the office checks it |
| Cash on hand | Courier, office | The courier sees how much to hand in; the office accepts the cash; over the limit the courier cannot take new orders |
| "Buy and bring" and parcels | Customer, courier, office | Groceries, pharmacy, market by a list; a parcel within the city. The courier pays for the purchase, the customer pays back by the receipt |
| Ratings and complaints, everyone on everyone | All four apps | The customer, the courier and the store rate each other and can complain; the office handles the complaints |
| Order progress | All | "Order is ready", "I have arrived", "The customer does not answer", a courier giving up an order |
| Alert to the office | Office | When the store has not accepted the order or no courier is found within the set time |
| Small things | Customer | Light images for a weak network, a link to the store's menu |

Order statuses did not change: the new steps are marks and fields on the order.

## 2. What to configure before turning it on

Everything is in the Django admin site, section "Настройки и зоны" (Settings and zones).

1. **Delivery areas**: draw the city areas and the villages, set the price; for villages, the run
   times. While there are no areas, the price is calculated as before (fixed or per kilometer).
2. **Free delivery from**: empty or 0 means off.
3. **Courier cash limit**: 0 means no limit. Over the limit the server does not let the courier
   take new orders until the money is handed in to the office.
4. **Payment by transfer**: turn it on only after the owner's decision (today the pilot is "cash
   only"). It needs a wallet number, the recipient's name and a QR image.
5. **Errands** ("buy and bring", parcels): in the settings choose a service store
   (without staff; the office accepts requests for it), the purchase surcharge and the purchase
   amount limit. Until the store is chosen, the tiles are not shown in the customer app.
6. **Stores**: for those that deliver themselves, "own delivery" and, if needed, their own price.
   Mark the owners in the store's owner list; the other logins are cashiers.
7. **Office alert times**: minutes until the alert about an unaccepted order and about an order without a courier.

Database migrations are applied with the usual `python manage.py migrate`.

## 3. Decisions the owner should confirm

- **Purchase at the courier's expense.** In "buy and bring" the courier pays with their own money, and the customer
  pays back in cash by the receipt. The default limit is 500 somoni. If the customer refuses the
  purchase, the loss is not recorded in any way today: the office needs a procedure.
- **What we do not carry.** Prescription medicine, alcohol and tobacco: the forms show a warning,
  but the server does not check the list text; the operator refuses.
- **An order from a store with its own delivery.** The money bypasses the company's cash desk; the platform
  commission is recorded as the store's debt (a negative amount in its wallet). Payment by transfer to the company is
  closed for such orders.
- **Free delivery.** The courier gets the full share, the platform pays the difference.
- **Ratings.** The participants of an order see the average ratings of the courier and the customer. A bad
  rating blocks nothing by itself; the office decides on complaints. The one who was
  complained about does not see the complaint. A rating can be given within 14 days after delivery.
- **A store cashier** does not see money and does not edit the menu. If that does not suit the store,
  everyone can be made an owner.

## 4. What is not checked, and known limits

- Nothing has run on a phone; background notifications and maps depend on the Google keys
  and the Expo/Firebase project, as before.
- The Tajik strings of the new screens are machine-made; all are collected in `docs/i18n-review.md`.
- The store and courier apps show the time of a set-time order by the phone clock,
  the customer and the office by Dushanbe time. On phones in Tajikistan there is no difference.
- Office: the transfer queue shows the last 100, the complaint list 200, without paging.
- The office does not see the ratings of a single order, only the general list of ratings and complaints.
- The wallet number is "copied" through the Share menu (there is no separate clipboard library).
- The courier cannot mark a transfer again after the office rejected it, although the server allows it.
- The cash-limit banner for the courier is shown only above the list of new orders.
- In the store app the cashier's tabs are hidden, but the protection is on the server: a direct
  link opens the screen, and the server does not return the data.
- The prompt for the courier to rate the customer and the store is in the order and in the history, without
  a pop-up after delivery.
- "Buy and bring": the customer writes the place of purchase as text, there is no point on the map; the
  errand form has no tip. The area price is taken by the delivery address; the pickup point affects
  only the "per kilometer" price.
- Parcel: the recipient's address is chosen as a usual delivery address, so after
  the order is placed the customer app keeps the recipient's address selected.
- An errand in the office lists carries the label "Купи и привези" (Buy and bring) / "Посылка" (Parcel), but the
  store name stays the service one (as it is named in the admin site).
- Payment by transfer to the company is not available for orders the store delivers itself.
