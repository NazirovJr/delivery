"""Private merchant/courier fields (token, bank details, wallet, login data) reach only the owner or office staff."""
from types import SimpleNamespace

import pytest
from django.contrib.auth.models import Permission
from django.contrib.gis.geos import Point

from apps.accounts.models import User, VoiceNote
from apps.api.auth import Ctx
from apps.catalog.models import Review
from apps.orders.models import Order

from .conftest import PANJAKENT, token_for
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


# ---- courier position ----

STATUSES = ["ASSIGNED", "PICKED", "DELIVERED", "CANCELLED"]
RUNNING = ["ASSIGNED", "PICKED"]
POS_Q = "query($i:String!){order(id:$i){rider{name location{coordinates}}}}"
TRACK_Q = "query($i:ID!){orderTracking(id:$i){status riderLocation{latitude longitude}}}"


@pytest.fixture
def carried(customer, restaurant, menu, rider):
    rider.location = Point(*PANJAKENT, srid=4326)
    rider.save()
    order = _place(customer, restaurant, menu)
    Order.objects.filter(pk=order.pk).update(rider=rider, order_status="ASSIGNED")
    return order


def _set_status(order, status):
    Order.objects.filter(pk=order.pk).update(order_status=status)


def _office(*perms):
    """An office user holding exactly these permissions."""
    u = User.objects.create_user(f"staff-{User.objects.count()}", password="secret-pass-3", is_staff=True,
                                 role=User.Role.STAFF)
    for p in perms:
        app, code = p.split(".")
        u.user_permissions.add(Permission.objects.get(content_type__app_label=app, codename=code))
    return u


def _row(rows, order):
    return next(o for o in rows if o["_id"] == str(order.pk))


@pytest.mark.parametrize("status", STATUSES)
def test_customer_gets_the_position_only_while_the_order_is_carried(api, carried, customer, status):
    _set_status(carried, status)
    tok, running = token_for(customer), status in RUNNING
    got = api(POS_Q, {"i": str(carried.pk)}, token=tok)["order"]["rider"]
    assert got["name"] == "Farrukh" and (got["location"] is not None) is running
    tracking = api(TRACK_Q, {"i": str(carried.pk)}, token=tok)["orderTracking"]
    assert tracking["status"] == status and (tracking["riderLocation"] is not None) is running


@pytest.mark.parametrize("status", STATUSES)
def test_position_for_the_courier_office_and_merchant(api, carried, rider, store_user, status):
    _set_status(carried, status)
    q = "query{officeOrder(id:%s){rider{location{coordinates}}}}" % carried.pk
    sees = api(q, token=token_for(_office("orders.change_order", "delivery.view_rider")))
    assert sees["officeOrder"]["rider"]["location"]
    blind = api(q, token=token_for(_office("orders.change_order")))
    assert blind["officeOrder"]["rider"]["location"] is None
    mine = api("query{riderOrders{_id rider{location{coordinates}}}}", token=token_for(rider.user))["riderOrders"]
    assert _row(mine, carried)["rider"]["location"]
    shop = api("query{restaurantOrders{_id rider{name location{coordinates}}}}",
               token=token_for(store_user))["restaurantOrders"]
    assert _row(shop, carried)["rider"] == {"name": "Farrukh", "location": None}


@pytest.mark.parametrize("status,visible", [("ACCEPTED", False), ("ASSIGNED", True), ("PICKED", True)])
def test_rider_query_gives_the_position_only_while_carrying(api, carried, rider, customer, status, visible):
    _set_status(carried, status)
    got = api("query($i:String){rider(id:$i){location{coordinates}}}", {"i": str(rider.pk)},
              token=token_for(customer))["rider"]
    assert (got["location"] is not None) is visible


@pytest.mark.parametrize("status", STATUSES)
def test_subscription_payloads_follow_the_same_rule(carried, customer, rider, store_user, status):
    from apps.api import serializers as S
    from apps.api.resolvers.subscriptions import _materialize

    _set_status(carried, status)
    o = Order.objects.select_related("restaurant", "user", "rider__user", "zone").get(pk=carried.pk)
    running = status in RUNNING
    for user, expected in ((customer, running), (rider.user, True), (store_user, False)):
        info = SimpleNamespace(context=Ctx(user=user))
        tracked = _materialize(S.tracking(o), {"riderLocation": {"latitude": None}}, info)
        assert (tracked["riderLocation"] is not None) is expected
        ordered = _materialize(S.order(o), {"rider": {"location": {"coordinates": None}}}, info)
        assert (ordered["rider"]["location"] is not None) is expected


def test_office_courier_list_position_needs_view_rider(api, carried):
    q = 'query{riderSuggestions(orderId:%s){rider{location{latitude}}}}' % carried.pk
    for perms, visible in ((("orders.change_order", "delivery.view_rider"), True), (("orders.change_order",), False)):
        rows = api(q, token=token_for(_office(*perms)))["riderSuggestions"]
        assert rows and (rows[0]["rider"]["location"] is not None) is visible


# ---- staff signed in through an app that is not the office ----

