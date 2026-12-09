# Plan: documentation and rules for agents

Date: 9 December 2026. Snapshot: `main` at commit `25e2dad`.

This is a plan, not the documents themselves. It answers four questions: which files will appear,
what each one says, in what order to write them, and how to keep them from going stale.
The rules in section 5 are taken from the code, not invented: next to each one is the file
where it is already followed.

## 1. The end result

- An agent that opens the repository for the first time understands from one root file what lives where,
  which commands to run before a commit, and which ten rules must not be broken.
- Working in `backend/` or `apps/`, it automatically gets the rules of that part
  (a nested `CLAUDE.md`), not all the project rules at once.
- Architecture, infrastructure and recipes for typical tasks live in `docs/` and are read
  by link when needed.
- Every rule is numbered, so that a reviewer (a person or an agent) can refer to it.
- What a machine can check is checked by CI, not by text.

## 2. Principles: how to write rules for agents

1. **Short and imperative.** "Change the order status only through `orders/services.py`",
   not a paragraph on the importance of consistency. Limits: the root `CLAUDE.md` up to 120 lines,
   a nested one up to 80, a document in `docs/` up to 250.
2. **A rule has a reason and a way to check it.** One line of "why" (what will break)
   and one of "how to check" (a command, a test or a sample file). An agent will break a rule
   without a reason in the first non-standard case.
3. **A link to code instead of a copy of code.** A sample is a file path and a function name.
   Code copied into a document goes stale first.
4. **One fact lives in one place.** Other documents link to it. Versions, lists
   of environment variables and commands are not duplicated between the README and the rules.
5. **Progressive disclosure.** The root file is a map and the most dangerous things. Details are
   in nested files and `docs/`, with an explicit condition "read when you touch X".
6. **Only the current state.** History ("it used to be this way, then it was fixed") is in
   `docs/audit.md` and git. It is not in the rules.
7. **Do not describe what is visible from the code and what the linter catches.** Rules are needed
   for what is not visible: layer boundaries, order of steps, contract compatibility, money.
8. **Known debt is recorded separately.** If the code breaks a rule in places, the rule
   stays, and the violations are listed as "do not copy". Otherwise an agent will take
   a bad example as a model.
9. **Commands are checked.** Every command in a document was run by the author. An unchecked one
   is marked explicitly.
10. **A document changes in the same PR as the code.** This is an item of the definition of done.

The owner's personal rules (commits without traces of AI, comments, Serena, subagents) already
live in the global `~/.claude/CLAUDE.md`. They are not copied into the project files.

## 3. What exists now

The table describes the state before the work. The cleanup was done by ticket DOC-15; `feature-status.md` was left as
a dated snapshot.

| Document | State | What to do |
|---|---|---|
| `README.md` | 6 lines, does not mention `apps/admin`, `packages/`, `design/`, `tools/` | Update: a repository map and a link to `docs/README.md` |
| `backend/README.md` | Useful, but outdated: "14 tests" (now 323 in 38 files), a status from 5 December, the resolver list has no `office.py` and `store_menu.py` | Update, remove the status and the counters |
| `backend/docs/deploy.md` | Current, detailed | Leave in place, link from the infrastructure rules |
| `backend/docs/auth.md` | Current | Leave, link from `security.md` |
| `backend/docs/feature-status.md` | A snapshot from 5 December | Update or merge into `docs/plan.md` |
| `backend/docs/enatega-app-changes.md` | 25 lines, a pointer stub | Delete, move the link |
| `backend/docs/sms-integration.md`, `office-guide-ru.md` | Reference for people | Leave |
| `apps/README.md` | The table has three apps out of four | Update |
| `apps/{customer,courier,store}/README.md` | Enatega text: "Expo SDK 53", "Enatega Rider App" | Rewrite in 15–20 lines each or delete in favor of `apps/README.md` |
| `apps/courier/AUDIT-REMEDIATION-*.md`, `apps/customer/QUAL-012_BACKEND_INSTRUCTIONS.md` | Enatega leftovers | Delete |
| `design/README.md` | Says "three apps" | Fix |
| `docs/plan.md`, `audit.md`, `office.md`, `release.md`, `test-week-ru.md`, `i18n-review.md` | Current | Leave; mark `audit.md` as an archive |
| `CLAUDE.md`, architecture documents, development rules, ADRs, PR template | None | Write (sections 4–5) |

