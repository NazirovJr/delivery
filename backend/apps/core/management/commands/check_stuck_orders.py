"""Independent "order is stuck" check: database only, no Celery or Redis. Run it from the host's cron.

Exit 0: nothing stuck. Exit 1: the stuck orders are listed. With a ping URL it pings on success and POSTs the list to
`<url>/fail` otherwise (healthchecks.io style).
"""
import os
import sys
from datetime import timedelta

import httpx
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from apps.orders.models import HELD, Order, OrderStatus


class Command(BaseCommand):
    help = "List active orders that have waited too long; exit 1 when there are any."

    def add_arguments(self, parser):
        parser.add_argument("--pending-minutes", type=int, default=15, help="PENDING: merchant has not answered")
        parser.add_argument("--accepted-minutes", type=int, default=20, help="ACCEPTED delivery order without a courier")
        parser.add_argument("--transit-minutes", type=int, default=90, help="ASSIGNED/PICKED without a status change")
        parser.add_argument("--ping-url", default=os.environ.get("STUCK_ORDERS_PING_URL", ""))

    def handle(self, *args, **o):
        now = timezone.now()

        def older(minutes):
            return now - timedelta(minutes=minutes)

        stuck = Order.objects.filter(
            Q(order_status=OrderStatus.PENDING, created_at__lt=older(o["pending_minutes"]))
            | (Q(order_status=OrderStatus.ACCEPTED, rider__isnull=True, is_picked_up=False, own_delivery=False,
                 accepted_at__lt=older(o["accepted_minutes"])) & ~HELD)
            | Q(order_status__in=[OrderStatus.ASSIGNED, OrderStatus.PICKED], updated_at__lt=older(o["transit_minutes"]))
        ).order_by("created_at")
        lines = []
        for order in stuck:
            since = order.created_at if order.order_status == OrderStatus.PENDING else (
                order.accepted_at if order.order_status == OrderStatus.ACCEPTED and order.accepted_at else order.updated_at)
            lines.append(f"{order.order_id} {order.order_status} {int((now - since).total_seconds() // 60)} min")
        report = "\n".join(lines)
        if o["ping_url"]:
            self._ping(o["ping_url"], report)
        if lines:
            self.stdout.write(f"{len(lines)} stuck order(s):\n{report}")
            sys.exit(1)
        self.stdout.write("no stuck orders")

    def _ping(self, url, report):
        try:
            if report:
                httpx.post(url.rstrip("/") + "/fail", content=f"{len(report.splitlines())} stuck orders:\n{report}"[:10000], timeout=10)
            else:
                httpx.get(url, timeout=10)
        except httpx.HTTPError as e:
            self.stderr.write(f"warning: could not reach {url}: {e}")
