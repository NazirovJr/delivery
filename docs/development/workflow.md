# Workflow

How a change goes from a task to merge. Read this before your first PR and before you give a task to an agent.
Code rules are in [`code-style.md`](code-style.md), tests in [`testing.md`](testing.md), CI in [`../infrastructure/ci.md`](../infrastructure/ci.md).

## Branches

A branch starts from `main` and is named `<type>/<topic>` in Latin letters with hyphens.

| Type | Used for | Examples from the repository |
|---|---|---|
| `feat/` | a new feature | `feat/address-details`, `feat/office` |
| `fix/` | a fix | `fix/timezones`, `fix/ops-hardening` |
| `chore/` | dependencies, configs, maintenance | `chore/dependabot-ignores` |
| `docs/` | documents only | `docs/test-week` |

The history also has other prefixes (`style/finish-kit`, `claude/…`, `dependabot/…`). `dependabot/…` is created by the bot,
do not repeat the others.

## Commit

Format: `Area: what changed and why`, one sentence in English. The reason is needed: from the "what" alone it is unclear
why the change was made. The area is the module or app that changes:

- backend: `Orders`, `API`, `Security`, `Push`, `Ops`, `Backup`, `Compose`, `Contract`, `Tests`, `Backend` (when
  the change is wider than one module);
- apps: `Customer`, `Courier`, `Store`, `Admin`, `Office app`, `Core`, `Kit`, `Maps`, `Apps` (several at once);
- other: `Docs`, `CI`, `Dependabot`.

Add a new area only if there is no suitable one. Examples from `git log`:

- `Orders: auto-assign no longer takes over an order a courier already holds; reassigning is an explicit office action`
- `CI: Node 22 for app jobs (Node 20 has no global WebSocket; graphql-ws client needs one in the admin tests)`
- `Core: export getJwtExpiryTime (customer sign-in crashed on the missing export)`
- `Dependabot: keep the Ubuntu base image on LTS, skip interim releases like 24.10`

The message has no `Co-Authored-By` and no mention of AI: the commit has one author, the repository owner. Remove this line even
if a tool adds it by default.

## Pull request

- One PR, one topic. A change that can be merged separately goes in a separate PR.
- A document is changed in the same PR as the code that changes it. Which document to read before an edit is the table
  "Read before you edit" in the root [`CLAUDE.md`](../../CLAUDE.md).
- The description follows the [template](../../.github/pull_request_template.md): what and why, a checklist, how it was checked.
- The PR title is built like a commit message, in English. Merging is done with a merge commit `Merge pull request #N from …`.

## Definition of done

A PR is ready when everything in the list is done. The same items are checkboxes in the PR template.

1. **Checks are green.** What CI runs and how to repeat it locally: [`ci.md`](../infrastructure/ci.md). Commands for
   the part you changed are in the section "Checks before committing" in the root [`CLAUDE.md`](../../CLAUDE.md) and the nested
   `CLAUDE.md` files: [`backend/`](../../backend/CLAUDE.md), [`apps/`](../../apps/CLAUDE.md),
   [`apps/customer/`](../../apps/customer/CLAUDE.md), [`packages/core/`](../../packages/core/CLAUDE.md),
   [`design/`](../../design/CLAUDE.md). Do not write off a red CI as "someone else's": first find out what fails.
2. **Generated files are regenerated.** Files from the "Generated files" table in the root `CLAUDE.md` are not edited by hand:
   change the source and generate the file again. CI compares them with the source.
3. **The document is updated.** If the change alters behavior described in `docs/`, `README` or `CLAUDE.md`, they are changed
   in the same PR.
4. **The migration is additive and tested.** A migration cannot be rolled back on the server, only a backup can be restored.
   Check `makemigrations --check --dry-run` and applying it to a clean database.
5. **The user-facing string is translated into three languages.** ru, tg, en; on the backend, the English source in `gettext`
   and the translation in `backend/tools/translations.py`.
6. **There is a test where one is required.** Status transition, money, permissions, concurrency, query count, GraphQL input,
   background job: see "What must have a test" in [`testing.md`](testing.md).

## Changing GraphQL

The schema, input parser, codegen, app document and contract change in one PR in a fixed order:
[`graphql-contract.md`](../architecture/graphql-contract.md), section 5. The contract changes only by addition.

## A task for an agent

This section is for a human and for an orchestrator agent; it does not depend on the tool.

- **One ticket, one call.** Do not give a batch of tickets: the boundaries blur and the agent does extra work.
- **In the task:** the ticket number, the definition of done, files and modules if known. Do not retell the conversation history.
- **In parallel** run no more than 3–4 workers and only on independent files.
- **The agent does exactly what is named.** It creates and changes only the named files and does not touch other documents or code.
- **The agent publishes nothing without a request:** it does not push, open a PR, or change GitHub settings.
- **The agent's report:** what was changed (paths), what was checked and with what result, what was not checked and why, deviations
  from the plan. Unchecked work is not passed off as checked.
- **A partial result.** If the agent stopped or goes in circles, do not continue it blindly: read its
  `PROGRESS.md` and give a new narrow task "Next: …".

## When a rule gets in the way

Do not bypass it silently. The rule stays in force until it is changed in the document.

- The violation is unavoidable: record the deviation in the report and in the "Known debt" section of the document where the rule lives.
  For general rules this is "Known debt: do not take as an example" in the root `CLAUDE.md`.
- The rule is outdated or wrong: propose a document change in a separate `docs/…` PR with the reason.

## Merging

One thing is visible in the repository: CI (`.github/workflows/ci.yml`) runs on every `pull_request`, and on `push` to `main`
and `v*` tags it also builds the backend image. The `Lint` step for `courier` and `store` does not give a red status.
Which checks are required for merge and whether a review is needed is not described in the repository: these are branch protection settings
on GitHub (see [`ci.md`](../infrastructure/ci.md), "What does not block"). Do not merge a PR with a red CI, even if protection
does not require it.
