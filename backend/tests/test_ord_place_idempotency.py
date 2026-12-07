"""placeOrder with idempotencyKey: a double tap or a retry must not create a second order."""
import pytest

from apps.accounts.models import User
from apps.orders.models import Order

from .conftest import PANJAKENT, token_for
from .contract import operation as op


def variables(restaurant, menu, key=None):
    lng, lat = PANJAKENT
    v = {
        "restaurant": str(restaurant.pk),
        "orderInput": [{"food": str(menu["food"].pk), "variation": str(menu["variation"].pk), "quantity": 1, "addons": []}],
        "paymentMethod": "COD", "couponCode": None, "tipping": 0, "taxationAmount": 0,
        "address": {"label": "Home", "deliveryAddress": "Near school no. 5", "details": "",
                    "latitude": str(lat + 0.01), "longitude": str(lng + 0.01)},
        "orderDate": "2026-12-05T12:00:00Z", "isPickedUp": False, "deliveryCharges": 0, "instructions": "",
    }
    if key is not None:
        v["idempotencyKey"] = key
    return v


def place(api, customer, restaurant, menu, key=None, **kw):
    return api(op("placeOrder", "customer"), variables(restaurant, menu, key), token=token_for(customer), **kw)


def test_same_key_returns_the_same_order(api, customer, restaurant, menu):
    first = place(api, customer, restaurant, menu, "k-1")["placeOrder"]
    again = place(api, customer, restaurant, menu, "k-1")["placeOrder"]
    assert first["_id"] == again["_id"]
    assert Order.objects.count() == 1
    assert Order.objects.get().events.count() == 1


def test_different_key_makes_a_second_order(api, customer, restaurant, menu):
    place(api, customer, restaurant, menu, "k-1")
    place(api, customer, restaurant, menu, "k-2")
    assert Order.objects.count() == 2


def test_no_key_keeps_the_old_behaviour(api, customer, restaurant, menu):
    place(api, customer, restaurant, menu)
    place(api, customer, restaurant, menu)
    assert Order.objects.count() == 2
    assert not Order.objects.exclude(idempotency_key=None).exists()


def test_same_key_from_another_user_is_independent(api, customer, restaurant, menu):
    other = User.objects.create(username="+992900000031", phone="+992900000031", name="Dilshod",
                                phone_is_verified=True, role=User.Role.CUSTOMER)
    a = place(api, customer, restaurant, menu, "shared")["placeOrder"]
    b = place(api, other, restaurant, menu, "shared")["placeOrder"]
    assert a["_id"] != b["_id"]
    assert Order.objects.count() == 2


@pytest.mark.parametrize("key", ["", "x" * 65, "with space", "кириллица"])
def test_bad_key_is_rejected(api, customer, restaurant, menu, key):
    body = place(api, customer, restaurant, menu, key, expect_errors=True)
    assert body["errors"] and not Order.objects.exists()


def test_place_order_is_throttled_per_user(api, customer, restaurant, menu):
    for i in range(10):
        place(api, customer, restaurant, menu, f"k-{i}")
    body = place(api, customer, restaurant, menu, "k-10", expect_errors=True)
    assert body["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    assert Order.objects.count() == 10
