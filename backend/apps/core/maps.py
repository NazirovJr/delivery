"""REST proxy for the customer app's address search (/maps/*).

With GOOGLE_MAPS_SERVER_API_KEY it forwards to Google (cached); without it nothing leaves the server:
reverse geocoding answers with the delivery zone, search returns no results.
"""
import hashlib
import logging
from decimal import Decimal, InvalidOperation

import requests
from django.conf import settings
from django.contrib.gis.geos import Point
from django.core.cache import cache
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET

from apps.api.views import client_ip

from .models import Zone

log = logging.getLogger(__name__)

GOOGLE = "https://maps.googleapis.com/maps/api"
LANGS = ("ru", "tg", "en")
TYPES = ("geocode", "address", "establishment", "(cities)", "(regions)")
MAX_INPUT = 200
MAX_PLACE_ID = 300
RATE_LIMIT = 120  # requests per IP per minute; autocomplete fires on every keystroke
CACHE_TTL = 24 * 3600
COUNTER_TTL = 2 * 24 * 3600  # the key carries the date, so it only has to outlive its day


def _error(message, status=400):
    return JsonResponse({"error": {"message": message}}, status=status)


def _ok(data):
    return JsonResponse({"data": data})


def _rate_limited(request):
    key = f"maps-rl:{client_ip(request)}"
    cache.add(key, 0, 60)
    try:
        return cache.incr(key) > RATE_LIMIT
    except ValueError:  # expired between add and incr
        return False


def _lang(request):
    lang = request.GET.get("language", "en")[:2].lower()
    return lang if lang in LANGS else "en"


def _coord(request, name, limit):
    try:
        value = Decimal(request.GET.get(name, ""))
    except InvalidOperation:
        raise ValueError(f"{name} must be a number") from None
    if not value.is_finite() or abs(value) > limit:
        raise ValueError(f"{name} is out of range")
    return value


def _spend_daily_quota():
    """Count one paid call; False once GOOGLE_MAPS_DAILY_LIMIT calls were made today."""
    day = timezone.localdate().isoformat()
    key = f"maps-google:{day}"
    cache.add(key, 0, COUNTER_TTL)
    try:
        used = cache.incr(key)
    except ValueError:  # evicted between add and incr
        return True
    if used <= settings.GOOGLE_MAPS_DAILY_LIMIT:
        return True
    if cache.add(f"{key}:warned", 1, COUNTER_TTL):
        log.warning("Google Maps daily limit of %d calls reached", settings.GOOGLE_MAPS_DAILY_LIMIT)
    return False


def _google(path, params):
    """GET a Google Maps endpoint; the key never reaches logs or error messages."""
    if not _spend_daily_quota():
        return None
    try:
        r = requests.get(
            f"{GOOGLE}/{path}/json",
            params={**params, "key": settings.GOOGLE_MAPS_SERVER_API_KEY},
            timeout=settings.GOOGLE_MAPS_TIMEOUT,
        )
        r.raise_for_status()
        return r.json()
    except (requests.RequestException, ValueError) as e:
        log.warning("Google Maps %s failed: %s", path, type(e).__name__)
        return None


def _cached(namespace, raw_key, compute):
    key = f"maps:{namespace}:{hashlib.sha256(raw_key.encode()).hexdigest()}"
    data = cache.get(key)
    if data is None:
        data = compute()
        if data is not None and data.get("status") in ("OK", "ZERO_RESULTS"):
            cache.set(key, data, CACHE_TTL)
    return data


def _unavailable():
    return _error("Maps service is unavailable", 502)


def _city(components):
    for kind in ("locality", "administrative_area_level_2", "administrative_area_level_1"):
        for c in components:
            if kind in c.get("types", []):
                return c.get("long_name", "")
    return ""


