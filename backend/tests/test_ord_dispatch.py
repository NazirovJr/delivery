"""Courier assignment: eligibility rules live in the services, auto-assign is race-safe."""
import threading

import pytest
from django.db import connection

from apps.core.models import Configuration
from apps.orders import dispatch, services
from apps.orders.models import Order, OrderStatus

from .test_office import LAT, LNG, accepted, make_rider, place, set_mode


@pytest.fixture
def commit_now(monkeypatch):
    """Non-transactional tests never commit: run after-commit hooks (the dispatch) at once."""
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


@pytest.mark.usefixtures("commit_now")
def test_auto_assign_skips_inactive_unavailable_and_full(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.AUTO, max_rider_load=1)
    inactive = make_rider(zone, "inactive", LAT, LNG)
    inactive.is_active = False
    inactive.save()
    make_rider(zone, "offline", LAT, LNG, online=False)
    full = make_rider(zone, "full", LAT, LNG)
    assert accepted(customer, restaurant, store_user).rider_id == full.pk  # auto-assigned
    # the only eligible courier is at the limit: nobody is left
    third = accepted(customer, restaurant, store_user)
    assert third.rider_id is None and third.order_status == OrderStatus.ACCEPTED
    assert not dispatch.auto_assign(third)


@pytest.mark.usefixtures("commit_now")
def test_auto_assign_skips_courier_who_went_inactive(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.AUTO)
    rd = make_rider(zone, "gone", LAT, LNG)
    assert accepted(customer, restaurant, store_user).rider_id == rd.pk
    rd.is_active = False
    rd.save()
    assert accepted(customer, restaurant, store_user).rider_id is None


def test_inactive_courier_cannot_be_staff_assigned(zone, restaurant, customer, store_user):
    rd = make_rider(zone, "inactive")
    rd.is_active = False
    rd.save()
    order = accepted(customer, restaurant, store_user)
    with pytest.raises(services.OrderError):
        services.staff_assign(order.pk, rd, None)
    assert Order.objects.get(pk=order.pk).rider_id is None


def test_unavailable_courier_cannot_self_take(zone, restaurant, customer, store_user):
    rd = make_rider(zone, "offline", online=False)
    order = accepted(customer, restaurant, store_user)
    with pytest.raises(services.OrderError):
        services.rider_take(order.pk, rd, None)
    assert Order.objects.get(pk=order.pk).rider_id is None


@pytest.mark.django_db(transaction=True)
def test_concurrent_auto_assign_respects_max_rider_load(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.AUTO, max_rider_load=1)
    make_rider(zone, "a", LAT, LNG)
    make_rider(zone, "b", LAT, LNG)
    orders = [place(customer, restaurant) for _ in range(2)]
    barrier = threading.Barrier(2)
    errors = []

    def accept(order):
        try:
            barrier.wait()
            services.merchant_accept(order.pk, restaurant, store_user, 10)
        except Exception as e:  # surfaced in the main thread
            errors.append(e)
        finally:
            connection.close()

    threads = [threading.Thread(target=accept, args=(o,)) for o in orders]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert not errors
    riders = [Order.objects.get(pk=o.pk).rider_id for o in orders]
    assert None not in riders and riders[0] != riders[1]


def _spy_unassigned(monkeypatch):
    calls = []
    monkeypatch.setattr("apps.orders.events.rider_unassigned", lambda order, rider: calls.append(rider.pk))
    return calls


def test_auto_assign_on_stale_order_keeps_courier_who_took_it(zone, restaurant, customer, store_user, monkeypatch):
    a = make_rider(zone, "a", LAT, LNG)
    b = make_rider(zone, "b", LAT, LNG)
    stale = accepted(customer, restaurant, store_user)
    services.rider_take(stale.pk, a, a.user)
    calls = _spy_unassigned(monkeypatch)
    assert not dispatch.auto_assign(stale)
    assert Order.objects.get(pk=stale.pk).rider_id == a.pk
    assert calls == []
    assert b.orders.count() == 0


def test_staff_assign_refuses_assigned_order_without_reassign(zone, restaurant, customer, store_user):
    a, b = make_rider(zone, "a"), make_rider(zone, "b")
    order = accepted(customer, restaurant, store_user)
    services.staff_assign(order.pk, a, None)
    with pytest.raises(services.OrderError):
        services.staff_assign(order.pk, b, None)
    assert Order.objects.get(pk=order.pk).rider_id == a.pk


def test_office_reassign_moves_order_and_notifies_previous_courier(zone, restaurant, customer, store_user, monkeypatch):
    a, b = make_rider(zone, "a"), make_rider(zone, "b")
    order = accepted(customer, restaurant, store_user)
    services.staff_assign(order.pk, a, None)
    calls = _spy_unassigned(monkeypatch)
    services.staff_assign(order.pk, b, None, reassign=True)
    assert Order.objects.get(pk=order.pk).rider_id == b.pk
    assert calls == [a.pk]
