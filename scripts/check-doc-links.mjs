// Checks that relative markdown links and `backticked/paths` in the docs point to existing files.
// Usage: node scripts/check-doc-links.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// Documents about the past: they mention deleted files, so only markdown links are checked.
const HISTORICAL = new Set([
  "docs/audit.md",
  "docs/plan.md",
  "docs/agent-docs-plan.md",
  "backend/docs/feature-status.md",
  "docs/test-week-ru.md",
]);

// Paths a document names on purpose although they do not exist.
const IGNORE = new Set([
  "backend/locale/en", // i18n.md: says there is no en catalog
  "docs/test-week", // workflow.md: example branch name, not a path
]);

const PREFIXES = ["backend/", "apps/", "packages/", "design/", "docs/", "tools/", "scripts/", ".github/"];

const abs = (...p) => path.join(root, ...p);
const exists = (p) => fs.existsSync(p);
const rel = (f) => path.relative(root, f).split(path.sep).join("/");

const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".md")) out.push(p);
  }
  return out;
};
const one = (f) => (exists(abs(f)) ? [abs(f)] : []);
const flat = (dir) =>
  exists(abs(dir)) ? fs.readdirSync(abs(dir)).filter((n) => n.endsWith(".md")).map((n) => abs(dir, n)) : [];
const appDirs = exists(abs("apps"))
  ? fs.readdirSync(abs("apps"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
  : [];

const files = [
  ...new Set([
    ...[
      "CLAUDE.md",
      "README.md",
      "backend/CLAUDE.md",
      "backend/README.md",
      "apps/CLAUDE.md",
      "apps/README.md",
      "packages/core/CLAUDE.md",
      "design/CLAUDE.md",
      "design/README.md",
      ".github/pull_request_template.md",
    ].flatMap(one),
    ...(exists(abs("docs")) ? walk(abs("docs")) : []),
    ...flat("backend/docs"),
    ...appDirs.flatMap((a) => ["CLAUDE.md", "README.md"].flatMap((n) => one(`apps/${a}/${n}`))),
  ]),
];

const findings = [];
let links = 0;
let paths = 0;

for (const file of files) {
  const name = rel(file);
  const docDir = path.dirname(file);
  let fence = false;
  fs.readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      // Fenced blocks hold sample code and commands, not references.
      if (/^\s*(```|~~~)/.test(line)) {
        fence = !fence;
        return;
      }
      if (fence) return;
      // Link syntax inside backticks is an example, not a link.
      const text = line.replace(/`[^`]*`/g, "");
      for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        if (/^(https?:|mailto:|#)/.test(m[1])) continue;
        const target = decodeURIComponent(m[1].split("#")[0].split("?")[0]);
        if (!target) continue;
        links++;
        const full = target.startsWith("/") ? abs(target) : path.resolve(docDir, target);
        if (!exists(full)) findings.push(`${name}:${i + 1}  ${m[1]}`);
      }
      if (HISTORICAL.has(name)) return;
      for (const m of line.matchAll(/`([^`\s]+)`/g)) {
        let t = m[1].replace(/::?[A-Za-z_][\w.]*$/, "").replace(/[.,;:)]+$/, "");
        if (!PREFIXES.some((p) => t.startsWith(p))) continue;
        if (/[*<>{}…$|]/.test(t)) continue;
        t = t.replace(/\/$/, "");
        paths++;
        if (IGNORE.has(t)) continue;
        if (![abs(t), abs("backend", t), path.resolve(docDir, t)].some(exists)) findings.push(`${name}:${i + 1}  ${t}`);
      }
    });
}

console.log(`Checked ${files.length} files, ${links} links, ${paths} paths`);
if (findings.length) {
  console.log(findings.join("\n"));
  console.log(`\n${findings.length} broken reference(s)`);
  process.exit(1);
}
console.log("OK");
