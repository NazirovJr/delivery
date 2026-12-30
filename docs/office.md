# Office: dispatch, office-run merchants, office ↔ courier chat, admin app

The office (operators, dispatchers) works in two places: the web admin
(Django, `backend/apps/*/admin.py`) and the new mobile app `apps/admin`
(«Dastras Офис»). Both use the same backend rules below. This file is the
contract between the backend and the apps: names here are final.

## 1. Who gets an order: dispatch mode

`Configuration.dispatch_mode` (platform-wide, edited in the web admin and in the
admin app), default `SELF`:

| Value | Name in the UI (ru) | When an order is ACCEPTED (delivery, no courier yet) |
|---|---|---|
| `SELF` | Курьеры берут сами | Today's behaviour: offered to every online courier of the zone, first to accept wins. |
| `RECOMMEND` | Система рекомендует, назначает офис | Not offered to couriers. Office staff get a push; the admin app and the web admin show suggested couriers; a person assigns. |
| `AUTO` | Система назначает сама | The backend assigns the best courier at once (`assign`, note "auto"). If nobody fits, falls back to `SELF` for this order and the office is alerted. |

Suggested couriers (`rider_suggestions(order)`, used by `RECOMMEND`, `AUTO`,
the admin app and the web admin order page):

- candidates: `Rider` in the order's zone, `is_active`, `available` (online);
- distance: from the courier's last location to the merchant, km (haversine);
  a location older than 10 minutes or missing counts as unknown;
  the picker says why: "no location" when the courier never reported one, "location is stale" when the last fix is older;
- load: the courier's orders in ASSIGNED or PICKED;
- ordering: load ascending, then known distance ascending, unknown distance last;
  ties by the courier who has waited longest since their last assignment;
- `AUTO` picks the first. Couriers with load ≥ `Configuration.max_rider_load`
  (default 2) are skipped by `AUTO` but still listed for people.

In every mode the office can still (re)assign by hand. The existing
"no courier after N minutes" alert stays; in `AUTO` it first retries
auto-assignment, then alerts.

## 2. Merchants run by the office

A merchant with **no staff account** (`Restaurant.staff` empty) is *office-run*:
nobody can accept its orders in the store app, so its new orders go to the office
queue. When a staff account is added later, orders go to the store app as usual.

- `Restaurant.created_by` (FK user, null): who created it, set by the web admin
  and the admin app. The UI shows «Создан офисом: <name> · нет аккаунта».
- On a new order of an office-run merchant: no merchant SMS fallback; push to
  office staff «Новый заказ без аккаунта магазина»; the order shows in the office
  queue with the merchant's phone (call button).
- While such an order (and any errand, "buy and bring" or parcel) stays `PENDING`, the office is rung again every
  `Configuration.unaccepted_alert_minutes` (default 5, 0 turns it off), at most `OFFICE_REMINDER_MAX` times
  (default 6): a push to office staff and an SMS to `dispatcher_phone`, or `office_phone` if it is empty. A scheduled
  order rings only after the "not accepted" warning (30 minutes before it must go to couriers).
- The office acts for the merchant: accept with preparation minutes, reject with a
  reason, mark handed over (pickup orders) — same rules as the store app
  (`services.merchant_*`), actor = the staff user. Staff may do this for any merchant,
  the queue only *lists* office-run ones.
- Merchant type is `Restaurant.shop_type` (`core.ShopType`: Рестораны, Продукты,
  Аптеки, …).

### Changes the customer confirms

A missing item or a dearer purchase can be put to the customer instead of only a phone call. On the order page of
the admin site add a row under «changes to confirm» (kind, item, what is offered, price of the replacement or the
extra sum); couriers do the same in their app. The customer gets a push and answers on the order screen; whoever
asked is told. One offer at a time; the list action «Withdraw the offer waiting for the customer» takes it back.
Nothing is decided by a timer: **no answer means call the customer, as before**. The rules, and when an offer is
refused, are in [backend.md](architecture/backend.md), "Changes the customer confirms". The store app has no
button yet (the API already accepts the merchant).

## 3. Office ↔ courier chat

One permanent thread per courier, not per order.

```python
class OfficeMessage(models.Model):          # apps.delivery
    rider = FK(Rider, related_name="office_messages")
    sender = FK(User)                        # the courier's user or a staff user
    from_office = BooleanField()
    message = TextField()
    read_at = DateTimeField(null=True)       # read by the other side
    created_at = auto_now_add
```

- The courier sees it as «Офис» (Help screen: «Написать в офис», «Позвонить в
  офис»). Office phone: `Configuration.office_phone` (shown to couriers; empty →
  `dispatcher_phone`). The customer app shows the same number as «Позвонить нам» with `Configuration.office_hours`.
