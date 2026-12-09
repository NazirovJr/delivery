"""Monitoring: the Celery heartbeat and the database-only stuck-order check."""
from datetime import timedelta
from io import StringIO
from unittest import mock

import httpx
import pytest
from django.conf import settings
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone

from apps.accounts.tasks import heartbeat_task
from apps.orders.models import Order, OrderStatus

from .test_office import accepted, place


def run(*args):
    out = StringIO()
    try:
        call_command("check_stuck_orders", *args, stdout=out, stderr=StringIO())
        return 0, out.getvalue()
    except SystemExit as e:
        return e.code, out.getvalue()


# ---------- heartbeat ----------

def test_heartbeat_is_scheduled_every_five_minutes():
    entry = settings.CELERY_BEAT_SCHEDULE["heartbeat"]
    assert entry["task"] == "apps.accounts.tasks.heartbeat_task" and entry["schedule"] == 300.0


@override_settings(HEARTBEAT_PING_URL="")
def test_heartbeat_without_url_does_nothing():
    with mock.patch("apps.accounts.tasks.httpx.get") as get:
        heartbeat_task()
    get.assert_not_called()


@override_settings(HEARTBEAT_PING_URL="https://hc.example/ping/abc")
def test_heartbeat_pings_and_survives_network_errors():
    with mock.patch("apps.accounts.tasks.httpx.get") as get:
        heartbeat_task()
    assert get.call_args.args == ("https://hc.example/ping/abc",) and get.call_args.kwargs["timeout"] <= 10
    with mock.patch("apps.accounts.tasks.httpx.get", side_effect=httpx.ConnectError("down")):
        heartbeat_task()  # logged, not raised


# ---------- check_stuck_orders ----------

@pytest.mark.django_db
def test_fresh_orders_are_not_stuck(customer, restaurant):
    place(customer, restaurant)
    accepted(customer, restaurant)
    assert run() == (0, "no stuck orders\n")


@pytest.mark.django_db
def test_old_accepted_order_without_courier_is_reported(customer, restaurant):
    order = accepted(customer, restaurant)
    Order.objects.filter(pk=order.pk).update(accepted_at=timezone.now() - timedelta(minutes=30))
    code, out = run()
    assert code == 1 and order.order_id in out and "ACCEPTED" in out


@pytest.mark.django_db
def test_thresholds_per_status(customer, restaurant):
    order = place(customer, restaurant)
    Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timedelta(minutes=20))
    assert run()[0] == 1
    assert run("--pending-minutes", "30")[0] == 0
    Order.objects.filter(pk=order.pk).update(order_status=OrderStatus.PICKED)
    Order.objects.filter(pk=order.pk).update(updated_at=timezone.now() - timedelta(minutes=100))
    assert run()[0] == 1 and run("--transit-minutes", "120")[0] == 0


@pytest.mark.django_db
def test_ping_goes_to_ok_or_fail_url(customer, restaurant):
    url = "https://hc.example/ping/abc"
    with mock.patch("apps.core.management.commands.check_stuck_orders.httpx") as http:
        http.HTTPError = httpx.HTTPError
        assert run("--ping-url", url)[0] == 0
        http.get.assert_called_once_with(url, timeout=10)
        http.post.assert_not_called()
        order = accepted(customer, restaurant)
        Order.objects.filter(pk=order.pk).update(accepted_at=timezone.now() - timedelta(minutes=30))
        assert run("--ping-url", url)[0] == 1
        assert http.post.call_args.args == (url + "/fail",)
        assert order.order_id in http.post.call_args.kwargs["content"]
