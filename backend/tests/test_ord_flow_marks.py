"""Order flow extras: 'ready', courier marks (arrived / no answer), courier release, unaccepted-order alert."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts import push
from apps.accounts.models import User
from apps.accounts.sms import ConsoleSender
from apps.core.models import Configuration
from apps.orders import dispatch, services, tasks
from apps.orders.models import Order, OrderEvent, OrderStatus

from .conftest import token_for
from .test_office import LAT, LNG, accepted, dispatcher, make_rider, office_shop, place, set_mode  # noqa: F401

FIELDS = "{ _id orderStatus readyAt arrivedAt noAnswerAt rider { _id } }"


@pytest.fixture(autouse=True)
def _now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())
    push.console_outbox.clear()
    ConsoleSender.sent.clear()


@pytest.fixture
def boss(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss",
                                         notification_token="ExponentPushToken[boss]")


def titles():
    return [m["title"] for m in push.console_outbox]


def assigned(customer, restaurant, store_user, rider):
    order = accepted(customer, restaurant, store_user)
    services.staff_assign(order.pk, rider, None)
    return Order.objects.get(pk=order.pk)


def picked(customer, restaurant, store_user, rider):
    order = assigned(customer, restaurant, store_user, rider)
    services.rider_set_status(order.pk, rider, None, "PICKED")
    return Order.objects.get(pk=order.pk)


# ---------- ready ----------

def test_ready_tells_the_courier_once(zone, restaurant, customer, store_user):
    rd = make_rider(zone, "rd", LAT, LNG, token="ExponentPushToken[rd]")
    order = assigned(customer, restaurant, store_user, rd)
    push.console_outbox.clear()
    got = services.merchant_ready(order.pk, restaurant, store_user)
    assert got.ready_at and OrderEvent.objects.filter(order=order, note="ready").count() == 1
    assert titles() == ["Заказ готов"] and "можно забирать" in push.console_outbox[0]["body"]
    stamp = got.ready_at
    push.console_outbox.clear()
    again = services.merchant_ready(order.pk, restaurant, store_user)
    assert again.ready_at == stamp and not push.console_outbox
    assert OrderEvent.objects.filter(order=order, note="ready").count() == 1


def test_ready_for_pickup_notifies_the_customer(zone, restaurant, customer, store_user):
    customer.notification_token = "ExponentPushToken[c]"
    customer.save()
    order = place(customer, restaurant, pickup=True)
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    push.console_outbox.clear()
    services.merchant_ready(order.pk, restaurant, store_user)
    assert titles() == ["Заказ готов"] and order.order_id in push.console_outbox[0]["body"]


def test_ready_rules(zone, restaurant, customer, store_user, office_shop, dispatcher):  # noqa: F811
    pending = place(customer, restaurant)
    with pytest.raises(services.OrderError):
        services.merchant_ready(pending.pk, restaurant, store_user)
    order = accepted(customer, restaurant, store_user)
    with pytest.raises(services.OrderError):  # another merchant's order
        services.merchant_ready(order.pk, office_shop, store_user)
    rd = make_rider(zone, "rd")
    services.staff_assign(order.pk, rd, None)
    services.rider_set_status(order.pk, rd, None, "PICKED")
    with pytest.raises(services.OrderError):
        services.merchant_ready(order.pk, restaurant, store_user)
    other = accepted(customer, restaurant, store_user)
    assert services.merchant_ready(other.pk, None, dispatcher).ready_at  # the office acts for the merchant


def test_ready_mutations(api, zone, restaurant, customer, store_user, dispatcher):  # noqa: F811
    order = accepted(customer, restaurant, store_user)
    got = api("mutation($o:ID!){storeOrderReady(orderId:$o)" + FIELDS + "}", {"o": str(order.pk)},
              token=token_for(store_user))["storeOrderReady"]
    assert got["readyAt"] and got["orderStatus"] == "ACCEPTED"
    other = accepted(customer, restaurant, store_user)
    got = api("mutation($o:ID!){officeOrderReady(orderId:$o)" + FIELDS + "}", {"o": str(other.pk)},
              token=token_for(dispatcher))["officeOrderReady"]
    assert got["readyAt"]
    body = api("mutation($o:ID!){officeOrderReady(orderId:$o)" + FIELDS + "}", {"o": str(other.pk)},
               token=token_for(store_user), expect_errors=True)
    assert body["errors"]


# ---------- courier marks ----------

def test_arrived_then_no_answer(zone, restaurant, customer, store_user, boss):
    customer.notification_token = "ExponentPushToken[c]"
    customer.save()
    rd = make_rider(zone, "rd", LAT, LNG)
    order = picked(customer, restaurant, store_user, rd)
    with pytest.raises(services.OrderError):  # not yet at the address
        services.rider_mark(order.pk, rd, None, "NO_ANSWER")
    push.console_outbox.clear()
    got = services.rider_mark(order.pk, rd, None, "arrived")
    assert got.arrived_at and titles() == ["Курьер на месте"]
    assert str(order.order_amount) in push.console_outbox[0]["body"] and order.order_id in push.console_outbox[0]["body"]
    stamp = got.arrived_at
    push.console_outbox.clear()
    assert services.rider_mark(order.pk, rd, None, "ARRIVED").arrived_at == stamp and not push.console_outbox

    got = services.rider_mark(order.pk, rd, None, "NO_ANSWER")
    assert got.no_answer_at and "Курьер не может до вас дозвониться" in titles()
    assert "Клиент не отвечает" in titles() and len(ConsoleSender.sent) == 1
    assert ConsoleSender.sent[0][0] == customer.phone
    services.rider_mark(order.pk, rd, None, "NO_ANSWER")
    assert len(ConsoleSender.sent) == 1
    notes = list(OrderEvent.objects.filter(order=order).values_list("note", flat=True))
    assert "arrived" in notes and "no_answer" in notes and notes.count("no_answer") == 1


def test_marks_rules(zone, restaurant, customer, store_user):
    rd, other = make_rider(zone, "rd"), make_rider(zone, "other")
    order = assigned(customer, restaurant, store_user, rd)
    with pytest.raises(services.OrderError):  # not picked up yet
        services.rider_mark(order.pk, rd, None, "ARRIVED")
    services.rider_set_status(order.pk, rd, None, "PICKED")
    with pytest.raises(services.OrderError):
        services.rider_mark(order.pk, other, None, "ARRIVED")
    with pytest.raises(services.OrderError):
        services.rider_mark(order.pk, rd, None, "SOMETHING")
    services.rider_set_status(order.pk, rd, None, "DELIVERED")
    with pytest.raises(services.OrderError):
        services.rider_mark(order.pk, rd, None, "ARRIVED")


def test_mark_mutations(api, zone, restaurant, customer, store_user):
    rd = make_rider(zone, "rd")
    tok = token_for(rd.user)
    order = picked(customer, restaurant, store_user, rd)
    q = "mutation($i:String!,$m:String!){riderMarkOrder(id:$i,mark:$m)" + FIELDS + "}"
    got = api(q, {"i": str(order.pk), "m": "ARRIVED"}, token=tok)["riderMarkOrder"]
    assert got["arrivedAt"] and not got["noAnswerAt"]
    got = api(q, {"i": str(order.pk), "m": "NO_ANSWER"}, token=tok)["riderMarkOrder"]
    assert got["noAnswerAt"]


# ---------- courier release ----------

def test_release_returns_the_order_and_skips_that_courier(zone, restaurant, customer, store_user, boss, monkeypatch):
    set_mode(Configuration.DispatchMode.SELF)
    rd, other = make_rider(zone, "rd", LAT, LNG), make_rider(zone, "other", LAT + 0.01, LNG)
    order = assigned(customer, restaurant, store_user, rd)
    gone = []
    monkeypatch.setattr("apps.orders.events.rider_unassigned", lambda o, r: gone.append(r.pk))
    push.console_outbox.clear()
    got = services.rider_release(order.pk, rd, None, "  car broke  " + "x" * 300)
    assert got.order_status == OrderStatus.ACCEPTED and got.rider_id is None and got.assigned_at is None
    assert gone == [rd.pk] and list(got.declined_riders.all()) == [rd]
    assert "Курьер отказался от заказа" in titles() and "Заказ принят" not in titles()
    ev = OrderEvent.objects.filter(order=order, note__startswith=f"courier {rd.pk} released: car broke").get()
    assert len(ev.note) <= 255
    assert [s["rider"].pk for s in dispatch.rider_suggestions(got)] == [other.pk]
    set_mode(Configuration.DispatchMode.AUTO)
    assert dispatch.auto_assign(got) and Order.objects.get(pk=order.pk).rider_id == other.pk


def test_release_is_only_for_an_assigned_order(zone, restaurant, customer, store_user):
    rd, other = make_rider(zone, "rd"), make_rider(zone, "other")
    order = accepted(customer, restaurant, store_user)
    with pytest.raises(services.OrderError):  # not theirs
        services.rider_release(order.pk, rd, None, "no")
    services.staff_assign(order.pk, rd, None)
    with pytest.raises(services.OrderError):
        services.rider_release(order.pk, other, None, "no")
    with pytest.raises(services.OrderError):
        services.rider_release(order.pk, rd, None, "  ")
    services.rider_set_status(order.pk, rd, None, "PICKED")
    with pytest.raises(services.OrderError, match="office|офис"):
        services.rider_release(order.pk, rd, None, "no")
    assert Order.objects.get(pk=order.pk).rider_id == rd.pk


def test_declined_courier_can_take_the_order_by_hand(zone, restaurant, customer, store_user):
    rd = make_rider(zone, "rd")
    order = assigned(customer, restaurant, store_user, rd)
    services.rider_release(order.pk, rd, None, "far")
    assert services.rider_take(order.pk, rd, None).rider_id == rd.pk


def test_release_mutation(api, zone, restaurant, customer, store_user):
    rd = make_rider(zone, "rd")
    order = assigned(customer, restaurant, store_user, rd)
    got = api("mutation($i:String!,$r:String!){riderReleaseOrder(id:$i,reason:$r)" + FIELDS + "}",
              {"i": str(order.pk), "r": "sick"}, token=token_for(rd.user))["riderReleaseOrder"]
    assert got["orderStatus"] == "ACCEPTED" and got["rider"] is None


# ---------- unaccepted order alert ----------

def age(order, minutes):
    Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timedelta(minutes=minutes))


def alerts():
    return [m for m in push.console_outbox if m["title"] == "Заведение не принимает заказ"]


def test_unaccepted_alert_fires_once(zone, restaurant, customer, boss):
    order = place(customer, restaurant)
    push.console_outbox.clear()
    assert tasks.unaccepted_alert_task(order.pk) == "skipped"  # too early
    age(order, 6)
    assert tasks.sweep_reminders_task() == 2  # this alert and the merchant SMS
    msg = alerts()
    assert len(msg) == 1 and restaurant.phone in msg[0]["body"] and order.order_id in msg[0]["body"]
    assert Order.objects.get(pk=order.pk).unaccepted_alert_at
    assert tasks.unaccepted_alert_task(order.pk) == "skipped" and len(alerts()) == 1


def test_unaccepted_alert_skips_accepted_office_run_and_off(zone, restaurant, office_shop, customer, store_user, boss):  # noqa: F811
    ok, done, office = place(customer, restaurant), place(customer, restaurant), place(customer, office_shop)
    services.merchant_accept(done.pk, restaurant, store_user, 10)
    for o in (ok, done, office):
        age(o, 10)
    push.console_outbox.clear()
    assert tasks.unaccepted_alert_task(done.pk) == "skipped" and tasks.unaccepted_alert_task(office.pk) == "skipped"
    Configuration.objects.filter(pk=1).update(unaccepted_alert_minutes=0)
    assert tasks.unaccepted_alert_task(ok.pk) == "skipped" and not alerts()
    Configuration.objects.filter(pk=1).update(unaccepted_alert_minutes=5)
    assert tasks.unaccepted_alert_task(ok.pk) == "sent" and len(alerts()) == 1
