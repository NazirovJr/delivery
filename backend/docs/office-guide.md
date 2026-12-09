# Dastras: office work in the admin site

A short guide for the dispatcher and the accountant. The admin site is at `https://<your-domain>/admin/`.
The language is switched at the top right (Russian or Tajik).
Menu items and buttons in the admin site are in Russian. This guide quotes them as they appear on
screen, with an English translation in parentheses the first time.

## 1. Start of a shift

1. Sign in to the admin site. The home page shows:
   - **Заказов сегодня** (Orders today), **Доставлено сегодня** (Delivered today), **Продажи сегодня** (Sales today), **Курьеров на смене** (Couriers on shift).
   - **Требует внимания** (Needs attention): orders the store did not accept in time, and orders
     without a courier for longer than the set time (5 minutes by default).
   - **Наличные у курьеров** (Cash held by couriers): who has to hand in how much to the office.
2. Check that the couriers you need are **on shift** (Курьеры и выплаты (Couriers and payouts) → Курьеры (Couriers), column "на линии" (online)).
   A courier turns the shift on in the app.
3. Check that the dispatcher's phone is set in **Настройки и зоны (Settings and zones) → Настройки платформы (Platform settings) → "Телефон офиса для оповещений (SMS)" (Office phone for alerts (SMS))**.
   An SMS goes to this phone if an order stays without a courier for too long.

## 2. How an order moves

| Status | What happens | Who acts |
|---|---|---|
| PENDING ("Ожидает", Pending) | The customer placed the order | The store has to accept it in the app |
| ACCEPTED ("Принят", Accepted) | The store is preparing it | Couriers in the zone get a notification, the first one to take it gets the order |
| ASSIGNED ("Назначен", Assigned) | The courier is on the way to the store | Courier |
| PICKED ("Забран", Picked up) | The courier is taking it to the customer | Courier |
| DELIVERED ("Доставлен", Delivered) | The customer got the order and paid in cash | The courier marks it in the app |
| CANCELLED ("Отменён", Cancelled) | Cancelled by the customer, the store, or the office | |

If the store does not accept an order for the set number of minutes, it gets an SMS.
If no courier takes the order, the office gets an SMS and the couriers get a second notification.

## 3. Orders (Заказы (Orders) → Заказы)

- The **"состояние"** (state) filter on the right: "В работе" (In progress) shows unfinished orders, "Ждёт курьера" (Waiting for a courier) shows accepted orders without a courier. The column **"Ожидание"** (Waiting) shows
  how many minutes the order has been waiting.
- Search works by order number, customer phone or name, and store name.
- **Assign a courier manually:** open the order, choose the courier in the "курьер" (courier) field, click "Сохранить" (Save).
  The courier gets the order in the app.
- **Cancel an order:** select the orders in the list, choose the action "Отменить выбранные заказы" (Cancel selected orders).
  The customer sees the cancellation right away.
- At the bottom of the order page: the order items, the status history, and the chat between the customer and the courier.

### Couriers on the map

Home → "Курьеры на карте" (Couriers on the map). Green dots are free couriers, orange dots are couriers with an order, gray dots have had no
signal for more than 10 minutes, red dots are addresses of orders without a courier, blue dots are stores. The map refreshes
every 15 seconds. Click a courier in the list on the right to see them on the map.

## 4. Cash and payouts

The customer pays the courier the full order amount in cash. After that:

- **The courier hands the cash in to the office.** Курьеры и выплаты → Сдача наличных (Cash handover) → "Добавить" (Add): choose the courier
  and enter the amount. The staff member who accepts the cash is recorded automatically. The courier's "cash in hand" balance
  goes down right away.
- **Payout requests.** A courier or a store requests a payout in the app. Курьеры и выплаты → Заявки
  на выплату (Payout requests): after the money is handed over, select the requests and choose the action "Отметить как выплачено" (Mark as paid).
  Cancel a wrong request with the action "Отменить" (Cancel).
- Check the amounts against the **"Денежный отчёт"** (Money report) (the link at the top of the home page).

### Refund to a customer

If a customer complained after delivery (a dish is missing, spoiled) and the office refunded the money:
Заказы → Возвраты (Refunds) → "Добавить". Enter the order number, the amount, the reason, and **who pays**:
- "Заведение" (Store): the amount is subtracted from what the platform owes the store.
- "Платформа" (Platform): it is a cost for the platform.

A refund can only be recorded for a delivered order and for no more than the order amount. A record cannot be edited:
if you made a mistake, add another one. An order that was not delivered is not refunded, it is cancelled.

## 5. Money report

Home page → "Денежный отчёт: заведения и курьеры" (Money report: stores and couriers).

