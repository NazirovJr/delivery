# Architecture decisions (ADR)

An ADR is a short record of a decision taken. Add a new one for a decision that is hard to undo or that limits future code, and give it the next number in order. Do not rewrite an accepted record: replace it with a new one that links to the old one.

| No. | Decision | Status | File |
|---|---|---|---|
| 0001 | Open-source Enatega apps (MIT) and our own backend for their GraphQL contract | Accepted | [0001](0001-enatega-apps-own-backend.md) |
| 0002 | Django and Ariadne, the schema in SDL, input shapes as scalars | Accepted | [0002](0002-django-ariadne-sdl-scalar-inputs.md) |
| 0003 | The order is a state machine, transitions only through services | Accepted | [0003](0003-order-state-machine.md) |
| 0004 | The `WalletEntry` ledger instead of computing the wallet on the fly | Accepted | [0004](0004-wallet-entry-journal.md) |
| 0005 | Redis pub/sub and graphql-ws, only an id in the event | Accepted, with known debt | [0005](0005-redis-pubsub-graphql-ws.md) |
| 0006 | Login by SMS code, a short JWT and a rotating refresh token | Accepted | [0006](0006-sms-login-short-jwt-refresh.md) |
| 0007 | One server: docker compose and Caddy | Accepted | [0007](0007-single-server-compose-caddy.md) |
| 0008 | Packages through `file:` without workspaces | Accepted | [0008](0008-file-packages-no-workspaces.md) |
| 0009 | Cash only in the pilot | Accepted | [0009](0009-cash-only-pilot.md) |
| 0010 | Delivery fee by straight-line distance | Accepted | [0010](0010-straight-line-delivery-fee.md) |
| 0011 | A static beat schedule and a minute sweep of timers | Accepted | [0011](0011-static-beat-minute-sweep.md) |
| 0012 | Google Maps proxy on the server, OSM in the admin | Accepted | [0012](0012-maps-google-proxy-osm-admin.md) |
