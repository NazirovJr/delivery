# Test week in Panjakent: scenarios

For the owner and the team (3-5 people). The goal of the week is to confirm that the three apps and the
office work on real phones and on the real network, and to collect a list of what to
fix before the pilot (see `docs/plan.md`, section 4, item 3). None of the apps has been
run on a phone yet, so errors are expected: our job is to find and record them.

How to read the tables: in the "Result" column write **OK**, **Failed**, or **Partial**, and in
"Notes" write what you saw (the format for recording a failure is in section 3).
Menu items and buttons in the admin site and in the apps are shown in Russian as they appear on screen,
with an English translation in parentheses the first time.

## 1. Preparation (before day one)

### 1.1 Server and builds

- [ ] A staging or production server is running per `backend/docs/deploy.md`, and `https://<domain>/admin/` opens.
- [ ] `SMS_BACKEND` is set: `osonsms` (or `failover`) to test the operators; `console` is fine only for the first runs (the code is then visible in the server log).
- [ ] `PUSH_BACKEND=expo`, and a Firebase project is connected (without it there are no background notifications, and the customer app will not build).
- [ ] `OTP_TEST_NUMBERS` is set: 1-2 test numbers with a fixed code (format `+992900000099:482915`). They are needed to test without SMS and for the Google Play reviewer.
- [ ] Three APKs are built with `eas build -p android --profile staging` (customer, courier, restaurant) and are in a shared folder or chat; `EXPO_PUBLIC_API_URL` points to the same server as the admin site.
- [ ] Google Maps keys are set. Without them the maps in the apps are empty (`backend/docs/feature-status.md`). The live courier map in the admin site works without a key.

### 1.2 Data in the admin site

- [ ] The delivery zone is drawn so that the center of Panjakent is inside it and some place is clearly outside (for scenario 14).
- [ ] 2-3 restaurants: approved and visible, working hours cover the test time, a menu with prices exists, a minimum order is set, and a staff login is created.
- [ ] 2-3 couriers: a user with the role "Курьер" (Courier), a courier record, a zone, "одобрен" (approved), and a phone.
- [ ] "Телефон офиса для оповещений (SMS)" (Office phone for alerts (SMS)) is set. The minutes before the SMS to the restaurant and before the SMS to the office are set short (for example 2 and 3) so that nobody has to wait.
- [ ] One coupon is created (for example 10%) and one dish is marked "закончилось" (sold out).
- [ ] 3-5 customers: real numbers of team members on different operators, plus a test number.

### 1.3 Phones and people

You need at least 6-8 phones. Fill in before the start:

| Who | Role in the test | Model | Android | Operator | App |
|---|---|---|---|---|---|
| | courier 1 | Xiaomi/Redmi | | | Courier |
| | courier 2 | Tecno | | | Courier |
| | courier 3 | Samsung A | | | Courier |
| | restaurant 1 | the cheapest one | | | Store |
| | restaurant 2 | | | | Store |
| | customer 1 | | | Tcell | Customer |
| | customer 2 | | | MegaFon | Customer |
| | customer 3 | | | ZET-Mobile | Customer |
| | customer 4 | | | Babilon | Customer |
| | dispatcher | computer | | | Admin site |

- Required: at least one Xiaomi/Redmi, one Tecno, one Samsung A series, and one phone with 2-3 GB of memory.
- Cover all four operators (Tcell, MegaFon, ZET-Mobile, Babilon) with at least one phone each; SIM cards can be swapped.
- Before the scenario with the screen off, the charge must be at least 50%.
- The dispatcher stays in the admin site, watches "Заказы" (Orders) and "Курьеры на карте" (Couriers on the map), and keeps the shared failure log.

## 2. Scenarios

Order statuses: PENDING (pending), ACCEPTED (accepted by the restaurant), ASSIGNED (courier assigned), PICKED (picked up), DELIVERED (delivered), CANCELLED (cancelled), CANCELLEDBYREST (rejected by the restaurant). Write the order number in "Notes".

### Scenario 1. Full order, happy path

Repeat 5 times: on each courier phone and in different restaurants.

