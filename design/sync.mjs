// Copies design/kit into each app. `--check` fails if any copy differs (used in CI).
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const kit = join(root, "design", "kit");
const targets = ["apps/customer/src/ui/dastras", "apps/courier/lib/ui/dastras", "apps/store/lib/ui/dastras", "apps/admin/lib/ui/dastras"];
const check = process.argv.includes("--check");

const files = (dir, base = dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p, base) : [relative(base, p)];
  });

let stale = [];
for (const t of targets) {
  const dest = join(root, t);
  if (check) {
    const want = files(kit).sort();
    const have = existsSync(dest) ? files(dest).sort() : [];
    if (want.join() !== have.join()) stale.push(t);
    else if (want.some((f) => !readFileSync(join(kit, f)).equals(readFileSync(join(dest, f))))) stale.push(t);
  } else {
    rmSync(dest, { recursive: true, force: true });
    cpSync(kit, dest, { recursive: true });
    console.log(`synced ${t}`);
  }
}
if (stale.length) {
  console.error(`design kit out of date in: ${stale.join(", ")}. Run: node design/sync.mjs`);
  process.exit(1);
}
