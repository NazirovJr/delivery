"""Orders taken by the office by phone, and orders for another person (recipient)."""
import pytest

from apps.accounts.models import Address, User
from apps.accounts.sms import ConsoleSender
from apps.api.auth import Ctx
from apps.orders import services
from apps.orders.models import Order, OrderSource

from .conftest import PANJAKENT, token_for
from .contract import operation as op
from .test_office import _staff_with_role
from .test_order_flow import sms_code

LNG, LAT = PANJAKENT
NEW_PHONE = "+992900000077"
RECIPIENT = "+992 90 000 0055"
RECIPIENT_E164 = "+992900000055"

PLACE = """mutation($r:String!,$i:[OrderInput!]!,$a:AddressInput!,$rec:RecipientInput){
  placeOrder(restaurant:$r,orderInput:$i,paymentMethod:"COD",tipping:0,taxationAmount:0,address:$a,
             orderDate:"2026-12-05T12:00:00Z",isPickedUp:false,deliveryCharges:0,recipient:$rec){
    _id source recipientName recipientPhone orderAmount user{ phone }
  }}"""
GET_ORDER = "query($id:ID!){officeOrder(id:$id){ _id source recipientName recipientPhone }}"
MY_ORDERS = "query{orders{ _id recipientName recipientPhone source }}"
LOOKUP = """query($p:String!){officeCustomerLookup(phone:$p){
  user{ _id name phone } addresses{ _id label deliveryAddress details latitude longitude } ordersCount
  lastOrders{ _id orderId restaurantName orderAmount createdAt deliveryAddress details latitude longitude }}}"""
CREATE = """mutation($i:OfficeOrderInput!){officeCreateOrder(input:$i){
  _id orderId orderStatus source recipientName recipientPhone orderAmount user{ _id name phone }}}"""


@pytest.fixture(autouse=True)
def _run_on_commit_now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


@pytest.fixture(autouse=True)
def _clean_sms():
    ConsoleSender.sent.clear()


@pytest.fixture
def operator(db):
    return _staff_with_role("operator", "Диспетчер")


def _lines(menu):
    return [{"food": str(menu["food"].pk), "variation": str(menu["variation"].pk), "quantity": 1, "addons": []}]


def _address():
    return {"label": "Home", "deliveryAddress": "Near school no. 5", "details": "blue gate",
            "latitude": str(LAT + 0.01), "longitude": str(LNG + 0.01)}


def _place(api, customer, restaurant, menu, recipient=None, **kw):
    v = {"r": str(restaurant.pk), "i": _lines(menu), "a": _address(), "rec": recipient}
    return api(PLACE, v, token=token_for(customer), **kw)


def _input(restaurant, menu, phone=NEW_PHONE, **extra):
    return {"phone": phone, "restaurantId": str(restaurant.pk), "orderInput": _lines(menu), "address": _address(),
            **extra}


# ---------- recipient ----------

def test_order_without_recipient_has_none(api, customer, restaurant, menu):
    o = _place(api, customer, restaurant, menu)["placeOrder"]
    assert o["recipientName"] is None and o["recipientPhone"] is None and o["source"] == "APP"


def test_recipient_phone_is_normalized_and_name_trimmed(api, customer, restaurant, menu):
    o = _place(api, customer, restaurant, menu, {"name": "  " + "A" * 130, "phone": RECIPIENT})["placeOrder"]
    assert o["recipientPhone"] == RECIPIENT_E164
    assert o["recipientName"] == "A" * 120


def test_recipient_equal_to_the_customer_is_dropped(api, customer, restaurant, menu):
    o = _place(api, customer, restaurant, menu, {"name": "Me", "phone": "90 000 0030"})["placeOrder"]
    assert o["recipientPhone"] is None
    assert Order.objects.get().recipient_phone == ""


def test_bad_recipient_phone_is_refused(api, customer, restaurant, menu):
    body = _place(api, customer, restaurant, menu, {"name": "X", "phone": "123"}, expect_errors=True)
    assert body["errors"][0]["message"] and not Order.objects.exists()


