"""Load the real GraphQL documents the Enatega apps send (contract/operations.graphql)."""
from functools import lru_cache
from pathlib import Path

from graphql import REMOVE, Visitor, parse, print_ast, visit
from graphql.language import FragmentDefinitionNode, OperationDefinitionNode

PATH = Path(__file__).resolve().parent.parent / "contract" / "operations.graphql"


@lru_cache
def _load():
    fragments, ops = {}, []
    for block in PATH.read_text().split("\n\n"):
        if not block.strip():
            continue
        origin = block.splitlines()[0].lstrip("# ").strip() if block.startswith("#") else ""
        for d in parse(block).definitions:
            if isinstance(d, FragmentDefinitionNode):
                fragments[d.name.value] = d
            elif isinstance(d, OperationDefinitionNode):
                ops.append((origin, d))
    return fragments, ops


class _StripClient(Visitor):
    """Apollo removes @client fields before a request leaves the device."""

    def enter_field(self, node, *_):
        if any(d.name.value == "client" for d in node.directives or ()):
            return REMOVE


def strip_client(doc_text):
    return print_ast(visit(parse(doc_text), _StripClient()))


def with_fragments(op):
    fragments, _ = _load()
    src = print_ast(op)
    needed, changed = {}, True
    while changed:
        changed = False
        text = src + "".join(print_ast(f) for f in needed.values())
        for name, f in fragments.items():
            if name not in needed and f"...{name}" in text:
                needed[name] = f
                changed = True
    return strip_client(src + "\n" + "\n".join(print_ast(f) for f in needed.values()))


def operation(root_field, app=None, name=None):
    """The app's document whose (first) root field is `root_field`."""
    _, ops = _load()
    for origin, op in ops:
        roots = [s.name.value for s in op.selection_set.selections]
        if root_field in roots and (app is None or app in origin) and (name is None or (op.name and op.name.value == name)):
            return with_fragments(op)
    raise KeyError(root_field)


def all_operations():
    _, ops = _load()
    return [(origin, op, with_fragments(op)) for origin, op in ops]
