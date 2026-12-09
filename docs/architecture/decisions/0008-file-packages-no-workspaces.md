# ADR-0008: Shared packages are connected through `file:`, without npm workspaces

Status: Accepted

## Context

The design kit was copied into the four apps by the script `sync.mjs`, and the copies drifted apart (`docs/audit.md`, I9).
The audit proposed npm workspaces or a local package. A local package through `file:` was chosen, "without workspaces —
each app keeps its own lock files and `npm ci`" (`docs/audit.md`, ticket APP-7). The commit message gives the same argument:
each app keeps its own lock files and `npm ci`. The same approach is applied to `@dastras/core`.

## Decision

- In the `package.json` of each of the four apps: `"@dastras/core": "file:../../packages/core"` and
  `"@dastras/kit": "file:../../design/kit"`; npm puts a symlink in `node_modules`.
- There is no root `package.json`, and each app has its own `package-lock.json`.
- Metro connects the packages through `design/kit/metro.js` and `packages/core/metro.js`; the `tsconfig.json`
  of courier, store and admin has `preserveSymlinks: true`.

## Consequences

- A change in `packages/core` or `design/kit` is visible to the app without a reinstall.
- The packages do not build on their own: only an app build shows the error, so a change to the public
  exports is checked in all four apps (`npx tsc --noEmit`, `npx expo export`).
- The packages depend on the app's peer dependencies (`react`, `react-native`, `@apollo/client`, `graphql-ws`).
- Do not copy shared logic between apps (rule 9); put new shared things in core or kit.

## When to revisit

The documents set no conditions.

## Related

- Principles: P12 ([`principles.md`](../principles.md)).
- [`apps.md`](../apps.md), section 2; [`docs/audit.md`](../../audit.md), I9, APP-7.
- [`CLAUDE.md`](../../../CLAUDE.md), rule 9; `design/kit/package.json`, `packages/core/package.json`.
