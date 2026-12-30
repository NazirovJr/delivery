"""Office staff acting through the store API: need an explicit restaurant id and the right permission."""
from types import SimpleNamespace

import pytest
from asgiref.sync import async_to_sync, sync_to_async
from django.contrib.auth.models import Group, Permission
from graphql import GraphQLError

from apps.accounts.models import User
from apps.api import pubsub
from apps.api.auth import Ctx
from apps.api.resolvers import subscriptions as subs
from apps.core.roles import ensure_roles
from apps.delivery.models import Rider
from apps.orders import services
from apps.orders.models import Order

from .conftest import PANJAKENT, token_for

BANK = """mutation($id: String!) { updateRestaurantBussinessDetails(id: $id,
  bussinessDetails: {bankName: "X", accountName: "Y", accountCode: "1", accountNumber: "2"}) { success } }"""
WITHDRAW = "mutation($u: String) { createWithdrawRequest(requestAmount: 1, userId: $u) { _id } }"
STAFF = 'mutation { storeAddStaff(username: "newbie", password: "Zx-9143-pass") { _id } }'
AVAIL = "mutation($id: String!) { toggleStoreAvailability(restaurantId: $id) { _id } }"


def staff_with(*perms):
    u = User.objects.create_user(f"office-{User.objects.count()}", password="secret-pass-3", is_staff=True)
    for p in perms:
        app, code = p.split(".")
        u.user_permissions.add(Permission.objects.get(content_type__app_label=app, codename=code))
    return token_for(u)


def codes(body):
    return [e["extensions"]["code"] for e in body["errors"]]


@pytest.mark.parametrize("query,var", [(BANK, "id"), (AVAIL, "id"), (WITHDRAW, "u")])
def test_staff_without_permission_forbidden(api, restaurant, query, var):
    res = api(query, {var: str(restaurant.pk)}, token=staff_with(), expect_errors=True)
    assert codes(res) == ["FORBIDDEN"]
    restaurant.refresh_from_db()
    assert not restaurant.business_details


def test_staff_with_permission_and_id_works(api, restaurant):
    tok = staff_with("catalog.change_restaurant")
    assert api(AVAIL, {"id": str(restaurant.pk)}, token=tok)["toggleStoreAvailability"]
    # money actions need the payout permission on top of merchant edit
    assert codes(api(BANK, {"id": str(restaurant.pk)}, token=tok, expect_errors=True)) == ["FORBIDDEN"]
    tok = staff_with("catalog.change_restaurant", "delivery.add_withdrawrequest")
    assert api(BANK, {"id": str(restaurant.pk)}, token=tok)["updateRestaurantBussinessDetails"]["success"]
    restaurant.refresh_from_db()
    assert restaurant.business_details["bankName"] == "X"


def test_staff_without_id_refused(api, restaurant):
    tok = staff_with("catalog.change_restaurant", "accounts.add_user", "delivery.add_withdrawrequest")
    assert codes(api(STAFF, token=tok, expect_errors=True)) == ["FORBIDDEN"]
    assert codes(api("query { storeMenu { _id } }", token=tok, expect_errors=True)) == ["FORBIDDEN"]
    assert codes(api(WITHDRAW, token=tok, expect_errors=True)) == ["FORBIDDEN"]
    assert not User.objects.filter(username="newbie").exists()


def test_store_user_unaffected(api, restaurant, store_user):
    tok = token_for(store_user, rid=restaurant.pk)
    assert api(STAFF, token=tok)["storeAddStaff"]
    assert api(BANK, {"id": str(restaurant.pk)}, token=tok)["updateRestaurantBussinessDetails"]["success"]
    assert api(AVAIL, {"id": str(restaurant.pk)}, token=tok)
    assert api("query { storeMenu { _id } }", token=tok)["storeMenu"]


# ---- order chat and order subscriptions: the office needs the permission ----

READ = "query($o:ID!){chat(order:$o){message}}"
SEND = 'mutation($o:ID!){sendChatMessage(message:{message:"hi"}, orderId:$o){success}}'


@pytest.fixture
def order(customer, restaurant, menu, rider):
    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    Order.objects.filter(pk=order.pk).update(rider=rider, order_status="ASSIGNED")
    return order


def role(name):
    ensure_roles()
    u = User.objects.create_user(f"role-{User.objects.count()}", password="secret-pass-3", is_staff=True,
                                 role=User.Role.STAFF)
    u.groups.add(Group.objects.get(name=name))
    return u