- Staff see a thread per courier, newest first, unread counts.
- Push: courier → all office staff with a token; office → the courier.
- Web admin: «Чаты с курьерами» page (list + thread + reply form, refresh every 10 s)
  and a «Позвонить» `tel:` link next to every courier phone.

## 4. Office staff in the admin app

Sign-in: Django users with `is_staff` (username + password), throttled like the
other logins. Token claim `office: true`. What a person can do comes from Django
permissions (roles in `apps/core/roles.py`; superusers can do everything):

| capability | permission |
|---|---|
| `dispatch` (orders, assign, accept/reject for merchant, cancel) | `orders.change_order` |
| `couriers` (list, chat, call) | `delivery.view_rider` |
| `merchants` (create/edit merchants and menus) | `catalog.change_restaurant` |
| `settings` (dispatch mode, office phone) | `core.change_configuration` |

The Диспетчер role gets `delivery.view_rider`, `delivery.add_officemessage`,
`delivery.view_officemessage`; Контент-менеджер already has the catalog permissions.

Beyond the screens: seeing an order live needs `orders.view_order`, the customer-courier chat of an order
`orders.view_chatmessage` (Диспетчер, Поддержка), a courier's position `delivery.view_rider`. These rights work only
in an office session: the same staff account signed in through a store or courier app gets none of them.

## 5. GraphQL contract

Added to `backend/apps/api/schema.graphql`. Errors use the existing
`BAD_USER_INPUT` / `FORBIDDEN` codes. Dates are ISO strings.

```graphql
type OfficeMe {
  _id: ID!
  username: String!
  name: String
  "dispatch | couriers | merchants | settings"
  capabilities: [String!]!
}

type OfficeLogin {
  token: String!
  tokenExpiry: String!
  me: OfficeMe!
}

type DispatchSettings {
  "SELF | RECOMMEND | AUTO"
  mode: String!
  officePhone: String
  maxRiderLoad: Int!
  unassignedAlertMinutes: Int!
}

type OfficeMessage {
  _id: ID!
  riderId: ID!
  message: String!
  fromOffice: Boolean!
  senderName: String
  isRead: Boolean!
  createdAt: String!
}

type OfficeRider {
  _id: ID!
  name: String
  phone: String
  vehicleType: String
  zone: Zone
  available: Boolean!
  isActive: Boolean!
  location: LatLng
  locationUpdatedAt: String
  "orders in ASSIGNED or PICKED"
  activeOrders: Int!
  unread: Int!
  lastMessage: OfficeMessage
}

type RiderSuggestion {
  rider: OfficeRider!
  "null when the courier's location is unknown or older than 10 minutes"
  distanceKm: Float
  activeOrders: Int!
}

type OfficeOrderEvent {
  order: Order!
  "new | update | remove"
  origin: String!
}

type OfficeMerchant {
  _id: ID!
  name: String!
  shopType: ShopType
  address: String!
  location: LatLng!
  phone: String
  zone: Zone
  image: String
  logo: String
  deliveryTime: Int!
  minimumOrder: Float!
  isActive: Boolean!
  isAvailable: Boolean!
  openingTimes: [OpeningTimes]
  "true when the merchant has no staff account"
  officeRun: Boolean!
  createdByName: String
  staffCount: Int!
  createdAt: String!
}

input OfficeMerchantInput {
  "omit to create"
  id: ID
  name: String!
  shopTypeId: ID
  address: String!
  latitude: Float!
  longitude: Float!
  phone: String
  "omit: the zone that contains the point"
  zoneId: ID
  image: String
  logo: String
  deliveryTime: Int
  minimumOrder: Float
  isActive: Boolean
  isAvailable: Boolean
  openingTimes: [OfficeOpeningTimesInput!]
}

input OfficeOpeningTimesInput {
  "MON..SUN"
  day: String!
  "each [\"HH\", \"MM\"]"
  times: [OfficeTimingInput!]!
}

input OfficeTimingInput {
  startTime: [String!]!
  endTime: [String!]!
}

input OfficeFoodInput {
  id: ID
  restaurantId: ID!
  categoryId: ID!
  title: String!
  description: String
  image: String
  isActive: Boolean
  isOutOfStock: Boolean
  "at least one; omitted ids are created, missing existing ones are deleted"
  variations: [OfficeVariationInput!]!
}

input OfficeVariationInput {
  id: ID
  title: String!
  price: Float!
  discounted: Float
  isOutOfStock: Boolean
  addonIds: [ID!]
}

input OfficeAddonInput {
  id: ID
  restaurantId: ID!
  title: String!
  description: String
  quantityMinimum: Int!
  quantityMaximum: Int!
  "omitted ids are created, missing existing ones are deleted"
  options: [OfficeOptionInput!]!
}

input OfficeOptionInput {
  id: ID
  title: String!
  description: String
  price: Float!
}

extend type Query {
  officeMe: OfficeMe
  "queue: officeQueue (PENDING of office-run merchants) | pending (all PENDING) | unassigned (ACCEPTED, delivery, no courier) | active | done (closed in the last 24 h)"
  officeOrders(queue: String!): [Order!]!
  officeOrder(id: ID!): Order
  riderSuggestions(orderId: ID!): [RiderSuggestion!]!
  officeRiders(search: String, onlineOnly: Boolean): [OfficeRider!]!
  officeRider(id: ID!): OfficeRider
  officeChat(riderId: ID!): [OfficeMessage!]!
  dispatchSettings: DispatchSettings!
  officeMerchants(search: String): [OfficeMerchant!]!
  officeMerchant(id: ID!): OfficeMerchant
  officeZones: [Zone!]!
  officeShopTypes: [ShopType!]!
  "categories with foods (hidden ones too), as storeMenu"
  officeMenu(restaurantId: ID!): [Category!]!
  officeAddons(restaurantId: ID!): [Addon!]!
  officeOptions(restaurantId: ID!): [Option!]!

  "courier app"
  riderOfficeChat: [OfficeMessage!]!
}

extend type Mutation {
  officeLogin(username: String!, password: String!, notificationToken: String): OfficeLogin!
  officeSaveToken(token: String): Boolean!
  setDispatchSettings(mode: String, officePhone: String, maxRiderLoad: Int): DispatchSettings!
  officeAssignRider(orderId: ID!, riderId: ID!): Order!
  officeAcceptOrder(orderId: ID!, minutes: Int): Order!
  officeRejectOrder(orderId: ID!, reason: String!): Order!
  officeHandedOver(orderId: ID!): Order!
  officeCancelOrder(orderId: ID!, reason: String!): Order!
  officeSendMessage(riderId: ID!, message: String!): OfficeMessage!
  officeMarkChatRead(riderId: ID!): Boolean!
  officeSaveMerchant(input: OfficeMerchantInput!): OfficeMerchant!
  officeSaveCategory(restaurantId: ID!, id: ID, title: String!): Category!
  officeDeleteCategory(id: ID!): Boolean!
  officeSaveFood(input: OfficeFoodInput!): Food!
  officeDeleteFood(id: ID!): Boolean!
  officeSaveAddon(input: OfficeAddonInput!): Addon!
  officeDeleteAddon(id: ID!): Boolean!

  "courier app"
  riderSendOfficeMessage(message: String!): OfficeMessage!
  riderMarkOfficeChatRead: Boolean!
}

extend type Subscription {
  "staff: every order change; for the admin app's lists"
  subscriptionOfficeOrders: OfficeOrderEvent
  "staff: any riderId; a courier: only their own"
  subscriptionOfficeChat(riderId: ID!): OfficeMessage
  "staff: every new courier message, for unread badges"
  subscriptionOfficeInbox: OfficeMessage
}
```

