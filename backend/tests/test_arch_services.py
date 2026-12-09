"""Service-level tests: payout requests, courier location, earnings by day."""
import re
from decimal import Decimal

import pytest
from django.utils.translation import gettext as _

from apps.delivery import services as ds
from apps.delivery.models import CashHandIn, WithdrawRequest
from apps.delivery.wallet import earning_days, store_commission, store_earning, total_earned
from apps.orders.services import OrderError

from .test_perf_wallet import deliver


@pytest.mark.django_db
def test_withdraw_checks_balance_and_single_open_request(customer, restaurant, menu, rider, django_user_model):
    deliver(customer, restaurant, menu, rider)
    # the cash collected is handed in first, or it blocks the payout
    staff = django_user_model.objects.create_user(username="cashier", is_staff=True)
    CashHandIn.objects.create(rider=rider, amount=ds.rider_wallet(rider)["cash_held"], received_by=staff)
    current = Decimal(str(ds.rider_wallet(rider)["current"]))
    assert current > 0
    with pytest.raises(OrderError, match=re.escape(_("The amount is more than your balance"))):
        ds.request_withdraw(rider, current + 1)
    w = ds.request_withdraw(rider, current)
    assert w.status == WithdrawRequest.Status.REQUESTED and w.rider_id == rider.pk
    with pytest.raises(OrderError, match=re.escape(_("You already have a payout request in progress"))):
        ds.request_withdraw(rider, Decimal("0.01"))


@pytest.mark.django_db
def test_withdraw_for_merchant(customer, restaurant, menu, rider):
    deliver(customer, restaurant, menu, rider)
    w = ds.request_withdraw(restaurant, Decimal("1.00"))
    assert w.restaurant_id == restaurant.pk and w.rider_id is None


@pytest.mark.django_db
def test_update_location_saves_and_validates(rider):
    ds.update_location(rider, "38.5", "68.8", accuracy=5, heading=90, speed=3)
    rider.refresh_from_db()
    assert (rider.location.x, rider.location.y) == (68.8, 38.5)
    assert rider.location_accuracy == 5 and rider.location_updated_at
    with pytest.raises(OrderError, match="Bad coordinates|Неверные координаты"):
        ds.update_location(rider, "x", "68.8")


@pytest.mark.django_db
def test_earning_days_groups_and_pages(customer, restaurant, menu, rider):
    order = deliver(customer, restaurant, menu, rider)
    count, days = earning_days({"rider": rider}, None, None, 0, 10)
    assert count == 1
    (day, rows), = days.items()
    assert [e.order_id for e in rows] == [order.pk]
    assert sum(e.amount for e in rows) == total_earned(rider=rider)
    assert earning_days({"rider": rider}, None, None, 1, 10) == (1, {})
    assert earning_days({"rider": rider}, "2999-01-01", None, 0, 10) == (0, {})
    assert earning_days({"restaurant": restaurant}, day, day, 0, 10)[0] == 1


@pytest.mark.django_db
def test_store_earning_is_base_plus_tax_minus_commission(customer, restaurant, menu, rider):
    o = deliver(customer, restaurant, menu, rider)
    base = o.items_total - o.discount_amount
    assert store_earning(o) == base + o.taxation_amount - store_commission(o)
    assert total_earned(restaurant=restaurant) == store_earning(o)
