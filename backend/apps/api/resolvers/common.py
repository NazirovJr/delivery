import functools
import logging

from django.core.exceptions import ValidationError
from graphql import GraphQLError

from apps.accounts.otp import OtpError
from apps.orders.services import OrderError

log = logging.getLogger(__name__)


class UserError(Exception):
    """A message to show the user as is."""


def ctx(info):
    return info.context


def guarded(fn):
    """Turn expected business errors into GraphQL errors with a readable message."""

    @functools.wraps(fn)
    def wrapper(obj, info, *args, **kwargs):
        try:
            return fn(obj, info, *args, **kwargs)
        except (OrderError, OtpError, UserError) as e:
            raise GraphQLError(str(e), extensions={"code": "BAD_USER_INPUT"})
        except ValidationError as e:
            raise GraphQLError("; ".join(e.messages), extensions={"code": "BAD_USER_INPUT"})

    return wrapper


def as_dict(value, name="input"):
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise UserError(f"{name} must be an object")
    return value


def page(qs, offset=None, limit=None, default=50, maximum=100):
    offset = max(int(offset or 0), 0)
    limit = min(max(int(limit or default), 1), maximum)
    return qs[offset: offset + limit]
