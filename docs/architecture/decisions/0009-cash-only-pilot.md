# ADR-0009: The pilot accepts cash only

Status: Accepted

## Context

The reason for the choice is not recorded in the documents. In the plan, card payment is moved to a stage after the pilot: integration
with Alif Acquiring takes 2–3 weeks of code plus the time for an acquiring contract with the bank, which "may be longer"
(`docs/plan.md`, section 6). The pilot is planned as "Android only, cash only" (section 7).
The cash risk with couriers is covered by tracking "cash in hand" and a daily reconciliation by the office (section 8).

## Decision

- The only payment method is `COD` (`PaymentMethod` in `backend/apps/orders/models.py`).
- `place_order` in `backend/apps/orders/services.py` answers with the error "Only cash on delivery is available"
  for any other method and writes `payment_method="COD"` itself.
- The courier's cash in hand is tracked by the ledger: `CASH_COLLECTED` on delivery, `CASH_HANDIN` on handover to the office
  (`backend/apps/delivery/wallet.py`, [ADR-0004](0004-wallet-entry-journal.md)); `cash_lock` does not allow
  requesting a payout while the courier still holds cash.
- The payment method choice is hidden in the customer app; the plan proposes bringing it back together with Alif.

## Consequences

- There is no acquiring, callbacks or card refunds: the office does a refund, in cash or by transfer, and records it in `Refund`.
- The courier holds cash, and the office reconciles it.
- Do not accept a payment method other than `COD` from the customer, and do not treat an order as paid before delivery.

## When to revisit

After the pilot: card payment through Alif Acquiring or a transfer to wallets and QR (Alif Mobi, Dushanbe City) —
compare them, the second may be simpler and cheaper (`docs/plan.md`, section 6).

## Related

- [`backend.md`](../backend.md), section 4; [`docs/plan.md`](../../plan.md), sections 6–8.
- Principles: P6 ([`principles.md`](../principles.md)); [`CLAUDE.md`](../../../CLAUDE.md), rule 3.