| # | Step | Expected result | Result | Notes |
|---|---|---|---|---|
| 1 | Customer: sign in by number, SMS code, name (for a new user) | Reached the home screen, restaurants are visible | | |
| 2 | Customer: restaurant, dishes, add-ons, cart, address by a pin on the map, cash payment, place the order | The order is created; only cash payment is available; the status is visible | | |
| 3 | Restaurant: new order | A sound plays, the order is in the list; on the cheap phone the sound is audible, including when the app is minimized | | |
| 4 | Restaurant: accept, set the cooking time | The customer sees ACCEPTED without restarting the app | | |
| 5 | Couriers online | All couriers in the zone see the offer | | |
| 6 | Courier 1 takes the order | The offer disappears for the others; the admin site shows ASSIGNED and the courier's name | | |
| 7 | Courier: navigation to the restaurant (Google/Apple Maps opens), "picked up" | PICKED for the customer and in the admin site | | |
| 8 | Customer watches the order map while the courier is on the way | The courier's dot moves | | |
| 9 | Courier: "delivered", takes the cash | DELIVERED; the customer sees the completion and can rate the order | | |
| 10 | Dispatcher: the order in the admin site, the status history, "Наличные у курьеров" (Cash held by couriers) | The courier's cash grew by the order amount | | |
| 11 | Customer-courier chat: one message each way | Messages arrive immediately | | |

Write the time from placing the order to "accepted" and to "taken by a courier" in the notes.

### Scenario 2. The restaurant rejects an order

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The customer places an order, the restaurant taps "reject" (with a reason, if there is a field) | CANCELLEDBYREST; the customer sees "Заказ отклонён" (Order rejected) with the reason (in the app and by push) | | |
| Couriers | They do not get the offer | | |
| Dispatcher: the order in the admin site | The status is rejected, and the order does not hang in "Требует внимания" (Needs attention) | | |

### Scenario 3. The customer cancels an order

| Step | Expected result | Result | Notes |
|---|---|---|---|
| A. The customer cancels before the restaurant accepts (PENDING) | CANCELLED; the order disappears at the restaurant or is marked cancelled, and the sound stops | | |
| B. The customer tries to cancel after the restaurant accepted | The cancellation fails, with a message: the restaurant has already accepted, contact support | | |
| C. The dispatcher cancels such an order in the admin site (action "Отменить выбранные заказы" (Cancel selected orders)) | The customer sees the cancellation right away; the assigned courier sees that the order is gone | | |

### Scenario 4. The restaurant does not react

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The customer places an order, the restaurant taps nothing (app closed or sound off) | After the time set in the settings, an SMS reminder arrives on the restaurant's phone | | |
| Record the minute the order was placed and the minute the SMS arrived | The difference is close to the configured time | | |
| Admin site | The order is visible in the "Требует внимания" block; the dispatcher can call the restaurant | | |
| The restaurant accepts after the SMS | The order goes on as usual | | |

### Scenario 5. No free courier

| Step | Expected result | Result | Notes |
|---|---|---|---|
| All couriers turn their shift off; the customer places an order, the restaurant accepts | The order is in ACCEPTED without a courier | | |
| Wait the set time | An SMS to the "office phone for alerts" | | |
| Dispatcher: the filter "Ждёт курьера" (Waiting for a courier), the column "Ожидание" (Waiting) | The order is in the list, the minutes grow | | |
| Dispatcher: open the order, choose a courier, "Сохранить" (Save) | The courier gets the order in the app (check this also when their shift is off), status ASSIGNED | | |
| Variant: a courier turns the shift on after the SMS and takes the order themselves | The order is taken as usual | | |

### Scenario 6. Courier with the screen off for 20+ minutes (the main risk)

Check on **every** courier phone model: first without battery settings, then with them (section 4).

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The courier turns the shift on and takes an order; the location permission "Always" is granted | The notification shade has a permanent tracking notification (currently the text is from Enatega: "Enatega delivery tracking"; replace it with Dastras) | | |
| The courier locks the screen, puts the phone in a pocket, and walks or rides around the city for 20-30 minutes | | | |
| Dispatcher: "Курьеры на карте", look every 5 minutes | The dot moves; it is not gray (gray = no signal for 10+ minutes). Record the minute the dot froze | | |
| Customer: the order map | The courier is visible and moving | | |
| The courier turns the screen on | The app did not restart, the order is in place, and "picked up" and "delivered" can be tapped | | |
| Repeat: the phone lies still for 20 minutes, then the courier walks | The dot does not disappear, and after movement it updates again | | |

