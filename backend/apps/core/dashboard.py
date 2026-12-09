"""Numbers for the admin home page: what the office needs to see at a glance."""
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.urls import reverse
from django.utils import timezone
from django.utils.html import format_html
from django.utils.translation import gettext as _

from apps.core.models import Configuration
from apps.delivery.models import Rider
from apps.delivery.wallet import cash_held_by_rider
from apps.orders.models import ACTIVE_STATUSES, HELD, Order, OrderStatus


def _money(value):
    return f"{(value or Decimal(0)):.2f}"


def dashboard_callback(request, context):
    now = timezone.localtime()
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    cfg = Configuration.get()
    today = Order.objects.filter(created_at__gte=start)
    totals = today.aggregate(
        placed=Count("pk"),
        delivered=Count("pk", filter=Q(order_status=OrderStatus.DELIVERED)),
        cancelled=Count("pk", filter=Q(order_status__in=[OrderStatus.CANCELLED, OrderStatus.CANCELLEDBYREST])),
        revenue=Sum("order_amount", filter=Q(order_status=OrderStatus.DELIVERED)),
        fees=Sum("delivery_charges", filter=Q(order_status=OrderStatus.DELIVERED)),
    )
    active = Order.objects.filter(order_status__in=ACTIVE_STATUSES).count()

    late_after = timedelta(minutes=cfg.unassigned_alert_minutes or 5)
    waiting = (Order.objects.filter(order_status=OrderStatus.ACCEPTED, rider__isnull=True, is_picked_up=False, own_delivery=False).exclude(HELD)
               .select_related("restaurant").order_by("accepted_at")[:20])
    pending = (Order.objects.filter(order_status=OrderStatus.PENDING)
               .select_related("restaurant").order_by("created_at")[:20])
    def link(o):
        return format_html('<a class="text-primary-600" href="{}">{}</a>', reverse("admin:orders_order_change", args=[o.pk]), o.order_id)

    def age(o, since):
        return int((now - (since or o.created_at)).total_seconds() // 60)

    attention = [
        [link(o), o.restaurant.name, _("Waiting for a courier"),
         _("%(m)s min") % {"m": age(o, o.accepted_at)}]
        for o in waiting if now - (o.accepted_at or o.created_at) >= late_after
    ] + [
        [link(o), o.restaurant.name, _("Not accepted by the merchant"),
         _("%(m)s min") % {"m": age(o, o.created_at)}]
        for o in pending if now - o.created_at >= timedelta(minutes=cfg.merchant_sms_fallback_minutes or 2)
    ]

    riders = Rider.objects.filter(is_active=True).select_related("user", "zone")
    cash_rows, on_shift = [], 0
    cash = cash_held_by_rider()
    for rd in riders:
        on_shift += 1 if rd.available else 0
        held = cash.get(rd.pk, Decimal(0))
        if held > 0:
            cash_rows.append((held, [rd.user.name or rd.user.username,
                                     _("On shift") if rd.available else _("Off shift"), _money(held)]))
    cash_rows.sort(key=lambda r: -r[0])

    context.update({
        "kpis": [
            {"title": _("Orders today"), "value": totals["placed"], "note": _("%(n)s in progress now") % {"n": active}},
            {"title": _("Delivered today"), "value": totals["delivered"],
             "note": _("%(n)s cancelled") % {"n": totals["cancelled"]}},
            {"title": _("Sales today (TJS)"), "value": _money(totals["revenue"]),
             "note": _("delivery fees %(f)s") % {"f": _money(totals["fees"])}},
            {"title": _("Couriers on shift"), "value": on_shift, "note": _("of %(n)s active") % {"n": len(riders)}},
        ],
        "attention": {"headers": [_("Order"), _("Merchant"), _("Problem"), _("For")], "rows": attention},
        "cash": {"headers": [_("Courier"), _("Status"), _("Cash to hand in (TJS)")],
                 "rows": [r for _held, r in cash_rows]},
    })
    return context
