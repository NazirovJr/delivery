// Checks that ru/tg/en have the same keys in every app (nested keys are flattened).
// Usage: node scripts/check-i18n.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps");
const LANGS = ["ru", "tg", "en"];

// app -> [directory with ru/tg/en files, extension, extra per-language files (merged in)]
const APPS = {
  customer: { dir: "translations", ext: "js", extra: "support.js" },
  courier: { dir: "languages", ext: "js" },
  store: { dir: "languages", ext: "js" },
  admin: { dir: "languages", ext: "ts" },
};

// tg files spread ru as a fallback: strip it so only keys that are really translated count.
// The files are plain `export const x = {...}` objects; run them with the module syntax stripped.
const load = (file, exportName) => {
  const src = fs
    .readFileSync(file, "utf8")
    .replace(/^import .*$/gm, "")
    .replace(/^\s*\.\.\.ru,\s*$/gm, "")
    .replace(/^export type .*$/gm, "")
    .replace(/export const (\w+)(\s*:\s*[\w<>]+)?\s*=/g, "exports.$1 =")
    .replace(/\bas const\b/g, "");
  const sandbox = { exports: {} };
  vm.runInNewContext(src, sandbox, { filename: file });
  return sandbox.exports[exportName];
};

const flatten = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );

let failed = false;
for (const [app, { dir, ext, extra }] of Object.entries(APPS)) {
  const base = path.join(root, app, dir);
  const present = fs.readdirSync(base).filter((f) => f.endsWith(`.${ext}`) && f !== extra);
  const unexpected = present.filter((f) => !LANGS.includes(f.replace(`.${ext}`, "")));
  if (unexpected.length) {
    failed = true;
    console.log(`${app}: unsupported language files: ${unexpected.join(", ")}`);
  }

  const keys = {};
  for (const lang of LANGS) {
    const own = load(path.join(base, `${lang}.${ext}`), lang);
    const support = extra ? load(path.join(base, extra), "supportTranslations")[lang] ?? {} : {};
    keys[lang] = new Set(flatten({ ...own, ...support }));
  }
  const all = new Set(LANGS.flatMap((l) => [...keys[l]]));
  for (const lang of LANGS) {
    const missing = [...all].filter((k) => !keys[lang].has(k));
    if (missing.length) {
      failed = true;
      console.log(`${app}/${lang}: ${missing.length} key(s) missing or extra elsewhere:`);
      for (const k of missing) console.log(`  ${k}`);
    }
  }
  console.log(`${app}: ${all.size} keys, ${LANGS.map((l) => `${l}=${keys[l].size}`).join(" ")}`);
}
process.exit(failed ? 1 : 0);
