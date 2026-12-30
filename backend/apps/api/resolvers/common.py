import functools
import hashlib
import logging

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.utils.translation import gettext as _
from graphql import GraphQLError

from apps.accounts.otp import OtpError
from apps.catalog.services import CatalogError
from apps.orders.services import OrderError

log = logging.getLogger(__name__)


class UserError(Exception):
    """A message to show the user as is."""

    def __init__(self, message, reason=None):
        super().__init__(message)
        self.reason = reason


def ctx(info):
    return info.context


def guarded(fn):
    """Turn expected business errors into GraphQL errors with a readable message."""

    @functools.wraps(fn)
    def wrapper(obj, info, *args, **kwargs):
        try:
            return fn(obj, info, *args, **kwargs)
        except (CatalogError, OrderError, OtpError, UserError) as e:
            reason = getattr(e, "reason", None)
            extensions = {"code": "BAD_USER_INPUT", **({"reason": reason} if reason else {})}
            raise GraphQLError(str(e), extensions=extensions) from e
        except ValidationError as e:
            raise GraphQLError("; ".join(e.messages), extensions={"code": "BAD_USER_INPUT"}) from e

    return wrapper


LOGIN_FAIL_LIMITS = {"pair": 5, "ip": 20}  # per (login, address) and per address
LOGIN_FAIL_WINDOW = 15 * 60  # seconds, counted from the first failure


def _bump(key, window=LOGIN_FAIL_WINDOW):
    """Atomically add 1 to a counter that expires on its own, and return the new value."""
    for _attempt in range(2):
        if cache.add(key, 1, window):
            return 1
        try:
            return cache.incr(key)
        except ValueError:  # the key expired between add and incr
            continue
    return 1


def _drop(key):
    try:
        cache.decr(key)
    except ValueError:
        pass


def rate_limit(scope, ident, limit, window=LOGIN_FAIL_WINDOW, message=None):
    """Count one call per (scope, ident) in `window` seconds; refuse past `limit`."""
    if ident and _bump(f"rl:{scope}:{ident}", window) > limit:
        raise UserError(message or _("Too many attempts. Try again in 15 minutes."), "RATE_LIMITED")


CHAT_LIMIT_PER_MINUTE = 20  # messages per user, order chats and the courier's office chat together


def limit_chat(user):
    rate_limit("chat", user.pk, CHAT_LIMIT_PER_MINUTE, 60, _("Too many messages. Wait a minute and try again."))


OTP_VERIFY_LIMITS = {"phone": 10, "ip": 30}
EXIST_LIMIT_PER_IP = 30


def authenticate_throttled(info, username, password):
    """authenticate() for the courier and store apps with capped failed attempts.

    Counted per (login, address), so strangers cannot lock a courier out from their own address,
    and per address as a whole. An attempt is counted before it is checked and taken back on success.
    """
    username = (username or "").strip()
    ip = ctx(info).ip
    digest = hashlib.sha256(username.lower().encode()).hexdigest()[:24]
    pair_key = f"login-fail:pair:{digest}:{ip or '-'}"
    ip_key = f"login-fail:ip:{ip}" if ip else None
    too_many = UserError(_("Too many failed sign-in attempts. Try again in 15 minutes."))
    if _bump(pair_key) > LOGIN_FAIL_LIMITS["pair"]:
        raise too_many
    if ip_key and _bump(ip_key) > LOGIN_FAIL_LIMITS["ip"]:
        raise too_many
    user = authenticate(username=username, password=password or "")
    if user is not None:
        cache.delete(pair_key)
        if ip_key:
            _drop(ip_key)
    return user


def check_current_password(info, user, password):
    """The signed-in user's password, with capped wrong guesses (per address and per account)."""
    pair_key = f"pwd-fail:pair:{user.pk}:{ctx(info).ip or '-'}"
    user_key = f"pwd-fail:user:{user.pk}"
    too_many = UserError(_("Too many attempts. Try again in 15 minutes."), "RATE_LIMITED")
    if _bump(pair_key) > LOGIN_FAIL_LIMITS["pair"] or _bump(user_key) > LOGIN_FAIL_LIMITS["ip"]:
        raise too_many
    if not user.check_password(password or ""):
        raise UserError(_("The current password is wrong"))
    cache.delete(pair_key)
    _drop(user_key)


def set_new_password(user, password):
    """Validate and set, without saving."""
    if len(password) < 8:
        raise UserError(_("Use at least 8 characters"))
    validate_password(password, user)
    user.set_password(password)


def parse_scheduled(value):
    """ISO 8601 string to an aware datetime (None when empty)."""
    if not value:
        return None
    try:
        when = parse_datetime(value)
    except ValueError:
        when = None
    if when is None:
        raise UserError(_("Invalid order date"))
    return timezone.make_aware(when) if timezone.is_naive(when) else when


def as_dict(value, name="input"):
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise UserError(f"{name} must be an object")
    return value


MAX_OFFSET = 2**31 - 1  # past this the DB would reject the OFFSET


def _int(value, default):
    try:
        return int(value)
    except (TypeError, ValueError, OverflowError):
        return default


def window(page=None, limit=None, offset=None, default=50, maximum=None):
    """(offset, limit) from client page/limit/offset: page >= 1, limit in [1, cap], offset >= 0."""
    maximum = maximum or settings.MAX_PAGE_SIZE
    limit = min(max(_int(limit, default) or default, 1), maximum)
    if offset is None:
        offset = (max(_int(page, 1), 1) - 1) * limit
    return min(max(_int(offset, 0), 0), MAX_OFFSET), limit


def paginate(items, page=None, limit=None, offset=None, default=50, maximum=None):
    """A queryset or list sliced by the client's page/limit or offset/limit (see window)."""
    start, size = window(page, limit, offset, default, maximum)
    return items[start: start + size]
