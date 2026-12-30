# Security: sign-in, roles, private fields, limits, personal data

Read this when you touch sign-in, tokens, roles and permissions, serializers, subscriptions, file upload, limits,
settings or user data. The general principles (P7, P10, P11) are in [`principles.md`](principles.md).
Tokens and sessions are described in [`backend/docs/auth.md`](../../backend/docs/auth.md) and are not repeated here.
Deploy, proxy and data storage are in [`backend/docs/deploy.md`](../../backend/docs/deploy.md).
Payment in the project is cash only: the system stores no payment data. Run `pytest` commands from `backend/`.

## 1. Sign-in

| Role | Method | Mutation | Where |
|---|---|---|---|
| Customer | SMS code to the phone. A customer has no password | `sendOtpToPhoneNumber`, `verifyOtp` | `api/resolvers/customer.py`, `accounts/otp.py` |
| Courier | login and password; the user must have a `Rider` record and `is_active` | `riderLogin` | `api/resolvers/rider.py` |
| Store | login and password; the user has a store | `restaurantLogin` | `api/resolvers/store.py` |
| Office | login and password; `is_staff` is required | `officeLogin` | `api/resolvers/office.py` |

A courier, merchant or staff login must not look like a phone number (an optional `+`, digits, spaces, dashes,
brackets, 9 digits or more): a customer's login is their number. `accounts/validators.py: validate_staff_login` checks it in
`storeAddStaff` and in the admin user form when the login is new or changed; accounts made earlier keep working and are listed
by `manage.py list_phone_logins`. A new place that creates a login from input calls the same validator.

Paths below are relative to `backend/apps/`. Every sign-in returns a token pair (`auth.py: issue_session`).

**Customer.** `verifyOtp` creates an account or signs in to an existing one (`User.objects.create_customer`).
The mutations `login`, `createUser`, `sendOtpToEmail`, `forgotPassword`, `resetPassword` answer with a refusal.
A number nobody has confirmed raises `token_version` on the first SMS sign-in: the old tokens
of whoever registered it stop working. Changing the number in `updateUser` requires a fresh
confirmation by code (`recently_verified`).

**Code.** Stored as an HMAC-SHA256 of `phone:code` with `SECRET_KEY`, compared with `hmac.compare_digest`
(`accounts/otp.py: _hash`, `verify_code`). The length, lifetime and number of attempts are the `OTP_*` settings in `config/settings.py`.
Numbers from `OTP_TEST_NUMBERS` (a fixed code) are accepted only with `DEBUG` or `DASTRAS_DEMO`, otherwise startup fails.

**Limits.** All counters live in the cache (Redis) and count by `ctx.ip`, that is by `REMOTE_ADDR` (see section 5).

| What | Limit | Where |
|---|---|---|
| Sending a code | `OTP_MAX_SENDS_PER_WINDOW` per number and 5 times more per address within `OTP_SEND_WINDOW` (by `OtpCode` rows) | `accounts/otp.py: send_code` |
| Countries that get SMS | `SMS_ALLOWED_PREFIXES`: a code request for another number is refused, an order SMS to it is skipped with a warning; test numbers are exempt | `accounts/otp.py: send_code`, `accounts/sms.py: get_sender` |
| Code SMS in total | `SMS_MAX_PER_HOUR` and `SMS_MAX_PER_DAY` over all numbers and addresses, by clock hour and calendar day; 0 = no cap; one warning per period. Order SMS are not counted | `accounts/otp.py: send_code` |
| Chat messages | 20 per minute per user, order chats and the courier's office chat together; office answers in the office chat are not counted | `resolvers/common.py: limit_chat` |
| Wrong attempts at one code | `OTP_MAX_ATTEMPTS`, a counter in the code row | `accounts/otp.py: verify_code` |
| `verifyOtp` | `OTP_VERIFY_LIMITS`: per number and per address within 15 minutes | `resolvers/common.py: rate_limit` |
| `phoneExist`, `emailExist` | `EXIST_LIMIT_PER_IP` per address | `resolvers/common.py` |
| Courier, store, office password | `LOGIN_FAIL_LIMITS`: per (login, address) pair and per address within 15 minutes; a successful sign-in resets the pair counter | `resolvers/common.py: authenticate_throttled` |
| `refreshToken`, `revokeRefreshToken` | `THROTTLE_REFRESH_PER_15MIN` per address | `resolvers/customer.py` |
| `POST /graphql` | `THROTTLE_GRAPHQL_PER_MINUTE` per address, response 429 | `api/middleware.py: ThrottleMiddleware` |
| `POST /admin/login/` | `THROTTLE_ADMIN_LOGIN_PER_5MIN` per address | `api/middleware.py` |
| Office file upload | 30 per 10 minutes per user | `api/upload.py: RATE_LIMIT` |
| `POST /voice/upload` | 20 per 10 minutes per user | `api/voice.py: RATE_LIMIT` |
| `/maps/*` | `RATE_LIMIT` per minute per address | `core/maps.py: _rate_limited` |