def _reverse_google(lat, lng, lang):
    body = _google("geocode", {"latlng": f"{lat},{lng}", "language": lang})
    if body is None:
        return None
    results = body.get("results") or []
    if body.get("status") == "OK" and results:
        return {
            "status": "OK",
            "formattedAddress": results[0].get("formatted_address", ""),
            "city": _city(results[0].get("address_components", [])),
        }
    if body.get("status") == "ZERO_RESULTS":
        return {"status": "ZERO_RESULTS"}
    return {"status": body.get("status", "UNKNOWN_ERROR"), "errorMessage": "Unable to fetch address"}


def _reverse_zone(lat, lng, lang):
    point = Point(float(lng), float(lat), srid=4326)
    zone = Zone.objects.filter(is_active=True, area__covers=point).first()
    if zone is None:
        return {"status": "ZERO_RESULTS"}
    city = getattr(zone, f"title_{lang}", None) or zone.title
    return {"status": "OK", "formattedAddress": f"{city}, {lat:.4f}, {lng:.4f}", "city": city}


@require_GET
def reverse_geocode(request):
    if _rate_limited(request):
        return _error("Too many requests", 429)
    try:
        lat = _coord(request, "latitude", 90)
        lng = _coord(request, "longitude", 180)
    except ValueError as e:
        return _error(str(e))
    lang = _lang(request)
    if not settings.GOOGLE_MAPS_SERVER_API_KEY:
        return _ok(_reverse_zone(lat, lng, lang))
    data = _cached("rev", f"{lat:.4f},{lng:.4f},{lang}", lambda: _reverse_google(lat, lng, lang))
    return _ok(data) if data else _unavailable()


@require_GET
def autocomplete(request):
    if _rate_limited(request):
        return _error("Too many requests", 429)
    text = request.GET.get("input", "").strip()
    if not text or len(text) > MAX_INPUT:
        return _error(f"input must be 1-{MAX_INPUT} characters")
    lang = _lang(request)
    types = request.GET.get("types", "geocode")
    if types not in TYPES:
        return _error("Unsupported types")
    if not settings.GOOGLE_MAPS_SERVER_API_KEY:
        return _ok({"status": "ZERO_RESULTS", "predictions": []})

    def compute():
        body = _google("place/autocomplete", {"input": text, "language": lang, "types": types})
        if body is None:
            return None
        if body.get("status") == "OK":
            return {"status": "OK", "predictions": [
                {"id": p["place_id"], "placeId": p["place_id"], "description": p.get("description", "")}
                for p in body.get("predictions", []) if p.get("place_id")
            ]}
        if body.get("status") == "ZERO_RESULTS":
            return {"status": "ZERO_RESULTS", "predictions": []}
        return {"status": body.get("status", "UNKNOWN_ERROR"), "predictions": [], "errorMessage": "Search failed"}

    data = _cached("ac", f"{text.lower()}|{lang}|{types}", compute)
    return _ok(data) if data else _unavailable()


@require_GET
def place_details(request):
    if _rate_limited(request):
        return _error("Too many requests", 429)
    place_id = request.GET.get("placeId", "").strip()
    if not place_id or len(place_id) > MAX_PLACE_ID:
        return _error("placeId is required")
    lang = _lang(request)
    if not settings.GOOGLE_MAPS_SERVER_API_KEY:
        return _error("Place search is not configured", 404)

    def compute():
        body = _google("place/details", {
            "place_id": place_id, "language": lang, "fields": "geometry/location,formatted_address,name"})
        if body is None:
            return None
        res = body.get("result") or {}
        loc = (res.get("geometry") or {}).get("location")
        if body.get("status") == "OK" and loc:
            return {"status": "OK", "result": {
                "geometry": {"location": {"lat": loc["lat"], "lng": loc["lng"]}},
                "formatted_address": res.get("formatted_address", ""),
                "name": res.get("name", ""),
            }}
        return {"status": body.get("status", "UNKNOWN_ERROR"), "errorMessage": "Place not found"}

    data = _cached("pd", f"{place_id}|{lang}", compute)
    if not data:
        return _unavailable()
    if data["status"] != "OK":
        return _error("Place not found", 404)
    return _ok(data)