## 4. Target structure

```
CLAUDE.md                          root: map, main rules, commands, where to go next
backend/CLAUDE.md                  backend rules
apps/CLAUDE.md                     shared rules of the four apps
apps/customer/CLAUDE.md            differences of the customer app (JS, React Navigation, own checks)
packages/core/CLAUDE.md            what may and may not go into @dastras/core
design/CLAUDE.md                   tokens, kit, what is generated
docs/
  README.md                        table of contents of all documents
  architecture/
    overview.md                    the whole system: parts, links, data flows
    principles.md                  numbered principles (P1…)
    backend.md                     Django apps, layers, order, money, events
    graphql-contract.md            schema, Enatega contract, codegen, order of change
    apps.md                        the four apps, core, kit
    security.md                    login, roles, permissions, private fields, limits
    decisions/                     ADRs: 0001-….md
  development/
    workflow.md                    branches, commits, PRs, definition of done
    code-style.md                  Python and TypeScript/JS
    testing.md                     what and how to test
    i18n.md                        strings in the backend and the apps
    recipes.md                     step-by-step recipes for typical tasks
  infrastructure/
    rules.md                       rules for Docker, compose, CI, deploy, secrets
    ci.md                          what each job checks and how to repeat it locally
    environments.md                dev, demo, CI, staging, prod; a table of variables
    runbook.md                     what to do on a failure
```

Why it is this way:

- Claude Code loads nested `CLAUDE.md` files by itself when it works in that folder.
  Path-bound rules in `.claude/rules/` do not fit: `.claude/` is in `.gitignore`.
- Infrastructure is spread over `backend/deploy`, `backend/docker-compose*.yml` and
  `.github/`, and there is no common folder. So its rules live in `docs/infrastructure/rules.md`,
  and the root and backend `CLAUDE.md` require reading them before editing those files.
- Existing documents do not move: code, CI and other documents already link to
  `backend/docs/deploy.md` and `docs/release.md`.
- Separate `CLAUDE.md` files for courier, store and admin are not needed: they are built the same way
  (expo-router, TypeScript, NativeWind). The customer app differs a lot and needs its own.

## 5. Contents of the documents

### 5.1 `CLAUDE.md` (root)

Sections: what the project is (3 lines); the repository map; the main rules; a table
"you touch X, read Y"; commands before a commit by part; a list of generated files.

Main rules (a draft, 12 of them):

1. GraphQL names are frozen by the Enatega contract: `_id`, typos (`Bussiness`,
   `Availablity`), status strings, the coordinate order `[lng, lat]`. The contract
   may only be changed by adding.
2. The order status is changed only through the functions of `backend/apps/orders/services.py`.
   A direct `order.save()` skips the lock, the event and the wallet entry.
3. Money is `Decimal` with rounding through `q()`; `float` only in the serializer on output.
   Amounts from the app are ignored, the server computes them itself.
4. Push, SMS and publishing to Redis go after the transaction commit through
   `orders/events.py` and Celery. There are no network calls in a request.
5. Generated files are not edited by hand (the list is in section 5.5).
6. A GraphQL change is one PR with five steps (section 5.5).
7. A new user-facing string is added at once in three languages (ru, tg, en) in
   the app and through `gettext` on the backend.
8. Secrets only in environment variables. A new variable is an edit of
   `settings.py`, `.env.example` and `docs/infrastructure/environments.md`.
