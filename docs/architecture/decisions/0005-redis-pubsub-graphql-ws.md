# ADR-0005: Real time is Redis pub/sub and graphql-ws, only an id in the event

Status: Accepted, with known debt

## Context

The apps get order statuses and courier coordinates through websocket subscriptions. The plan records that
Kafka and Keycloak are not needed: events go through Redis pub/sub (`docs/plan.md`, section 3). The protocol
`subscriptions-transport-ws` is abandoned, so the apps and the backend are moved to `graphql-ws`
(`docs/audit.md`, A14). A message with an order snapshot would go stale while it sits in the queue and could expose
fields that belong to someone else (`docs/architecture/principles.md`, P9).

## Decision

- The transport `graphql-transport-ws` on `/graphql`: `_Transport` and `_Both` in `backend/apps/api/ws.py`.
- The bus is Redis pub/sub: `publish` and `subscribe` in `backend/apps/api/pubsub.py`, the channels are the `ch_*` functions.
- The message carries only an id and `origin`: `_publish_realtime` in `backend/apps/orders/events.py` publishes
  `{"order", "origin"}` after commit. The subscriber rereads the data from the database for its own viewer:
  `order_resolve` and `_load_order` in `backend/apps/api/resolvers/subscriptions.py`.

## Consequences

- The subscriber does not get a stale order, and the viewer's rights are applied on every event.
- Real time is best effort: a publish error is only logged, and the apps poll the server themselves.
- Redis becomes the broker and the bus at once; its settings keep the queue (rule I7).
- Do not put the order contents in the message. Without `REDIS_URL`, delivery works only inside the process.
- Known debt: `_Both` keeps the old protocol too for builds before the migration, do not develop it further;
  `orders/events.py` imports `apps.api.pubsub`, which breaks P8.

## When to revisit

The documents set no conditions.

## Related

- Principles: P4, P8, P9 ([`principles.md`](../principles.md)); rules: I7.
- [`backend.md`](../backend.md), section 7; [`security.md`](../security.md), section 8.
- [`docs/audit.md`](../../audit.md), A14; [`docs/plan.md`](../../plan.md), section 3.
