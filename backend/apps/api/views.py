"""HTTP endpoint for queries and mutations (sync Django view)."""
import json
import logging

from ariadne import graphql_sync
from django.conf import settings
from django.http import HttpResponse, JsonResponse
from django.utils import translation
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from graphql import GraphQLError

from .auth import Ctx, user_from_authorization
from .schema import schema

log = logging.getLogger(__name__)


def client_ip(request):
    fwd = request.META.get("HTTP_X_FORWARDED_FOR")
    return fwd.split(",")[0].strip() if fwd else request.META.get("REMOTE_ADDR")


def pick_language(request):
    """tg or ru; the customer app hard-codes 'accept-language: en-US', so anything else means ru."""
    for value in (request.headers.get("X-App-Language"), request.headers.get("Accept-Language")):
        code = (value or "").strip().lower()[:2]
        if code in ("tg", "ru"):
            return code
    return "ru"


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
        context = Ctx(user=user, claims=claims, ip=client_ip(request), language=language)
        if isinstance(data, list):  # batched
            results = [graphql_sync(schema, d, context_value=context, debug=settings.DEBUG,
                                    error_formatter=error_formatter)[1] for d in data]
            return JsonResponse(results, safe=False)
        success, result = graphql_sync(schema, data, context_value=context, debug=settings.DEBUG,
                                       error_formatter=error_formatter)
        return JsonResponse(result, status=200 if success else 400)


def health(request):
    return JsonResponse({"ok": True})
