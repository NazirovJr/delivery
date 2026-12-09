"""Extract every GraphQL operation the Enatega customer, rider and store apps send.

Usage: python tools/extract_enatega_ops.py [--check] <repo apps/ folder or enatega checkout> <out dir>

In this repository: python tools/extract_enatega_ops.py ../apps contract
(also walks ../packages/core next to apps/: the documents the shared client sends).
--check extracts in memory, prints a diff against <out dir> and exits 1 if it is stale.

Writes:
  operations.graphql  every operation and fragment found (deduplicated)
  fields.json         per root field: argument types and the merged selection tree
"""
import argparse
import difflib
import json
import os
import re
import sys
from collections import defaultdict
from pathlib import Path

from graphql import parse, print_ast
from graphql.language import (
    FieldNode,
    FragmentDefinitionNode,
    FragmentSpreadNode,
    InlineFragmentNode,
    ListValueNode,
    ObjectValueNode,
    OperationDefinitionNode,
    VariableNode,
)

# label in the contract: folder relative to <root>
UPSTREAM_APPS = {
    "enatega-multivendor-app": "enatega-multivendor-app/src",
    "enatega-multivendor-rider": "enatega-multivendor-rider",
    "enatega-multivendor-store": "enatega-multivendor-store",
}
# our copies in apps/, plus the package they share (its documents are sent by every app)
REPO_APPS = {"customer": "customer/src", "courier": "courier", "store": "store", "admin": "admin", "core": "../packages/core"}
TPL = re.compile(r"`([^`]*)`", re.S)
OPSTART = re.compile(r"^\s*(query|mutation|subscription|fragment)\b", re.S)


def iter_sources(root: Path):
    apps = REPO_APPS if (root / "customer").is_dir() else UPSTREAM_APPS
    for app, folder in apps.items():
        for p in sorted((root / folder).rglob("*")):
            if "node_modules" in p.parts or "__tests__" in p.parts or "singlevendor" in p.parts or not p.is_file() or p.suffix not in {".js", ".jsx", ".ts", ".tsx"}:
                continue
            yield app, p


def build(root: Path) -> tuple[dict[str, str], str]:
    """Return ({file name: content}, summary) without touching the disk."""
    docs = []  # (app, file, text)
    for app, p in iter_sources(root):
        text = p.read_text(errors="ignore")
        for m in TPL.finditer(text):
            body = re.sub(r"\$\{[^}]*\}", "", m.group(1))
            if not OPSTART.match(body):
                continue
            docs.append((app, Path(os.path.relpath(p, root)).as_posix(), body))  # relpath: core is outside root

    fragments = {}
    operations = []
    failed = 0
    for app, f, body in docs:
        try:
            ast = parse(body)
        except Exception:
            failed += 1
            continue
        for d in ast.definitions:
            if isinstance(d, FragmentDefinitionNode):
                fragments[d.name.value] = d
            elif isinstance(d, OperationDefinitionNode):
                operations.append((app, f, d))

    fields = {}
    apps_by_field = defaultdict(set)

    def merge_sel(tree, selection_set):
        for s in selection_set.selections if selection_set else []:
            if isinstance(s, FieldNode):
                name = s.name.value
                node = tree.setdefault(name, {})
                if s.selection_set:
                    merge_sel(node, s.selection_set)
            elif isinstance(s, FragmentSpreadNode):
                fr = fragments.get(s.name.value)
                if fr:
                    merge_sel(tree, fr.selection_set)
                else:
                    tree.setdefault("__missing_fragment__" + s.name.value, {})
            elif isinstance(s, InlineFragmentNode):
                merge_sel(tree, s.selection_set)

    def arg_type(value, var_types):
        if isinstance(value, VariableNode):
            return var_types.get(value.name.value, "?")
        if isinstance(value, ObjectValueNode):
            return {f.name.value: arg_type(f.value, var_types) for f in value.fields}
        if isinstance(value, ListValueNode):
            return [arg_type(v, var_types) for v in value.values[:1]]
        return "literal:" + type(value).__name__

    for app, f, op in operations:
        var_types = {v.variable.name.value: print_ast(v.type) for v in op.variable_definitions or []}
        for s in op.selection_set.selections:
            if not isinstance(s, FieldNode):
                continue
            key = f"{op.operation.value}.{s.name.value}"
            entry = fields.setdefault(key, {"args": {}, "selection": {}, "files": set(), "ops": set()})
            for a in s.arguments or []:
                entry["args"].setdefault(a.name.value, set()).add(json.dumps(arg_type(a.value, var_types)))
            if s.selection_set:
                merge_sel(entry["selection"], s.selection_set)
            entry["files"].add(f)
            entry["ops"].add(op.name.value if op.name else "")
            apps_by_field[key].add(app)

    serial = {
        k: {
            "apps": sorted(apps_by_field[k]),
            "args": {a: sorted(t) for a, t in v["args"].items()},
            "selection": v["selection"],
            "ops": sorted(v["ops"]),
            "files": sorted(v["files"]),
        }
        for k, v in sorted(fields.items())
    }
    seen = set()
    ops_text = []
    for app, f, op in operations:
        t = print_ast(op)
        if t in seen:
            continue
        seen.add(t)
        ops_text.append(f"# {app}: {f}\n{t}\n\n")
    for fr in fragments.values():
        ops_text.append(print_ast(fr) + "\n\n")
    files = {
        "fields.json": json.dumps(serial, indent=1, ensure_ascii=False),
        "operations.graphql": "".join(ops_text),
    }
    return files, f"{len(docs)} templates, {failed} unparsed, {len(operations)} operations, {len(fields)} root fields"


def main(root: Path, out: Path, check: bool = False) -> int:
    files, summary = build(root)
    if not check:
        out.mkdir(parents=True, exist_ok=True)
        for name, text in files.items():
            (out / name).write_text(text, newline="\n")
        print(summary)
        return 0
    stale = False
    for name, text in files.items():
        path = out / name
        old = path.read_text(errors="ignore") if path.exists() else ""
        a, b = old.splitlines(), text.splitlines()  # splitlines: LF/CRLF-agnostic
        if a != b:
            stale = True
            print("\n".join(difflib.unified_diff(a, b, f"committed/{name}", f"extracted/{name}", lineterm="")))
    if stale:
        print("\ncontract is stale: run python tools/extract_enatega_ops.py ../apps contract and commit", file=sys.stderr)
        return 1
    print(f"contract is up to date ({summary})")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("root", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    sys.exit(main(args.root, args.out, args.check))
