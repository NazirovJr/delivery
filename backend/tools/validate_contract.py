"""Validate every operation the Enatega apps send against our schema.

Usage: python tools/validate_contract.py [contract/operations.graphql]

Operations whose root fields we deliberately do not implement (single-vendor mode,
subscriptions plans, Apple sign-in, S3 upload, live activities) are listed
separately and not counted as failures.
"""
import sys
from pathlib import Path

from graphql import build_schema, parse, validate
from graphql.language import FragmentDefinitionNode, OperationDefinitionNode, print_ast

ROOT = Path(__file__).resolve().parent.parent
NOT_IN_V1 = {
    "createActivity", "registerLiveActivitySession", "removeLiveActivitySession",
    "uploadImageToS3", "appleAuthNonce", "subscriptionPaymentSuccess",
}
# Dead code in the customer app: an unused `versions` query that selects
# getVersions.customerAppVersion as a scalar; the used GetVersions query selects
# {android ios}, which is what we implement.
KNOWN_DEAD = {"versions-without-subfields"}


def main(path):
    # Apollo strips @client fields before sending, so accept the directive here.
    schema = build_schema((ROOT / "apps/api/schema.graphql").read_text() + "\ndirective @client on FIELD\n")
    text = Path(path).read_text()
    blocks = [b for b in text.split("\n\n") if b.strip()]
    fragments, ops = {}, []
    for b in blocks:
        doc = parse(b)
        for d in doc.definitions:
            if isinstance(d, FragmentDefinitionNode):
                fragments[d.name.value] = d
            elif isinstance(d, OperationDefinitionNode):
                ops.append((b.splitlines()[0], d))
    ok = failed = skipped = 0
    for origin, op in ops:
        roots = {s.name.value for s in op.selection_set.selections}
        if roots & NOT_IN_V1:
            skipped += 1
            continue
        src = print_ast(op)
        needed = [f for name, f in fragments.items() if f"...{name}" in src]
        # pull in fragments used by fragments
        for f in list(needed):
            for name, g in fragments.items():
                if f"...{name}" in print_ast(f) and g not in needed:
                    needed.append(g)
        if op.name is None and roots == {"getVersions"} and "android" not in src:
            skipped += 1
            continue
        doc = parse(src + "\n" + "\n".join(print_ast(f) for f in needed))
        errors = validate(schema, doc)
        if errors:
            failed += 1
            print(f"FAIL {op.name.value if op.name else '?'} ({origin})")
            for e in errors[:5]:
                print("   ", e.message)
        else:
            ok += 1
    print(f"\n{ok} operations valid, {failed} invalid, {skipped} skipped (not in v1)")
    return failed


if __name__ == "__main__":
    sys.exit(1 if main(sys.argv[1] if len(sys.argv) > 1 else ROOT / "contract/operations.graphql") else 0)