The app sends the position about every 10 seconds or every 25 m and drops points with an error larger than 50 m: indoors, points may not arrive, and this is not necessarily a failure.

### Scenario 7. Weak network and lost internet

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The courier turns on airplane mode for 2 minutes during an order, then turns it off | The app does not crash; within 1-2 minutes the order and position update again, and the status is not lost | | |
| The courier taps "picked up" or "delivered" without a connection | A clear error, or the action goes through when the network returns; it must not be lost silently | | |
| Restaurant: internet off for 3-5 minutes, and the customer places an order during this time | When the network is back, the order appears (without restarting), and a sound plays | | |
| Restaurant: no network for 10+ minutes, then it returns | The order and the sound are there; record whether the app must be reopened | | |
| Customer: weak network (2G/EDGE, outskirts, basement) | The catalog and checkout do not hang forever, errors are shown; tapping again does not create a double order | | |
| Switching from Wi-Fi to mobile data on the move | The apps do not ask to sign in again | | |

### Scenario 8. Restarting apps and phones

| Step | Expected result | Result | Notes |
|---|---|---|---|
| A courier with an active order swipes the app away from recents | Record whether the position keeps going; when the app is opened, the order is in place | | |
| A courier with an active order reboots the phone | The sign-in is kept or sign-in again is quick; the order is in place; record whether the shift must be turned on again | | |
| The restaurant reboots the phone and opens the app | The sign-in is kept (the token lives 30 days); the order list is current; the new-order sound works | | |
| A customer swipes the app away during an order and opens it 5 minutes later | The status is current, with no new sign-in | | |
| The phone ran out of charge and is turned on again | Same as above | | |

### Scenario 9. SMS sign-in on each operator

At least 3 attempts per operator, at different times of day. Use a stopwatch from "Отправить код" (Send code) to the SMS arriving.

| Operator | Number (last 4 digits) | Attempt 1, sec | Attempt 2, sec | Attempt 3, sec | SMS sender | Result |
|---|---|---|---|---|---|---|
| Tcell | | | | | | |
| MegaFon | | | | | | |
| ZET-Mobile | | | | | | |
| Babilon | | | | | | |

Also check: a wrong code (a clear error); requesting the code again (the new one works); too many attempts (a block with a clear message); the test number from `OTP_TEST_NUMBERS` signs in with the fixed code. If the SMS did not arrive: record the operator and the time, and check the send log on the server.

### Scenario 10. Push notifications in the background

For each phone model: the app minimized, closed by swiping, and the screen off for 10 minutes. In the cells write how many seconds it took to arrive, or "no".

| App | Event | Expected result | Minimized | Closed | Screen off 10 min |
|---|---|---|---|---|---|
| Store | new order | A notification with sound; tapping it opens the order | | | |
| Courier | new order in the zone | A notification; tapping it opens the offer | | | |
| Courier | order assigned by the dispatcher | A notification | | | |
| Customer | accepted / picked up / delivered / rejected | A notification for the status change | | | |
| Customer | courier's chat message | A notification | | | |

Also check Do Not Disturb mode and muted sound.

### Scenario 11. Tajik language in all three apps

The Tajik text was machine-written, and a native speaker is needed (`docs/plan.md`, item 10). One person goes through all screens.

| App | What to go through | Result | Bad phrases (screen, how it is written, how it should be) |
|---|---|---|---|
| Customer | sign-in, home, restaurant menu, cart, checkout, order statuses, rating, support, settings, errors (closed, minimum order, out of zone) | | |
| Courier | sign-in, offer, statuses, earnings, cash, payout, chat | | |
| Store | sign-in, new order, accept/reject, history, menu, hours, staff, payouts | | |
| SMS and push | the text of the SMS to the restaurant and the office, the text of notifications | | |
| Admin site | switching to Tajik | | |

In the customer app some screens are not translated and are shown in Russian (`apps/README.md`): record such places with the note "no translation". Also check: Russian is the default, the language switch works, long phrases are not cut off on buttons, and the letters ҷ, ӣ, қ, ҳ, ӯ, ғ display correctly.

