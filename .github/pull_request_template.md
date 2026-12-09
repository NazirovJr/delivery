## What and why

<!-- 1-3 sentences: what changes and why. -->

## Definition of done

Details: docs/development/workflow.md

- [ ] One topic per PR; the title reads like a commit message ("Area: what and why")
- [ ] CI is green (checks for the touched part: docs/infrastructure/ci.md and the nested CLAUDE.md)
- [ ] Generated files are regenerated (table in the root CLAUDE.md)
- [ ] Docs are updated in this PR
- [ ] Migrations only add, and apply on a clean database
- [ ] New user-facing strings exist in ru, tg and en
- [ ] Required tests exist: status transitions, money, permissions, concurrency, query counts (docs/development/testing.md)
- [ ] GraphQL change only adds and follows docs/architecture/graphql-contract.md, section 5
- [ ] Commits have no Co-Authored-By or AI mentions

## How it was checked

<!-- Commands run and results; what was not checked and why. -->