`Configuration` (public type) gains `officePhone: String` for the courier and customer apps and `officeHours: String`.
`Restaurant` (the type of `Order.restaurant`) gains `officeRun: Boolean` (no staff account)
and `createdByName: String`, so the admin app can badge an order without extra queries.

Deleting a category/food/addon that past orders reference is fine: order items keep
snapshots. A category with foods cannot be deleted (error «Сначала удалите товары»).

### Images

`POST /office/upload` (multipart field `file`, `Authorization: Bearer <office token>`),
jpeg/png/webp up to 5 MB, returns `{"url": "<absolute media url>"}`. The url goes into
`image`/`logo` of the inputs above.

## 6. The admin app (`apps/admin`)

Expo SDK 54 + expo-router + Apollo, same stack and kit as `apps/store`
(the kit comes from the local `@dastras/kit` package, CI builds it).
Android package `tj.dastras.office`, name «Dastras Офис». Russian by default, ru/tg/en.

Tabs (shown by capability):

1. **Заказы** — segments: «Без магазина» (officeQueue), «Ждут курьера» (unassigned),
   «Все активные». Live via `subscriptionOfficeOrders`. Order screen: items, customer
   (call), merchant (call; «Создан офисом · нет аккаунта» badge), courier (chat, call),
   actions by state: accept with minutes / reject (office-run or any PENDING),
   assign courier (suggestions list with distance and load, recommended first),
   cancel.
2. **Курьеры** — online first, load, last seen; row → chat; call button dials
   the courier's phone (`tel:` via `Linking.openURL`, no `canOpenURL`).
3. **Чаты** — threads with unread badges (`subscriptionOfficeInbox`).
4. **Заведения** — list with type and «нет аккаунта» badge; create/edit merchant
   (type, name, phone, address + map pin, zone, hours, delivery time, minimum order,
   photo, logo, visible/taking orders); menu: categories, foods with variations,
   add-on groups with options, stock and visibility, photos.
5. **Настройки** — dispatch mode (3 options with explanations), office phone,
   max load; language; sign out.