9. Shared app logic lives in `@dastras/core`, shared UI in `@dastras/kit`.
   `console.*` is forbidden, use `logger` from core.
10. Storage keys, the push channel id and native resource names with `enatega` in the name
    are not renamed: already installed apps depend on them.
11. Access is checked by the `Ctx.require_*` methods in the resolver, and private fields are returned
    only by the "private" serializer.
12. Migrations are additive only and forward only; before a deploy, a backup and a restore
    check.

### 5.2 `docs/architecture/overview.md` and `principles.md`

`overview.md`: a diagram of the parts (4 apps → Caddy → uvicorn → PostGIS, Redis, Celery
worker and beat → Expo push, SMS, Google Maps), the path of one order from the cart to the entry
in the wallet, the path of an event to the screen (commit → pub/sub with an id → the subscriber rereads
from the database), a "folder → responsibility" map.

`principles.md` is a set of numbered principles. A draft set:

| No. | Principle | Where it is already followed |
|---|---|---|
| P1 | A resolver is thin: parse the input, call a service, serialize | `resolvers/customer.py: resolve_place_order` |
| P2 | Business rules in the `services.py` of their app, errors as their own class (`OrderError`, `CatalogError`) | `orders/services.py`, `catalog/services.py` |
| P3 | A state change is in `transaction.atomic` and under `select_for_update` | `orders/services.py: _locked` |
| P4 | Side effects go after the commit and do not fail the request | `orders/events.py: order_changed` |
| P5 | Repeating a request is safe: an idempotency key, `get_or_create` in the journal | `Order.idempotency_key`, `delivery/wallet.py: _entry` |
| P6 | Money is written to the `WalletEntry` journal in the same transaction as the event | `wallet.record_delivery` |
| P7 | The GraphQL contract is the system boundary; the server does not trust the client | `tests/test_contract_smoke.py` |
| P8 | Domain apps do not import `apps.api` | Broken in 5 places, see section 6 |
| P9 | The event holds only an id; the subscriber reads the data itself, with a permission check | `api/pubsub.py`, `resolvers/subscriptions.py` |
| P10 | Configuration from the environment; an unsafe value outside `DEBUG` fails the start | `config/settings.py: _require_secret` |
| P11 | The resolver checks access, private data is returned through `_gated` | `api/auth.py: Ctx.require_*`, `api/serializers.py: _gated` |
| P12 | Shared app code is in a package, generated files are checked in CI | `packages/core`, `design/kit`; `ci.yml`: contract, codegen, tokens |

### 5.3 `docs/architecture/backend.md` and `backend/CLAUDE.md`

`backend.md`:

- A table of Django apps: `accounts`, `core`, `catalog`, `orders`, `delivery`,
  `support`, `api`: responsibility, main models, whom it imports.
- Layers and what goes where: model (fields, FSM transitions, `clean`), service, events,
  Celery task, resolver, serializer, admin. The admin calls the same services.
- The order lifecycle: states, who makes which transition, what happens at each.
- Money: the journal, earnings formulas, cash on hand, refunds, payouts.
- Background tasks: the retry policy, the static beat schedule, why reminders are swept
  once a minute (timers live only in Redis).
- Real time: websocket, two protocols, the subscription limit, a fallback broker without Redis.

`backend/CLAUDE.md` is a digest for hands-on work:

- Commands: install, migrations, `compilemessages`, tests, `ruff check .`, migration
  check, contract regeneration.
- Imports inside a function where there would otherwise be a cycle (`orders` ↔ `delivery`): do not "fix".
- GraphQL input is declared as scalars and parsed in `api/inputs.py`; user errors
  are wrapped by `@guarded`.
