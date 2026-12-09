# Dastras delivery platform

Food and goods delivery for Panjakent, Tajikistan.

| Folder | What |
|---|---|
| `backend/` | Python/Django GraphQL API, PostGIS, Redis, Celery, and the Django admin back office. See [backend/README.md](backend/README.md). |
| `apps/customer`, `apps/courier`, `apps/store` | Customer, courier and store mobile apps (React Native + Expo), based on the open-source (MIT) Enatega apps. See [apps/README.md](apps/README.md). |
| `apps/admin` | "Dastras Офис", our own mobile app for dispatchers and office staff. See [docs/office.md](docs/office.md). |
| `packages/core` | `@dastras/core`: code shared by the apps (Apollo client, session, formats, push, offline). |
| `design/` | Design tokens and the `@dastras/kit` UI kit. See [design/README.md](design/README.md). |
| `tools/codegen` | TypeScript types generated from the GraphQL schema. |
| `docs/` | Documentation. Start at [docs/README.md](docs/README.md). |

Rules for coding agents: [CLAUDE.md](CLAUDE.md).
