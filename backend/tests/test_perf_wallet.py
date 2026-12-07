"""Wallets are sums over the WalletEntry journal; entries are written once, with the event."""
import importlib
from decimal import Decimal

import pytest
from django.apps import apps as django_apps
from django.db import connection
from django.db.models import Sum
from django.test.utils import CaptureQueriesContext

from apps.accounts.models import User
from apps.core.models import Configuration
from apps.delivery.models import CashHandIn, WalletEntry, WithdrawRequest
from apps.delivery.wallet import (
    cash_held_by_rider,
    record_delivery,
    restaurant_wallet,
    rider_earning,
    rider_wallet,
    store_earning,
)
from apps.orders import services
from apps.orders.models import Order, Refund

from .conftest import PANJAKENT

Kind = WalletEntry.Kind
ADDRESS = {"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"}


def _place(customer, restaurant, menu, qty=1, pickup=False):
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=pickup, address=ADDRESS,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": qty}])


def deliver(customer, restaurant, menu, rider, qty=1):
    order = _place(customer, restaurant, menu, qty)
    services.merchant_accept(order.pk, restaurant, None, 10)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    order.refresh_from_db()
    return order


def old_rider(rider):
    """The pre-journal formulas, straight from the orders."""
    cfg = Configuration.get()
    orders = Order.objects.filter(rider=rider, order_status="DELIVERED")
    total = sum((rider_earning(o, cfg) for o in orders), Decimal(0))
    done = rider.withdrawals.filter(status="TRANSFERRED").aggregate(s=Sum("request_amount"))["s"] or 0
    pending = rider.withdrawals.filter(status="REQUESTED").aggregate(s=Sum("request_amount"))["s"] or 0
    collected = orders.aggregate(s=Sum("order_amount"))["s"] or Decimal(0)
    handed = rider.cash_handins.aggregate(s=Sum("amount"))["s"] or Decimal(0)
    return {"total": total, "withdrawn": done, "current": total - done - pending,
            "cash_collected": collected, "cash_held": collected - handed}


def old_restaurant(restaurant):
    orders = Order.objects.filter(restaurant=restaurant, order_status="DELIVERED")
    refunds = Refund.objects.filter(order__in=orders, charged_to="merchant").aggregate(s=Sum("amount"))["s"] or 0
    total = sum((store_earning(o) for o in orders), Decimal(0)) - refunds
    done = restaurant.withdrawals.filter(status="TRANSFERRED").aggregate(s=Sum("request_amount"))["s"] or 0
    pending = restaurant.withdrawals.filter(status="REQUESTED").aggregate(s=Sum("request_amount"))["s"] or 0
    return {"total": total, "withdrawn": done, "current": total - done - pending}


@pytest.fixture
def history(customer, restaurant, menu, rider, config):
    """Three delivered orders, a refund, a paid and an open payout, a hand-in."""
    orders = [deliver(customer, restaurant, menu, rider, qty) for qty in (1, 2, 3)]
    staff = User.objects.create_user("clerk", password="x", role="staff", is_staff=True)
    Refund.objects.create(order=orders[0], amount=Decimal("7.50"), reason="x", charged_to="merchant")
    Refund.objects.create(order=orders[1], amount=Decimal("4"), reason="x", charged_to="platform")
    WithdrawRequest.objects.create(rider=rider, request_amount=Decimal("5"), status="TRANSFERRED")
    WithdrawRequest.objects.create(rider=rider, request_amount=Decimal("3"))
    WithdrawRequest.objects.create(restaurant=restaurant, request_amount=Decimal("20"), status="TRANSFERRED")
    WithdrawRequest.objects.create(restaurant=restaurant, request_amount=Decimal("6"))
    CashHandIn.objects.create(rider=rider, amount=Decimal("30"), received_by=staff)
    return orders


def test_delivery_writes_entries_once(customer, restaurant, menu, rider, config):
    order = deliver(customer, restaurant, menu, rider)
    rows = {(e.kind, e.rider_id, e.restaurant_id): e.amount for e in WalletEntry.objects.filter(order=order)}
    assert rows == {
        (Kind.EARNING, rider.pk, None): rider_earning(order, config),
        (Kind.EARNING, None, restaurant.pk): store_earning(order),
        (Kind.CASH_COLLECTED, rider.pk, None): order.order_amount,
    }
    record_delivery(order)  # a retry changes nothing
    assert WalletEntry.objects.filter(order=order).count() == 3


