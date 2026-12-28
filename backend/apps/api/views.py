"""HTTP endpoint for queries and mutations (sync Django view)."""
import json
import logging

import redis
from ariadne import graphql_sync
from django.conf import settings
from django.db import connection
from django.http import HttpResponse, JsonResponse
from django.utils import translation
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from graphql import GraphQLError

from apps.accounts.models import APP_LANGUAGES

from .auth import Ctx, user_from_authorization
from .schema import schema

log = logging.getLogger(__name__)


MAX_BATCH = 10


def client_ip(request):
    # Uvicorn already set this from X-Forwarded-For, but only for proxies listed in
    # FORWARDED_ALLOW_IPS; reading the header here would trust whatever the client sent.
    return request.META.get("REMOTE_ADDR")


def language_from(*values):
    """tg or ru; the customer app hard-codes 'accept-language: en-US', so anything else means ru."""
    for value in values:
        code = (value or "").strip().lower()[:2]
        if code in ("tg", "ru"):
            return code
    return "ru"


def pick_language(request):
    return language_from(request.headers.get("X-App-Language"), request.headers.get("Accept-Language"))


def app_language(request):
    """For pushes and SMS. Only an exact app code counts: the public-token call sends a fixed 'en-US'."""
    value = request.headers.get("X-App-Language") or request.headers.get("Accept-Language") or ""
    return value if value in APP_LANGUAGES else ""


def error_formatter(error, debug=False):
    """Expected errors keep their message; unexpected ones are logged and hidden."""
    formatted = error.formatted
    original = error.original_error
    if original is not None and not isinstance(original, GraphQLError):
        log.error("GraphQL resolver error", exc_info=original)
        if not debug:
            formatted["message"] = "Internal server error"
    return formatted


@method_decorator(csrf_exempt, name="dispatch")
class GraphQLView(View):
    def get(self, request):
        return HttpResponse("Dastras GraphQL endpoint. POST queries here.", content_type="text/plain")

    def post(self, request):
        try:
            data = json.loads(request.body or b"{}")
        except ValueError:
            return JsonResponse({"errors": [{"message": "Invalid JSON"}]}, status=400)
        user, claims = user_from_authorization(request.headers.get("Authorization"))
        language = pick_language(request)
        translation.activate(language)
        context = Ctx(user=user, claims=claims, ip=client_ip(request), language=language,
                      app_language=app_language(request),
                      base_url=request.build_absolute_uri("/"))
        if isinstance(data, list):  # batched
            if len(data) > MAX_BATCH:
                return JsonResponse({"errors": [{"message": f"At most {MAX_BATCH} operations per request"}]},
                                    status=400)
            results = [graphql_sync(schema, d, context_value=context, debug=settings.DEBUG,
                                    error_formatter=error_formatter)[1] for d in data]
            return JsonResponse(results, safe=False)
        success, result = graphql_sync(schema, data, context_value=context, debug=settings.DEBUG,
                                       error_formatter=error_formatter)
        return JsonResponse(result, status=200 if success else 400)


def livez(request):
    """Cheap liveness: the process answers. The container health check uses this."""
    return JsonResponse({"ok": True})


def _check_db():
    with connection.cursor() as cur:
        cur.execute("SELECT 1")


def _check_redis():
    if settings.REDIS_URL:
        redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=2, socket_timeout=2).ping()


def health(request):
    """Readiness: database and (when configured) Redis answer; 503 names what failed."""
    failed = []
    for name, check in (("db", _check_db), ("redis", _check_redis)):
        try:
            check()
        except Exception:
            log.exception("Health check failed: %s", name)
            failed.append(name)
    if failed:
        return JsonResponse({"ok": False, "failed": failed}, status=503)
    return JsonResponse({"ok": True})
