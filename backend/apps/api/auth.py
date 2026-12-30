"""Tokens and request identity for the GraphQL API.

The Enatega apps store a JWT, send it as `authorization: Bearer <token>` (HTTP
header, or connectionParams on the websocket) and read its `exp` claim to log
out when it expires, so tokens must be real JWTs with `exp`.
"""
import hashlib
import secrets
import uuid
from dataclasses import dataclass, field

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from graphql import GraphQLError

ALGO = "HS256"
MONEY_PERMS = ("catalog.change_restaurant", "delivery.add_withdrawrequest")  # staff acting on a restaurant's payouts


def is_staff_user(user):
    return user.is_staff or user.role == user.Role.STAFF


def issue_token(user, ttl=None, **extra):
    now = timezone.now()
    exp = now + (ttl or (settings.JWT_ACCESS_TTL_STAFF if is_staff_user(user) else settings.JWT_ACCESS_TTL))
    token = jwt.encode(
        {"sub": str(user.pk), "role": user.role, "tv": user.token_version, "iat": int(now.timestamp()), "exp": int(exp.timestamp()), **extra},
        settings.JWT_SECRET,
        algorithm=ALGO,
    )
    return token, exp


def session_payload(token, exp, refresh, refresh_exp):
    """The token fields every sign-in result carries (timestamps in seconds, as the apps read `tokenExpiration`)."""
    return {"token": token, "tokenExpiration": exp.timestamp(), "refreshToken": refresh,
            "refreshTokenExpiration": refresh_exp.timestamp()}


def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def issue_session(user, **extra):
    """A new session: (access token, access expiry, refresh token, refresh expiry). `extra` claims (office, rid) ride along."""
    from apps.accounts.models import RefreshToken

    token, exp = issue_token(user, **extra)
    refresh, refresh_exp = _new_refresh(RefreshToken, user, uuid.uuid4(), extra)
    return token, exp, refresh, refresh_exp


def _new_refresh(model, user, family, claims):
    raw = secrets.token_urlsafe(48)
    expires = timezone.now() + settings.JWT_REFRESH_TTL
    model.objects.create(user=user, family=family, token_hash=_hash(raw), token_version=user.token_version,
                         claims=claims, expires_at=expires)
    return raw, expires


def _unauthenticated(message="Session expired"):
    return GraphQLError(message, extensions={"code": "UNAUTHENTICATED"})


def _blocked_courier(user):
    rider = getattr(user, "rider", None)
    return user.role == user.Role.RIDER and rider is not None and not rider.is_active


def rotate_refresh(raw):
    """Swap a refresh token for a new session. The old token dies; replaying it revokes the whole family."""
    from apps.accounts.models import RefreshToken

    now = timezone.now()
    with transaction.atomic():
        row = RefreshToken.objects.select_related("user").select_for_update().filter(token_hash=_hash(raw or "")).first()
        if row is None or row.revoked_at or row.expires_at <= now:
            raise _unauthenticated()
        user = row.user
        # a replayed token, or one whose user was blocked / signed out everywhere: the session is dead
        dead = (row.used_at is not None or not user.is_active or user.token_version != row.token_version
                or bool(row.claims.get("office") and not user.is_staff) or _blocked_courier(user))
        if dead:
            RefreshToken.objects.filter(family=row.family, revoked_at__isnull=True).update(revoked_at=now)
        else:
            RefreshToken.objects.filter(pk=row.pk).update(used_at=now)
            token, exp = issue_token(user, **row.claims)
            refresh, refresh_exp = _new_refresh(RefreshToken, user, row.family, row.claims)
    if dead:  # raised after the commit, so the revocation sticks
        raise _unauthenticated()
    return user, token, exp, refresh, refresh_exp


def revoke_refresh(raw):
    """Logout: kill the session this refresh token belongs to. Unknown tokens are ignored.

    Ending a live session also drops the user's push token. There is one per user, so other devices get
    no pushes until they register again. A stale, revoked or expired token leaves it alone.
    """
    from apps.accounts.models import RefreshToken

    now = timezone.now()
    with transaction.atomic():
        row = RefreshToken.objects.select_related("user").select_for_update().filter(token_hash=_hash(raw or "")).first()
        if row is None:
            return
        user = row.user
        live = (row.used_at is None and row.revoked_at is None and row.expires_at > now
                and user.is_active and user.token_version == row.token_version)
        RefreshToken.objects.filter(family=row.family, revoked_at__isnull=True).update(revoked_at=now)
        if live:
            get_user_model().objects.filter(pk=user.pk).update(notification_token="")


SESSION_STATE_TTL = 30  # seconds a cached (active, token_version) may be stale at most; user saves drop it at once


