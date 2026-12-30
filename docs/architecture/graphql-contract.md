# GraphQL contract

The backend is written for the Enatega app API, and builds already installed on people's phones cannot be
forced to update. So the schema changes only by adding, and every change passes two independent
check pipelines. Read this when you touch `backend/apps/api/` or the gql documents in the
apps. Related: [`apps/README.md`](../../apps/README.md) (types), [`backend/README.md`](../../backend/README.md)
(run, tests), [`backend/docs/auth.md`](../../backend/docs/auth.md) (sign-in, tokens).

## 1. What the contract consists of

| What | Where | Responsible for |
|---|---|---|
| Schema (SDL) | `backend/apps/api/schema.graphql` | The only description of the API; `api/schema.py` loads it, attaches resolvers and the parsers from `PARSERS` |
| Input parsers | `backend/apps/api/inputs.py` | `PARSERS`: scalar name -> function; errors are `InputError` |
| Serializers | `backend/apps/api/serializers.py` | Model -> dict with the keys the schema expects (`S.order`, `S.restaurant`...) |
| Enatega stubs | `backend/apps/api/compat.py` | Values the apps expect but we have no data for (cities, configuration keys) |
| Transport | `api/views.py` (HTTP), `api/ws.py` (WebSocket), `api/auth.py` (`Ctx`) | Endpoint, error format, request context |
| App contract | `backend/contract/` | Operations extracted from the app code (section 4a) |

Resolvers are in `backend/apps/api/resolvers/`; all modules register fields on the shared `query` and
`mutation` from `config.py`. Subscriptions are in `subscriptions.py`.

| Module | What it serves |
|---|---|
| `config.py` | Configuration, versions, zones, banners, `metricsGeneral`; `query` and `mutation` are declared here |
| `catalog.py` | Customer: nearby restaurants, categories, reviews |
| `customer.py` | Customer: OTP sign-in, profile, addresses, order, chat, support |
| `rider.py` | Courier |
| `store.py`, `store_menu.py` | Store; `store_menu.py` holds our menu and staff operations |
| `office.py` | "Dastras Офис" and the courier's chat with the office |
| `common.py` | `ctx`, `guarded`, `UserError`, attempt limits, `window`/`paginate` |

## 2. What is frozen and why

The contract is what the apps send. CI checks the schema against their sources in the repository,
not against the builds already installed on people's phones.

| What | Example from the code | Rule |
|---|---|---|
| Field and argument names | `acceptOrder(_id: ...)`; `_id` identifiers in all types | Do not rename |
| Typos | `toggleAvailablity`, `updateRiderBussinessDetails`, type `BussinessDetails`, scalar `BussinessDetailsInput` | Keep them. The correct spelling is a new field next to the old one, not a replacement |
| Status strings | `OrderStatus` in `backend/apps/orders/models.py`: `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED`, `DELIVERED`, `CANCELLED`, `CANCELLEDBYREST` | Apps compare them as strings. A new status only after checking all three apps |
| Coordinate order | `S.point` in `serializers.py`: `coordinates: [lng, lat]` (GeoJSON) | Always `[lng, lat]`. The `latitude`/`longitude` arguments are separate and named |
| Data shapes | Working hours are `[HH, MM]` as strings (`timings` in `inputs.py`); money is `Float` in the schema, `Decimal` inside (`S.money`) | Do not change keys, types or the value format |
| Input scalars | The list at the top of `schema.graphql` | Section 3 |

**Additive** changes are safe: a new field in a response type (nullable); a new `Query`,
`Mutation` or `Subscription` operation; a new optional argument; a new optional key
in an input shape that the parser accepts.

**Breaking** changes are forbidden: removing or renaming a field, argument, operation, scalar;
changing a type; making an argument required (`String` -> `String!`); making a response field
non-null when it can be empty (an error would null out the parent object); tightening a parser
(a required key, a smaller limit, a narrower range); changing a value format, the meaning of a
status string, or the coordinate order.

## 3. Input scalars

Enatega input shapes (`AddressInput`, `OrderInput`...) are declared in the SDL as `scalar`, not `input`
(see the comment at the top of `schema.graphql`): the apps build these objects in different places, and
an extra or a missing key must not fail the whole request. The schema does not check the structure; Python
does.

