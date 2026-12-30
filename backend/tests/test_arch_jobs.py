"""Timed jobs: retries and limits, repeated and recovered reminders, cleanup; account deletion."""
from datetime import timedelta
from unittest import mock

import pytest
from celery.schedules import crontab
from django.conf import settings
from django.utils import timezone

from apps.accounts.models import Address, Notification, OtpCode, User
from apps.accounts.sms import ConsoleSender
from apps.accounts.tasks import cleanup_task
from apps.orders import services, tasks
from apps.orders.models import Order, OrderStatus

from .conftest import token_for
from .test_office import accepted, place

MUTATION = 'mutation { Deactivate(isActive: false, email: "x@y.z") { isActive email phone } }'


def age(order, minutes):
    Order.objects.filter(pk=order.pk).update(accepted_at=timezone.now() - timedelta(minutes=minutes))


# ---------- configuration ----------

def test_tasks_retry_and_celery_is_acks_late_with_limits():
    from config.celery import app

    assert app.conf.task_acks_late and app.conf.task_reject_on_worker_lost
    assert app.conf.task_time_limit and app.conf.task_soft_time_limit < app.conf.task_time_limit
    for task in (tasks.fan_out_order_event, tasks.unassigned_alert_task, tasks.merchant_sms_fallback_task, tasks.sweep_reminders_task):
        assert task.max_retries == 5 and task.retry_backoff
    assert {e["task"] for e in settings.CELERY_BEAT_SCHEDULE.values()} == {
        "apps.orders.tasks.sweep_reminders_task", "apps.accounts.tasks.cleanup_task", "apps.accounts.tasks.heartbeat_task",
        "apps.orders.tasks.purge_voice_notes_task"}
    assert isinstance(settings.CELERY_BEAT_SCHEDULE["cleanup-old-rows"]["schedule"], crontab)


# ---------- repeated and recovered reminders ----------

def test_unassigned_alert_repeats_until_the_cap(zone, restaurant, customer, store_user, config, settings):
    config.dispatcher_phone = "+992920000000"
    config.save()
    settings.UNASSIGNED_ALERT_MAX = 2
    order = accepted(customer, restaurant, store_user)
    ConsoleSender.sent.clear()
    age(order, 10)
    assert tasks.unassigned_alert_task(order.pk) == "sent"
    assert tasks.unassigned_alert_task(order.pk) == "skipped"  # the next one is not due yet
    Order.objects.filter(pk=order.pk).update(unassigned_alert_at=timezone.now() - timedelta(minutes=10))
    assert tasks.unassigned_alert_task(order.pk) == "sent"
    Order.objects.filter(pk=order.pk).update(unassigned_alert_at=timezone.now() - timedelta(minutes=10))
    assert tasks.unassigned_alert_task(order.pk) == "skipped"  # cap reached
    assert len(ConsoleSender.sent) == 2


def test_alert_reschedules_itself_until_the_cap(zone, restaurant, customer, store_user, config, settings):
    settings.UNASSIGNED_ALERT_MAX = 2
    order = accepted(customer, restaurant, store_user)
    age(order, 10)
    settings.CELERY_TASK_ALWAYS_EAGER = False
    with mock.patch.object(tasks.unassigned_alert_task, "apply_async") as queued:
        tasks.unassigned_alert_task(order.pk)
        assert queued.call_count == 1 and queued.call_args.kwargs["countdown"] == config.unassigned_alert_minutes * 60
        Order.objects.filter(pk=order.pk).update(unassigned_alert_at=timezone.now() - timedelta(minutes=10))
        tasks.unassigned_alert_task(order.pk)
        assert queued.call_count == 1  # the second one was the last


def test_sweep_recovers_a_lost_alert_and_does_not_double_send(zone, restaurant, customer, store_user, config):
    config.dispatcher_phone = "+992920000000"
    config.save()
    fresh = accepted(customer, restaurant, store_user)
    lost = accepted(customer, restaurant, store_user)
    age(lost, 10)
    ConsoleSender.sent.clear()
    assert tasks.sweep_reminders_task() == 1  # only the overdue one
    assert len(ConsoleSender.sent) == 1 and lost.order_id in ConsoleSender.sent[0][1]
    assert Order.objects.get(pk=lost.pk).unassigned_alerts == 1 and Order.objects.get(pk=fresh.pk).unassigned_alerts == 0
    assert tasks.sweep_reminders_task() == 0  # the next repeat is a full interval away


