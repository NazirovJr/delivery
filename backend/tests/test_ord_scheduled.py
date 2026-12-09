"""Orders placed for a time: limits, opening hours at that time, early acceptance, release to couriers, reminders."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts import push
from apps.accounts.sms import ConsoleSender
from apps.catalog.models import Food
from apps.core.models import Configuration
from apps.orders import dispatch, services, tasks
from apps.orders.models import HELD, Order, OrderStatus
from apps.orders.services import DAYS

from .conftest import token_for
from .test_office import LAT, LNG, make_rider, pushes, set_mode


@pytest.fixture(autouse=True)
def _run_on_commit_now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


@pytest.fixture(autouse=True)
def _clean_outbox():
    push.console_outbox.clear()
    ConsoleSender.sent.clear()


def place_at(customer, restaurant, when, **kw):
    food = Food.objects.get(category__restaurant=restaurant)
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False, scheduled_for=when,
        order_input=[{"food": food.pk, "variation": food.variations.first().pk, "quantity": 3}],
        address={"latitude": LAT + 0.01, "longitude": LNG + 0.01, "deliveryAddress": "Somewhere"}, **kw)


def in_(**delta):
    return timezone.now() + timedelta(**delta)


def scheduled_accepted(customer, restaurant, store_user, when):
    order = place_at(customer, restaurant, when)
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    return Order.objects.get(pk=order.pk)


def force_release_time(order, minutes_ago):
    """Make release_at (due - 30 min delivery - 15 min margin) fall `minutes_ago` minutes back."""
    Order.objects.filter(pk=order.pk).update(scheduled_for=timezone.now() + timedelta(minutes=45 - minutes_ago))


# ---------- placing ----------

def test_ordinary_order_has_no_schedule(zone, restaurant, customer):
    order = place_at(customer, restaurant, None)
    assert order.scheduled_for is None and order.released_at is None and not order.is_held


def test_time_limits(zone, restaurant, customer):
    with pytest.raises(services.OrderError):
        place_at(customer, restaurant, in_(minutes=40))
    with pytest.raises(services.OrderError):
        place_at(customer, restaurant, in_(days=7, minutes=5))
    when = in_(hours=3)
    order = place_at(customer, restaurant, when)
    assert order.scheduled_for == when and order.expected_time == when and order.order_status == OrderStatus.PENDING


def test_open_at_the_chosen_time_not_now(zone, restaurant, customer):
    when = timezone.localtime(in_(days=3))
    restaurant.opening_times = [{"day": DAYS[when.weekday()], "times": [{"startTime": ["00", "00"], "endTime": ["23", "59"]}]}]
    restaurant.save()
    assert place_at(customer, restaurant, when).scheduled_for == when  # closed today, open that day
    restaurant.opening_times = []
    restaurant.save()
    with pytest.raises(services.OrderError):
        place_at(customer, restaurant, when)


def test_manual_stop_still_applies_now(zone, restaurant, customer):
    restaurant.is_available = False
    restaurant.save()
    with pytest.raises(services.OrderError):
        place_at(customer, restaurant, in_(hours=3))


# ---------- accepting ahead ----------

def test_accept_ahead_sets_times_from_the_schedule(zone, restaurant, customer, store_user):
    when = in_(hours=3)
    order = scheduled_accepted(customer, restaurant, store_user, when)
    assert order.completion_time == when and order.expected_time == when
    assert order.preparation_time == when - timedelta(minutes=restaurant.delivery_time)
    assert order.released_at is None and order.is_held


def test_accept_inside_the_lead_time_prepares_now_and_releases(zone, restaurant, customer, store_user):
    order = place_at(customer, restaurant, in_(minutes=50))
    Order.objects.filter(pk=order.pk).update(scheduled_for=in_(minutes=20))  # release_at has passed
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    order = Order.objects.get(pk=order.pk)
    assert order.released_at is not None and not order.is_held
    assert order.preparation_time <= timezone.now()


# ---------- couriers ----------

def test_held_order_is_not_offered_or_assigned(zone, restaurant, customer, store_user, rider):
    set_mode(Configuration.DispatchMode.AUTO)
    make_rider(zone, "near", LAT, LNG)
    order = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    assert not dispatch.needs_courier(order)
    assert order.rider_id is None and not pushes("zone_order")
    assert not Order.objects.exclude(HELD).filter(pk=order.pk).exists()
    assert services.staff_assign(order.pk, rider, None).rider_id == rider.pk  # the office may assign by hand


def test_rider_list_hides_held_orders(api, zone, restaurant, customer, store_user, rider):
    held = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    query = "{ riderOrders { _id scheduledFor releasedAt } }"
    assert api(query, token=token_for(rider.user))["riderOrders"] == []
    tasks.release_scheduled_orders()  # not due yet
    force_release_time(held, 1)
    tasks.release_scheduled_orders()
    rows = api(query, token=token_for(rider.user))["riderOrders"]
    assert [r["_id"] for r in rows] == [str(held.pk)] and rows[0]["releasedAt"] and rows[0]["scheduledFor"]


# ---------- release ----------

def test_release_once_pushes_the_merchant_and_dispatches(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.AUTO)
    store_user.notification_token = "ExponentPushToken[store]"
    store_user.save()
    rd = make_rider(zone, "near", LAT, LNG)
    order = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    assert tasks.release_scheduled_orders() == 0
    force_release_time(order, 2)
    assert tasks.release_scheduled_orders() == 1
    order.refresh_from_db()
    assert order.released_at is not None and order.rider_id == rd.pk  # AUTO assigned it
    msgs = [m for m in push.console_outbox if m["to"] == "ExponentPushToken[store]" and "Пора готовить" in m["title"]]
    assert len(msgs) == 1 and order.order_id in msgs[0]["title"]
    assert tasks.release_scheduled_orders() == 0  # once only
    assert tasks.sweep_reminders_task() == 0


def test_release_in_manual_mode_offers_to_the_zone(zone, restaurant, customer, store_user):
    make_rider(zone, "near", LAT, LNG, token="ExponentPushToken[near]")
    order = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    force_release_time(order, 1)
    tasks.sweep_reminders_task()
    assert pushes("zone_order")


def test_not_yet_accepted_orders_are_not_released(zone, restaurant, customer):
    order = place_at(customer, restaurant, in_(hours=3))
    force_release_time(order, 5)
    tasks.release_scheduled_orders()
    order.refresh_from_db()
    assert order.released_at is None


# ---------- reminders ----------

def test_no_unassigned_alert_before_release(zone, restaurant, customer, store_user, config):
    config.dispatcher_phone = "+992920000000"
    config.save()
    order = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    Order.objects.filter(pk=order.pk).update(accepted_at=timezone.now() - timedelta(hours=2))
    assert tasks.unassigned_alert_task(order.pk) == "skipped"
    assert tasks.sweep_reminders_task() == 0
    assert not ConsoleSender.sent
    force_release_time(order, 1)
    Order.objects.filter(pk=order.pk).update(released_at=timezone.now())
    assert tasks.unassigned_alert_task(order.pk) == "skipped"  # counted from the release, not the acceptance


def test_office_is_warned_once_about_an_unaccepted_scheduled_order(zone, restaurant, customer, store_user):
    from apps.accounts.models import User

    User.objects.create_superuser("boss", password="x-pass-123", notification_token="ExponentPushToken[boss]")
    order = place_at(customer, restaurant, in_(hours=3))
    tasks.release_scheduled_orders()
    assert not [m for m in push.console_outbox if m["title"] == "Заказ ко времени не принят"]
    force_release_time(order, -20)  # release in 20 minutes: inside the 30 minute warning
    tasks.release_scheduled_orders()
    tasks.release_scheduled_orders()
    assert len([m for m in push.console_outbox if m["title"] == "Заказ ко времени не принят"]) == 1


# ---------- cancelling ----------

def test_customer_cancels_a_scheduled_order_until_release(zone, restaurant, customer, store_user):
    order = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    assert services.customer_cancel(order.pk, customer).order_status == OrderStatus.CANCELLED
    released = scheduled_accepted(customer, restaurant, store_user, in_(hours=3))
    force_release_time(released, 1)
    tasks.release_scheduled_orders()
    with pytest.raises(services.OrderError):
        services.customer_cancel(released.pk, customer)


def test_ordinary_accepted_order_still_cannot_be_cancelled(zone, restaurant, customer, store_user):
    order = place_at(customer, restaurant, None)
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    with pytest.raises(services.OrderError):
        services.customer_cancel(order.pk, customer)


# ---------- API ----------

PLACE = """mutation($rest: String!, $food: String!, $var: String!, $when: String) { placeOrder(
  restaurant: $rest, orderInput: [{food: $food, variation: $var, quantity: 3}], paymentMethod: "COD", tipping: 0,
  taxationAmount: 0, address: {latitude: %s, longitude: %s, deliveryAddress: "x"}, orderDate: "", isPickedUp: false,
  deliveryCharges: 0, scheduledFor: $when) { _id scheduledFor scheduledAt releasedAt expectedTime } }""" % (LAT + 0.01, LNG + 0.01)


def test_place_order_with_scheduled_for(api, zone, restaurant, customer):
    customer.phone_is_verified = True
    customer.save()
    food = Food.objects.get(category__restaurant=restaurant)
    when = in_(hours=3).replace(microsecond=0)
    variables = {"rest": str(restaurant.pk), "food": str(food.pk), "var": str(food.variations.first().pk),
                 "when": when.isoformat()}
    data = api(PLACE, variables, token=token_for(customer))["placeOrder"]
    assert data["scheduledFor"] == data["scheduledAt"] == data["expectedTime"] and data["releasedAt"] is None
    assert Order.objects.get(pk=data["_id"]).scheduled_for == when
    bad = api(PLACE, {**variables, "when": "not a date"}, token=token_for(customer), expect_errors=True)
    assert bad["errors"]