### Scenario 12. Coupon

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The customer enters a valid coupon in the cart | The discount is applied and the total is recalculated; the same in the order in the admin site | | |
| An invalid or expired coupon | A clear message; the order is not created with a wrong discount | | |
| An order with a coupon is delivered | The courier's cash equals what the customer paid; the money report adds up | | |

### Scenario 13. Refund after delivery

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The customer writes to support about a delivered order | The request is visible in "Поддержка → Обращения" (Support → Requests) | | |
| The office replies on the request page | The customer sees the reply | | |
| Office: Заказы → Возвраты → "Добавить" (Orders → Refunds → Add) (order, amount, reason, who pays) | The record is saved; in the money report "к выплате заведению" (payable to the store) goes down if the store pays | | |
| A refund larger than the order amount or for an undelivered order | The admin site does not allow it | | |

### Scenario 14. Order outside the zone and other checkout refusals

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The customer puts the pin outside the zone and places the order | The order is not created; the message "пока не доставляем по этому адресу" (we do not deliver to this address yet) (in Russian and in Tajik) | | |
| No address chosen on the map | A message to choose an address on the map | | |
| The amount is below the restaurant's minimum | A minimum order message | | |
| The restaurant is closed by hours or paused | A "closed" message, the order is not created | | |
| A dish is sold out (marked in the admin site or in the restaurant app) | It cannot be added or ordered, with a clear message | | |
| A pin on the zone border | Record where the border works badly | | |

### Scenario 15. Several orders at once

Three customers place orders within 1-2 minutes: two to one restaurant, one to another. 2-3 couriers online.

| Step | Expected result | Result | Notes |
|---|---|---|---|
| The restaurant gets two orders in a row | Both are visible, a sound for each, the second one is not lost | | |
| Two couriers tap "take" on the same order at the same time | One takes it, the other gets a clear message; there are never two couriers on one order | | |
| One courier takes two orders | They see both, the statuses do not get mixed up | | |
| Dispatcher: the map and the list | Orders and couriers are shown correctly | | |
| All are delivered | The couriers' cash equals the sum of the delivered orders | | |

### Scenario 16. Cash reconciliation at the end of the day

Do it after a day with 5+ deliveries and on the last day of the week.

| Step | Expected result | Result | Notes |
|---|---|---|---|
| Courier: "cash in hand" in the app | The sum delivered for the day minus what was already handed in | | |
| Dispatcher: home → "Наличные у курьеров" and the money report for today | The same amounts as the courier has | | |
| The courier hands over the money; office: Сдача наличных → "Добавить" (Cash handover → Add) | The courier's balance went down by the handed-in amount | | |
| A payout request from a courier and from a restaurant; the office marks "выплачено" (paid) | The status updates in the apps | | |
| Download the CSV from the money report | It opens in Excel, and the amounts match a manual count from the receipts | | |

Record any mismatch, even by 1 somoni, as a failure.

## 3. What to record for a failure

One failure is one row in the shared table (Google Sheets) or one message in the shared chat using the template. Record it right away, not in the evening.

| Field | Example |
|---|---|
| Scenario and step | 6, step 3 |
| Date and time (with minutes) | 09.12, 14:32 |
| Recorded by | Farhod |
| App and version | Courier 1.0.0 |
| Phone model | Redmi 10C |
| Android version | 12 (Settings, "About phone") |
| Operator and network type | Tcell, 3G |
| Order number | No. 123 |
| What was done and what happened | Turned the screen off, after 12 minutes the dot stopped |
| What was expected | The dot moves |
| Screenshot or video | yes / no |
| Severity | Blocker (cannot work) / Disruptive / Minor |

