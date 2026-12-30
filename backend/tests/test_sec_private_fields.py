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


# ---- order.user: the customer's private data stays with the customer ----

CUSTOMER_PRIVATE = ["email", "notificationToken", "addresses", "favourite", "phoneIsVerified"]
USER_Q = "user{_id name phone email notificationToken addresses{_id} favourite phoneIsVerified}"


@pytest.fixture
def placed(customer, restaurant, menu):
    customer.email = "malika@x.tj"
    customer.notification_token = "ExponentPushToken[cust]"
    customer.save()
    return _place(customer, restaurant, menu)


def _order_user(api, token, order, query="riderOrders"):
    rows = api("query{%s{_id %s}}" % (query, USER_Q), token=token)[query]
    rows = [o for o in rows if o["_id"] == str(order.pk)]
    return rows[0]["user"] if rows else None


def test_zone_courier_sees_unassigned_customer_name_only(api, placed, rider):
    Order.objects.filter(pk=placed.pk).update(order_status="ACCEPTED")
    u = _order_user(api, token_for(rider.user), placed)
    assert u["name"] == "Malika" and u["phone"] is None
    assert all(u[k] is None for k in CUSTOMER_PRIVATE)


def test_assigned_courier_gets_name_and_phone_but_no_private_fields(api, placed, rider):
    Order.objects.filter(pk=placed.pk).update(rider=rider, order_status="ASSIGNED")
    u = _order_user(api, token_for(rider.user), placed)
    assert u["name"] == "Malika" and u["phone"] == "+992900000030"
    assert all(u[k] is None for k in CUSTOMER_PRIVATE)


def test_customer_owner_sees_everything(api, placed, customer):
    u = _order_user(api, token_for(customer), placed, "orders")
    assert u["email"] == "malika@x.tj" and u["notificationToken"] == "ExponentPushToken[cust]"
    assert u["phone"] and u["addresses"] is not None and u["favourite"] is not None


def test_shop_and_office_get_phone_but_not_private_fields(api, placed, restaurant, store_user, boss):
    restaurant.staff.add(store_user)
    u = "user{name phone email notificationToken}"
    shop = api("query{restaurantOrders{_id %s}}" % u, token=token_for(store_user))["restaurantOrders"]
    office = api("query{officeOrders(queue:\"pending\"){_id %s}}" % u, token=token_for(boss))["officeOrders"]
    for rows in (shop, office):
        got = next(o["user"] for o in rows if o["_id"] == str(placed.pk))
        assert got["phone"] and got["email"] is None and got["notificationToken"] is None


@pytest.mark.parametrize("status", ["PENDING", "CANCELLED"])
def test_zone_courier_does_not_see_orders_before_acceptance(api, placed, rider, status):
    from apps.api.resolvers.subscriptions import _can_see_order

    Order.objects.filter(pk=placed.pk).update(order_status=status)
    assert _order_user(api, token_for(rider.user), placed) is None
    assert not _can_see_order.func(rider.user, placed.pk)


def test_inactive_courier_does_not_see_zone_orders(api, placed, rider):
    from apps.api.resolvers.subscriptions import _can_see_order

    Order.objects.filter(pk=placed.pk).update(order_status="ACCEPTED")
    assert _can_see_order.func(rider.user, placed.pk)
    rider.is_active = False
    rider.save()
    assert not _can_see_order.func(rider.user, placed.pk)
    err = api("{ riderOrders { _id } }", token=token_for(rider.user), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