1. `scalar Name` in `schema.graphql`.
2. A parser function in `inputs.py` and an entry `"Name": function` in `PARSERS`.
3. For each `PARSERS` entry, `schema.py` creates a `ScalarType` and attaches the parser both to variables
   (`set_value_parser`) and to literals in the query text (`set_literal_parser`).
4. The parser runs before the resolver, returns a dict with the known keys only (extra ones
   are dropped) and on a problem raises `InputError`: a `GraphQLError` with
   `extensions.code = BAD_USER_INPUT` and a readable message. The resolver gets the cleaned dict.

A scalar (except `JSON`) without an entry in `PARSERS` lets any value through unchecked. Enums
(`UserTypeEnum`, `OrderTypeEnum`, `PaymentMethodEnum`) are scalars too, `enum_text` parses them.

Parser examples: `review_input`, `order_lines`, `address_input` (shared building blocks: `obj`, `items`,
`pk`, `text`, `integer`, `_pick`, `_need`). Office operations declare plain `input` types
(`OfficeMerchantInput`): they need no `PARSERS` entry, the schema checks the structure.

A new Enatega-style shape: steps 1-2, an entry in `scalars` in `tools/codegen/codegen.ts`
(section 4b), a test next to `backend/tests/test_arch3_inputs.py`.

## 4. Two independent check pipelines

The first checks that the schema accepts the app documents (Python), the second gives the apps
types (TypeScript). When you change the API, pass both.

### 4a. Contract (Python)

The source is the gql templates in the apps and in `packages/core`. From `backend/`:
```bash
python tools/extract_enatega_ops.py ../apps contract           # regenerate backend/contract/
python tools/extract_enatega_ops.py --check ../apps contract   # compare; exit code 1 on a mismatch
python tools/validate_contract.py                              # documents against schema.graphql
```

The `graphql-core` package is required (in CI, from `requirements-dev.txt`). Both checks
work without a database: run them locally.

The extractor (`backend/tools/extract_enatega_ops.py`) walks `apps/customer/src`, `apps/courier`,
`apps/store`, `apps/admin` and `packages/core` (a sibling of the `apps/` folder, it needs no separate
argument; files `.js`, `.jsx`, `.ts`, `.tsx`, except `node_modules`, `__tests__`, `singlevendor`), takes the
text between backticks without `${...}` expressions and keeps the templates that start with `query`,
`mutation`, `subscription` or `fragment`; it silently skips the rest. Documents that `graphql-core` cannot
parse are counted ("unparsed"), but `--check` does not fail because of them. The result: `operations.graphql`
(operations and fragments without duplicates) and `fields.json` (per root field: argument types, the merged
selection tree, apps, files). File paths are relative to `apps/`; operations from `packages/core` are
marked `core`, and their path starts with `../packages/core/`.

Rules for an operation author:

- A document in backticks starts with the word `query`, `mutation`, `subscription` or
  `fragment`; a comment or `{` at the start means the document is not found.
- Do not build a document from pieces through `${...}`: they are cut out. Declare a fragment as a separate
  `fragment ...` template; its name is unique across all apps (on a repeat, the last one stays).
- The document lives in a scanned folder; an operation outside it does not reach the contract. Of `packages/`
  only `core` is scanned: keep shared operations (`REFRESH_TOKEN`, `REVOKE_REFRESH_TOKEN`) in
  `packages/core/apollo/operations.ts`. `design/kit` is not scanned and must hold no operations.

`NOT_IN_V1` in `backend/tools/validate_contract.py` lists root fields we deliberately do not
implement: `createActivity`, `registerLiveActivitySession`, `removeLiveActivitySession`,
`uploadImageToS3`, `appleAuthNonce`, `subscriptionPaymentSuccess`. The validator skips such operations (and an
anonymous `getVersions` without `android`). Do not add a field to the list to turn CI green.
A similar `SKIP_ROOTS` lives in `test_contract_smoke.py` (without `subscriptionPaymentSuccess`).

The extractor does not create `backend/contract/v1-compact.txt`, CI does not read it, nothing links to it:
it is not a source of truth.

### 4b. Types (TypeScript)

The source is `schema.graphql` and the app documents; the config is `tools/codegen/codegen.ts`.
```bash
cd tools/codegen && npm ci && npm run generate   # regenerate the types
cd tools/codegen && npm run check                # compare without writing (CI runs generate + git diff instead)
```

