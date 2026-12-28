"""Orders only the office can accept (merchant without staff, errands) ring it again until accepted."""
from datetime import timedelta
from unittest import mock

import pytest
from django.utils import timezone

from apps.accounts import push
from apps.accounts.sms import ConsoleSender
from apps.core.models import Configuration
from apps.orders import services, tasks
from apps.orders.models import Order

from .test_b7_errands import parcel, service, shopping  # noqa: F401
from .test_b7_errands import place as place_errand
from .test_office import _staff_with_role, office_shop, place  # noqa: F401
from .test_ord_flow_marks import boss  # noqa: F401, F811

PHONE = "+992920000000"


@pytest.fixture(autouse=True)
def _now(monkeypatch, config, settings):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())
    settings.OFFICE_REMINDER_MAX = 3
    config.dispatcher_phone = PHONE
    config.save()


def clear():
    push.console_outbox.clear()
    ConsoleSender.sent.clear()


def pushes():
    return [m for m in push.console_outbox if m["title"] == "Заказ всё ещё не принят"]


def sms():
    return [text for phone, text in ConsoleSender.sent if phone == PHONE]


def age(order, minutes=6):
    """Move the order's whole history `minutes` into the past."""
    order = Order.objects.get(pk=order.pk)
    fields = ("created_at", "office_reminded_at", "scheduled_alert_at")
    Order.objects.filter(pk=order.pk).update(
        **{f: getattr(order, f) - timedelta(minutes=minutes) for f in fields if getattr(order, f)})


def test_office_run_order_repeats_up_to_the_maximum(zone, office_shop, customer, boss):  # noqa: F811
    order = place(customer, office_shop)
    clear()
    assert tasks.office_reminder_task(order.pk) == "skipped"  # too early
    for n in (1, 2, 3):
        age(order)
        assert tasks.office_reminder_task(order.pk) == "sent"
        assert tasks.office_reminder_task(order.pk) == "skipped"  # not due again yet
        assert len(pushes()) == n and len(sms()) == n
    age(order)
    assert tasks.office_reminder_task(order.pk) == "skipped" and tasks.sweep_reminders_task() == 0
    assert order.order_id in sms()[0] and sms()[0].isascii() and "store order" in sms()[0]
    assert str(customer.phone) not in sms()[0] + pushes()[0]["body"]


@pytest.mark.parametrize("data,kind", [(shopping, "shopping"), (parcel, "parcel")])
def test_errand_repeats(api, zone, service, customer, boss, data, kind):  # noqa: F811
    order = Order.objects.get(pk=place_errand(api, customer, data())["placeErrand"]["_id"])
    age(order)
    clear()
    assert tasks.sweep_reminders_task() == 1
    assert len(pushes()) == 1 and f"{kind} order {order.order_id}" in sms()[0]


def test_countdown_and_sweep_do_not_double(zone, office_shop, customer, boss):  # noqa: F811
    order = place(customer, office_shop)
    age(order)
    clear()
    assert tasks.sweep_reminders_task() == 1
    assert tasks.office_reminder_task(order.pk) == "skipped" and tasks.sweep_reminders_task() == 0
    assert len(pushes()) == 1 and len(sms()) == 1


@pytest.mark.parametrize("close", ["accept", "cancel"])
def test_stops_at_accept_or_cancel(zone, office_shop, customer, boss, close):  # noqa: F811
    order = place(customer, office_shop)
    if close == "accept":
        services.merchant_accept(order.pk, None, _staff_with_role("disp", "Диспетчер"), 10)
    else:
        services.customer_cancel(order.pk, customer)
    age(order)
    clear()
    assert tasks.office_reminder_task(order.pk) == "skipped" and tasks.sweep_reminders_task() == 0
    assert not pushes() and not sms()


def test_sms_failure_keeps_the_push_and_does_not_retry(zone, office_shop, customer, boss):  # noqa: F811
    order = place(customer, office_shop)
    age(order)
    clear()
    with mock.patch("apps.accounts.sms.get_sender", side_effect=ConnectionError("provider down")):
        assert tasks.office_reminder_task.run(order.pk) == "failed"
    assert len(pushes()) == 1 and tasks.office_reminder_task(order.pk) == "skipped"


def test_office_phone_is_the_fallback_and_zero_minutes_turns_off(zone, office_shop, customer, boss):  # noqa: F811
    order = place(customer, office_shop)
    age(order)
    Configuration.objects.filter(pk=1).update(unaccepted_alert_minutes=0)
    assert tasks.office_reminder_task(order.pk) == "skipped"
    Configuration.objects.filter(pk=1).update(unaccepted_alert_minutes=5, dispatcher_phone="", office_phone="+992920000001")
    clear()
    assert tasks.office_reminder_task(order.pk) == "sent" and ConsoleSender.sent[0][0] == "+992920000001"


def test_staff_store_gets_no_office_reminders(zone, restaurant, customer, boss):  # noqa: F811
    order = place(customer, restaurant)
    age(order)
    clear()
    assert tasks.office_reminder_task(order.pk) == "skipped"
    assert tasks.sweep_reminders_task() == 2  # the old pair: SMS to the store and one office alert
    assert not pushes() and not sms()


def test_scheduled_order_is_quiet_until_the_warning(zone, office_shop, customer, boss):  # noqa: F811
    order = place(customer, office_shop)
    Order.objects.filter(pk=order.pk).update(scheduled_for=timezone.now() + timedelta(hours=8),
                                             created_at=timezone.now() - timedelta(days=2))
    clear()
    assert tasks.office_reminder_task(order.pk) == "skipped" and tasks.sweep_reminders_task() == 0
    Order.objects.filter(pk=order.pk).update(scheduled_for=timezone.now() + timedelta(minutes=50))
    assert tasks.sweep_reminders_task() == 1 and not pushes()  # the one warning
    age(order)
    assert tasks.sweep_reminders_task() == 1
    assert len(pushes()) == 1 and "Due " in sms()[0]


def test_countdowns_are_queued_for_new_orders_and_repeats(api, zone, service, office_shop, customer, settings):  # noqa: F811
    settings.CELERY_TASK_ALWAYS_EAGER = False
    with mock.patch.object(tasks.office_reminder_task, "apply_async") as queued, \
            mock.patch.object(tasks.fan_out_order_event, "delay", side_effect=tasks.fan_out_order_event):
        order = place(customer, office_shop)
        place_errand(api, customer, shopping())
        assert queued.call_count == 2 and queued.call_args.kwargs["countdown"] == 300
        age(order)
        tasks.office_reminder_task(order.pk)
        assert queued.call_count == 3
