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
MONEY_PERMS = ("catalog.change_restaurant", "delivery.add_withdrawrequest")  # staff acting on a restaurant's payouts


def issue_token(user, ttl=None, **extra):
    now = timezone.now()
    exp = now + (ttl or settings.JWT_ACCESS_TTL)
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

    def require_office(self, perm=None):
        """A staff user, optionally holding one Django permission (superusers hold all)."""
        user = self.require_user()
        if not user.is_staff or (perm and not user.has_perm(perm)):
            raise GraphQLError("Forbidden", extensions={"code": "FORBIDDEN"})
        return user

    def require_restaurant(self, restaurant_id=None, perms=("catalog.change_restaurant",)):
        """The caller's restaurant. Store accounts get their own (token `rid`, else the first one).
        Office staff must name the restaurant and hold every permission in `perms`."""
        user = self.require_user()
        restaurant_id = restaurant_id or self.claims.get("rid")
        if user.is_staff:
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
        if r is None:
            raise GraphQLError("Restaurant not found", extensions={"code": "FORBIDDEN"})
        return r