- Pagination only through `common.window()` and `paginate()` with the shared ceilings.
- The client IP only from `REMOTE_ADDR`; do not read the `X-Forwarded-For` header.
- A new model with money or permissions is registered in auditlog (`core/apps.py`).
- Translations: edit the dictionary in `tools/translations.py`, the `.po` files are generated.
- `ruff format` is not configured: do not reformat in bulk.
- Tests need a real PostGIS, SQLite does not work.

### 5.4 `docs/architecture/apps.md`, `apps/CLAUDE.md`, packages

`apps.md`:

- A table of the four apps: language, navigation, styles, tests, specifics.

| App | Language | Navigation | Styles | Tests |
|---|---|---|---|---|
| customer | JS | React Navigation 7 | StyleSheet | none |
| courier | TS strict | expo-router | NativeWind | jest |
| store | TS strict | expo-router | NativeWind | jest |
| admin ("Dastras Офис") | TS | expo-router | NativeWind | jest |

- How `@dastras/core` and `@dastras/kit` are connected: a `file:` dependency, Metro helpers,
  `preserveSymlinks`. There are no workspaces, each app has its own `package-lock.json`.
- Apollo: one `createApolloClient` factory in core (timeouts, retry only for
  queries, token refresh, graphql-ws). The app passes only its own settings.
- Session: tokens in SecureStore, a shared `lockKey` for the client and the background location task.
- Push: the `new-order` channel and the `beep3.mp3` sound must match the backend.
- Configuration: `EXPO_PUBLIC_API_URL`, a release build failing without https, the maps key.

`apps/CLAUDE.md`: commands (`npm ci`, `npx tsc --noEmit`, `npm run lint:console`,
`npm test`, `npx expo export --platform android`); where the GraphQL documents are in each
app; a new operation requires regenerating types and the contract; a translation key
is added in three files; colors come from the kit, not a new hex; a glossary of names
(`restaurant` = store, `rider` = courier) and what not to rename.

`apps/customer/CLAUDE.md`: JS without types and without tests, so edits are minimal and
checked by building the bundle; `patch-package` and the `patches/` folder; the email and Google
login screens are registered but not used; `Checkout.js` is not split.

`packages/core/CLAUDE.md`: core has no UI screens and no dependency on a specific
app; core's GraphQL operations are in `apollo/operations.ts` (the contract extractor
walks `packages/core`, see `architecture/graphql-contract.md`, section 4a); a change of the public export is checked by building all four.

`design/CLAUDE.md`: the source is `tokens.json`, `kit/tokens.ts` is generated by the command
`node design/gen-tokens.mjs`; differences for React Native are in the generator's `rnOverrides`;
labels in kit components are required props; the rules from `design/README.md`.

### 5.5 `docs/architecture/graphql-contract.md`

The most important document for daily work: here a mistake breaks CI or the apps.

Generated files:

| File | Source | Command |
|---|---|---|
| `backend/contract/*` | gql documents in `apps/` and `packages/core` | `cd backend && python tools/extract_enatega_ops.py ../apps contract` |
| `apps/{admin,courier,store}/lib/gql/graphql.ts` | `backend/apps/api/schema.graphql` and the app documents | `cd tools/codegen && npm ci && npm run generate` |
| `design/kit/tokens.ts` | `design/tokens.json` | `node design/gen-tokens.mjs` |
| `backend/locale/*/django.po` | `backend/tools/translations.py` | `python tools/translations.py && python manage.py compilemessages --ignore=.venv` |

The order of a GraphQL change (one PR):

1. `backend/apps/api/schema.graphql`.
2. If the input changed, the parser in `backend/apps/api/inputs.py`.
3. If the input changed, the shape in `tools/codegen/codegen.ts`, section `scalars`.
4. The document in the app, then regenerate the types.
5. Regenerate the contract and run `python tools/validate_contract.py`.

Also in the document: what an "additive" change is; the `NOT_IN_V1` list; why input is
scalars; office operations that Enatega does not have (`docs/office.md`); the customer app without types.

### 5.6 `docs/architecture/security.md`

