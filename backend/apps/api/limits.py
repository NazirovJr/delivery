"""Size limits for one GraphQL request, shared by HTTP and websocket.

They are checked on the parsed document before GraphQL validation, which is itself costly on a large one.
"""
import logging

from django.conf import settings
from graphql import GraphQLError, parse
from graphql.language import (
    FieldNode,
    FragmentDefinitionNode,
    InlineFragmentNode,
    OperationDefinitionNode,
    OperationType,
)

MAX_DEPTH = 10
MAX_FIELDS = 300  # with fragments expanded; aliases are separate fields
MAX_ROOT_FIELDS = 10
MAX_FRAGMENTS = 50
MAX_NESTING = 50  # selection sets and spreads inside one another; bounds the recursion below
MAX_TOKENS = 5000
MAX_COMMENTS = 100
MAX_SOURCE_LENGTH = 100_000


class Refused(GraphQLError):
    """An expected refusal: answered as a GraphQL error and never logged."""

    def __init__(self, message, code, **kwargs):
        super().__init__(message, extensions={"code": code}, **kwargs)


class TooComplex(Refused):
    def __init__(self, message):
        super().__init__(message, "QUERY_TOO_COMPLEX")


# Ariadne's websocket handlers log every parser error with a traceback.
logging.getLogger("ariadne").addFilter(lambda record: not isinstance(record.msg, Refused))


class Budget:
    """Fields and root fields of all operations of one HTTP request (a batch shares it)."""

    def __init__(self):
        self.fields = self.roots = 0

    def add(self, fields, roots):
        self.fields += fields
        self.roots += roots
        if self.fields > MAX_FIELDS:
            raise TooComplex(f"At most {MAX_FIELDS} fields per request")
        if self.roots > MAX_ROOT_FIELDS:
            raise TooComplex(f"At most {MAX_ROOT_FIELDS} root fields per request")


class _Walker:
    """(depth, fields, root fields) of selection sets; each fragment is measured once."""

    def __init__(self, fragments):
        self.fragments = fragments
        self.measured = {}
        self.open = set()
        self.written = 0  # field nodes in the document itself

    def selections(self, selection_set, nesting=0):
        if nesting > MAX_NESTING:
            raise TooComplex("The query is nested too deeply")
        depth = fields = roots = 0
        for node in selection_set.selections:
            if isinstance(node, FieldNode):
                self.written += 1
                below = below_fields = 0
                if node.name.value in ("__schema", "__type"):
                    if not settings.DEBUG:
                        raise Refused("Introspection is disabled", "INTROSPECTION_DISABLED")
                elif node.selection_set:
                    below, below_fields, _ = self.selections(node.selection_set, nesting + 1)
                part = 1 + below, 1 + below_fields, 1
            elif isinstance(node, InlineFragmentNode):
                part = self.selections(node.selection_set, nesting + 1)
            else:
                part = self.fragment(node.name.value, nesting + 1)
            depth = max(depth, part[0])
            fields += part[1]
            roots += part[2]
            if depth > MAX_DEPTH:
                raise TooComplex(f"The query is deeper than {MAX_DEPTH} levels")
            if max(fields, self.written) > MAX_FIELDS:
                raise TooComplex(f"At most {MAX_FIELDS} fields per request")
        return depth, fields, roots

    def fragment(self, name, nesting=0):
        if name in self.measured:
            return self.measured[name]
        if name in self.open:
            raise TooComplex("Fragments must not form a cycle")
        node = self.fragments.get(name)
        # Unknown names are left to validation; in DEBUG the introspection fragments are not counted.
        if node is None or (settings.DEBUG and node.type_condition.name.value.startswith("__")):
            return 0, 0, 0
        self.open.add(name)
        result = self.measured[name] = self.selections(node.selection_set, nesting)
        self.open.discard(name)
        return result


def _check(document, budget):
    fragments = [d for d in document.definitions if isinstance(d, FragmentDefinitionNode)]
    by_name = {f.name.value: f for f in fragments}
    if len(fragments) > MAX_FRAGMENTS:
        raise TooComplex(f"At most {MAX_FRAGMENTS} fragments per document")
    if len(by_name) != len(fragments):  # a shadowed fragment would go unmeasured
        raise Refused("Fragment names must be unique", "GRAPHQL_VALIDATION_FAILED")
    walker = _Walker(by_name)
    # Every operation counts, not only the one `operationName` picks.
    for definition in document.definitions:
        if isinstance(definition, OperationDefinitionNode):
            _, fields, roots = walker.selections(definition.selection_set)
            budget.add(fields, roots)
    for name in by_name:  # unused fragments are validated too
        walker.fragment(name)


def parse_document(data, budget=None):
    """The parsed and checked document of one operation; None when `data` has no query text."""
    query = data.get("query") if isinstance(data, dict) else None
    if not query or not isinstance(query, str):
        return None  # Ariadne reports it
    try:
        document = parse(query, max_lexical_tokens=MAX_TOKENS, max_comments=MAX_COMMENTS,
                         max_source_length=MAX_SOURCE_LENGTH)
    except GraphQLError as e:
        if "Parsing aborted" in e.message or "nested too deeply" in e.message:
            raise TooComplex(e.message) from None
        raise Refused(e.message, "GRAPHQL_PARSE_FAILED", source=e.source, positions=e.positions) from None
    _check(document, budget or Budget())
    return document


def subscription_parser(context_value, data):
    """Ariadne `query_parser` for websocket: subscriptions only, so no query or mutation resolver runs there."""
    document = parse_document(data)
    operations = [d for d in document.definitions if isinstance(d, OperationDefinitionNode)]
    if not operations or any(o.operation != OperationType.SUBSCRIPTION for o in operations):
        raise Refused("Only subscriptions are accepted over websocket", "SUBSCRIPTIONS_ONLY")
    name = data.get("operationName")
    if name and name not in [o.name.value for o in operations if o.name]:
        raise Refused("Unknown operation name", "GRAPHQL_VALIDATION_FAILED")
    return document
