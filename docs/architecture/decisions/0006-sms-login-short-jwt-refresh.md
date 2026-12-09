# ADR-0006: The customer logs in with an SMS code; the session is a short JWT and a rotating refresh token

Status: Accepted

## Context

The reason for choosing an SMS code for customers is not recorded in the documents; the plan says the provider is
OsonSMS, with BudgetSMS as the fallback (`docs/plan.md`, section 4). The courier, the store and the office log in with a username and password:
that is how their apps work in Enatega (`backend/README.md`, "Decisions made in this build").
The token must be a JWT: the apps read the `exp` claim (a comment in `backend/config/settings.py`).
At first the token lived 30 days for all roles with no refresh, and on day 30 a courier was thrown out in the middle of
a delivery (`docs/audit.md`, B6, A6).

## Decision

- Customer: `sendOtpToPhoneNumber` and `verifyOtp`, the code is stored as an HMAC (`send_code`, `verify_code` in
  `backend/apps/accounts/otp.py`); a customer has no passwords.
- Each login returns a pair of tokens: `issue_session`, `issue_token`, `rotate_refresh` in
  `backend/apps/api/auth.py`. Access lives 15 minutes for staff and 1 day for the others, refresh lives 30 days
  and rotates on every use; the `JWT_*` settings are in `backend/config/settings.py`.
- Refresh is stored as SHA-256 (`accounts.RefreshToken`); presenting an already used token again
  revokes the whole family. It is bound to `User.token_version`. Details are in [`auth.md`](../../../backend/docs/auth.md).

## Consequences

- A courier who opens the app at least once in 30 days is not logged out.
- The apps must refresh the token one request at a time (single flight); this is done in `@dastras/core`.
- A leaked copy of a refresh token leads to revoking the session for its owner too.
- The contract is extended by addition: new login fields and the mutations `refreshToken`, `revokeRefreshToken`.

## When to revisit

The documents set no conditions.

## Related

- Principles: P10, P11 ([`principles.md`](../principles.md)); [`security.md`](../security.md), sections 1–2.
- [`backend/docs/auth.md`](../../../backend/docs/auth.md); `docs/audit.md`, B6, A6.
