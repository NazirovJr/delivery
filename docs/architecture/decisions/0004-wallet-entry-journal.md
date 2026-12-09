# ADR-0004: Courier and store money is kept in the `WalletEntry` ledger, not computed on the fly

Status: Accepted

## Context

At first the wallet was computed on the fly in Python with `float` and no ledger: all delivered orders were
loaded into memory on every request, the admin dashboard cost O(couriers × history), earnings charts were
paginated after loading everything (`docs/audit.md`, B17). The audit proposed aggregation in SQL and,
as the more correct way, an append-only ledger written in the same transaction as the delivery,
refund or payout. Implemented by ticket PERF-1.

## Decision

- The `WalletEntry` model (`backend/apps/delivery/models.py`) is append-only: `save` on an existing
  row raises `ValueError`. The sign of the amount holds the direction.
- Entries are written by the functions `record_delivery`, `record_refund`, `record_payout`, `record_handin` in
  `backend/apps/delivery/wallet.py`, all through `_entry` (`get_or_create`), so a repeated event does not add
  a row; the safety net is the partial unique constraints in `WalletEntry.Meta.constraints`.
- A delivery writes to the ledger in the same transaction as the status: `_deliver` in `backend/apps/orders/services.py`.
- The balance is the sum of the ledger (`rider_wallet`, `restaurant_wallet`); inside it is `Decimal`, `float` only at the GraphQL boundary.

## Consequences

- The dashboard, wallets and the report read SQL aggregates, not the order history.
- The courier's rate is fixed at the moment of delivery; changing the setting does not recalculate the past.
- An error is fixed with a new entry, not by editing an old one. Do not change a balance in any way except through `record_*`.
- An order cancelled before `DELIVERED` writes nothing to the ledger.

## When to revisit

The documents set no conditions.

## Related

- Principles: P5, P6 ([`principles.md`](../principles.md)).
- [`backend.md`](../backend.md), section 4 (money); `backend/tests/test_perf_wallet.py`.
- [`CLAUDE.md`](../../../CLAUDE.md), rule 3; [`docs/audit.md`](../../audit.md), B17.
- [ADR-0003](0003-order-state-machine.md), [ADR-0009](0009-cash-only-pilot.md).
