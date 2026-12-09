# ADR-0001: Take the open-source Enatega apps (MIT) and write our own backend for their GraphQL contract

Status: Accepted

## Context

We need customer, courier and store apps for delivery in Panjakent. An earlier study considered Fleetbase,
Spring Boot with Flutter, and the paid Enatega backend; the fourth option was chosen
(`docs/plan.md`, section 2). The study's argument against Enatega, "it does not work without the paid backend",
is removed because the backend is written anew. The plan records the reasons: three ready apps instead of
3–4 months on Flutter; the MIT license without the copyleft of AGPL and without the paid license of Fleetbase.

## Decision

- The Enatega frontends live in `apps/customer`, `apps/courier`, `apps/store` as our fork; the license text
  is kept in `apps/LICENSE-enatega`. Enatega branding, Firebase files and accounts are removed.
- The backend reproduces their GraphQL API: `backend/apps/api/schema.graphql`. The source of truth for what
  the apps send is `backend/contract/`, built by `backend/tools/extract_enatega_ops.py`;
  the schema is checked against it by `backend/tools/validate_contract.py`.

## Consequences

- There are three ready apps and a Django back office without developing clients ourselves.
- We pay with being tied to the contract: field names, typos (`Bussiness`, `Availablity`), status strings and
  the coordinate order `[lng, lat]` are frozen, and the contract grows by addition only (P7).
- Do not update the apps from upstream without need: this is already our fork; any update is run
  through `validate_contract.py`.
- Do not rename names with `enatega` in storage keys and native resources (rule 10 in `CLAUDE.md`).

## When to revisit

The documents set no condition for leaving the fork. The risk in `docs/plan.md` (section 8) implies only
caution with upstream: pull it only when necessary.

## Related

- Principles: P7, P12 ([`principles.md`](../principles.md)).
- [`graphql-contract.md`](../graphql-contract.md), [`apps.md`](../apps.md) (section 10, the Enatega legacy).
- [`docs/plan.md`](../../plan.md), section 2; [`CLAUDE.md`](../../../CLAUDE.md), rules 1, 10.
- The next stack decision: [ADR-0002](0002-django-ariadne-sdl-scalar-inputs.md).
