"""Money report for the office: what each merchant is owed and what each
courier earned over a date range, from delivered orders only.

Uses the same rules as the app wallets (apps/delivery/wallet.py), so the
numbers here match what merchants and couriers see on their phones.
Download as CSV for Excel (UTF-8 with BOM, ';' separated, as Russian Excel expects).
"""
import csv
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.contrib import admin
from django.contrib.admin.views.decorators import staff_member_required
from django.core.exceptions import PermissionDenied
from django.http import HttpResponse
from django.shortcuts import render
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.core.models import Configuration
from apps.core.roles import REPORT_PERMISSION
from apps.delivery.wallet import TWO, rider_earning, store_earning
from apps.orders.models import Order, OrderStatus, Refund

ZERO = Decimal(0)


def _parse(value, default):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return default


def period(params):
    today = timezone.localdate()
    start = _parse(params.get("from"), today.replace(day=1))
    end = _parse(params.get("to"), today)
    if end < start:
        start, end = end, start
    return start, end


def build(start, end):
    """Rows for merchants and couriers, and the platform totals, for orders delivered from start to end (inclusive)."""
    tz = timezone.get_current_timezone()
    orders = (Order.objects.filter(order_status=OrderStatus.DELIVERED,
                                   delivered_at__gte=datetime.combine(start, time.min, tz),
                                   delivered_at__lt=datetime.combine(end + timedelta(days=1), time.min, tz))
              .select_related("restaurant", "rider__user"))
    refunds = defaultdict(lambda: ZERO)  # (order id, charged_to) -> amount
    for rf in Refund.objects.filter(order__in=orders):
        refunds[(rf.order_id, rf.charged_to)] += rf.amount
    cfg = Configuration.get()
    shops = defaultdict(lambda: defaultdict(lambda: ZERO))
    riders = defaultdict(lambda: defaultdict(lambda: ZERO))
    total = defaultdict(lambda: ZERO)
    for o in orders:
        base = o.items_total - o.discount_amount
        commission = (base * o.commission_rate / 100).quantize(TWO)
        m = shops[o.restaurant.name]
        m["orders"] += 1
        m["items"] += base
        m["tax"] += o.taxation_amount
        m["commission"] += commission
        m_refund = refunds[(o.pk, Refund.ChargedTo.MERCHANT)]
        p_refund = refunds[(o.pk, Refund.ChargedTo.PLATFORM)]
        m["refunds"] += m_refund + p_refund
        m["owed"] += store_earning(o) - m_refund

        earned = rider_earning(o, cfg)
        if o.rider_id:
            r = riders[o.rider.user.name or o.rider.user.username]
            r["orders"] += 1
            r["fees"] += o.delivery_charges
            r["tips"] += o.tipping
            r["earned"] += earned
            r["collected"] += o.order_amount
        total["orders"] += 1
        total["collected"] += o.order_amount
        total["owed_merchants"] += store_earning(o) - m_refund
        total["refunds"] += m_refund + p_refund
        total["owed_couriers"] += earned if o.rider_id else ZERO
    # refunds charged to a merchant come out of what the merchant is owed, so they cost the platform nothing
    total["platform"] = total["collected"] - total["owed_merchants"] - total["owed_couriers"] - total["refunds"]

    merchant_rows = [[name, int(v["orders"]), v["items"], v["tax"], v["commission"], v["refunds"], v["owed"]]
                     for name, v in sorted(shops.items())]
    courier_rows = [[name, int(v["orders"]), v["fees"], v["tips"], v["earned"], v["collected"]]
                    for name, v in sorted(riders.items())]
    return {
        "merchants": {"headers": [_("Merchant"), _("Orders"), _("Items sold (TJS)"), _("Tax (TJS)"),
                                  _("Commission (TJS)"), _("Refunds (TJS)"),
                                  _("Owed to merchant (TJS)")], "rows": merchant_rows},
        "couriers": {"headers": [_("Courier"), _("Deliveries"), _("Delivery fees (TJS)"), _("Tips (TJS)"),
                                 _("Earned by courier (TJS)"), _("Cash collected (TJS)")], "rows": courier_rows},
        "total": dict(total),
    }


def _csv(name, table, start, end):
    resp = HttpResponse(content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="dastras-{name}-{start}-{end}.csv"'
    resp.write("﻿")
    w = csv.writer(resp, delimiter=";")
    w.writerow(table["headers"])
    for row in table["rows"]:
        w.writerow([str(c).replace(".", ",") if isinstance(c, Decimal) else c for c in row])
    return resp


@staff_member_required
def money_report(request):
    if not request.user.has_perm(REPORT_PERMISSION):
        raise PermissionDenied
    start, end = period(request.GET)
    data = build(start, end)
    kind = request.GET.get("download")
    if kind in ("merchants", "couriers"):
        return _csv(kind, data[kind], start, end)

    def fmt(table):
        return {"headers": table["headers"],
                "rows": [[f"{c:.2f}" if isinstance(c, Decimal) else c for c in row] for row in table["rows"]]}

    t = data["total"]
    context = {
        **admin.site.each_context(request),
        "title": _("Money report"),
        "start": start, "end": end,
        "merchants": fmt(data["merchants"]), "couriers": fmt(data["couriers"]),
        "kpis": [
            {"title": _("Delivered orders"), "value": int(t.get("orders", 0))},
            {"title": _("Cash collected (TJS)"), "value": f"{t.get('collected', ZERO):.2f}"},
            {"title": _("Owed to merchants (TJS)"), "value": f"{t.get('owed_merchants', ZERO):.2f}"},
            {"title": _("Earned by couriers (TJS)"), "value": f"{t.get('owed_couriers', ZERO):.2f}"},
            {"title": _("Platform keeps (TJS)"), "value": f"{t.get('platform', ZERO):.2f}"},
            {"title": _("Refunded to customers (TJS)"), "value": f"{t.get('refunds', ZERO):.2f}"},
        ],
    }
    return render(request, "admin/reports/money.html", context)