def user_with(*perms):
    u = User.objects.create_user(f"office-{User.objects.count()}", password="secret-pass-3", is_staff=True,
                                 role=User.Role.STAFF)
    for p in perms:
        app, code = p.split(".")
        u.user_permissions.add(Permission.objects.get(content_type__app_label=app, codename=code))
    return u


@pytest.mark.parametrize("name,allowed", [("Диспетчер", True), ("Поддержка", True), ("Бухгалтер", False),
                                          ("Контент-менеджер", False)])
def test_office_chat_access_follows_the_role(api, order, name, allowed):
    tok = token_for(role(name))
    for query in (READ, SEND):
        res = api(query, {"o": str(order.pk)}, token=tok, expect_errors=True)
        assert bool(res.get("errors")) is not allowed


def test_order_chat_is_for_its_two_people(api, order, customer, rider, store_user, boss_without_claim):
    ids = {"o": str(order.pk)}
    for u in (customer, rider.user):
        assert api(READ, ids, token=token_for(u))["chat"] == []
    for tok in (token_for(store_user), token_for(boss_without_claim, office=False)):
        assert api(READ, ids, token=tok, expect_errors=True)["errors"]


@pytest.fixture
def boss_without_claim(db):
    return User.objects.create_superuser("boss2", password="boss-pass-1", role=User.Role.STAFF)


def listens(source, ctx, arg, monkeypatch):
    """True if the subscription is accepted and delivers its first event."""
    async def one(channel):
        yield {}

    monkeypatch.setattr(pubsub, "subscribe", one)

    async def run():
        return [m async for m in source(None, SimpleNamespace(context=ctx), arg)]

    try:
        return bool(async_to_sync(run)())
    except GraphQLError:
        return False


def office_ctx(user):
    return Ctx(user=user, claims={"office": True})


@pytest.mark.django_db(transaction=True)  # subscription DB reads run in pool threads
@pytest.mark.parametrize("status", ["ASSIGNED", "PICKED", "DELIVERED", "CANCELLED"])
def test_subscriptions_need_the_office_permission(order, restaurant, rider, customer, monkeypatch, status):
    Order.objects.filter(pk=order.pk).update(order_status=status)
    nobody, viewer = user_with(), user_with("orders.view_order", "orders.view_chatmessage", "delivery.view_rider")
    cases = [(subs.order_source, order.pk), (subs.tracking_source, order.pk), (subs.chat_source, order.pk),
             (subs.place_order_source, restaurant.pk), (subs.rider_location_source, rider.pk)]
    for source, arg in cases:
        assert listens(source, office_ctx(viewer), arg, monkeypatch), source.__name__
        assert not listens(source, office_ctx(nobody), arg, monkeypatch), source.__name__
        assert not listens(source, Ctx(user=viewer), arg, monkeypatch), source.__name__
    running = status in ("ASSIGNED", "PICKED")
    assert listens(subs.rider_location_source, Ctx(user=customer), rider.pk, monkeypatch) is running
    assert listens(subs.rider_location_source, Ctx(user=rider.user), rider.pk, monkeypatch)


@pytest.mark.django_db(transaction=True)
def test_chat_subscription_has_the_rule_of_the_chat_query(order, store_user, rider, customer, zone, monkeypatch):
    free = User.objects.create_user("free-rider", password="x-pass-123", role=User.Role.RIDER, phone="+992900000021")
    Rider.objects.create(user=free, zone=zone, available=True)
    for u, allowed in ((customer, True), (rider.user, True), (store_user, False), (free, False)):
        assert listens(subs.chat_source, Ctx(user=u), order.pk, monkeypatch) is allowed
    Order.objects.filter(pk=order.pk).update(rider=None, order_status="ACCEPTED")
    for u in (rider.user, store_user, free):
        assert not listens(subs.chat_source, Ctx(user=u), order.pk, monkeypatch)
    # the order itself stays visible to the merchant and to a free courier of the zone
    assert listens(subs.order_source, Ctx(user=store_user), order.pk, monkeypatch)
    assert listens(subs.order_source, Ctx(user=free), order.pk, monkeypatch)


@pytest.mark.django_db(transaction=True)
def test_chat_stream_ends_when_the_courier_is_taken_off(order, rider, monkeypatch):
    async def fake_subscribe(channel):
        yield {}
        await sync_to_async(lambda: Order.objects.filter(pk=order.pk).update(rider=None))()
        yield {}

    monkeypatch.setattr(pubsub, "subscribe", fake_subscribe)

    async def run():
        return [m async for m in subs.chat_source(None, SimpleNamespace(context=Ctx(user=rider.user)), order.pk)]

    assert len(async_to_sync(run)()) == 1