The result is `apps/{admin,courier,store}/lib/gql/graphql.ts`
(do not edit by hand). `apps/customer` has no types: it is JavaScript and is not mentioned in `codegen.ts`.

Scanned (`DOCUMENTS` in `codegen.ts`): `admin` and `store` - `lib/apollo/**/*.ts`; `courier` -
`lib/apollo/**/*.ts` and `lib/api/graphql/**/*.ts`. An operation outside these folders gets no types. Types
are built from operations only (`onlyOperationTypes`), so a schema change without a document change
does not change `graphql.ts`. Operations stay as `gql` text in the app (pipeline 4a relies on it) and
are bound to types through `TypedDocumentNode`.

The `scalars` section in `codegen.ts` holds hand-written input shapes: the schema declares them as scalars,
and the generator does not know their structure. An entry must repeat what the parser in `inputs.py` reads;
CI does not compare the two. A scalar without an entry gets the default type.

`apps/{admin,courier,store}/lib/gql/strict.ts` is hand-written and not generated: the `Strict<T>` type
removes nullability from lists and `_id`, because office resolvers do not return `null` in lists.

A courier quirk: it sends `uploadImageToS3`, which is not in the schema (it is in `NOT_IN_V1`),
so the `FieldsOnCorrectTypeRule` rule is turned off for it in `codegen.ts`. For admin and store
the document check stays full.

## 5. The order of changes in one PR

The schema, parser, document, types and contract change in one PR; commit the generated files.

### 5.1. Add a field to a response

1. `backend/apps/api/schema.graphql`: the field in the right type, nullable.
2. `backend/apps/api/serializers.py`: a key in the serializer dict of this type; a private one goes through `_gated`.
3. If an app reads the field: add it to the app's gql document.
4. From `tools/codegen/`: `npm run generate`. From `backend/`: `python tools/extract_enatega_ops.py ../apps contract`, then `python tools/validate_contract.py`.
5. A test for the serializer or the operation in `backend/tests/`.

CI catches: the backend job - `extract_enatega_ops.py --check` (the document changed, the contract was not
regenerated), `validate_contract.py` (the field is not in the schema), `pytest`; the `apps` matrix - the step "GraphQL
types are up to date (tools/codegen)" and `tsc --noEmit`.

### 5.2. Add an operation (query or mutation)

1. `schema.graphql`: the operation in `type Query` or `type Mutation` (ours go in the "Dastras additions" block or `extend type`).
2. A resolver in a module from section 1: `@query.field("name")` or `@mutation.field("name")`, the name as in the schema.
3. If the input is a scalar: section 3 (steps 1-2) and `scalars` in `codegen.ts`.
4. A document in the app, in a folder that the extractor and (for admin, courier, store) `codegen.ts` see.
5. As in 5.1: `npm run generate`, the contract, `validate_contract.py`.
6. A test (section 8). The contract does not cover an operation without a document in an app: it needs its own test.

CI catches: the same as in 5.1, plus `test_contract_smoke.py` runs the operation and fails on
`Internal server error` or "Cannot query field".

### 5.3. Change or add an input shape

1. `schema.graphql`: a new `scalar` (Enatega style) or `input` (our shape).
2. `inputs.py`: a parser and an entry in `PARSERS`; a new key must be optional.
3. `tools/codegen/codegen.ts`, `scalars`: the shape exactly as the parser has it.
4. The resolver reads the cleaned dict, not the raw input.
5. A document in the app, then as in 5.1: `npm run generate`, the contract, `validate_contract.py`.
6. A parser test in `backend/tests/test_arch3_inputs.py` and an operation test.

CI catches: `pytest`, the step "GraphQL types are up to date", `tsc --noEmit`. CI does not check that `scalars`
match the parser: compare by hand.

## 6. How a resolver is built

- A resolver starts with an access check: `ctx(info).require_user()`, `require_rider()`,
  `require_office(perm=None)`, `require_restaurant(...)` (`Ctx` methods in `api/auth.py`;
  `ctx` is from `resolvers/common.py`). Private serializer fields are returned through `_gated`.
