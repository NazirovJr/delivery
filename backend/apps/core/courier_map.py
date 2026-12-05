"""Live map of couriers for the office: who is on shift, where, carrying what.

Map tiles come from OpenStreetMap (no Google key). Their usage policy suits an
office screen; for heavy use, point LIVE_MAP_TILES at your own tile server.
The page asks for fresh positions every 15 seconds.
"""
from datetime import timedelta

from django.conf import settings
from django.contrib import admin
from django.contrib.admin.views.decorators import staff_member_required
from django.core.exceptions import PermissionDenied
from django.http import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.catalog.models import Restaurant
from apps.delivery.models import Rider
from apps.orders.models import ACTIVE_STATUSES, Order

STALE_AFTER = timedelta(minutes=10)
OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"


def _check(request):
    if not request.user.has_perm("delivery.view_rider"):
        raise PermissionDenied


def positions():
    now = timezone.now()
    active = list(Order.objects.filter(order_status__in=ACTIVE_STATUSES)
                  .select_related("restaurant", "rider").order_by("created_at"))
    by_rider = {}
    for o in active:
        if o.rider_id:
            by_rider.setdefault(o.rider_id, []).append(o)
    riders = []
    for r in Rider.objects.filter(is_active=True).select_related("user"):
        if not r.location or not (r.available or r.pk in by_rider):
            continue
        seen = r.location_updated_at
        riders.append({
            "name": r.user.name or r.user.username, "phone": str(r.user.phone or ""),
            "lat": r.location.y, "lng": r.location.x, "online": r.available,
            "stale": not seen or now - seen > STALE_AFTER,
            "minutes_ago": int((now - seen).total_seconds() // 60) if seen else None,
            "orders": [f"{o.order_id} · {o.get_order_status_display()}" for o in by_rider.get(r.pk, [])],
        })
    orders = [{
        "id": o.order_id, "status": o.get_order_status_display(), "lat": o.delivery_location.y,
        "lng": o.delivery_location.x, "merchant": o.restaurant.name, "has_rider": bool(o.rider_id),
    } for o in active if not o.is_picked_up]
    merchants = [{"name": m.name, "lat": m.location.y, "lng": m.location.x, "open": m.is_available}
                 for m in Restaurant.objects.filter(is_active=True)]
    return {"riders": riders, "orders": orders, "merchants": merchants, "time": timezone.localtime(now).strftime("%H:%M:%S")}


@staff_member_required
def courier_map(request):
    _check(request)
    return render(request, "admin/courier_map.html", {
        **admin.site.each_context(request),
        "title": _("Live courier map"),
        "tiles": getattr(settings, "LIVE_MAP_TILES", OSM_TILES),
        "center": [39.4952, 67.6093],
    })


@staff_member_required
def courier_map_data(request):
    _check(request)
    return JsonResponse(positions())