def test_staff_without_the_office_claim_sees_no_office_data(api, carried, restaurant, rider, secrets, boss, store_user):
    plain = token_for(boss, office=False)
    assert all(_rest(api, restaurant, plain)[k] is None for k in PRIVATE_REST_KEYS)
    # a staff account of the merchant, signed in through the store app
    User.objects.filter(pk=store_user.pk).update(is_staff=True, is_superuser=True)
    store_user.refresh_from_db()
    q = "query{restaurantOrders{_id rider{email accountNumber location{coordinates}}}}"
    rows = api(q, token=token_for(store_user, office=False))["restaurantOrders"]
    assert _row(rows, carried)["rider"] == {"email": None, "accountNumber": None, "location": None}


def test_staff_courier_of_the_zone_gets_no_phone_or_ratings_without_the_office_claim(api, placed, rider):
    rider.user.is_staff = True
    rider.user.save()
    Order.objects.filter(pk=placed.pk).update(order_status="ACCEPTED")
    q = "query{riderOrders{_id user{phone} recipientPhone customerRating{count} riderRating{count}}}"
    got = _row(api(q, token=token_for(rider.user, office=False))["riderOrders"], placed)
    assert got["user"]["phone"] is None and got["customerRating"] is None and got["riderRating"] is None


def test_staff_store_account_is_owner_only_through_ownership_or_the_office(api, restaurant, boss):
    u = User.objects.create_user("staffed", password="x-pass-123", role=User.Role.STORE, is_staff=True)
    restaurant.staff.add(u)
    restaurant.owners.remove(u)
    own = "query{restaurant{role commissionRate}}"
    assert api(own, token=token_for(u, office=False, rid=restaurant.pk))["restaurant"] == {
        "role": "STAFF", "commissionRate": None}
    q = "query($i:String){restaurant(id:$i){role}}"
    assert api(q, {"i": str(restaurant.pk)}, token=token_for(boss))["restaurant"]["role"] is None


# ---- commission and who created the merchant ----

def test_commission_and_creator_are_not_public(api, restaurant, store_user, customer, boss):
    restaurant.commission_rate = 12
    restaurant.created_by = boss
    restaurant.save()
    q = "query($i:String){restaurant(id:$i){commissionRate createdByName}}"
    ids = {"i": str(restaurant.pk)}
    hidden = {"commissionRate": None, "createdByName": None}
    for tok in (None, token_for(customer), token_for(boss, office=False)):
        assert api(q, ids, token=tok)["restaurant"] == hidden
    clerk = User.objects.create_user("clerk", password="x-pass-123", role=User.Role.STORE)
    restaurant.staff.add(clerk)
    restaurant.owners.remove(clerk)
    assert api(q, ids, token=token_for(clerk))["restaurant"] == hidden
    assert api(q, ids, token=token_for(store_user))["restaurant"] == {"commissionRate": 12, "createdByName": None}
    assert api(q, ids, token=token_for(boss))["restaurant"] == {"commissionRate": 12, "createdByName": "Boss"}


def test_public_review_shows_only_the_name_of_its_author(api, placed, restaurant):
    Review.objects.create(order=placed, restaurant=restaurant, rating=5, description="ok")
    q = "query($r:String!){reviewsByRestaurant(restaurant:$r){reviews{order{user{name email phone}}}}}"
    got = api(q, {"r": str(restaurant.pk)})["reviewsByRestaurant"]["reviews"]
    assert got[0]["order"]["user"] == {"name": "Malika", "email": None, "phone": None}


# ---- voice links ----

def test_voice_link_for_the_office_is_decided_when_issued(client, api, placed, rider, config, boss):
    config.voice_landmark_enabled = True
    config.save()
    note = VoiceNote.objects.create(user=placed.user, audio=b"sound")
    Order.objects.filter(pk=placed.pk).update(delivery_voice=note, rider=rider, order_status="ASSIGNED")
    path = lambda url: url[url.index("/voice/"):]  # noqa: E731

    q = "query{officeOrder(id:%s){deliveryAddress{voiceUrl}}}" % placed.pk
    link = path(api(q, token=token_for(boss))["officeOrder"]["deliveryAddress"]["voiceUrl"])
    assert client.get(link).status_code == 200
    User.objects.filter(pk=boss.pk).update(is_staff=False)
    assert client.get(link).status_code == 403

    # a courier who is also staff: the link from the courier app lasts only as long as the delivery
    rider.user.is_staff = True
    rider.user.is_superuser = True
    rider.user.save()
    q = "query{riderOrders{_id deliveryAddress{voiceUrl}}}"
    rows = api(q, token=token_for(rider.user, office=False))["riderOrders"]
    link = path(_row(rows, placed)["deliveryAddress"]["voiceUrl"])
    assert client.get(link).status_code == 200
    _set_status(placed, "DELIVERED")
    assert client.get(link).status_code == 403
    rows = api(q, token=token_for(rider.user, office=False))["riderOrders"]
    assert _row(rows, placed)["deliveryAddress"]["voiceUrl"] is None