def _session_key(uid):
    return f"session-state:{uid}"


def drop_session_state(uid):
    cache.delete(_session_key(uid))


def session_version(uid):
    """The user's current token_version, or -1 when the account is gone or blocked. Cached briefly."""
    key = _session_key(uid)
    v = cache.get(key)
    if v is None:
        v = get_user_model().objects.filter(pk=uid, is_active=True).values_list("token_version", flat=True).first()
        v = -1 if v is None else v
        cache.set(key, v, SESSION_STATE_TTL)
    return v


def claims_still_valid(claims):
    """Is an already-authenticated connection's token still good (not expired, not revoked)?"""
    if not claims:
        return True
    if claims.get("exp", 0) <= timezone.now().timestamp():
        return False
    return session_version(claims["sub"]) == claims.get("tv", 0)


def issue_public_token():
    """The 'public access' token the apps fetch with the metricsGeneral mutation."""
    now = timezone.now()
    exp = now + settings.PUBLIC_TOKEN_TTL
    token = jwt.encode(
        {"typ": "public", "jti": uuid.uuid4().hex, "exp": int(exp.timestamp())},
        settings.JWT_SECRET,
        algorithm=ALGO,
    )
    return token, exp


def user_from_authorization(value: str | None):
    """Return (user, claims) for a valid user token, else (None, {})."""
    if not value:
        return None, {}
    token = value.split(" ", 1)[1] if value.lower().startswith("bearer ") else value
    token = token.strip()
    if not token:
        return None, {}
    try:
        claims = jwt.decode(token, settings.JWT_SECRET, algorithms=[ALGO])
    except jwt.PyJWTError:
        return None, {}
    if claims.get("typ") == "public" or "sub" not in claims:
        return None, {}
    User = get_user_model()
    user = User.objects.filter(pk=claims["sub"], is_active=True).first()
    if user is not None and claims.get("tv", 0) != user.token_version:
        return None, {}  # revoked: password changed, account blocked or phone re-verified
    return user, (claims if user else {})


@dataclass
class Ctx:
    """GraphQL context for one request (or one websocket connection)."""

    user: object = None
    claims: dict = field(default_factory=dict)
    ip: str | None = None
    language: str = "ru"
    app_language: str = ""  # exactly what the app chose (ru, tg, en), empty if it did not say
    base_url: str = ""  # scheme and host of the request, for links when PUBLIC_BASE_URL is not set
    cache: dict = field(default_factory=dict)

    @property
    def is_office(self):
        """Staff, and signed in through the office app (its token carries `office`)."""
        return self.user is not None and self.user.is_staff and bool(self.claims.get("office"))

    def office_may(self, perm=None):
        """An office session, holding `perm` if one is named. Queries the database: not from async code."""
        return self.is_office and (not perm or self.user.has_perm(perm))

    def require_user(self):
        if self.user is None:
            raise GraphQLError("Unauthenticated", extensions={"code": "UNAUTHENTICATED"})
        return self.user

    def require_rider(self):
        user = self.require_user()
        rider = getattr(user, "rider", None)
        if rider is None:
            raise GraphQLError("Rider not found", extensions={"code": "FORBIDDEN"})
        if not rider.is_active:  # blocked; an account with another role only loses the courier operations
            if user.role == user.Role.RIDER:
                raise _unauthenticated()
            raise GraphQLError("Forbidden", extensions={"code": "FORBIDDEN"})
        return rider

    def require_office(self, perm=None):
        """A staff user, optionally holding one Django permission (superusers hold all)."""
        user = self.require_user()
        if not self.office_may(perm):
            raise GraphQLError("Forbidden", extensions={"code": "FORBIDDEN"})
        return user

    def require_restaurant(self, restaurant_id=None, perms=("catalog.change_restaurant",), owner=False):
        """The caller's restaurant. Store accounts get their own (token `rid`, else the first one).
        Office staff must name the restaurant and hold every permission in `perms`.
        `owner`: a store account must also be an owner of it (money, prices, staff, profile)."""
        user = self.require_user()
        restaurant_id = restaurant_id or self.claims.get("rid")
        if self.is_office:
            from apps.catalog.models import Restaurant

            if not restaurant_id or not user.has_perms(perms):
                raise GraphQLError("Forbidden", extensions={"code": "FORBIDDEN"})
            qs = Restaurant.objects.all()
        else:
            qs = user.restaurants.all()
        if restaurant_id:
            r = qs.filter(pk=restaurant_id).first()
        else:
            r = qs.first()
        if r is None or (owner and not self.is_office and not r.is_owner(user)):
            raise GraphQLError("Restaurant not found" if r is None else "Forbidden", extensions={"code": "FORBIDDEN"})
        return r
