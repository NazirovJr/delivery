# ADR-0007: Everything runs on one server: docker compose and Caddy

Status: Accepted

## Context

The reason for choosing one server is not stated directly in the documents. It is known that the plan calls Kafka and Keycloak
unnecessary, and the server size is a VPS with 2 CPU and 4 GB (`docs/plan.md`, sections 1, 3, 4).
The risk itself is recorded: "one server is one point of failure"; the answer is backups off the server, a restore
check and an instruction (`docs/plan.md`, section 8). Caddy is needed for HTTPS: it gets certificates itself.

## Decision

- One Linux server runs the API and websocket, `worker`, `beat`, PostgreSQL with PostGIS, Redis and Caddy:
  `backend/docker-compose.yml` (services `db`, `redis`, `migrate`, `web`, `worker`, `beat`, `caddy`).
- Caddy is the only one that listens on 80 and 443; it proxies `web:8000`: `backend/deploy/Caddyfile`.
  Migrations are a separate one-shot service `migrate`, and there is exactly one `beat`.
- The backend image is built by `backend/Dockerfile`, the rollout is by image SHA ([`deploy.md`](../../../backend/docs/deploy.md)).
- Staging runs as a second stack on the same server, as a separate compose project.

## Consequences

- A simple setup and one set of commands to run it; CI checks the whole stack (`tools/smoke_test.py`).
- We pay with no horizontal scaling: two `beat` instances duplicate tasks, the fallback pub/sub broker
  lives in process memory and does not work with several workers ([ADR-0005](0005-redis-pubsub-graphql-ws.md)).
- Each service has a memory limit so that the OOM killer does not pick Postgres (rule I4).
- Do not publish the ports of `web`, `db`, `redis` outside (rule I8).

## When to revisit

The documents set no conditions.

## Related

- Rules: I4–I9, I17, I18 ([`rules.md`](../../infrastructure/rules.md)); P4, P10.
- [`backend/docs/deploy.md`](../../../backend/docs/deploy.md); [`overview.md`](../overview.md).
