"""Races in the order and money flows: real threads, one DB connection each, a barrier to line them up."""
import threading

import pytest
from django.db import connection
from django.utils.translation import gettext

from apps.core.models import Configuration
from apps.delivery.models import WithdrawRequest
from apps.orders import services
from apps.orders.models import Order, OrderEvent, OrderStatus

from .test_office import LAT, LNG, accepted, make_rider, place, set_mode

pytestmark = pytest.mark.django_db(transaction=True)

MUTATION = "mutation($a: Float!) { createWithdrawRequest(requestAmount: $a) { _id } }"
OPEN = WithdrawRequest.Status.REQUESTED


def race(*calls):
    """Run the callables at the same moment; return one (result, error) pair per call."""
    barrier = threading.Barrier(len(calls))
    out = [None] * len(calls)

    def run(i, fn):
        try:
            barrier.wait()
            out[i] = (fn(), None)
        except Exception as e:
            out[i] = (None, e)
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(i, fn)) for i, fn in enumerate(calls)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return out


def wins(results):
    return [r for r, e in results if e is None]


def errors(results):
    return [e for _, e in results if e is not None]


def test_double_accept_succeeds_once(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.SELF)
    order = place(customer, restaurant)
    res = race(*[lambda: services.merchant_accept(order.pk, restaurant, store_user, 10)] * 2)
    assert len(wins(res)) == 1
    assert all(isinstance(e, services.OrderError) for e in errors(res))
    assert Order.objects.get(pk=order.pk).order_status == OrderStatus.ACCEPTED
    assert OrderEvent.objects.filter(order=order, note__startswith="accepted").count() == 1


def test_double_rider_take_gives_one_courier(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.SELF)
    a, b = make_rider(zone, "a", LAT, LNG), make_rider(zone, "b", LAT, LNG)
    order = accepted(customer, restaurant, store_user)
    res = race(lambda: services.rider_take(order.pk, a, a.user), lambda: services.rider_take(order.pk, b, b.user))
    assert len(wins(res)) == 1
    (err,) = errors(res)
    assert isinstance(err, services.OrderError) and str(err) == gettext("Another courier already took this order")
    final = Order.objects.get(pk=order.pk)
    assert final.rider_id == wins(res)[0].rider_id and final.order_status == OrderStatus.ASSIGNED
    assert OrderEvent.objects.filter(order=order, note__contains="took it").count() == 1


def test_staff_assign_against_rider_take_is_consistent(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.SELF)
    taker, target = make_rider(zone, "taker", LAT, LNG), make_rider(zone, "target", LAT, LNG)
    order = accepted(customer, restaurant, store_user)
    res = race(lambda: services.rider_take(order.pk, taker, taker.user),
               lambda: services.staff_assign(order.pk, target, None, reassign=True))
    final = Order.objects.get(pk=order.pk)
    assert final.order_status == OrderStatus.ASSIGNED
    # staff may re-assign after the take, but a take never overrides staff
    assert final.rider_id == target.pk
    assert res[1][1] is None
    took = res[0][1] is None
    assert OrderEvent.objects.filter(order=order, note__contains="took it").count() == int(took)
    assert OrderEvent.objects.filter(order=order, note__contains="by staff").count() == 1


@pytest.fixture
def balance(monkeypatch):
    monkeypatch.setattr("apps.delivery.services.rider_wallet", lambda r: {"current": 100.0})
    monkeypatch.setattr("apps.delivery.services.restaurant_wallet", lambda r: {"current": 100.0})


def withdraw_race(token):
    from tests.conftest import Api
    return race(*[lambda: Api()(MUTATION, {"a": 50}, token=token, expect_errors=True)] * 2)


def test_parallel_rider_withdraw_makes_one(rider, balance):
    from tests.conftest import token_for
    res = withdraw_race(token_for(rider.user))
    assert sum("errors" not in r for r, _ in res) == 1
    assert WithdrawRequest.objects.filter(rider=rider, status=OPEN).count() == 1


def test_parallel_restaurant_withdraw_makes_one(restaurant, store_user, balance):
    from tests.conftest import token_for
    res = withdraw_race(token_for(store_user))
    assert sum("errors" not in r for r, _ in res) == 1
    assert WithdrawRequest.objects.filter(restaurant=restaurant, status=OPEN).count() == 1


def test_concurrent_orders_get_unique_numbers(zone, restaurant, customer):
    n = 4
    res = race(*[lambda: place(customer, restaurant)] * n)
    assert not errors(res)
    ids = list(Order.objects.filter(restaurant=restaurant).values_list("order_id", flat=True))
    assert len(ids) == n and len(set(ids)) == n


def test_double_offer_and_double_answer_apply_once(zone, restaurant, customer, store_user):
    order = place(customer, restaurant)
    offer = lambda: services.propose_change(order.pk, store_user, restaurant=restaurant, kind="EXTRA_COST",  # noqa: E731
                                            text="Sauce", amount=3)
    res = race(offer, offer)
    assert len(wins(res)) == 1 and all(isinstance(e, services.OrderError) for e in errors(res))
    change = wins(res)[0]
    res = race(*[lambda: services.answer_change(change.pk, customer, True)] * 2)
    assert not errors(res)
    assert Order.objects.get(pk=order.pk).order_amount == order.order_amount + 3
    assert order.items.count() == 2