A counter with no shared storage counts per process: without `REDIS_URL` the cache is local (`config/settings.py: CACHES`).
The response to a wrong password does not say whether the login or the password is wrong.

**Changing a password** while signed in (`changePassword`, `editRider` with `password`) needs the current one
(`oldPassword`), limits wrong guesses per address and per account (`resolvers/common.py: check_current_password`)
and runs the new one through `validate_password` (`set_new_password`). In `editRider` `oldPassword` is optional in
the input type but demanded whenever `password` is sent; the courier app does not send `password` there.

## 2. Tokens

Lifetime, rotation, revocation, the `office` claim and the websocket check are in [`backend/docs/auth.md`](../../backend/docs/auth.md).
From the code, what to know when you edit: the token is signed with `JWT_SECRET` using HS256 (`api/auth.py: issue_token`);
`user_from_authorization` looks the user up by the token, and it also compares `tv` with `User.token_version`.
Everything that must close other people's sessions raises `token_version`: a password change and a block are raised by the signal
`accounts/signals.py: revoke_tokens_on_credential_change`, blocking a courier (`Rider.is_active` off) by
`revoke_tokens_on_courier_block` in the same file (`QuerySet.update()` skips it), number confirmation and account deletion
by resolver and service code. A public token (`typ: public`) does not identify a user.
A blocked courier is also refused by `Ctx.require_rider` and the refresh exchange, whatever token is presented.

**Push token.** A user has one `notification_token` for all devices. Save it only through `User.set_push_token`,
which takes the same token away from any other account. `revokeRefreshToken` clears it when it ends a live session,
so the user's other devices get no pushes until they register again; a stale, revoked or expired refresh token
does not clear it. A password change and a block clear it too (`accounts/signals.py: _end_sessions`).

## 3. Roles and permissions

A user's role is `User.role`, office permissions are Django groups. The ready-made groups are set in `core/roles.py: ROLES`
(the group names in code are the Russian strings `Диспетчер` (Dispatcher), `Бухгалтер` (Accountant), `Поддержка` (Support), `Контент-менеджер` (Content manager)) and are created after every migration (`ensure_roles`,
connected in `core/apps.py: CoreConfig.ready`). The function only adds permissions: what the office granted by hand stays.
A superuser has all permissions. Money permissions: `REPORT_PERMISSION` opens the report, staff need `MONEY_PERMS` (`api/auth.py`)
for store payouts.

Access checks in GraphQL are the `Ctx` methods (`api/auth.py`):

| Method | What it requires |
|---|---|
| `office_may(perm=None)` | the yes/no form of `require_office`, for serializers and subscriptions |
| `require_user` | a user token, otherwise `UNAUTHENTICATED` |
| `require_rider` | the user has a `Rider`, otherwise `FORBIDDEN` |
| `require_office(perm=None)` | `is_staff` and the `office` claim in the token (only `officeLogin` issues it), plus the `perm` permission if one is named |
| `require_restaurant(id, perms)` | owner: their own stores (`user.restaurants`, `rid` from the token). Office: must name the store and have all `perms` |

In office resolvers, permissions come from `resolvers/office.py: PERM` (`dispatch`, `couriers`, `merchants`, `settings`) through `_need`.
What is open to whom in the office app is in [`docs/office.md`](../office.md).

