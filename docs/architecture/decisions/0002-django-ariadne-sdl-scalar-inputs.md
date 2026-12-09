# ADR-0002: The backend is Django and Ariadne, the schema is an SDL file, input shapes are declared as scalars

Status: Accepted

## Context

The backend must reproduce the Enatega GraphQL API exactly ([ADR-0001](0001-enatega-apps-own-backend.md)).
Django was chosen because it gives the admin, GeoDjango and migrations out of the box, and the back office does not
have to be written (`docs/plan.md`, section 2). The reason for choosing Ariadne is not recorded in the documents; the audit
notes only that Ariadne supports the `GraphQLTransportWSHandler` handler (`docs/audit.md`, A14).
Scalars instead of `input` are explained at the top of `schema.graphql`: the apps build these objects in different
places, and an extra or a missing key must not fail the whole request.

## Decision

- The schema is the SDL file `backend/apps/api/schema.graphql`; `backend/apps/api/schema.py` loads it with
  `load_schema_from_path` and builds it with `make_executable_schema`.
- The Enatega input shapes (`AddressInput`, `OrderInput` and others) are declared as `scalar`. Each has a
  parser in `backend/apps/api/inputs.py`, an entry in the `PARSERS` dict; `schema.py` attaches the parser to both
  variables and literals. Before the resolver, the parser returns a dict with only the known keys or
  raises `InputError`. Details are in [`graphql-contract.md`](../graphql-contract.md), section 3.
- The office operations (our own, not from Enatega) are declared as plain `input`.

## Consequences

- An extra key from the app is dropped instead of breaking the request; input errors are `BAD_USER_INPUT`.
- The schema does not check the structure of scalar input: a scalar without an entry in `PARSERS` lets any
  value through. A new input shape means the schema, a parser, an entry in `tools/codegen/codegen.ts` and a test (rule 6).
- Do not tighten a parser (a required key, a smaller limit): that is a breaking change.

## When to revisit

The documents set no conditions.

## Related

- Principles: P1, P7 ([`principles.md`](../principles.md)).
- [`graphql-contract.md`](../graphql-contract.md); `backend/tests/test_arch3_inputs.py`.
- [`CLAUDE.md`](../../../CLAUDE.md), rules 1, 6; [`docs/audit.md`](../../audit.md), B22.
