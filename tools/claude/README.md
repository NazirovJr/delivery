# Code reviewer agent and hook for Claude Code

A reviewer subagent that checks changed code against the repository rules, and a hook that asks the
main session to run it. `.claude/` is ignored by git, so the sources live here and each developer
installs them into their own `~/.claude`.

| File | What it is | Installed to |
|---|---|---|
| `dastras-code-reviewer.md` | Subagent: reads `CLAUDE.md`, `docs/architecture/principles.md` and the documents that match the diff, runs the given `git diff`, answers with `file:line — rule — what is wrong — how to fix`. Read-only | `~/.claude/agents/` |
| `review-gate.mjs` | Hook: compares the code with the tree of the last review and, on a new diff, asks the session to run the subagent | `~/.claude/hooks/dastras/` |
| `review-gate.test.mjs` | Tests of the hook on a temporary repository | not installed |

## Install

From the repository root, in PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME/.claude/agents", "$HOME/.claude/hooks/dastras" | Out-Null
Copy-Item tools/claude/dastras-code-reviewer.md "$HOME/.claude/agents/"
Copy-Item tools/claude/review-gate.mjs "$HOME/.claude/hooks/dastras/"
```

Then add three entries to `hooks` in `~/.claude/settings.json` (replace `<home>` with your home
folder, forward slashes):

```json
{
  "hooks": {
    "SessionStart": [
      { "hooks": [{ "type": "command", "command": "node \"<home>/.claude/hooks/dastras/review-gate.mjs\"" }] }
    ],
    "PreToolUse": [
      { "matcher": "mcp__ccd_turn__wrap_up", "hooks": [{ "type": "command", "command": "node \"<home>/.claude/hooks/dastras/review-gate.mjs\"" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "node \"<home>/.claude/hooks/dastras/review-gate.mjs\"" }] }
    ]
  }
}
```

Keep the entries already there; add these next to them. After changing either file here, copy it
again.

## How the hook behaves

- It works only in a repository whose `origin` is `NazirovJr/delivery`, in all its worktrees, and
  exits at once anywhere else.
- `SessionStart` records the current tree. `PreToolUse` on `mcp__ccd_turn__wrap_up` and `Stop`
  compare the code with the tree of the last review.
- Watched: `backend`, `apps`, `packages`, `design`, `tools`, `scripts`, `.github`. Skipped:
  documents (`*.md`), generated files (`backend/contract`, `backend/locale`, `design/kit/tokens.ts`,
  `apps/*/lib/gql/graphql.ts`) and `package-lock.json`. CI already compares generated files with
  their source.
- Files that came in by merging `origin/main` are not reviewed.
- Fixes made right after a requested review are not reviewed again. Without a new diff no tokens
  are spent: the hook only prints a request, the session runs the subagent.
- State is kept in the git directory of the checkout (`dastras-review-state.json`) and disappears
  with the worktree.

What the hook does not see: commits made outside Claude Code, and code in a subagent's own worktree
until the main session takes it over.

## Test

```bash
node --test tools/claude/review-gate.test.mjs
```

To switch the hook off, remove the entries with `hooks/dastras` from `~/.claude/settings.json`.
