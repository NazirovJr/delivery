"""Private merchant/courier fields (token, bank details, wallet, login data) reach only the owner or office staff."""
import pytest

from apps.accounts.models import User
from apps.orders.models import Order

from .conftest import token_for
from .test_security import _place

REST_PRIVATE = "notificationToken hasBusinessDetails totalWalletAmount currentWalletAmount bussinessDetails{accountNumber}"
RIDER_PRIVATE = ("username email accountNumber totalWalletAmount bussinessDetails{accountNumber} "
                 "licenseDetails{number} workSchedule{day}")
PRIVATE_REST_KEYS = ["notificationToken", "hasBusinessDetails", "totalWalletAmount", "currentWalletAmount",
                     "bussinessDetails"]
PRIVATE_RIDER_KEYS = ["username", "email", "accountNumber", "totalWalletAmount", "bussinessDetails",
                      "licenseDetails", "workSchedule"]


@pytest.fixture
def secrets(restaurant, rider):
    restaurant.notification_token = "ExponentPushToken[shop]"
    restaurant.business_details = {"accountNumber": "TJ-REST-1", "bankName": "B"}
    restaurant.save()
    rider.user.email = "farrukh@x.tj"
    rider.user.save()
    rider.business_details = {"accountNumber": "TJ-RIDER-1"}
    rider.license_details = {"number": "LIC-1"}
    rider.work_schedule = [{"day": "MON", "enabled": True, "slots": []}]
    rider.save()


@pytest.fixture
def boss(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss")


def _rest(api, restaurant, token=None):
    q = "query($i:String){restaurant(id:$i){name %s}}" % REST_PRIVATE
    return api(q, {"i": str(restaurant.pk)}, token=token)["restaurant"]


def test_anonymous_restaurant_hides_private_fields(api, restaurant, secrets):
    r = _rest(api, restaurant)
    assert r["name"] and all(r[k] is None for k in PRIVATE_REST_KEYS)


def test_anonymous_list_hides_private_fields(api, restaurant, secrets):
    q = "query{nearByRestaurants(latitude:39.4952,longitude:67.6093){restaurants{name %s}}}" % REST_PRIVATE
    body = api(q)
    rows = body["nearByRestaurants"]["restaurants"]
    assert rows
    for r in rows:
        assert all(r[k] is None for k in PRIVATE_REST_KEYS)


def test_customer_and_foreign_store_cannot_read_restaurant_secrets(api, restaurant, secrets, customer):
    other = User.objects.create_user(username="other-shop", password="x-pass-123", role=User.Role.STORE)
    for u in (customer, other):
        r = _rest(api, restaurant, token_for(u))
        assert all(r[k] is None for k in PRIVATE_REST_KEYS)


def test_owner_and_office_read_restaurant_secrets(api, restaurant, secrets, store_user, boss):
    for u in (store_user, boss):
        r = _rest(api, restaurant, token_for(u))
        assert r["notificationToken"] == "ExponentPushToken[shop]"
        assert r["bussinessDetails"]["accountNumber"] == "TJ-REST-1" and r["hasBusinessDetails"] is True
        assert r["totalWalletAmount"] is not None


def _rider_q(api, rider, token):
    q = "query($i:String){rider(id:$i){name phone %s}}" % RIDER_PRIVATE
    return api(q, {"i": str(rider.pk)}, token=token)["rider"]


def _order_with_rider(customer, restaurant, menu, rider):
    order = _place(customer, restaurant, menu)
    Order.objects.filter(pk=order.pk).update(rider=rider, order_status="ASSIGNED")
    order.refresh_from_db()
    return order


def test_customer_sees_own_courier_name_phone_but_no_private_fields(api, restaurant, menu, rider, secrets, customer):
    order = _order_with_rider(customer, restaurant, menu, rider)
    r = _rider_q(api, rider, token_for(customer))
    assert r["name"] == "Farrukh" and r["phone"]
    assert all(r[k] is None for k in PRIVATE_RIDER_KEYS)

    q = "query{orders{_id rider{name phone %s}}}" % RIDER_PRIVATE
    rows = [o for o in api(q, token=token_for(customer))["orders"] if o["_id"] == str(order.pk)]
    assert rows and rows[0]["rider"]["name"] and all(rows[0]["rider"][k] is None for k in PRIVATE_RIDER_KEYS)


def test_office_reads_rider_secrets_on_orders(api, restaurant, menu, rider, secrets, customer, boss):
    order = _order_with_rider(customer, restaurant, menu, rider)
    q = 'query{officeOrders(queue:"active"){_id rider{email accountNumber}}}'
    got = next(o for o in api(q, token=token_for(boss))["officeOrders"] if o["_id"] == str(order.pk))["rider"]
    assert got == {"email": "farrukh@x.tj", "accountNumber": "TJ-RIDER-1"}


def test_customer_cannot_read_unrelated_rider(api, rider, secrets, customer):
    got = api("query($i:String){rider(id:$i){name email}}", {"i": str(rider.pk)}, token=token_for(customer))
    assert got["rider"] is None


def test_rider_themself_reads_rider_secrets(api, rider, secrets):
    me = _rider_q(api, rider, token_for(rider.user))
    assert me["email"] == "farrukh@x.tj" and me["accountNumber"] == "TJ-RIDER-1"
    assert me["licenseDetails"]["number"] == "LIC-1" and me["totalWalletAmount"] is not None
