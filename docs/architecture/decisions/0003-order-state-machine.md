# ADR-0003: The order is a state machine, only the functions in `orders/services.py` change its status

Status: Accepted

## Context

Several roles change an order: the store, the courier, the office, the system. Two couriers can press "take"
at the same time: both pass the check, and the order is assigned twice (`docs/architecture/principles.md`, P3).
The choice of the `django-fsm` library as such is not justified in the documents; the audit lists the state machine
among the strengths of the code (`docs/audit.md`, the "what is good" list).

## Decision

- The status is an `FSMField(protected=True)` of the `Order` model (`backend/apps/orders/models.py`), the transitions are described
  as `@transition`: `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED`, `DELIVERED`, `CANCELLED`, `CANCELLEDBYREST`.
  Direct assignment of `order_status` fails.
- The status may be changed only by the functions in `backend/apps/orders/services.py` (`merchant_accept`, `rider_take`,
  `_deliver` and others). Each one, under `@transaction.atomic`, takes the order row through `_locked`
  (`select_for_update`) and makes the transition through `_guard`, which turns `TransitionNotAllowed` into `OrderError`.
- While the order does not exist, `place_order` locks not the order but the store.

## Consequences

- Concurrent actions are serialized by the row lock; this is checked by `backend/tests/test_ord_concurrency.py`.
- Side effects and the wallet write are tied to the transition in one transaction ([ADR-0004](0004-wallet-entry-journal.md)).
- Do not assign `order_status` directly, and do not change the status from a resolver, the admin or a task bypassing the service.
- The status strings are frozen by the contract (`CANCELLEDBYREST` and others); a new status requires checking all three apps.

## When to revisit

The documents set no conditions.

## Related

- Principles: P2, P3, P4 ([`principles.md`](../principles.md)).
- [`backend.md`](../backend.md), section 3 (the order lifecycle), section 5 (concurrency).
- [`CLAUDE.md`](../../../CLAUDE.md), rule 2.