Login (OTP for the customer, login and password for the others, throttling); JWT and token
refresh (a link to `backend/docs/auth.md`); office roles and permission groups (`core/roles.py`);
public and private serializers; file upload; request limits; CORS; what counts as
personal data and how account deletion works; rules for new
code: every resolver starts with `require_*`, every admin action checks the permission.

### 5.7 `docs/development/`

- `workflow.md`. Branches `feat/`, `fix/`, `chore/`, `docs/`. The commit message is as in
  the history: "Area: what changed and why" in one sentence in English
  (`Orders: auto-assign no longer takes over an order a courier already holds`).
  One PR, one topic. Definition of done: tests and lint are green, generated files are
  updated, the document is fixed, the migration is checked. A ticket for `ticket-worker`: number,
  criteria, files. Plus `.github/pull_request_template.md` with this list.
- `code-style.md`. Python: 120 characters, the ruff rule set, short "why" comments,
  source strings in English in `gettext`. TS: strict, no `any` in new code, operation types
  from `lib/gql`, no new inline hex. Customer JS: the style of the existing file.
- `testing.md`. Fixtures from `tests/conftest.py`, the `Api` client, no factories. File prefixes
  (`test_ord_`, `test_sec_`, `test_perf_`, `test_arch`). What must have a test:
  a status transition, money, permissions, concurrency, query count. A coverage threshold of 87%.
  Apps: pure functions with jest; a screen with a bundle build.
- `i18n.md`. Backend: the `X-App-Language` header, `gettext`, the translation dictionary.
  Apps: where the files are, the key style in each (it differs across the three apps),
  `node scripts/check-i18n.mjs`. Tajik is machine-written: new strings go to `docs/i18n-review.md`.
- `recipes.md`. Step by step, with a list of files and commands: add a field to GraphQL; add
  a mutation with a service and a test; add a model and a migration; add a side effect to
  a status change; add a Celery task; add a push; add an environment variable;
  add a translation string; add a screen in courier/store/admin; add a design token.

### 5.8 `docs/infrastructure/`

`rules.md` is a set of numbered rules (I1…). A draft set from the current configuration:

| No. | Rule | Where it is now |
|---|---|---|
| I1 | GitHub Actions are pinned by SHA with a version comment; `permissions` are minimal | `ci.yml` |
| I2 | Image: an unprivileged user, exact dependency versions, no secrets in the image | `Dockerfile`, `.dockerignore` |
| I3 | The base image and framework majors are updated by hand; Ubuntu only LTS | `dependabot.yml` |
| I4 | Every compose service has a healthcheck, `mem_limit`, log rotation, `restart` | `docker-compose.yml` |
| I5 | Migrations are a separate one-shot service; `web` and `worker` start after it | the `migrate` service |
| I6 | Exactly one `beat` | compose, `deploy.md` |
| I7 | Redis with AOF and `noeviction`: the queue matters more than memory | the `redis` service |
| I8 | Port 8000 is not published outside; proxy headers are trusted only from Caddy | `FORWARDED_ALLOW_IPS` |
| I9 | Deploy: the image tag is the SHA of a green `main`, staging first, then production | `deploy.md` |
| I10 | Before every deploy, a backup and `restore_check.sh`; a backup without an off-server copy is considered incomplete | `deploy/backup.sh` |
| I11 | Scripts and configs for Linux are stored with LF | `.gitattributes` |
| I12 | A new environment variable is described in `.env.example` with a safe default | `.env.example` |
| I13 | A change of compose or Caddy is checked by the `docker` job (a full order over HTTPS) | `ci.yml` |
| I14 | An app release is the tag `<app>-v<version>`; the `v*` tag builds the backend image | `docs/release.md` |
| I15 | EAS manages the build number; the API address and keys are in EAS environments, not in code | `eas.json` |

`ci.md`: a table job → what it checks → how to run it locally; what does not block
(lint of courier and store); what CI does not do (native builds).