def test_recipient_phone_is_private(api, customer, restaurant, menu, store_user, rider, operator):
    o = _place(api, customer, restaurant, menu, {"name": "Mom", "phone": RECIPIENT})["placeOrder"]
    order = Order.objects.get(pk=o["_id"])
    other = User.objects.create(username="+992900000032", phone="+992900000032", name="Other",
                                phone_is_verified=True, role=User.Role.CUSTOMER)
    other_store = User.objects.create_user(username="other-shop", password="x-pass-123", role=User.Role.STORE)

    mine = api(MY_ORDERS, token=token_for(customer))["orders"]
    assert mine[0]["recipientPhone"] == RECIPIENT_E164 and mine[0]["recipientName"] == "Mom"
    seen = api(GET_ORDER, {"id": str(order.pk)}, token=token_for(operator))["officeOrder"]
    assert seen["recipientPhone"] == RECIPIENT_E164

    # a foreign customer, an unrelated store account and a courier not on the order read the order
    # through other paths: the field resolves to null for each
    from apps.api import serializers as S

    class Info:
        def __init__(self, user):
            self.context = Ctx(user=user, claims={"office": getattr(user, "is_staff", False)})

    data = S.order(Order.objects.select_related("restaurant", "user").get(pk=order.pk))
    for u in (other, other_store, rider.user, None):
        assert data["recipientPhone"](Info(u)) is None and data["recipientName"](Info(u)) is None
    for u in (customer, store_user, operator):
        assert data["recipientPhone"](Info(u)) == RECIPIENT_E164
    order.rider = rider
    order.save()
    data = S.order(Order.objects.select_related("restaurant", "user", "rider__user").get(pk=order.pk))
    assert data["recipientPhone"](Info(rider.user)) == RECIPIENT_E164


def test_recipient_gets_one_sms_when_the_order_is_accepted(api, customer, restaurant, menu, store_user):
    o = _place(api, customer, restaurant, menu, {"name": "Mom", "phone": RECIPIENT})["placeOrder"]
    assert not [m for m in ConsoleSender.sent if m[0] == RECIPIENT_E164]
    services.merchant_accept(o["_id"], restaurant, store_user, 10)
    sms = [m for m in ConsoleSender.sent if m[0] == RECIPIENT_E164]
    assert len(sms) == 1
    assert Order.objects.get(pk=o["_id"]).order_id in sms[0][1] and restaurant.name in sms[0][1]
    assert "сомони" in sms[0][1]

    from apps.orders import events

    events._fan_out(o["_id"], "update")  # a repeated fan-out (retry, reassignment) sends nothing more
    assert len([m for m in ConsoleSender.sent if m[0] == RECIPIENT_E164]) == 1
    assert Order.objects.get(pk=o["_id"]).recipient_sms_sent_at is not None


def test_no_sms_without_recipient(api, customer, restaurant, menu, store_user):
    o = _place(api, customer, restaurant, menu)["placeOrder"]
    services.merchant_accept(o["_id"], restaurant, store_user, 10)
    assert not ConsoleSender.sent


def test_failed_sms_is_retried_on_the_next_fan_out(api, customer, restaurant, menu, store_user, monkeypatch):
    from apps.accounts import sms
    from apps.orders import events

    o = _place(api, customer, restaurant, menu, {"name": "Mom", "phone": RECIPIENT})["placeOrder"]

    class Broken:
        def send(self, *a):
            raise RuntimeError("down")

    monkeypatch.setattr(sms, "get_sender", lambda: Broken())
    services.merchant_accept(o["_id"], restaurant, store_user, 10)
    assert Order.objects.get(pk=o["_id"]).recipient_sms_sent_at is None
    monkeypatch.undo()
    events._fan_out(o["_id"], "update")
    assert Order.objects.get(pk=o["_id"]).recipient_sms_sent_at is not None


