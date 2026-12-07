from django.conf import settings
from django.http import HttpResponse

from .resolvers.common import UserError, rate_limit
from .views import client_ip


class ThrottleMiddleware:
    """Per-address request caps: POST /graphql, and the admin sign-in form against password guessing."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method == "POST":
            rule = self._rule(request.path)
            if rule:
                scope, limit, window = rule
                try:
                    rate_limit(scope, client_ip(request), limit, window)
                except UserError:
                    return HttpResponse(
                        "Too many requests", status=429, content_type="text/plain", headers={"Retry-After": str(window)}
                    )
        return self.get_response(request)

    @staticmethod
    def _rule(path):
        if path == "/graphql":
            return "http-graphql", settings.THROTTLE_GRAPHQL_PER_MINUTE, 60
        if path == "/admin/login/":
            return "http-admin-login", settings.THROTTLE_ADMIN_LOGIN_PER_5MIN, 300
        return None