`environments.md`: five environments (local, demo, CI, staging, prod) and how they differ;
one table of backend and app variables: name, where it is read, whether it is required.

`runbook.md`: symptom → check → action. `/health` is red; orders are stuck;
push or SMS are not going out; `migrate` failed; the disk is full; rolling back a version; restoring
from a backup (a link to `deploy.md`, without copying).

### 5.9 ADRs (`docs/architecture/decisions/`)

Format: context, decision, consequences, status; up to 40 lines. The decisions are already made and
scattered across `docs/plan.md` and `backend/README.md`; they need to be gathered:

1. Enatega apps (MIT) and our own backend for their contract.
2. Django + Ariadne, the schema in SDL, input as scalars.
3. The order as a finite state machine, transitions only through services.
4. The `WalletEntry` journal instead of computing the wallet on the fly.
5. Redis pub/sub and graphql-ws; the event holds only an id.
6. Login by SMS code, a short JWT and a rotating refresh token.
7. One server: compose and Caddy.
8. Packages through `file:` without workspaces.
9. Cash only in the pilot.
10. Delivery cost by a straight line.
11. A static beat schedule and sweeping timers once a minute.
12. A Google Maps proxy on the server; OSM in the admin.

## 6. What was found during the study and needs a decision before writing the rules

A rule cannot be written while it is unclear what counts as the norm. For each item a
decision is needed: fix the code or record it as known debt.

| No. | Finding | Proposal |
|---|---|---|
| D1 | Domain apps import the API layer: `orders/events.py`, `delivery/services.py`, `delivery/office_chat.py` (`pubsub`), `core/maps.py` (`client_ip`), `accounts/signals.py` (`drop_session_state`) | Record P8 as the goal, put these five imports on a whitelist, forbid new ones by a check (section 7). Moving `pubsub` to `core` is a separate ticket after the pilot |
| D2 | Push texts in `orders/events.py` are hardcoded in Russian, bypassing `gettext` | A ticket for the code; in `i18n.md` a rule and a debt note |
| D3 | The customer app has no tests, no types and no `lint` script | Debt; in `apps/customer/CLAUDE.md` a rule of minimal edits |
| D4 | Lint in courier and store does not block CI | Debt with a ticket; new files must pass lint |
| D5 | Colors are copied by hand in `tailwind.config.js` of three apps, `courier/lib/utils/constants/colors.ts`, `customer/src/utils/themeColors.js` | A rule "no new hex"; generating tailwind colors from tokens is a separate ticket |
| D6 | `.nvmrc` says Node 20.16, CI uses Node 22 | Done in DOC-15: `.nvmrc` is `22` |
| D7 | No formatter and no type check for Python, no pre-commit | Record as is; turning on `ruff format` is a separate decision (a big diff) |
| D8 | `.npmrc legacy-peer-deps` exists in customer, store, admin and not in courier | Check whether the difference is needed, and align |
| D9 | Package names from Enatega: `enatega-full-app`, `mobile-architecture`, `enatega-store-app` | Done in DOC-15: `dastras-customer-app`, `dastras-courier-app`, `dastras-store-app` |
| D10 | Outdated READMEs and documents (section 3) | Ticket DOC-14 |

## 7. What to check by machine

Each check replaces a rule in the text. All of these are separate tickets after the
main set of documents, in descending order of value:

1. **Links in documents.** A script in CI: every file path mentioned in `CLAUDE.md`
   and `docs/**` exists. This is the main defense against going stale.
2. **Backend layer boundaries.** `import-linter`: domain apps do not import
   `apps.api`, with the whitelist from D1.
3. **A reviewer agent.** `dastras-code-reviewer` modeled on `sirius-code-reviewer`: reads
   `principles.md`, `code-style.md`, `infrastructure/rules.md`, gets `git diff`,
   and answers with a list "file:line — rule — what is wrong". It lives in `~/.claude/agents/`,
   because `.claude/` in the repository is ignored.
