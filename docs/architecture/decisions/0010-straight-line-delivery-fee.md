# ADR-0010: The delivery fee is calculated by straight-line distance, not by roads

Status: Accepted

## Context

The old plan assumed Traccar, OSRM and VROOM. The pilot does not need them: courier coordinates go straight to the
backend, and the delivery fee is calculated by straight line "as in the customer app" (`docs/plan.md`, section 3).
The formula is taken from the Enatega app so that the price on the customer's screen matches the server's
(a comment on `delivery_fee` in `backend/apps/orders/services.py`).

## Decision

- `delivery_fee` in `backend/apps/orders/services.py`: either a fixed rate or the rate × kilometers
  by `haversine_km` (`backend/apps/core/utils.py`) between the store and the delivery point; the result
  does not go below the rate. The mode and the rate are `Configuration.cost_type` and `delivery_rate` (platform settings).
- The distance to the store when choosing a courier is also a straight line (`backend/apps/orders/dispatch.py`).
- The server calculates the amount, and the price from the app is ignored (`place_order`).

## Consequences

- There is no external routing service, and the price is calculated without network calls.
- The price can differ from the real road length of the route.
- Do not change the formula so that it differs from `calculateAmount()` of the customer app: the customer will see
  one amount and the server will charge another.

## When to revisit

If "straight line" starts to differ noticeably from real routes and systematically understates the price: then
a road calculation through OSRM on an OSM extract of Tajikistan (`docs/plan.md`, sections 3 and 6).

## Related

- Principles: P7 ([`principles.md`](../principles.md)); [`CLAUDE.md`](../../../CLAUDE.md), rule 3.
- [`backend.md`](../backend.md), section 4; [`docs/plan.md`](../../plan.md), sections 3, 6.
- [ADR-0001](0001-enatega-apps-own-backend.md), [ADR-0012](0012-maps-google-proxy-osm-admin.md).