def test_sweep_recovers_a_lost_merchant_sms_once(zone, restaurant, customer, config):
    config.unaccepted_alert_minutes = 0  # this test is about the SMS only
    config.save()
    order = place(customer, restaurant)
    ConsoleSender.sent.clear()
    assert tasks.sweep_reminders_task() == 0  # just placed
    Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timedelta(minutes=30))
    assert tasks.sweep_reminders_task() == 1
    assert tasks.sweep_reminders_task() == 0 and tasks.merchant_sms_fallback_task(order.pk) == "skipped"
    assert len(ConsoleSender.sent) == 1


def test_merchant_sms_failure_releases_the_claim_for_the_retry(zone, restaurant, customer):
    order = place(customer, restaurant)
    with mock.patch("apps.accounts.sms.get_sender", side_effect=ConnectionError("provider down")), \
            pytest.raises(ConnectionError):
        tasks.merchant_sms_fallback_task.run(order.pk)
    assert Order.objects.get(pk=order.pk).merchant_sms_sent_at is None


# ---------- cleanup ----------

def test_cleanup_drops_old_codes_and_notifications(customer):
    old, new = timezone.now() - timedelta(days=settings.NOTIFICATION_RETENTION_DAYS + 1), timezone.now()
    for created in (old, new):
        code = OtpCode.objects.create(phone="+992900000030", code_hash="x", expires_at=created)
        OtpCode.objects.filter(pk=code.pk).update(created_at=created)
        n = Notification.objects.create(user=customer, title="t")
        Notification.objects.filter(pk=n.pk).update(created_at=created)
    assert cleanup_task() == {"otp": 1, "notifications": 1, "refresh_tokens": 0, "audit": 0}
    assert OtpCode.objects.count() == 1 and Notification.objects.count() == 1


# ---------- account deletion ----------

def test_deactivate_anonymises_frees_phone_and_cancels_open_orders(api, zone, restaurant, customer, store_user):
    customer.email = "malika@example.com"
    customer.notification_token = "tok"
    customer.save()
    Address.objects.create(user=customer, delivery_address="Home", location="POINT(67.6 39.5)")
    Notification.objects.create(user=customer, title="t")
    OtpCode.objects.create(phone=customer.phone, code_hash="x", expires_at=timezone.now())
    pending, assigned = place(customer, restaurant), accepted(customer, restaurant, store_user)
    done = place(customer, restaurant)
    Order.objects.filter(pk=done.pk).update(order_status=OrderStatus.DELIVERED, delivery_location="SRID=4326;POINT(67.61234 39.49876)")
    version = customer.token_version

    assert api(MUTATION, token=token_for(customer))["Deactivate"] == {"isActive": False, "email": "", "phone": ""}

    customer.refresh_from_db()
    assert not customer.is_active and customer.phone is None and customer.email == "" and customer.name == ""
    assert customer.username == f"deleted-{customer.pk}" and not customer.has_usable_password()
    assert customer.token_version > version and customer.notification_token == ""
    assert not Address.objects.filter(user=customer).exists() and not Notification.objects.filter(user=customer).exists()
    assert not OtpCode.objects.exists()
    assert Order.objects.get(pk=pending.pk).order_status == OrderStatus.CANCELLED
    assert Order.objects.get(pk=assigned.pk).order_status == OrderStatus.CANCELLED
    kept = Order.objects.get(pk=done.pk)
    assert kept.order_status == OrderStatus.DELIVERED and kept.delivery_address == "" and kept.order_amount > 0
    assert (kept.delivery_location.x, kept.delivery_location.y) == (67.61, 39.5)
    # the number is free: a new account can sign up with it
    assert User.objects.create_customer("+992900000030").pk != customer.pk


def test_deactivate_is_refused_while_an_order_is_on_its_way(api, zone, restaurant, customer, store_user, rider):
    order = accepted(customer, restaurant, store_user)
    services.rider_take(order.pk, rider, rider.user)
    Order.objects.filter(pk=order.pk).update(order_status=OrderStatus.PICKED)
    body = api(MUTATION, token=token_for(customer), expect_errors=True)
    assert "on its way" in body["errors"][0]["message"]
    customer.refresh_from_db()
    assert customer.is_active and customer.phone and Order.objects.get(pk=order.pk).order_status == OrderStatus.PICKED


def test_deactivate_only_blocks_a_courier(api, rider):
    api(MUTATION, token=token_for(rider.user))
    rider.user.refresh_from_db()
    assert not rider.user.is_active and rider.user.phone and rider.user.username == "rider1"
