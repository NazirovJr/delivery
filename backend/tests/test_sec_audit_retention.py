"""A deleted customer's personal data leaves the change history; the history itself has a retention period."""
from datetime import timedelta
from io import StringIO

from auditlog.context import set_actor
from auditlog.models import LogEntry
from django.contrib.admin.models import CHANGE
from django.contrib.admin.models import LogEntry as AdminLogEntry
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.db import models
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.tasks import cleanup_task
from apps.delivery.models import WithdrawRequest
from apps.delivery.services import update_location
from apps.orders import services
from apps.orders.audit import ORDER_PERSONAL
from apps.orders.models import Order

from .test_office import accepted, place

# Order's text, point and user fields that may stay in the history of a deleted customer's order
ORDER_IMPERSONAL = {"order_id", "source", "placed_by", "kind", "payer", "payment_method", "payment_status",
                    "order_status", "reason", "idempotency_key"}
SECRETS = ["Zarina Testova", "Zarina Second", "+992917771122", "992917771122", "zarina@example.com", "Secretnaya 7",
           "blue gate", "Daler Recipient", "+992918882233", "ring twice", "39.491234", "buy medicine", "Pharmacy 5", "39.487654", "push-secret-token", "10.9.8.7"]


def history() -> str:
    return "\n".join(str(row) for model in (LogEntry, AdminLogEntry) for row in model.objects.values())


def personal(customer, restaurant, store_user):
    """A customer and an order edited a few times, so the history holds old values."""
    customer.name, customer.email = "Zarina Testova", "zarina@example.com"
    customer.phone = customer.username = "+992917771122"
    customer.save()
    customer.name = "Zarina Second"
    customer.set_push_token("push-secret-token")
    customer.save()
    order = accepted(customer, restaurant, store_user)
    order.delivery_address, order.delivery_details = "Secretnaya 7", "blue gate"
    order.recipient_name, order.recipient_phone = "Daler Recipient", "+992918882233"
    order.instructions = "ring twice"
    order.errand_details, order.pickup_address = "buy medicine", "Pharmacy 5"
    order.pickup_location = "SRID=4326;POINT(67.601111 39.487654)"
    order.delivery_location = "SRID=4326;POINT(67.612345 39.491234)"
    order.save()
    with set_actor(store_user):
        services.staff_cancel(order.pk, store_user, "out of rice")
    order = Order.objects.get(pk=order.pk)
    order.tipping = 3
    order.save()
    latest = LogEntry.objects.get_for_object(customer).first()
    LogEntry.objects.filter(pk=latest.pk).update(
        actor=customer, actor_email="zarina@example.com", remote_addr="10.9.8.7")
    AdminLogEntry.objects.create(
        user=store_user, content_type=ContentType.objects.get_for_model(User), object_id=str(customer.pk),
        object_repr="Zarina Testova", action_flag=CHANGE, change_message='changed address "Home: Secretnaya 7"')
    return order


def test_deletion_scrubs_the_history_and_keeps_it(zone, restaurant, customer, store_user):
    other = User.objects.create(username="+992900000031", phone="+992900000031", name="Nodira", role=User.Role.CUSTOMER)
    other_order = place(other, restaurant)
    other.name = "Nodira K"
    other.save()
    order = personal(customer, restaurant, store_user)
    others = list(LogEntry.objects.get_for_object(other).values()) + list(LogEntry.objects.get_for_object(other_order).values())
    count = LogEntry.objects.get_for_object(order).count()
    assert all(s in history() for s in ("Zarina Testova", "Secretnaya 7", "Daler Recipient"))

    services.deactivate_account(customer)

    text = history()
    assert not [s for s in SECRETS if s in text]
    order.refresh_from_db()
    assert (order.errand_details, order.pickup_address, order.pickup_location) == ("", "", None)
    entries = LogEntry.objects.get_for_object(order)
    assert entries.count() >= count
    assert any("order_status" in e.changes and e.actor == store_user for e in entries)
    assert any("tipping" in e.changes for e in entries)
    assert {e.object_repr for e in entries} == {order.order_id}
    mine = LogEntry.objects.get_for_object(customer)
    assert {e.object_repr for e in mine} == {f"deleted-{customer.pk}"}
    assert any("is_active" in e.changes for e in mine) and mine.filter(actor=customer).exists()
    assert others == list(LogEntry.objects.get_for_object(other).values()) + list(
        LogEntry.objects.get_for_object(other_order).values())


def test_push_tokens_are_never_recorded(restaurant, customer):
    customer.notification_token = "push-secret-token"
    customer.save()
    restaurant.notification_token = "store-secret-token"
    restaurant.save()
    customer.set_push_token("")
    assert "secret-token" not in history()


def test_courier_positions_are_never_recorded(rider):
    count = LogEntry.objects.count()
    update_location(rider, "39.491234", "67.612345", 5, 90, 3)
    assert LogEntry.objects.count() == count
    rider.available = not rider.available
    rider.save()
    assert LogEntry.objects.count() == count + 1


def test_every_order_text_field_is_decided():
    fields = {f.name for f in Order._meta.fields
              if isinstance(f, (models.CharField, models.TextField, models.JSONField))
              or f.get_internal_type() == "PointField" or f.related_model is User}
    assert fields - ORDER_PERSONAL - ORDER_IMPERSONAL == set()


def test_old_entries_are_removed(customer, settings):
    customer.name = "Old"
    customer.save()
    old = LogEntry.objects.get_for_object(customer).latest("timestamp")
    LogEntry.objects.filter(pk=old.pk).update(timestamp=timezone.now() - timedelta(days=366))
    total = LogEntry.objects.count()

    settings.AUDIT_RETENTION_DAYS = 0
    assert "audit" not in cleanup_task() and LogEntry.objects.count() == total
    settings.AUDIT_RETENTION_DAYS = 365
    assert cleanup_task()["audit"] == 1
    assert LogEntry.objects.count() == total - 1 and not LogEntry.objects.filter(pk=old.pk).exists()


def test_history_of_money_outlives_the_retention(rider, settings):
    request = WithdrawRequest.objects.create(rider=rider, request_amount=10)
    LogEntry.objects.update(timestamp=timezone.now() - timedelta(days=4000))
    settings.AUDIT_RETENTION_DAYS = 365
    cleanup_task()
    assert LogEntry.objects.get_for_object(request).count() == 1
    assert not LogEntry.objects.get_for_object(rider).exists()


def scrub(*args) -> str:
    out = StringIO()
    call_command("scrub_audit_log", *args, stdout=out)
    return out.getvalue()


def test_command_cleans_earlier_deletions(zone, restaurant, customer, store_user, monkeypatch):
    order = personal(customer, restaurant, store_user)
    with monkeypatch.context() as m:  # as deletion worked before the history was scrubbed
        m.setattr(services, "scrub_audit_log", lambda user: 0)
        services.deactivate_account(customer)
    Order.objects.filter(pk=order.pk).update(errand_details="buy medicine", pickup_address="Pharmacy 5")
    before = list(LogEntry.objects.values())

    dry = scrub()
    assert "dry run" in dry and "accounts: 1, with data in the log: 1" in dry
    assert "orders: 1" in dry and list(LogEntry.objects.values()) == before

    applied = scrub("--apply")
    assert not [s for s in SECRETS if s in history()]
    assert LogEntry.objects.get_for_object(order).exists()
    order.refresh_from_db()
    assert (order.errand_details, order.pickup_address) == ("", "")
    assert "accounts: 1, with data in the log: 0, entries scrubbed: 0, orders: 0" in scrub("--apply")
    assert not [s for s in SECRETS if s in dry + applied]