The Django admin (`/admin/`) works on the same groups. Edits of money models and users go through the
`has_*_permission` methods and `admin.action(permissions=[...])` (`accounts/admin.py`, `orders/admin.py`, `delivery/admin.py`).
Custom admin pages check the permission themselves: `core/reports.py: money_report`, `core/courier_map.py`, `delivery/office_chat_admin.py: _check`.
Support cannot grant itself access or edit staff accounts: `accounts/admin.py` (`superuser_only_fields`, `_guarded`).

## 4. Public and private fields

A serializer returns a private field as a lazy function that is computed only for an allowed viewer
(`api/serializers.py: _gated`); for everyone else it is `null`, and the value is not even computed. The viewer comes from `info.context.user`.

In this table "office" means a token with the `office` claim (`serializers.py: _office`); `is_staff` alone gives nothing.

| Data | Who sees it | Check |
|---|---|---|
| Notification token | store staff; office with `catalog.change_restaurant` | `_sees_restaurant` |
| Bank details, store wallet, commission rate | store owners; office with `catalog.change_restaurant` | `_owns_restaurant` |
| Who created the merchant (`createdByName`) | office | `restaurant()`; `officeMerchants` needs `catalog.change_restaurant` |
| Login, email, details, license, vehicle, schedule, courier wallet | the courier themselves; office with `delivery.view_rider` | `_sees_rider` |
| The courier's position (`Rider.location`, `riderLocation`, `OfficeRider.location`) | the courier themselves; office with `delivery.view_rider`; the customer while that order is `ASSIGNED` or `PICKED`. Not store staff | `may_track_rider`, also behind `subscriptionRiderLocation` |
| The customer in someone else's order: `_id` and name | everyone who sees the order | `_order_customer` |
| The customer's phone in an order | the customer, office, the courier of this order, store staff | `_order_callers` |
| The rest of the customer profile (email, addresses, favorites, notification token) | the customer only | `_USER_PRIVATE` |
| The author of a public review: `_id` and name | everyone | `review()` |
| Zone orders before the store accepts them | not shown to a courier | `resolvers/subscriptions.py: zone_resolve`, `_can_see_order` |

Public catalog queries work without sign-in and return only the public store fields.

## 5. Request limits, proxy, CORS

- **Size.** Request body: Caddy cuts by `max_size` (`backend/deploy/Caddyfile`), `/graphql` reads `request.body`
  under Django's `DATA_UPLOAD_MAX_MEMORY_SIZE` limit (the default value, not changed in the project).
- **Batch.** One POST holds at most `MAX_BATCH` operations, otherwise 400 (`api/views.py: GraphQLView.post`).
- **Query size** (`api/limits.py`, HTTP and websocket, checked before GraphQL validation): depth `MAX_DEPTH` = 10,
  `MAX_FIELDS` = 300 fields with fragments expanded (an alias is a separate field), `MAX_ROOT_FIELDS` = 10. All operations
  of a document count, whatever `operationName` picks, and a batch shares the field and root-field limits. The same module
  bounds the document itself: `MAX_TOKENS`, `MAX_SOURCE_LENGTH`, `MAX_COMMENTS`, `MAX_FRAGMENTS`, `MAX_NESTING`; fragment
  cycles and repeated fragment names are refused. The answer is a GraphQL error with the code `QUERY_TOO_COMPLEX` (HTTP 400
  for the whole request), and it is not logged.
- **Introspection** is off unless `DEBUG` (`INTROSPECTION_DISABLED`); `__typename` works. In `DEBUG` the introspection
  subtree is not measured, so the standard introspection query passes.
- **Cart.** At most `MAX_CART_LINES` = 100 lines, `MAX_ADDON_GROUPS` = 20 add-on groups per line and
  `MAX_ADDON_OPTIONS` = 50 options per group, each group once per line, checked in `orders/services.py: place_order` before the merchant row is locked.
- **Coupon codes.** The `coupon` mutation: per 15 minutes 30 tries for a signed-in user, 100 per address without sign-in
  (`resolvers/customer.py: COUPON_LIMITS`); the address limit is higher because a mobile carrier shares one address.
- **Paid map calls.** At most `GOOGLE_MAPS_DAILY_LIMIT` calls to Google per day (`core/maps.py: _spend_daily_quota`),
  cached answers excluded; past it `/maps` answers 502 "unavailable" and one warning a day is logged.