- Choose the period "С" (From) and "По" (To) and click "Показать" (Show). The default is from the start of the month to today.
- Only **delivered** orders are counted, by delivery day.
- **Stores:** goods sold, tax, platform commission, refunds, **payable to the store**.
- **Couriers:** number of deliveries, delivery fee, tips, **courier earned**, cash collected.
- Charts: delivered orders and cash collected by day (by week for a long period).
  The numbers by day open with the link "Показать цифры по дням" (Show numbers by day).
- At the top are the totals: how much was collected, how much is owed to stores and couriers, how much stays with the platform.
- Each table has a button **"Скачать для Excel (CSV)"** (Download for Excel (CSV)). Double-click the file to open it in Excel.

The formulas are the same as in the apps, so the amounts match what couriers and stores see:
- store share = goods − discount + tax − commission (the store's % or the general % from Settings);
- courier share = delivery fee × courier share from Settings + tips.

## 6. Stores and menu

- **New store:** Заведения и меню (Stores and menu) → Заведения (Stores) → "Добавить". Enter the name, address, map point,
  zone, working hours, delivery time, minimum order, and commission (empty = the general % from Settings).
  The store appears in the customer app when "одобрено и видно" (approved and visible) is checked.
- **Store access:** first create a user (Пользователи и вход (Users and sign-in) → Пользователи (Users)) with the role
  "Сотрудник заведения" (Store staff), a login, and a password. Then add the user to the store's "аккаунты сотрудников" (staff accounts) field. This login is used to sign in to
  the store app.
- **The store can** do these things itself in its app (menu on the left): turn dishes on and off ("В наличии" (In stock),
  "Показывать клиентам" (Show to customers)), change prices, add dishes and categories, and create logins for its own staff
  ("Сотрудники" (Staff)). Photos and add-ons are still changed by the office.
- **Temporarily stop accepting orders:** uncheck "принимает заказы сейчас" (accepting orders now) on the store page. To remove a store from the app completely, uncheck "одобрено и видно" right in the list.
- **A dish is sold out:** Блюда (Dishes) → check "закончилось" (sold out) in the list. The store can also do this in its app.
- Names and descriptions can be entered in Russian and Tajik (the RU and TJ tabs).

## 7. Couriers

- **New courier:** create a user with the role "Курьер" (Courier), a login, a password, and a phone. Then
  Курьеры и выплаты → Курьеры → "Добавить": choose the user and the zone.
- **Disable a courier:** uncheck "одобрен" (approved) on the courier page.
- The list shows whether the courier is on shift, how much they earned, how much cash they hold, and when their last
  known location was.

## 8. Customers and support

- Customers sign in with a phone number and an SMS code. They do not need a password.
- Customer requests: Поддержка (Support) → Обращения в поддержку (Support requests). Reply with a message on the request page and change the status
  to "В работе" (In progress) or "Закрыто" (Closed).
- Store reviews: Заведения и меню → Отзывы (Reviews). Hide an unacceptable review by unchecking the box in the list.

## 9. Settings (Настройки и зоны → Настройки платформы)

- Delivery fee: fixed or per kilometer, and the amount.
- Courier share of the delivery fee, %.
- Default store commission, %.
- After how many minutes to send an SMS to the store if an order is not accepted, and an SMS to the dispatcher if there is no courier.
- Support phone and the office phone for alerts.
- App versions: if you enter a new version, the app asks the user to update.

Delivery zones (Настройки и зоны → Зоны доставки (Delivery zones)) are drawn on the map. Orders are accepted only inside an active zone.
Banners and collections on the customer app's home screen: Настройки и зоны → Баннеры (Banners), Разделы главной (Home sections).

## 10. Office staff and their permissions

Ready-made roles (Пользователи и группы (Users and groups) → Группы (Groups)) are created automatically:

| Role | What it can do |
|---|---|
| "Диспетчер" (Dispatcher) | orders (assign a courier, cancel), couriers, stores, support requests |
| "Бухгалтер" (Accountant) | cash handover, payout requests, refunds, the money report; orders are view-only |
| "Поддержка" (Support) | support requests, reviews, customers, refunds; orders and chat are view-only |
| "Контент-менеджер" (Content manager) | stores, menu, coupons, banners, home sections |

New staff member: Пользователи и вход → Пользователи → "Добавить" (role "Сотрудник платформы" (Platform staff)), then on the user page check
"статус персонала" (staff status) and choose a group. Give full access ("суперпользователь" (superuser)) only to the owner.
Only the accountant and the superuser can see the money report.

## 11. If something is wrong

- **An order stays in "Ожидает" (Pending) for a long time:** call the store (the phone is on the store page).
- **No one takes an order:** assign a courier manually or call the couriers on shift.
- **A courier cannot close an order:** the office can change the status only by cancelling. Tell the developer.
- All changes in the admin site are written to the log (Audit log → "Записи в журнале" (Log entries)): you can see who changed what.
