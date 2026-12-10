"""Arrival estimate: preparation time plus the ride (not the merchant's typical delivery time), recalculated on ready and pickup."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.api import serializers as S
from apps.orders import services
from apps.orders.models import Order

from .test_office import make_rider
from .test_ord_scheduled import place_at


@pytest.fixture(autouse=True)
def _run_on_commit_now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


def test_accept_adds_prep_and_ride_not_typical_delivery_time(zone, restaurant, customer, store_user):
    restaurant.delivery_time = 30
    restaurant.save()
    order = place_at(customer, restaurant, None)
    services.merchant_accept(order.pk, restaurant, store_user, 20)
    order = Order.objects.get(pk=order.pk)
    ride = order.ride_time
    assert timedelta(minutes=5) <= ride < timedelta(minutes=20)
    assert order.completion_time == order.preparation_time + ride
    assert order.completion_time - order.accepted_at == timedelta(minutes=20) + ride
    e = S.eta(order)
    assert e["estimatedArrivalAt"] == S.iso(order.completion_time)
    assert e["windowStartAt"] == S.iso(order.completion_time - timedelta(minutes=5))
    assert e["windowEndAt"] == S.iso(order.completion_time + timedelta(minutes=10))


def test_ready_moves_arrival_to_now_plus_ride(zone, restaurant, customer, store_user):
    order = place_at(customer, restaurant, None)
    services.merchant_accept(order.pk, restaurant, store_user, 40)
    order = services.merchant_ready(order.pk, restaurant, store_user)
    assert order.completion_time == order.ready_at + order.ride_time
    assert order.completion_time < order.preparation_time + order.ride_time  # ready early: arrival moves earlier


def test_pickup_recalculates_from_pickup(zone, restaurant, customer, store_user):
    order = place_at(customer, restaurant, None)
    services.merchant_accept(order.pk, restaurant, store_user, 40)
    rider = make_rider(zone, "eta-r")
    services.staff_assign(order.pk, rider, store_user)
    services.rider_set_status(order.pk, rider, store_user, "PICKED")
    order = Order.objects.get(pk=order.pk)
    assert order.completion_time == order.picked_at + order.ride_time


def test_scheduled_order_keeps_due_time(zone, restaurant, customer, store_user):
    when = timezone.now() + timedelta(hours=3)
    order = place_at(customer, restaurant, when)
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    order = services.merchant_ready(order.pk, restaurant, store_user)
    assert order.completion_time == when


def test_self_pickup_has_no_ride(zone, restaurant, customer, store_user):
    order = place_at(customer, restaurant, None)
    Order.objects.filter(pk=order.pk).update(is_picked_up=True)
    services.merchant_accept(order.pk, restaurant, store_user, 20)
    order = Order.objects.get(pk=order.pk)
    assert order.ride_time == timedelta(0) and order.completion_time == order.preparation_time
    order = services.merchant_ready(order.pk, restaurant, store_user)
    assert order.completion_time == order.ready_at
