"""ORD-6: refunds never exceed what was paid; the web admin never writes back a stale order."""
from decimal import Decimal

import pytest
from django.contrib import admin
from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import RequestFactory

from apps.accounts.models import User
from apps.orders import services
from apps.orders.admin import OrderAdmin, RefundAdmin
from apps.orders.models import Order, OrderStatus, Refund


@pytest.fixture
def staff(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss")


def make_order(customer, restaurant, status=OrderStatus.DELIVERED, amount="100.00"):
    return Order.objects.create(
        order_id="T-1", user=customer, restaurant=restaurant, zone=restaurant.zone, delivery_address="x",
        delivery_location=Point(67.6, 39.5, srid=4326), items_total=amount, order_amount=amount, order_status=status)


def test_second_refund_over_paid_total_is_refused(customer, restaurant):
    order = make_order(customer, restaurant)
    Refund.objects.create(order=order, amount=Decimal("60"), reason="a")
    with pytest.raises(ValidationError):
        Refund(order=order, amount=Decimal("50"), reason="b").save()
    Refund.objects.create(order=order, amount=Decimal("40"), reason="c")
    assert Refund.objects.filter(order=order).count() == 2


def test_refund_form_clean_counts_existing_refunds(customer, restaurant):
    order = make_order(customer, restaurant)
    Refund.objects.create(order=order, amount=Decimal("60"), reason="a")
    with transaction.atomic(), pytest.raises(ValidationError):
        Refund(order=order, amount=Decimal("50"), reason="b").clean()


def test_non_positive_refund_refused_in_db(customer, restaurant):
    order = make_order(customer, restaurant)
    with pytest.raises(IntegrityError), transaction.atomic():
        Refund.objects.bulk_create([Refund(order=order, amount=Decimal("0"), reason="z")])


def test_refund_admin_is_append_only(customer, restaurant, staff):
    order = make_order(customer, restaurant)
    refund = Refund.objects.create(order=order, amount=Decimal("10"), reason="a")
    request = RequestFactory().get("/")
    request.user = staff
    ma = RefundAdmin(Refund, admin.site)
    assert not ma.has_delete_permission(request, refund)
    assert not ma.has_change_permission(request, refund)


def test_stale_order_form_does_not_overwrite_status(customer, restaurant, staff):
    order = make_order(customer, restaurant, status=OrderStatus.ACCEPTED)
    stale = Order.objects.get(pk=order.pk)
    services.staff_cancel(order.pk, staff, "cancelled by operator")
    stale.reason = "operator note"

    class Form:
        changed_data = ["reason"]

    request = RequestFactory().post("/")
    request.user = staff
    OrderAdmin(Order, admin.site).save_model(request, stale, Form(), True)
    fresh = Order.objects.get(pk=order.pk)
    assert fresh.order_status == OrderStatus.CANCELLED and fresh.reason != "operator note"
