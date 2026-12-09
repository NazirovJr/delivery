# Dastras

Food and goods delivery for Panjakent, Tajikistan: a Django backend with a GraphQL API and four
Expo mobile apps. The customer, courier and store apps are forks of the open-source (MIT) Enatega
apps, so the backend follows their GraphQL contract.

| Folder | What |
|---|---|
| `backend/` | Django, GraphQL (Ariadne), PostGIS, Redis, Celery; the Django admin is the back office. See [backend/README.md](backend/README.md). |
| `apps/customer`, `apps/courier`, `apps/store` | Customer, courier and store apps. See [apps/README.md](apps/README.md). |
| `apps/admin` | "Dastras Офис": the dispatcher's mobile app. See [docs/office.md](docs/office.md). |
| `packages/core` | `@dastras/core`: code shared by the apps (Apollo client, session, push, offline, logger). |
| `design/` | Design tokens and the `@dastras/kit` UI kit. See [design/README.md](design/README.md). |
| `tools/codegen` | TypeScript types generated from the GraphQL schema. |
| `scripts/` | Repository checks, for example translation keys. |
| `docs/` | Documentation. Start at [docs/README.md](docs/README.md). |

Rules for contributors and coding agents: [CLAUDE.md](CLAUDE.md).