- **Pages.** `MAX_PAGE_SIZE` and `MAX_FEED_SIZE` in settings; `page/limit/offset` are parsed by `resolvers/common.py: window`, `paginate`.
- **Input.** Strings, lists and numbers are checked by `api/inputs.py` (`text`, `items`, `pk`) before the resolver.
- **Subscriptions.** At most `GRAPHQL_WS_MAX_SUBSCRIPTIONS` per connection, the queue `GRAPHQL_WS_QUEUE_SIZE` per subscription (`api/pubsub.py`).
- **Errors.** Expected errors are returned with their text, unexpected ones are hidden behind "Internal server error" and logged (`views.py: error_formatter`).
- **Client IP** only comes from `client_ip(request)` in `api/views.py`: this is `REMOTE_ADDR`. The `X-Forwarded-For` header is not read:
  Uvicorn sets it itself, but only from addresses in `FORWARDED_ALLOW_IPS` (`Dockerfile`: `--proxy-headers`,
  the value in `docker-compose*.yml`). Port 8000 is not published outside.
- **CORS.** Native apps send requests without `Origin`, the list is needed only for web builds: `CORS_ALLOWED_ORIGINS`.
  Allowing everything is possible only explicitly (`CORS_ALLOW_ALL_ORIGINS`, on by default only with `DEBUG`).
- **Headers.** `X_FRAME_OPTIONS=DENY`, `nosniff`, `SECURE_REFERRER_POLICY`, cookies over HTTPS only outside `DEBUG`.
  HSTS and the HTTPS redirect are off in Django by default, Caddy adds HSTS.
- **CSRF.** `/graphql` is exempt from CSRF (`csrf_exempt`): authentication uses the `Authorization` header, not a cookie.

## 6. Secrets

Only `config/settings.py: _require_secret` reads a secret: outside `DEBUG` a value shorter than 32 characters or with the prefix
`change-me` / `dev-insecure` fails startup. Outside `DEBUG`, `JWT_SECRET` cannot equal `DJANGO_SECRET_KEY`.
A new variable means a change to `config/settings.py` and `backend/.env.example` in one PR. Sentry gets no personal data
(`config/observability.py: init_sentry`, `send_default_pii=False`).

## 7. File upload

Images are uploaded only by the office (audio by customers: below): `POST /office/upload` (`api/upload.py: office_upload`). It needs `is_staff`, the `office` claim
and the `catalog.change_restaurant` permission. The order of checks, do not change it:

1. the type is determined by the first bytes (`_image_type`: JPEG, PNG, WebP), not by the name or `Content-Type`;
2. size up to `MAX_BYTES`, side up to `MAX_SIDE`, area up to `MAX_PIXELS`;
3. the image is decoded and saved again (`_clean`): metadata and EXIF are stripped, the orientation is applied;
4. the file name is a random `uuid4` in the `UPLOAD_PREFIX` directory.

An image can be attached to a store or a dish only by the address this endpoint issued
(`resolvers/office.py`: the check of `UPLOAD_PREFIX`, `..` and `default_storage.exists`, the error "Upload the image first").

### Voice note "how to find my house" (`api/voice.py`)

`POST /voice/upload`: a signed-in customer only, and only while `Configuration.voice_landmark_enabled` is on.
Accepted: an audio-only MP4 (`.m4a`, checked box by box), up to 500 KB and 30 seconds. It is not re-encoded.
The bytes live in the database (`accounts.VoiceNote`), never under `MEDIA_ROOT`, which Caddy serves to anyone.
`GET /voice/<token>` is signed (`django.core.signing`) for one viewer, expires after `VOICE_URL_TTL` and checks the right
again on every request: the owner, the office, or the courier of that order while it is running. A download carries no
session, so the link records whether it was issued to an office session; the office right also needs an active staff user
with an order permission.

## 8. Subscriptions (websocket)

Every `source` in `api/resolvers/subscriptions.py` checks who is listening before subscribing to the channel. The message carries an id,
`resolve` reads the data for the viewer (P9), so private fields pass through `_gated` again.

