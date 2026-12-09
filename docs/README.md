# Dastras documentation

The table of contents of all documents in the repository. The rules for agents start with
[`CLAUDE.md`](../CLAUDE.md) in the root.

## Overview

| Document | What it covers |
|---|---|
| [README.md](../README.md) | What the project is and the repository map |
| [backend/README.md](../backend/README.md) | Backend: components, running it, a one-command demo, tests |
| [apps/README.md](../apps/README.md) | Apps: running on a phone, differences from Enatega, preparing a build |
| [design/README.md](../design/README.md) | Design: tokens, the kit, style rules |
| [design/screens.md](../design/screens.md) | Screen templates |

## Architecture and contract

| Document | What it covers |
|---|---|
| [architecture/overview.md](architecture/overview.md) | System map: components, data flows, what lives where. Read first |
| [architecture/principles.md](architecture/principles.md) | Twelve principles P1–P12: the rule, the reason, an example in code, how to check |
| [architecture/backend.md](architecture/backend.md) | Backend: Django apps, layers, the order lifecycle, money, Celery tasks, subscriptions |
| [architecture/graphql-contract.md](architecture/graphql-contract.md) | GraphQL contract: what is frozen, the two check pipelines, how to change the API |
| [architecture/apps.md](architecture/apps.md) | The four apps, `@dastras/core` and `@dastras/kit`, session, push, configuration |
| [architecture/decisions/](architecture/decisions/README.md) | ADR 1–12: decisions taken, their reason, cost and the condition to revisit |
| [architecture/security.md](architecture/security.md) | Login, roles and permissions, private fields, limits, file upload, subscriptions, personal data; rules for new code |
| [office.md](office.md) | Courier assignment, office stores, chat, office GraphQL operations, the `apps/admin` app |
| [backend/docs/auth.md](../backend/docs/auth.md) | Access and refresh tokens, rules on the server and in the app |
| [backend/docs/sms-integration.md](../backend/docs/sms-integration.md) | SMS providers of Tajikistan and how they are connected |

## Development

| Document | What it covers |
|---|---|
| [development/code-style.md](development/code-style.md) | Code style: general, Python, TypeScript, the customer app's JavaScript; examples in the repository |
| [development/testing.md](development/testing.md) | Tests: running, fixtures, file prefixes, what must have a test; app tests |
| [development/recipes.md](development/recipes.md) | Ten typical changes step by step: a GraphQL field and mutation, a model, a status-change effect, Celery, push, a variable, a translation, a screen, a token |
| [development/workflow.md](development/workflow.md) | Branches, commits, PRs, the definition of done, how to give a task to an agent |
| [development/i18n.md](development/i18n.md) | How the language is chosen, how to add a string in the backend and in the app, what is checked |

## Rules by folder

Loaded for an agent automatically together with the root `CLAUDE.md` when it works in the folder.

| Document | What it covers |
|---|---|
| [backend/CLAUDE.md](../backend/CLAUDE.md) | Backend commands, where things are, traps |
| [apps/CLAUDE.md](../apps/CLAUDE.md) | App commands, where GraphQL documents and translations live, what not to rename |
| [apps/customer/CLAUDE.md](../apps/customer/CLAUDE.md) | The customer app in JavaScript: minimal edits, the entry point, unused screens |
| [packages/core/CLAUDE.md](../packages/core/CLAUDE.md) | What lives in `@dastras/core`, how it is connected, how to check exports |
| [design/CLAUDE.md](../design/CLAUDE.md) | Tokens and their generation, kit component rules |

## Infrastructure and releases

| Document | What it covers |
|---|---|
| [infrastructure/rules.md](infrastructure/rules.md) | Rules I1–I18: Actions, image, compose, deploy, backups, environment, EAS; known debt |
| [infrastructure/ci.md](infrastructure/ci.md) | What each CI job checks and how to repeat it locally; what CI does not do |
| [infrastructure/environments.md](infrastructure/environments.md) | Five environments, backend and app variables, EAS profiles; what is the same and what differs |
| [infrastructure/runbook.md](infrastructure/runbook.md) | What to do on a failure: symptom, check, action, what not to do |
| [backend/docs/deploy.md](../backend/docs/deploy.md) | Server, startup, backups, monitoring, staging, deploy by tag, rollback, restore |
| [release.md](release.md) | Releasing the mobile apps: versions, EAS, tags, Android permissions |

## Product and operations

| Document | What it covers |
|---|---|
| [plan.md](plan.md) | Pilot launch plan: what is ready, blockers, risks, questions for the owner |
| [city-features.md](city-features.md) | Small-city features: what was added, what to configure, decisions for the owner, limits |
| [backend/docs/feature-status.md](../backend/docs/feature-status.md) | Feature readiness by app (snapshot of December 5, 2026) |
| [backend/docs/office-guide.md](../backend/docs/office-guide.md) | A guide for office staff on working in the admin site |
| [test-week.md](test-week.md) | Test-week scenarios on phones |
| [i18n-review.md](i18n-review.md) | Tajik strings waiting for a native speaker's review |

## History

| Document | What it covers |
|---|---|
| [audit.md](audit.md) | Code audit of December 7, 2026 and the fix plan; all phases are closed. Archive: read it to understand the reason for a decision |

## Machine checks

| What | Where |
|---|---|
| Links and backticked paths in the docs exist | `node scripts/check-doc-links.mjs`, runs in CI |
| Domain apps do not import `apps.api` | `lint-imports` from `backend/`, contract in `backend/.importlinter`, runs in CI |
| Review of changed code against these rules | reviewer agent and hook: [tools/claude/README.md](../tools/claude/README.md) |

Every new document is added to this index in the same PR.
