"""What the recipient of somebody else's order hears, and the customer whose order nobody takes."""
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts import push
from apps.accounts.sms import ConsoleSender
from apps.orders import events, services, tasks
from apps.orders.models import ErrandPayer, Order, OrderStatus

from .conftest import PANJAKENT

RECIPIENT = "+992900000098"
TOKEN = "ExponentPushToken[c]"


@pytest.fixture
def order(customer, restaurant, menu, rider, config):
    customer.notification_token = TOKEN
    customer.save()
    o = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
        recipient={"name": "Mom", "phone": RECIPIENT})
    services.merchant_accept(o.pk, restaurant, None, 10)
    ConsoleSender.sent.clear()
    push.console_outbox.clear()
    return Order.objects.get(pk=o.pk)


def carried(order, rider, **fields):
    Order.objects.filter(pk=order.pk).update(rider=rider, order_status=OrderStatus.PICKED, **fields)


def sms_to(phone):
    return [text for to, text in ConsoleSender.sent if to == phone]


def pushes():
    return [m["title"] for m in push.console_outbox if m["to"] == TOKEN]


def test_recipient_is_told_the_courier_is_here_and_the_sum(order, rider):
    carried(order, rider, arrived_at=timezone.now())
    events._courier_marked(order.pk, "ARRIVED")
    [text] = sms_to(RECIPIENT)
    assert f"{order.amount_to_collect} сомони" in text
    assert pushes() == ["Курьер приехал"] and "сомони" not in push.console_outbox[-1]["body"]


def test_recipient_does_not_pay_when_the_sender_does(order, rider):
    carried(order, rider, payer=ErrandPayer.SENDER, recipient_sms_sent_at=None)
    events._courier_marked(order.pk, "ARRIVED")
    events._sms_recipient(Order.objects.get(pk=order.pk))
    texts = sms_to(RECIPIENT)
    assert len(texts) == 2 and all("Платить ничего не нужно" in t for t in texts)


def test_no_answer_reaches_both(order, rider):
    carried(order, rider, arrived_at=timezone.now())
    events._courier_marked(order.pk, "NO_ANSWER")
    assert len(sms_to(RECIPIENT)) == 1
    [mine] = sms_to(order.user.phone)
    assert "получателю" in mine and pushes() == ["Курьер не может дозвониться до получателя"]


def test_own_order_is_not_texted_on_arrival(order, rider):
    carried(order, rider, recipient_phone="", recipient_name="")
    events._courier_marked(order.pk, "ARRIVED")
    assert ConsoleSender.sent == [] and "сомони" in push.console_outbox[-1]["body"]


def test_a_late_task_after_the_handover_says_nothing(order, rider):
    carried(order, rider)
    Order.objects.filter(pk=order.pk).update(order_status=OrderStatus.DELIVERED)
    events._courier_marked(order.pk, "ARRIVED")
    assert ConsoleSender.sent == [] and push.console_outbox == []


def test_customer_hears_once_that_the_search_is_long(order, api):
    for _ in range(2):
        Order.objects.filter(pk=order.pk).update(
            accepted_at=timezone.now() - timedelta(minutes=30), unassigned_alert_at=None)
        tasks.unassigned_alert_task(order.pk)
    assert pushes().count("Ищем курьера дольше обычного") == 1

    from apps.api import serializers

    fresh = Order.objects.get(pk=order.pk)
    assert serializers.order(fresh)["courierSearchLong"] is True
    fresh.rider_id = 1
    assert serializers.order(fresh)["courierSearchLong"] is False
