import functools
import logging

from django.contrib.auth import authenticate
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _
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


LOGIN_FAIL_LIMITS = {"user": 5, "ip": 20}
LOGIN_FAIL_WINDOW = 15 * 60  # seconds, counted from the first failure


def authenticate_throttled(info, username, password):
    """authenticate() for the courier and store apps, with a cap on failed attempts per login and per IP."""
    username = (username or "").strip()
    keys = {"user": f"login-fail:user:{username.lower()}"}
    if ctx(info).ip:
        keys["ip"] = f"login-fail:ip:{ctx(info).ip}"
    counts = cache.get_many(keys.values())
    if any(counts.get(key, 0) >= LOGIN_FAIL_LIMITS[kind] for kind, key in keys.items()):
        raise UserError(_("Too many failed sign-in attempts. Try again in 15 minutes."))
    user = authenticate(username=username, password=password or "")
    if user is None:
        for key in keys.values():
            cache.add(key, 0, LOGIN_FAIL_WINDOW)
            cache.incr(key)
    else:
        cache.delete(keys["user"])
    return user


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
