// node --test tools/claude/review-gate.test.mjs
// Runs the hook against a temporary repository; nothing here touches the real checkout.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), "review-gate.mjs");

function makeRepo(origin = "git@github.com:NazirovJr/delivery.git") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dastras-hook-"));
  const g = (...args) => {
    const r = spawnSync("git", args, { cwd: dir, encoding: "utf8", windowsHide: true });
    assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  g("init", "-q", "-b", "main");
  g("config", "user.email", "t@example.com");
  g("config", "user.name", "t");
  g("config", "remote.origin.url", origin);
  write("backend/apps/orders/services.py", "a = 1\n");
  write("backend/contract/operations.graphql", "query A { a }\n");
  write("docs/readme.md", "r\n");
  g("add", "-A");
  g("commit", "-qm", "init");
  g("update-ref", "refs/remotes/origin/main", "HEAD");
  const run = (event) => {
    const r = spawnSync("node", [HOOK], { input: JSON.stringify({ cwd: dir, hook_event_name: event }), encoding: "utf8", windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
  };
  return { dir, g, write, run, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test("stays silent outside the Dastras repository", () => {
  const repo = makeRepo("https://github.com/someone/else.git");
  try {
    assert.equal(repo.run("SessionStart"), null);
    repo.write("backend/apps/orders/services.py", "a = 2\n");
    assert.equal(repo.run("Stop"), null);
    assert.equal(fs.existsSync(path.join(repo.dir, ".git", "dastras-review-state.json")), false);
  } finally {
    repo.done();
  }
});

test("asks for a review once per new code diff", () => {
  const repo = makeRepo();
  try {
    assert.equal(repo.run("SessionStart"), null);
    assert.equal(repo.run("Stop"), null, "no change, no review");

    repo.write("backend/apps/orders/services.py", "a = 2\n");
    const stop = repo.run("Stop");
    assert.equal(stop.hookEventName, "Stop");
    assert.match(stop.additionalContext, /dastras-code-reviewer/);
    assert.match(stop.additionalContext, /backend\/apps\/orders\/services\.py/);

    repo.write("backend/apps/orders/services.py", "a = 3\n");
    assert.equal(repo.run("Stop"), null, "fixes right after a review are not reviewed again");

    repo.write("backend/apps/orders/models.py", "b = 1\n");
    const gate = repo.run("PreToolUse");
    assert.equal(gate.permissionDecision, "deny");
    assert.match(gate.permissionDecisionReason, /backend\/apps\/orders\/models\.py/);
    assert.doesNotMatch(gate.permissionDecisionReason, /services\.py/, "already reviewed files are not listed again");
  } finally {
    repo.done();
  }
});

test("ignores documents and generated files", () => {
  const repo = makeRepo();
  try {
    repo.run("SessionStart");
    repo.write("docs/readme.md", "changed\n");
    repo.write("backend/CLAUDE.md", "rules\n");
    repo.write("backend/contract/operations.graphql", "query B { b }\n");
    assert.equal(repo.run("Stop"), null);
  } finally {
    repo.done();
  }
});

test("leaves the real index untouched", () => {
  const repo = makeRepo();
  try {
    repo.run("SessionStart");
    repo.write("backend/new_file.py", "x = 1\n");
    repo.run("Stop");
    assert.equal(repo.g("diff", "--cached", "--name-only"), "");
    assert.match(repo.g("status", "--porcelain"), /\?\? backend\/new_file\.py/);
  } finally {
    repo.done();
  }
});
