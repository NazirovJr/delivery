"""Tokens and request identity for the GraphQL API.

The Enatega apps store a JWT, send it as `authorization: Bearer <token>` (HTTP
header, or connectionParams on the websocket) and read its `exp` claim to log
out when it expires, so tokens must be real JWTs with `exp`.
"""
import uuid
from dataclasses import dataclass, field

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from graphql import GraphQLError

ALGO = "HS256"


def default_ttl(user):
    """Couriers and restaurants use shared or lost devices: shorter sessions."""
    if user.role in (user.Role.RIDER, user.Role.STORE):
        return settings.JWT_STAFF_APP_TTL
    return settings.JWT_ACCESS_TTL


def issue_token(user, ttl=None, **extra):
    now = timezone.now()
    exp = now + (ttl or default_ttl(user))
    token = jwt.encode(
        {"sub": str(user.pk), "role": user.role, "tv": user.token_version, "iat": int(now.timestamp()), "exp": int(exp.timestamp()), **extra},
        settings.JWT_SECRET,
        algorithm=ALGO,
    )
    return token, exp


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


def claims_still_valid(claims: dict) -> bool:
    """Re-check a token that was valid at connect time: not expired, not revoked."""
    if claims.get("exp", 0) <= timezone.now().timestamp():
        return False
    User = get_user_model()
    row = User.objects.filter(pk=claims["sub"]).values("is_active", "token_version").first()
    return bool(row and row["is_active"] and row["token_version"] == claims.get("tv", 0))


@dataclass
class Ctx:
    """GraphQL context for one request (or one websocket connection)."""

    user: object = None
    claims: dict = field(default_factory=dict)
    ip: str | None = None
    language: str = "ru"
    cache: dict = field(default_factory=dict)

    def require_user(self):
        if self.user is None:
            raise GraphQLError("Unauthenticated", extensions={"code": "UNAUTHENTICATED"})
        return self.user

    def require_rider(self):
        user = self.require_user()
        rider = getattr(user, "rider", None)
        if rider is None:
            raise GraphQLError("Rider not found", extensions={"code": "FORBIDDEN"})
        return rider

    def require_restaurant(self, restaurant_id=None):
        user = self.require_user()
        qs = user.restaurants.all()
        if user.is_staff:
            from apps.catalog.models import Restaurant

            qs = Restaurant.objects.all()
        restaurant_id = restaurant_id or self.claims.get("rid")
        if restaurant_id:
            r = qs.filter(pk=restaurant_id).first()
        else:
            r = qs.first()
        if r is None:
            raise GraphQLError("Restaurant not found", extensions={"code": "FORBIDDEN"})
        return r
