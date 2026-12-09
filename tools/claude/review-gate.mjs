// Claude Code hook: asks the main session to run the dastras-code-reviewer subagent on code changed since the last review.
// SessionStart records the starting tree; PreToolUse(wrap_up) and Stop compare against it. Exits at once outside this repo.
// The hook itself spends no tokens and never blocks twice on the same diff.
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const ORIGIN = /[/:]NazirovJr\/delivery(\.git)?\/?$/i;
const ROOTS = ["backend", "apps", "packages", "design", "tools", "scripts", ".github"];
// Generated files are compared with their source in CI; documents are not code.
const EXCLUDES = [
  ":(exclude)backend/contract",
  ":(exclude)backend/locale",
  ":(exclude)design/kit/tokens.ts",
  ":(exclude,glob)apps/*/lib/gql/graphql.ts",
  ":(exclude,glob)**/package-lock.json",
  ":(exclude,glob)**/*.md",
];
const CODE = /\.(py|ts|tsx|js|jsx|mjs|cjs|graphql|ya?ml|sh)$|(^|\/)(Dockerfile|Caddyfile|eas\.json)$/;
const MAX_FILES_IN_PROMPT = 40;

function git(cwd, args, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_PREFIX"]) delete env[key];
  if (!extraEnv.GIT_INDEX_FILE) delete env.GIT_INDEX_FILE;
  const r = spawnSync("git", args, { cwd, env, encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, out: (r.stdout ?? "").trim() };
}

const gitPath = (cwd, name) => git(cwd, ["rev-parse", "--path-format=absolute", "--git-path", name]).out;

// Tree of the working directory including untracked files, built on a copy of the index so the real one is untouched.
function snapshotTree(topLevel, pathspec) {
  const tmp = gitPath(topLevel, `dastras-review-index-${process.pid}`);
  const env = { GIT_INDEX_FILE: tmp };
  try {
    fs.copyFileSync(gitPath(topLevel, "index"), tmp);
    if (!git(topLevel, ["add", "-A", "--", ...pathspec], env).ok) return null;
    const r = git(topLevel, ["write-tree"], env);
    return r.ok ? r.out : null;
  } catch {
    return null;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function changedFiles(cwd, from, to, pathspec) {
  const r = git(cwd, ["diff", "--name-only", "--no-renames", "-z", from, to, "--", ...pathspec]);
  return r.ok ? r.out.split("\0").filter(Boolean) : null;
}

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    return null;
  }
}

const input = readInput();
const cwd = input?.cwd;
if (!cwd || !fs.existsSync(cwd)) process.exit(0);
const origin = git(cwd, ["config", "--get", "remote.origin.url"]);
if (!origin.ok || !ORIGIN.test(origin.out)) process.exit(0);

const topLevel = git(cwd, ["rev-parse", "--show-toplevel"]).out;
const stateFile = gitPath(cwd, "dastras-review-state.json");
if (!topLevel || !stateFile) process.exit(0);

// `git add` fails on a pathspec that matches nothing, which would silently disable the gate.
const roots = ROOTS.filter((p) => fs.existsSync(`${topLevel}/${p}`));
if (!roots.length) process.exit(0);
const PATHSPEC = [...roots, ...EXCLUDES];

const readState = () => {
  try {
    return JSON.parse(fs.readFileSync(stateFile, "utf8"));
  } catch {
    return null;
  }
};
const saveState = (tree, pending) => fs.writeFileSync(stateFile, JSON.stringify({ tree, pending }));

const tree = snapshotTree(topLevel, PATHSPEC);
if (!tree) process.exit(0);
const state = readState();

if (input.hook_event_name === "SessionStart" || !state) {
  if (!state) saveState(tree, false);
  process.exit(0);
}
if (input.hook_event_name === "Stop" && input.background_tasks?.length) process.exit(0);
if (tree === state.tree) {
  if (state.pending) saveState(tree, false);
  process.exit(0);
}
// Fixes made right after a requested review are not reviewed again, or the review would loop while it finds anything.
if (state.pending) {
  saveState(tree, false);
  process.exit(0);
}

const mergeBase = git(cwd, ["merge-base", "HEAD", "origin/main"]).out;
const sinceReview = changedFiles(topLevel, state.tree, tree, PATHSPEC);
const sinceBase = mergeBase ? changedFiles(topLevel, `${mergeBase}^{tree}`, tree, PATHSPEC) : null;
const inBranch = sinceBase ? new Set(sinceBase) : null;
// The intersection drops files that arrived by merging main.
const files = (sinceReview ?? []).filter((f) => CODE.test(f) && (!inBranch || inBranch.has(f)));
if (!files.length) {
  saveState(tree, false);
  process.exit(0);
}
saveState(tree, true);

const listed = files.slice(0, MAX_FILES_IN_PROMPT).join("\n");
const more = files.length > MAX_FILES_IN_PROMPT ? `
… and ${files.length - MAX_FILES_IN_PROMPT} more` : "";
const message =
  `Code has changed and has not been reviewed against the repository rules yet. Run the subagent Agent(subagent_type="dastras-code-reviewer", model="sonnet") and give it:
` +
  `git diff ${state.tree} ${tree} -- <files>
folder: ${topLevel}
files:
${listed}${more}
` +
  `If this session has no such agent, run general-purpose with model="sonnet" and ask it to follow tools/claude/dastras-code-reviewer.md.
` +
  `Check every finding against the code yourself. Fix a confirmed one only if the fix belongs to the task already agreed; ` +
  `show the rest to the user in the final message without fixing. If there are no violations, say so in one sentence.`;

if (input.hook_event_name === "PreToolUse") {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: `Review first, then wrap_up. ${message}` } }));
} else {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "Stop", additionalContext: message } }));
}