4. **A PR template** with the definition of done.
5. **Lint of courier and store as blocking** after the old errors are fixed.

## 8. Tickets and order

One ticket is one `ticket-worker` call, no more than 3–4 at once. Common criteria of
done for each: the file is within the line limit; every claim about the code is
checked against the code, a rule has a path to a sample; commands are run or marked as
unchecked; nothing is duplicated from another document; `docs/README.md` is updated.

| Ticket | What | Depends on |
|---|---|---|
| DOC-1 | The root `CLAUDE.md`, `docs/README.md`, an update of the root `README.md` | the decisions of section 10 |
| DOC-2 | `architecture/overview.md`, `principles.md` | DOC-1 |
| DOC-3 | `architecture/backend.md` | DOC-1 |
| DOC-4 | `architecture/graphql-contract.md` | DOC-1 |
| DOC-5 | `architecture/apps.md` | DOC-1 |
| DOC-6 | `architecture/security.md` | DOC-3 |
| DOC-7 | `backend/CLAUDE.md`, `development/code-style.md` (Python), `testing.md` | DOC-2, DOC-3 |
| DOC-8 | `apps/CLAUDE.md`, `apps/customer/CLAUDE.md`, `packages/core/CLAUDE.md`, `design/CLAUDE.md`, the TS section in `code-style.md` | DOC-5 |
| DOC-9 | `development/workflow.md`, the PR template | DOC-1 |
| DOC-10 | `development/i18n.md` | DOC-5 |
| DOC-11 | `development/recipes.md` | DOC-4, DOC-7, DOC-8 |
| DOC-12 | `infrastructure/rules.md`, `ci.md` | DOC-1 |
| DOC-13 | `infrastructure/environments.md`, `runbook.md` | DOC-12 |
| DOC-14 | ADRs 1–12 | DOC-2 |
| DOC-15 | Cleanup of the outdated (section 3), aligning Node and package names (D6, D9) | DOC-8 |
| DOC-16 | Link check in CI | all documents |
| DOC-17 | The reviewer agent and a hook | DOC-2, DOC-7, DOC-12 |
| DOC-18 | `import-linter` with a whitelist | DOC-2 |

Waves: DOC-1 → (DOC-2, 3, 4, 5) → (DOC-6, 7, 8, 12) → (DOC-9, 10, 13, 14) →
(DOC-11, 15) → (DOC-16, 17, 18).

Done: DOC-1…18. The reviewer agent and the hook are in `tools/claude/`; the owner installs them in `~/.claude`.

After each wave, a short check by the owner: the rules must match
how he wants the code to be written, not only how the code is written now.

## 9. How to maintain

- A code change that changes a rule, a command or a schema edits the document in the same PR.
- The link check in CI (DOC-16) catches renames and deletions.
- A violation found in review twice becomes a rule or a check.
- A rule that a machine started to catch is removed from the text.
- Once a quarter, check `CLAUDE.md` against the code: delete what is outdated, do not add on top.

## 10. Owner's decisions

| No. | Question | Default proposal |
|---|---|---|
| 1 | The language of the rules and architecture documents | English for all documentation (owner's decision, 9 December 2026); the earlier default was Russian. Names, commands and commit messages are English |
| 2 | `CLAUDE.md` or `AGENTS.md` | `CLAUDE.md`. If other tools appear, `AGENTS.md` as the source and `CLAUDE.md` with a one-line import |
| 3 | The findings of section 6: fix or record as debt | Before the pilot, record as debt, except D6, D9, D10 (cheap and without risk) |
| 4 | Whether a reviewer agent with a hook is needed, as in sirius-video | Yes, after the documents settle (DOC-17) |
| 5 | Whether to turn on `ruff format` and pre-commit | Not now: a big diff before the pilot |