| Subscription | Who can |
|---|---|
| `subscriptionOrder`, `subscriptionOrderTracking` | office with `orders.view_order`; the order's customer; the order's courier; a courier of their own zone while the order is accepted by the store and free; store staff (`_can_see_order`) |
| `subscriptionNewMessage` | the same rule as the `chat` query (`may_chat`): the order's customer; the order's courier; office with `orders.view_chatmessage`. Re-checked on every event |
| `orderStatusChanged` | only the user with the same `userId` |
| `subscriptionRiderLocation` | office with `delivery.view_rider`; the courier themselves; the customer whose order the courier is carrying now (`may_track_rider`). The permission is re-checked on every event |
| `subscribePlaceOrder` | store staff; office with `orders.view_order` |
| `subscriptionAssignRider` | the courier with the same `riderId` |
| `subscriptionZoneOrders` | an active courier of this zone |
| `subscriptionOfficeOrders` | office with `orders.change_order` |
| `subscriptionOfficeChat` | office with `delivery.view_rider`; a courier for their own `riderId` |
| `subscriptionOfficeInbox` | office with `delivery.view_rider` |

The `chat` query and `sendChatMessage` follow `may_chat` too: no office role has a permission to add a chat message,
so reading permission is enough to answer. The courier of an order has these rights only while `Rider.is_active` is on
(the same for the order's voice note, order subscriptions and the courier's position).

`CHAT_CLOSE_HOURS` (24) after delivery or cancellation the customer and the courier can no longer write: `sendChatMessage`
answers `success: false` with the reason. Reading stays, and the office can still write (`resolvers/customer.py: chat_closed`).

The connection token is checked at connect and before every event (`api/ws.py: _Checked`, `auth.py: claims_still_valid`).

The websocket accepts `subscription` operations only, on both protocols: a query or a mutation gets the error
`SUBSCRIPTIONS_ONLY` and no resolver runs (`api/limits.py: subscription_parser`).

## 9. Personal data

Personal data: phone, name, email, addresses, the delivery landmark and its voice note, the delivery point, chat and review text, the push token,
courier coordinates, the courier's license and vehicle, the courier's and the store's bank details. SMS codes and the push log
are cleaned by a daily task (`accounts/tasks.py: cleanup_task`); retention periods and the table are in `backend/docs/deploy.md`,
the section "Background jobs and data retention".

**Account deletion** is the `Deactivate(isActive: false)` mutation and `orders/services.py: deactivate_account`, one transaction.
Customer: open orders are cancelled, an order in transit blocks the deletion; voice notes, addresses, favorites, tickets, notifications, codes,
chat messages, review text, errand descriptions and pickup points are erased, the delivery point is rounded to ~1 km; the user becomes `deleted-<id>`,
the phone is freed, the password is unusable, `token_version` is raised. Orders, the wallet and courier records stay for accounting.
The change history is scrubbed in the same transaction (`orders/audit.py: scrub_audit_log`): entries of the user keep only fields
known to be impersonal, entries of their orders lose the fields in `ORDER_PERSONAL`, and the address of requests made by the user is
cleared; the admin site's own log of the account is scrubbed too. The entries, their time, actor, money and status stay. For earlier deletions: `manage.py scrub_audit_log` (`backend/docs/deploy.md`).
Backups hold the data until they rotate out.
A courier, a store and staff are not erased: the account is blocked, the push token is cleared, sessions are closed.

**Change history.** `django-auditlog` records who changed what in `Configuration`, `Zone`, `Restaurant`, `Food`, `Variation`,
`Coupon`, `Order`, `OrderChange`, `Rider`, `CashHandIn`, `WithdrawRequest`, `Refund` and `User` (without `password` and `last_login`, with groups and permissions)
- the registration is in `core/apps.py: CoreConfig.ready`. Push tokens (`User`, `Restaurant`) and the courier's position are not recorded. Entries are deleted after
`AUDIT_RETENTION_DAYS` (default 365), except those about payout requests, cash hand-ins and refunds (`accounts/tasks.py: FINANCIAL_MODELS`). A new model with money or permissions is registered there too.

## 10. Rules for new code

1. **A resolver starts with `require_*`.** Why: GraphQL returns any requested field, without a check only the customer is protected.
   Example: `api/resolvers/office.py: _need`, `resolvers/store.py: _mine`. Check: `pytest tests/test_sec_staff_scope.py tests/test_sec_sessions.py`.
   Only catalog and configuration queries are open without sign-in.