Rules:
- A screenshot is required for any error on the screen; for "did not arrive," photograph the screen with the clock.
- If possible, record a screen video (the phone's built-in recording).
- In the evening the dispatcher looks at the list of the day's orders and the log in the admin site (Audit log) and adds to the records.
- One person at the end of the day merges the table into a list of fixes; blockers are reported to the developer immediately.
- Do not reinstall the app or clear its data until the failure is recorded.

## 4. Courier phone: protection from battery saving

Without these settings Android often puts the app to sleep when the screen is off, and the courier's dot freezes. Menu items depend on the system version and skin, **the names below are approximate**: look for similar ones or use the search in Settings. Each courier does this before a shift; in scenario 6 the result is compared before and after.

For all phones:
1. Location for Courier: "Разрешить всегда" (Allow all the time) (not "only while using") and precise location.
2. Notifications are allowed (otherwise there is no permanent tracking notification).
3. Do not close the app by swiping it from recents.
4. Do not turn on battery saver during a shift; charge at least 30%.

**Xiaomi / Redmi / POCO (MIUI, HyperOS):**
1. Settings, Apps, Manage apps, Courier, "Автозапуск" (Autostart): turn on.
2. In the same place "Экономия заряда" (Battery saver) (in older versions "Контроль активности" (Activity control)): "Нет ограничений" (No restrictions).
3. In "Недавних" (Recents), hold the app card and pin it with the lock icon.
4. Settings, Battery: turn off battery saver for Courier.
I am not sure about the exact names: they differ in MIUI 12-14 and HyperOS.

**Tecno / Infinix / itel (HiOS, XOS):**
1. Settings, Apps, Courier, Battery: "Без ограничений" (No restrictions) (or "Не оптимизировать" (Do not optimize)).
2. The app "Диспетчер телефона" (Phone Master), "Автозапуск": turn on for Courier.
3. In "Недавних", pin the app if there is such a function.
4. Turn off "Умное энергосбережение" (Smart power saving) if it exists.
I am not sure about the exact paths: in HiOS they change from version to version, and they can be confirmed only on the phone itself.

**Samsung (One UI, A series):**
1. Settings, Apps, Courier, Battery: "Без ограничений".
2. Settings, Battery (Device care), Background usage limits: remove Courier from "Спящих" (Sleeping apps) and "Глубоко спящих приложений" (Deep sleeping apps), and turn off "Переводить неиспользуемые приложения в спящий режим" (Put unused apps to sleep).
3. Turn off "Адаптивную батарею" (Adaptive battery) for the time of the test.

**Others (Realme/OPPO, Honor, Vivo, stock Android):** look for "Оптимизация батареи" (Battery optimization) → Courier → "Не оптимизировать", and also "Автозапуск" and "Фоновая активность" (Background activity). A reference by model: dontkillmyapp.com (an external site, not checked by us).

During the test, record whether the setting helped (scenario 6 before and after) and how many minutes the app worked without it. If the failure remains on some model even with the settings, that is the reason for the fallback plan with a paid background-location plugin (`docs/plan.md`, section 8).

## 5. "Ready for the pilot" criteria

The pilot can start if **all** of the following are met at the end of the week:

| # | Criterion | Met? |
|---|---|---|
| 1 | At least 20 full orders (scenario 1) to DELIVERED, of which 10 without team intervention (no calls and no manual edits in the admin site) | |
| 2 | Every courier phone model (Xiaomi, Tecno, Samsung A) passed scenario 6: the position updates with the screen off for all 20 minutes (after the section 4 settings, if needed) | |
| 3 | The SMS code arrives on all four operators within 60 seconds or faster, in at least 9 attempts out of 10 on each | |
| 4 | The restaurant hears the new-order sound with the app minimized and the screen off; a missed order is reminded by SMS | |
| 5 | Push notifications for a status change, for a new order to the restaurant, and to the courier arrive in the background within 30 seconds | |
| 6 | Scenarios 2, 3, 4, 5, 14 work as described; no order hung without a visible reason | |
| 7 | After a network loss and a phone restart (scenarios 7, 8), neither an order nor an amount is lost | |
| 8 | The cash reconciliation (scenario 16) matched to the somoni; the money report matches the manual count | |
| 9 | There are no open blockers; "Disruptive" items are no more than the agreed list with a fix date | |
| 10 | The Tajik text was read by a native speaker; critical errors (checkout buttons, statuses, SMS) are fixed | |
| 11 | Without a developer, the dispatcher assigns a courier, cancels an order, records a cash handover and a refund following `backend/docs/office-guide.md` | |

If item 2 or 3 is not met, the pilot is postponed: these are the main risks of the plan.

The result of the week on one page: what works, what does not, a list of fixes by severity, the decision "pilot: yes / no / after fixes," and the date of the re-check.