- `@guarded` (`common.py`) goes under `@query.field`/`@mutation.field`. It turns
  `CatalogError`, `OrderError`, `OtpError`, `UserError` and Django's `ValidationError` into a `GraphQLError`
  with the code `BAD_USER_INPUT`. A message for the user is `UserError(_("..."))`, a string through `gettext`.
- `extensions.code` values: `UNAUTHENTICATED` (no token or an invalid one), `FORBIDDEN` (no
  role or permission), `BAD_USER_INPUT` (an input error or a business rule).
- `extensions.reason` is optional and names the business rule next to `BAD_USER_INPUT`, so an app can word it
  itself: `OTP_WRONG`, `OTP_EXPIRED`, `OTP_TOO_MANY_ATTEMPTS`, `OTP_TOO_MANY_SENDS`, `RATE_LIMITED`.
  An older server sends none; the app then shows `message`.
- `error_formatter` in `api/views.py`: a `GraphQLError` returns its message as is; any other
  exception is logged and the client gets `Internal server error` (with `DEBUG`, the original text).
  A request that fails parsing or validation gets HTTP 400; a batch of requests is at most `MAX_BATCH = 10`.
- Size limits (`api/limits.py`): depth 10, 300 fields with fragments expanded, 10 root fields; introspection is off
  unless `DEBUG`. A new app operation must fit: `tests/test_sec_limits.py` checks all of `contract/operations.graphql`.
  Codes: `QUERY_TOO_COMPLEX`, `INTROSPECTION_DISABLED`, `GRAPHQL_PARSE_FAILED`, `SUBSCRIPTIONS_ONLY` (websocket).
  Details - [`security.md`](security.md), section 5.
- Pagination (`common.py`): `window(page, limit, offset, default, maximum)` gives `(offset, limit)`,
  `paginate` slices a queryset; wrong numbers are replaced with defaults and do not cause an error.
  Caps: `settings.MAX_PAGE_SIZE` (100), the courier and store order feeds -
  `settings.MAX_FEED_SIZE` (200), office orders - `ORDER_LIMIT` (300) in `office.py`.

## 7. Subscriptions

- Declared in `type Subscription` and `extend type Subscription` in `schema.graphql`; the implementation is
  `resolvers/subscriptions.py` (the `subscription` object, which `schema.py` attaches).
- Each subscription has two functions. `@subscription.source` checks who is listening and yields the messages
  of a channel from `api/pubsub.py`. `@subscription.field` rereads the state from the database and serializes
  only the requested fields (`_selected`, `_materialize`).
- A pub/sub message carries identifiers and `origin` (`new`, `update`, `remove`), not order content.
- Transport is `api/ws.py`: `graphql-transport-ws` and the legacy `subscriptions-transport-ws`;
  the token goes in the `connection_init` payload. Both take subscription operations only.
- A subscription document goes into the contract and `validate_contract.py`; the smoke test does not run subscriptions.
  Realtime details and event publishing are not covered here.

## 8. Contract tests

| File | What it does |
|---|---|
| `backend/tests/contract.py` | Reads `contract/operations.graphql`. `operation(root_field, app=None, name=None)` returns an app document with fragments and without `@client` fields; `all_operations()` returns all |
| `backend/tests/test_contract_smoke.py` | `test_every_app_operation_runs`: runs every app query and mutation with plausible variables under the token of its own app |

The smoke test guarantees: no app document fails with `Internal server error` or is
rejected by the schema (`Cannot query field`, `Unknown`), and more than 100 operations ran. Business errors
("Order not found") are fine; the test does not check that the result is correct.

When you add an operation:

1. First regenerate `contract/`: the test reads the committed `operations.graphql`, not the app sources.
2. If a variable name does not fit the dummy values, add a key to `ids` of the `world` fixture.
3. Write a behavior test: `from .contract import operation as op`, a call through the `api` fixture
   (example: `test_order_flow.py`). For subscriptions: `test_ws_transport.py`, `test_perf_subscriptions.py`.

A full `pytest` needs PostgreSQL with PostGIS in `DATABASE_URL`.

## 9. Office operations
The "Dastras Офис" operations (`officeLogin`, `officeOrders`...), the courier's chat with the office, and `storeMenu`,
`storeStaff` are ours, Enatega has none; they live in the "Dastras additions" blocks and `extend type` in
`schema.graphql`, and the same rules apply. The description is in [`docs/office.md`](../office.md).