2. **Office permissions go through `require_office(perm)`, not `is_staff`.** Why: a courier or store token of a staff member
   must not open office operations. Example: `PERM` in `resolvers/office.py`. Check: `pytest tests/test_sec_sessions.py -k office`.
3. **A private field only through `_gated`.** Why: a value that is computed can leak through a neighboring field or the cache.
   Example: `serializers.py: restaurant`, `rider`. Check: `pytest tests/test_sec_private_fields.py`.
4. **An admin action checks the permission.** Why: the admin is open to all staff, and the groups differ. Example: `delivery/admin.py`
   (`admin.action(permissions=["change"])`), `core/reports.py: money_report`. Check: `pytest tests/test_sec_user_admin.py`.
5. **A new sign-in or confirmation mutation is limited by address and by target.** Why: a six-digit code can be guessed in hours.
   Example: `resolve_verify_otp` (`rate_limit` by address and number), `authenticate_throttled`. Check: `pytest tests/test_sec_otp.py tests/test_security.py -k guess`.
6. **The customer's address comes only from `client_ip`.** Why: any client can forge the `X-Forwarded-For` header and bypass the limits.
   Example: `api/views.py: client_ip`. Check: `pytest tests/test_security.py -k forwarded`.
7. **Everything that closes sessions raises `token_version`.** Why: otherwise issued tokens live until they expire. Example:
   `accounts/signals.py: revoke_tokens_on_credential_change`, `deactivate_account`. Check: `pytest tests/test_sec_sessions.py -k version`.
8. **A file is accepted only after a content check and re-encoding.** Why: the client chooses the file name and type.
   Example: `api/upload.py: office_upload`. Check: `pytest tests/test_sec_upload.py`. Do not add another upload endpoint without the same steps.
9. **A subscription checks the viewer before subscribing and returns data through the serializer for the viewer.** Why: the channel is open to anyone who knows the id.
   Example: `subscriptions.py: order_source`, `rider_location_source` (re-check on every event). Check:
   `pytest tests/test_security.py -k "track or stream"`.
10. **A new environment variable with a secret goes through `_require_secret` and into `.env.example`.** Why: a default value in production
    equals a public key. Example: `JWT_SECRET`. Check: `pytest tests/test_sec_settings.py`.
11. **A new personal field is handled in `deactivate_account`, in `orders/audit.py` and in section 9.** Why: a "deleted" account would keep the data.
    Example: the field reset in `deactivate_account`. Check: `pytest tests/test_arch_jobs.py -k deactivate`.
12. **A new model with money or permissions is registered in `auditlog`.** Why: without a record you cannot find out who changed an amount.
    Example: `core/apps.py: CoreConfig.ready`. Check: in review.
13. **Logs must not contain a phone, a token or order content.** Why: more people read logs than the database.
    Example: `views.py: error_formatter` (the text of an unexpected error does not go to the client). Check: in review.

## 11. Known gaps

They describe the current behavior; do not take them as an example.

- Order subscription permissions are checked once at subscribe time; only `subscriptionRiderLocation` and `subscriptionNewMessage`
  check them on every event. A courier removed from an order keeps receiving that order's events (the data goes through `_gated`).
- The query limits count fields, not their cost: the fields of one request that each load from the database still add up,
  up to the limits of section 5. The requests-per-minute limit counts HTTP requests.
- The `POST /graphql` limit applies only to the `/graphql` path; websocket connections are not limited by address.
- The photo of the courier's license and vehicle (`updateRiderLicenseDetails`, `updateRiderVehicleDetails`) is a free string with a length check,
  not tied to `/office/upload`.
- The change history takes the author from the Django session (`AuditlogMiddleware`). GraphQL requests from the office go by JWT, and the code does not call
  `set_actor` - the author of an edit made through the office app may be missing from the log.
- After a customer deletes the account, the cancel reason of their orders stays as it was typed.
- The change history records courier and merchant bank, licence and vehicle details as entered.
- Without `REDIS_URL`, limit counters are local to the process (`CACHES`): with several workers the limits multiply.