def test_pickup_order_pays_only_the_merchant(customer, restaurant, menu, config):
    order = _place(customer, restaurant, menu, pickup=True)
    services.merchant_accept(order.pk, restaurant, None, 10)
    services.merchant_handed_to_customer(order.pk, restaurant, None)
    entries = WalletEntry.objects.filter(order=order)
    assert [(e.kind, e.restaurant_id) for e in entries] == [(Kind.EARNING, restaurant.pk)]


def test_share_is_frozen_at_delivery(customer, restaurant, menu, rider, config):
    deliver(customer, restaurant, menu, rider)
    before = rider_wallet(rider)["total"]
    config.rider_share_of_delivery_fee = 10
    config.save()
    assert rider_wallet(rider)["total"] == before


def test_refund_payout_and_handin_write_entries(history, rider, restaurant):
    merchant_refund = WalletEntry.objects.get(kind=Kind.REFUND)
    assert (merchant_refund.amount, merchant_refund.restaurant_id) == (Decimal("-7.50"), restaurant.pk)  # platform's is not journaled
    assert merchant_refund.refund.order_id == merchant_refund.order_id

    payouts = WalletEntry.objects.filter(kind=Kind.PAYOUT)
    assert sorted(p.amount for p in payouts) == [Decimal("-20"), Decimal("-5")]  # the open requests have none
    paid = WithdrawRequest.objects.get(rider=rider, status="TRANSFERRED")
    paid.save()  # saving again adds nothing
    assert payouts.count() == 2

    handin = WalletEntry.objects.get(kind=Kind.CASH_HANDIN)
    assert (handin.amount, handin.rider_id) == (Decimal("-30"), rider.pk)

    open_ = WithdrawRequest.objects.get(rider=rider, status="REQUESTED")
    open_.status = "TRANSFERRED"
    open_.save()
    assert WalletEntry.objects.filter(kind=Kind.PAYOUT, withdraw=open_).get().amount == Decimal("-3")


def test_entries_are_append_only(history):
    e = WalletEntry.objects.first()
    with pytest.raises(ValueError):
        e.save()


def test_wallets_equal_the_old_formulas(history, rider, restaurant):
    assert rider_wallet(rider) == old_rider(rider)
    assert restaurant_wallet(restaurant) == old_restaurant(restaurant)
    assert cash_held_by_rider() == {rider.pk: old_rider(rider)["cash_held"]}


def test_backfill_reproduces_the_wallets(history, rider, restaurant):
    migration = importlib.import_module("apps.delivery.migrations.0005_backfill_wallet_entries")
    expected = (rider_wallet(rider), restaurant_wallet(restaurant))
    count = WalletEntry.objects.count()
    WalletEntry.objects.all().delete()
    assert rider_wallet(rider)["total"] == 0

    migration.backfill(django_apps, None)
    assert (rider_wallet(rider), restaurant_wallet(restaurant)) == expected
    assert WalletEntry.objects.count() == count
    migration.backfill(django_apps, None)  # running it again adds nothing
    assert WalletEntry.objects.count() == count

    migration.unbackfill(django_apps, None)
    assert WalletEntry.objects.count() == 0


def test_wallet_query_count_does_not_grow_with_orders(customer, restaurant, menu, rider, config):
    def queries():
        with CaptureQueriesContext(connection) as ctx:
            rider_wallet(rider)
            restaurant_wallet(restaurant)
        return len(ctx.captured_queries)

    deliver(customer, restaurant, menu, rider)
    few = queries()
    for _ in range(4):
        deliver(customer, restaurant, menu, rider)
    assert queries() == few == 4  # journal sums + open request, for each wallet


def test_serializer_computes_the_wallet_once(customer, restaurant, menu, rider, config):
    from apps.api import serializers as S

    deliver(customer, restaurant, menu, rider)
    s = S.rider(rider)
    info = type("Info", (), {"context": type("C", (), {"user": rider.user})()})()
    with CaptureQueriesContext(connection) as ctx:
        values = [s[k](info) for k in ("currentWalletAmount", "totalWalletAmount", "withdrawnWalletAmount")]
    assert len(ctx.captured_queries) == 2 and values[1] > 0
