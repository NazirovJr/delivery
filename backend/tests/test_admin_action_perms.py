"""N-20: bulk admin actions need the change permission, view-only staff can neither see nor run them."""
from decimal import Decimal

import pytest
from django.contrib import admin
from django.contrib.auth.models import Group, Permission
from django.contrib.gis.geos import Point
from django.test import RequestFactory

from apps.accounts.models import User
from apps.catalog.admin import RestaurantAdmin
from apps.catalog.models import Restaurant
from apps.core.roles import ensure_roles
from apps.delivery.admin import WithdrawRequestAdmin
from apps.delivery.models import WalletEntry, WithdrawRequest
from apps.orders.admin import OrderAdmin
from apps.orders.models import Order, OrderStatus


def role_user(role):
    ensure_roles()
    u = User.objects.create_user(username=role, password="x-pass-123", role=User.Role.STAFF, is_staff=True, name=role)
    u.groups.add(Group.objects.get(name=role))
    return u


def view_only(app, model):
    u = User.objects.create_user(username=f"v-{model}", password="x-pass-123", role=User.Role.STAFF, is_staff=True,
                                 name="v")
    u.user_permissions.add(Permission.objects.get(content_type__app_label=app, codename=f"view_{model}"))
    return u


def actions_for(ma_cls, model, user):
    request = RequestFactory().get("/")
    request.user = user
    return ma_cls(model, admin.site).get_actions(request)


def run(client, user, url, action, pk):
    client.force_login(user)
    return client.post(url, {"action": action, "_selected_action": [pk]}, follow=True)


@pytest.fixture
def order(customer, restaurant):
    return Order.objects.create(
        order_id="T-N20", user=customer, restaurant=restaurant, zone=restaurant.zone, delivery_address="x",
        delivery_location=Point(67.6, 39.5, srid=4326), items_total="100.00", order_amount="100.00",
        order_status=OrderStatus.PENDING)


@pytest.fixture
def withdraw(rider):
    return WithdrawRequest.objects.create(request_amount=Decimal("5"), rider=rider)


def test_cancel_orders_needs_change(client, order):
    for user in (view_only("orders", "order"), role_user("Бухгалтер"), role_user("Поддержка")):
        assert "cancel_orders" not in actions_for(OrderAdmin, Order, user)
        run(client, user, "/admin/orders/order/", "cancel_orders", order.pk)
        order.refresh_from_db()
        assert order.order_status == OrderStatus.PENDING


def test_dispatcher_cancels_orders(client, order):
    run(client, role_user("Диспетчер"), "/admin/orders/order/", "cancel_orders", order.pk)
    order.refresh_from_db()
    assert order.order_status == OrderStatus.CANCELLED


@pytest.mark.parametrize("action", ["mark_transferred", "mark_cancelled"])
def test_withdraw_actions_need_change(client, withdraw, action):
    user = view_only("delivery", "withdrawrequest")
    assert action not in actions_for(WithdrawRequestAdmin, WithdrawRequest, user)
    run(client, user, "/admin/delivery/withdrawrequest/", action, withdraw.pk)
    withdraw.refresh_from_db()
    assert withdraw.status == WithdrawRequest.Status.REQUESTED
    assert not WalletEntry.objects.filter(withdraw=withdraw).exists()


def test_accountant_cancels_withdraw(client, withdraw):
    run(client, role_user("Бухгалтер"), "/admin/delivery/withdrawrequest/", "mark_cancelled", withdraw.pk)
    withdraw.refresh_from_db()
    assert withdraw.status == WithdrawRequest.Status.CANCELLED


def test_accountant_transfers_payout(client, withdraw):
    run(client, role_user("Бухгалтер"), "/admin/delivery/withdrawrequest/", "mark_transferred", withdraw.pk)
    withdraw.refresh_from_db()
    assert withdraw.status == WithdrawRequest.Status.TRANSFERRED
    assert WalletEntry.objects.filter(withdraw=withdraw, kind=WalletEntry.Kind.PAYOUT).exists()


def test_approve_restaurant_needs_change(client, restaurant):
    Restaurant.objects.filter(pk=restaurant.pk).update(is_active=False)
    for user in (view_only("catalog", "restaurant"), role_user("Бухгалтер")):
        assert "approve" not in actions_for(RestaurantAdmin, Restaurant, user)
        run(client, user, "/admin/catalog/restaurant/", "approve", restaurant.pk)
        restaurant.refresh_from_db()
        assert not restaurant.is_active
    run(client, role_user("Диспетчер"), "/admin/catalog/restaurant/", "approve", restaurant.pk)
    restaurant.refresh_from_db()
    assert restaurant.is_active


def test_transfer_skips_courier_holding_cash(client, rider):
    WalletEntry.objects.create(kind=WalletEntry.Kind.EARNING, rider=rider, amount=Decimal(200))
    WalletEntry.objects.create(kind=WalletEntry.Kind.CASH_COLLECTED, rider=rider, amount=Decimal(3000))
    w = WithdrawRequest.objects.create(request_amount=Decimal(200), rider=rider)
    resp = run(client, role_user("Бухгалтер"), "/admin/delivery/withdrawrequest/", "mark_transferred", w.pk)
    w.refresh_from_db()
    assert w.status == WithdrawRequest.Status.REQUESTED
    assert not WalletEntry.objects.filter(withdraw=w).exists()
    assert "3000" in "".join(str(m) for m in resp.context["messages"])
