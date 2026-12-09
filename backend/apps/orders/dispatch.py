"""Who should carry an order: courier suggestions and automatic assignment."""
import logging
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone

from django.db import connection, transaction
from django.db.models import Count, Max, Q
from django.utils import timezone

from apps.core.models import Configuration
from apps.delivery.models import Rider
from apps.delivery.wallet import riders_over_cash_limit

from .models import OrderStatus
from .services import OrderError, haversine_km, staff_assign

log = logging.getLogger(__name__)

LOCATION_FRESH = timedelta(minutes=10)
ZONE_LOCK_NS = 7301  # advisory-lock namespace: one auto-assignment at a time per zone
LOAD_STATUSES = [OrderStatus.ASSIGNED, OrderStatus.PICKED]
NEVER = datetime.min.replace(tzinfo=dt_timezone.utc)


def rider_suggestions(order):
    """Online couriers of the order's zone as [{rider, distance_km, active_orders}], best first.

    Order: fewest active orders, then nearest to the merchant (unknown distance last),
    then whoever has waited longest since their last assignment.
    """
    now = timezone.now()
    riders = (
        Rider.objects.filter(zone_id=order.zone_id, is_active=True, available=True)
        .exclude(declined_orders=order)
        .select_related("user")
        .annotate(load=Count("orders", filter=Q(orders__order_status__in=LOAD_STATUSES)),
                  last_assigned=Max("orders__assigned_at"))
    )
    out = []
    for rd in riders:
        fresh = rd.location is not None and rd.location_updated_at and now - rd.location_updated_at <= LOCATION_FRESH
        distance = round(haversine_km(rd.location, order.restaurant.location), 2) if fresh else None
        out.append({"rider": rd, "distance_km": distance, "active_orders": rd.load, "_last": rd.last_assigned or NEVER})
    out.sort(key=lambda s: (s["active_orders"], s["distance_km"] is None, s["distance_km"] or 0, s["_last"]))
    for s in out:
        del s["_last"]
    return out


def auto_assign(order):
    """Give the order to the best courier who is not overloaded. False when nobody fits."""
    limit = Configuration.get().max_rider_load
    try:
        with transaction.atomic():
            with connection.cursor() as cur:  # load is read and the order assigned under the zone lock
                cur.execute("SELECT pg_advisory_xact_lock(%s, %s)", [ZONE_LOCK_NS, order.zone_id or 0])
            over_cash = riders_over_cash_limit()
            for s in rider_suggestions(order):
                if s["active_orders"] >= limit:
                    break  # sorted by load: everyone after is busier
                if s["rider"].pk in over_cash:
                    continue
                staff_assign(order.pk, s["rider"], None, note="auto")
                return True
    except OrderError as e:
        log.info("auto-assign of %s skipped: %s", order.order_id, e)
    return False


def needs_courier(order):
    return (order.order_status == OrderStatus.ACCEPTED and not order.is_picked_up and not order.rider_id
            and not order.is_held and not order.own_delivery)