def test_account_deletion_clears_the_recipient(api, customer, restaurant, menu):
    _place(api, customer, restaurant, menu, {"name": "Mom", "phone": RECIPIENT})
    services.deactivate_account(customer)
    order = Order.objects.get()
    assert order.recipient_name == "" and order.recipient_phone == ""


# ---------- lookup ----------

def test_lookup_unknown_phone(api, operator):
    r = api(LOOKUP, {"p": NEW_PHONE}, token=token_for(operator))["officeCustomerLookup"]
    assert r == {"user": None, "addresses": [], "ordersCount": 0, "lastOrders": []}


def test_lookup_found_customer(api, operator, customer, restaurant, menu):
    Address.objects.create(user=customer, label="Home", delivery_address="Rudaki 5", details="2nd floor",
                           location=f"SRID=4326;POINT({LNG} {LAT})")
    for _i in range(6):
        services.place_order(customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
                             order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
                             address={"latitude": LAT + 0.01, "longitude": LNG + 0.01, "deliveryAddress": "Somewhere"})
    r = api(LOOKUP, {"p": "90 000 0030"}, token=token_for(operator))["officeCustomerLookup"]
    assert r["user"]["name"] == "Malika" and r["user"]["phone"] == "+992900000030"
    assert r["addresses"][0]["deliveryAddress"] == "Rudaki 5" and r["addresses"][0]["latitude"] == pytest.approx(LAT)
    assert r["ordersCount"] == 6 and len(r["lastOrders"]) == 5
    last = r["lastOrders"][0]
    assert last["restaurantName"] == restaurant.name and last["deliveryAddress"] == "Somewhere"
    assert last["latitude"] == pytest.approx(LAT + 0.01)
    assert last["_id"] == str(Order.objects.order_by("-created_at", "-pk").first().pk)


def test_lookup_needs_the_add_order_permission(api, support, customer):
    for u in (support, customer):
        body = api(LOOKUP, {"p": NEW_PHONE}, token=token_for(u), expect_errors=True)
        assert body["errors"]
    assert api(LOOKUP, {"p": NEW_PHONE}, expect_errors=True)["errors"]


def test_lookup_bad_phone_and_foreign_account(api, operator, rider):
    assert api(LOOKUP, {"p": "12"}, token=token_for(operator), expect_errors=True)["errors"]
    body = api(LOOKUP, {"p": str(rider.user.phone)}, token=token_for(operator), expect_errors=True)
    assert body["errors"]


# ---------- officeCreateOrder ----------

@pytest.fixture
def support(db):
    return _staff_with_role("support", "Поддержка")


def test_creates_a_new_customer_and_the_order(api, operator, restaurant, menu, store_user):
    o = api(CREATE, {"i": _input(restaurant, menu, name="Gulnora", instructions="call first")},
            token=token_for(operator))["officeCreateOrder"]
    u = User.objects.get(phone=NEW_PHONE)
    assert u.role == User.Role.CUSTOMER and u.name == "Gulnora"
    assert not u.phone_is_verified and not u.has_usable_password()
    order = Order.objects.get()
    assert order.user == u and order.source == OrderSource.OFFICE and order.placed_by == operator
    assert order.payment_method == "COD" and order.instructions == "call first"
    assert o["source"] == "OFFICE" and o["user"]["phone"] == NEW_PHONE and o["orderStatus"] == "PENDING"

    # shows in the office list and reaches the merchant like any order
    rows = api("query{officeOrders(queue:\"pending\"){ _id source }}", token=token_for(operator))["officeOrders"]
    assert [r["_id"] for r in rows] == [str(order.pk)]
    shop = api("query{restaurantOrders{ _id }}", token=token_for(store_user))["restaurantOrders"]
    assert [r["_id"] for r in shop] == [str(order.pk)]


