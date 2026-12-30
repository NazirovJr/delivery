from pathlib import Path

from ariadne import ScalarType, load_schema_from_path, make_executable_schema
from graphql import Undefined, value_from_ast_untyped

from . import inputs
from .resolvers import (  # noqa: F401 (register fields)
    catalog,
    changes,
    config,
    customer,
    office,
    ratings,
    rider,
    store,
    store_menu,
    subscriptions,
)

type_defs = load_schema_from_path(str(Path(__file__).parent / "schema.graphql"))

# Input objects and enums are scalars (see the note at the top of schema.graphql), so each one
# gets a parser from apps.api.inputs that validates it before any resolver runs.


def _literal_parser(parse):
    def parser(ast, variables=None):
        value = value_from_ast_untyped(ast, variables)
        if variables is None and _has_undefined(value):
            return value  # validation runs before the variables are known; the call at execution parses it
        return parse(_undefined_to_none(value))

    return parser


def _has_undefined(value):
    if isinstance(value, dict):
        return any(_has_undefined(v) for v in value.values())
    if isinstance(value, list):
        return any(_has_undefined(v) for v in value)
    return value is Undefined


def _undefined_to_none(value):
    if isinstance(value, dict):
        return {k: _undefined_to_none(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_undefined_to_none(v) for v in value]
    return None if value is Undefined else value


scalars = [ScalarType("JSON")]
for _name, _parse in inputs.PARSERS.items():
    _scalar = ScalarType(_name)
    _scalar.set_value_parser(_parse)
    _scalar.set_literal_parser(_literal_parser(_parse))
    scalars.append(_scalar)

schema = make_executable_schema(type_defs, config.query, config.mutation, subscriptions.subscription, *scalars)
