# Sessions: access tokens and refresh tokens

Every sign-in (customer `verifyOtp`, courier `riderLogin`, merchant `restaurantLogin`, office `officeLogin`) returns a
short-lived JWT access token and an opaque refresh token. The apps send the access token as
`authorization: Bearer <token>` (HTTP header, websocket `connectionParams`) and renew it with the refresh token.

## Lifetimes

| Token | Lifetime | Setting (env) |
|---|---|---|
| Access, staff / office (`is_staff` or role `staff`) | 15 minutes | `JWT_ACCESS_TTL_STAFF_MINUTES` |
| Access, customer, courier, merchant | 1 day | `JWT_ACCESS_TTL_DAYS` |
| Refresh, all roles | 30 days, sliding: every exchange issues a new one with a fresh 30 days | `JWT_REFRESH_TTL_DAYS` |
| `refreshToken` / `revokeRefreshToken` calls | 120 per address per 15 minutes | `THROTTLE_REFRESH_PER_15MIN` |

A courier who opens the app at least once in 30 days is never signed out; one idle for 30 days signs in again.

## GraphQL contract (additive)

New nullable fields on the existing sign-in results:

| Result type | Returned by | New fields |
|---|---|---|
| `AuthData` | `riderLogin` | `refreshToken: String`, `refreshTokenExpiration: Float` (seconds since epoch) |
| `VerifyOtpResult` | `verifyOtp` | same |
| `StoreAuthData` | `restaurantLogin` | `tokenExpiration: Float`, `refreshToken`, `refreshTokenExpiration` |
| `OfficeLogin` | `officeLogin` | `refreshToken`, `refreshTokenExpiration` (`tokenExpiry` ISO string stays) |

New mutations:

```graphql
refreshToken(token: String!): TokenPair      # { userId token tokenExpiration refreshToken refreshTokenExpiration }
revokeRefreshToken(token: String!): Boolean  # logout; always true, unknown tokens are ignored; see "Rules on the server"
```

`tokenExpiration` and `refreshTokenExpiration` are in seconds (Float), like the existing `tokenExpiration`.

## What the app must do (APP-8)

1. Store the refresh token next to the access token (SecureStore).
2. Renew shortly before `tokenExpiration`, or on an `UNAUTHENTICATED` error, with **one request at a time** (single flight):
   two parallel `refreshToken` calls with the same token look like a replay and end the session.
3. Replace both tokens with the ones in the answer. The old refresh token no longer works.
4. `refreshToken` fails with `extensions.code = UNAUTHENTICATED` when the session is over (expired, revoked, replayed,
   password changed, account or courier blocked, phone re-verified): send the user to the sign-in screen.
5. Logout: call `revokeRefreshToken` with the stored refresh token, then forget both tokens.
6. Websocket: reconnect with the new access token after a renewal. An open subscription ends with an
   `UNAUTHENTICATED` error when its connection's token expires or is revoked; renew and resubscribe.

## Rules on the server

- Refresh tokens are random (`secrets.token_urlsafe(48)`) and only their SHA-256 is stored (`accounts.RefreshToken`).
  Rows of one sign-in share a `family`. Expired rows are purged by the daily cleanup task.
- Each exchange marks the used token and creates the next one. Presenting an already used token means a copy leaked:
  the whole family is revoked, the real owner included.
- A refresh token is bound to `user.token_version` (the access token's `tv` claim). Password change, blocking, and
  phone re-verification bump it and so end every session. A deactivated user and, for office sessions, a user
  who lost `is_staff` also fail the exchange.
- Blocking a courier (`Rider.is_active` off) bumps `token_version` too. While blocked, courier operations and the
  exchange answer `UNAUTHENTICATED` (an account with another role keeps its session and gets `FORBIDDEN` on courier
  operations). After unblocking, the courier signs in again.
- `revokeRefreshToken` with the current token of a live session also clears the user's push token. There is one per
  user, so other devices get no pushes until they register again. A rotated, revoked or expired token does not.
- The new access token keeps the claims of the old one: `office` (office sign-in), `rid` (merchant's restaurant).
- `office` claim: office operations (`office*` queries and mutations, office subscriptions, `/office/upload`,
  staff access to store operations, staff view of any order or chat) need a token with `office`, which only
  `officeLogin` issues. A courier or merchant token of a staff user does not count.
- Websocket: the token is checked at connect and again before every event goes out (expiry, active user,
  `token_version`). The check uses a 30-second cache of `(active, token_version)` per user that is dropped
  whenever the user row is saved, so a revocation reaches open connections at once on the next event. On failure
  the event is dropped and that subscription ends with `UNAUTHENTICATED`.
- Existence checks (`phoneExist`, `emailExist`) and `verifyOtp` are throttled per address (SEC-1).

## Logins and SMS

Customers' logins are their phone numbers, so courier, merchant and staff logins must not look like one
(`apps/accounts/validators.py`). `python manage.py list_phone_logins` lists older accounts that do; it changes nothing.
A number whose login such an account holds cannot sign up until that login is changed in the admin.

Codes go only to the countries in `SMS_ALLOWED_PREFIXES` and within the total caps `SMS_MAX_PER_HOUR` /
`SMS_MAX_PER_DAY` (`../../docs/architecture/security.md`, section 1).

## Websocket protocols

- Current: `graphql-transport-ws` (the `graphql-ws` npm package). Token in the `connection_init` payload, key
  `authorization` (`Bearer <token>`); `accept-language` / `x-app-language` in the same payload set the language.
  A token that is sent but invalid closes the socket with **4403**; `subscribe` before `connection_ack` closes it
  with **4401**. No token connects anonymous (subscriptions then end with `UNAUTHENTICATED`).
  A subscription whose token expired or was revoked gets an `error` message with `UNAUTHENTICATED` and ends:
  the client refreshes, reopens the socket with the new token and resubscribes.
- **Deprecated:** the legacy `subscriptions-transport-ws` protocol (subprotocol `graphql-ws`) is still served for
  app builds installed before APP-11. **Removal:** drop `_Both`'s legacy branch in `apps/api/ws.py` once those builds are
  below 1% of sessions (planned two release cycles after the migrated apps ship). Each legacy connection logs
  "Deprecated websocket protocol" at INFO.