def test_existing_customer_is_reused_and_keeps_the_name(api, operator, customer, restaurant, menu):
    api(CREATE, {"i": _input(restaurant, menu, phone="90 000 0030", name="Other name")}, token=token_for(operator))
    assert User.objects.filter(phone="+992900000030").count() == 1
    customer.refresh_from_db()
    assert customer.name == "Malika"
    assert Order.objects.get().user == customer


def test_existing_customer_without_a_name_gets_it(api, operator, restaurant, menu):
    User.objects.create_customer("+992900000078")
    api(CREATE, {"i": _input(restaurant, menu, phone="+992900000078", name="Bahrom")}, token=token_for(operator))
    assert User.objects.get(phone="+992900000078").name == "Bahrom"


def test_office_order_with_recipient(api, operator, restaurant, menu):
    o = api(CREATE, {"i": _input(restaurant, menu, recipient={"name": "Mom", "phone": RECIPIENT})},
            token=token_for(operator))["officeCreateOrder"]
    assert o["recipientPhone"] == RECIPIENT_E164 and o["recipientName"] == "Mom"


def test_idempotency_key_returns_the_same_order(api, operator, restaurant, menu):
    i = _input(restaurant, menu, idempotencyKey="office-1")
    a = api(CREATE, {"i": i}, token=token_for(operator))["officeCreateOrder"]
    b = api(CREATE, {"i": i}, token=token_for(operator))["officeCreateOrder"]
    assert a["_id"] == b["_id"] and Order.objects.count() == 1 and User.objects.filter(phone=NEW_PHONE).count() == 1
    bad = api(CREATE, {"i": _input(restaurant, menu, idempotencyKey="bad key")}, token=token_for(operator),
              expect_errors=True)
    assert bad["errors"]


def test_place_order_errors_reach_the_operator_and_leave_no_customer(api, operator, restaurant, menu):
    restaurant.is_available = False
    restaurant.save()
    body = api(CREATE, {"i": _input(restaurant, menu)}, token=token_for(operator), expect_errors=True)
    assert body["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    assert not Order.objects.exists() and not User.objects.filter(phone=NEW_PHONE).exists()

    restaurant.is_available = True
    restaurant.save()
    far = _input(restaurant, menu, address={**_address(), "latitude": "10", "longitude": "10"})
    assert api(CREATE, {"i": far}, token=token_for(operator), expect_errors=True)["errors"]
    empty = _input(restaurant, menu, orderInput=[])
    assert api(CREATE, {"i": empty}, token=token_for(operator), expect_errors=True)["errors"]
    bad_recipient = _input(restaurant, menu, recipient={"phone": "1"})
    assert api(CREATE, {"i": bad_recipient}, token=token_for(operator), expect_errors=True)["errors"]
    assert not Order.objects.exists()


def test_create_needs_the_add_order_permission(api, support, customer, restaurant, menu):
    for u in (support, customer):
        body = api(CREATE, {"i": _input(restaurant, menu)}, token=token_for(u), expect_errors=True)
        assert body["errors"]
    assert not Order.objects.exists() and not User.objects.filter(phone=NEW_PHONE).exists()


def test_staff_phone_cannot_be_used_for_an_order(api, operator, rider, restaurant, menu):
    body = api(CREATE, {"i": _input(restaurant, menu, phone=str(rider.user.phone))}, token=token_for(operator),
               expect_errors=True)
    assert body["errors"] and not Order.objects.exists()


def test_customer_made_by_the_office_signs_in_with_otp_and_sees_the_order(api, operator, restaurant, menu):
    api(CREATE, {"i": _input(restaurant, menu)}, token=token_for(operator))
    made = User.objects.get(phone=NEW_PHONE)
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": NEW_PHONE})
    me = api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": NEW_PHONE})["verifyOtp"]
    assert me["userId"] == str(made.pk) and not me["isNewUser"]
    assert User.objects.filter(phone=NEW_PHONE).count() == 1
    orders = api(MY_ORDERS, token=me["token"])["orders"]
    assert [o["source"] for o in orders] == ["OFFICE"]
