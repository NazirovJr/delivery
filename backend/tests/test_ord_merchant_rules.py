"""Merchants cannot pick up a courier-less delivery or cancel an order a courier already holds."""
import pytest

from apps.orders import services
from apps.orders.models import OrderStatus

from .conftest import PANJAKENT


def make_order(customer, restaurant, menu, *, pickup=False):
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=pickup,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
    )


def status(order):
    order.refresh_from_db()
    return order.order_status


@pytest.fixture
def staff(db):
    from apps.accounts.models import User

    return User.objects.create_user(username="office", password="x", role=User.Role.STAFF, is_staff=True)


def test_delivery_without_courier_cannot_be_picked_up(restaurant, menu, customer, store_user):
    o = make_order(customer, restaurant, menu)
    services.merchant_accept(o.pk, restaurant, store_user, 10)
    with pytest.raises(services.OrderError):
        services.merchant_handed_to_customer(o.pk, restaurant, store_user)
    assert status(o) == OrderStatus.ACCEPTED


def test_pickup_order_still_completes(restaurant, menu, customer, store_user):
    o = make_order(customer, restaurant, menu, pickup=True)
    services.merchant_accept(o.pk, restaurant, store_user, 10)
    services.merchant_handed_to_customer(o.pk, restaurant, store_user)
    assert status(o) == OrderStatus.DELIVERED


@pytest.mark.parametrize("target", [OrderStatus.ASSIGNED, OrderStatus.PICKED])
def test_merchant_cannot_cancel_with_courier(restaurant, menu, customer, store_user, rider, target):
    o = make_order(customer, restaurant, menu)
    services.merchant_accept(o.pk, restaurant, store_user, 10)
    services.staff_assign(o.pk, rider, None)
    if target == OrderStatus.PICKED:
        services.rider_set_status(o.pk, rider, None, "PICKED")
    with pytest.raises(services.OrderError):
        services.merchant_reject(o.pk, restaurant, store_user, "no")
    assert status(o) == target


def test_merchant_can_cancel_pending_and_accepted(restaurant, menu, customer, store_user):
    pending = make_order(customer, restaurant, menu)
    services.merchant_reject(pending.pk, restaurant, store_user, "closed")
    assert status(pending) == OrderStatus.CANCELLEDBYREST
    accepted = make_order(customer, restaurant, menu)
    services.merchant_accept(accepted.pk, restaurant, store_user, 10)
    services.merchant_reject(accepted.pk, restaurant, store_user, "out of rice")
    assert status(accepted) == OrderStatus.CANCELLED


def test_office_can_still_cancel_assigned(restaurant, menu, customer, store_user, rider, staff):
    o = make_order(customer, restaurant, menu)
    services.merchant_accept(o.pk, restaurant, store_user, 10)
    services.staff_assign(o.pk, rider, staff)
    services.merchant_reject(o.pk, None, staff, "office")
    assert status(o) == OrderStatus.CANCELLED
    o2 = make_order(customer, restaurant, menu)
    services.merchant_accept(o2.pk, restaurant, store_user, 10)
    services.staff_assign(o2.pk, rider, staff)
    services.staff_cancel(o2.pk, staff, "office")
    assert status(o2) == OrderStatus.CANCELLED
