"""Buy-and-deliver and parcel orders: an order to the service merchant with no menu items."""
from decimal import Decimal

import pytest
from django.contrib.gis.geos import Point

from apps.accounts.models import Notification, User
from apps.catalog.models import Restaurant
from apps.core.models import Configuration, DeliveryArea
from apps.delivery.models import Rider, WalletEntry
from apps.delivery.wallet import rider_wallet
from apps.orders import services
from apps.orders.models import Order, OrderEvent
from apps.orders.services import OrderError

from .conftest import PANJAKENT, token_for
from .test_office import _run_on_commit_now, _staff_with_role  # noqa: F401

LNG, LAT = PANJAKENT

PLACE = """mutation($i:ErrandInput!){placeErrand(input:$i){
  _id orderId kind errandDetails pickupAddress pickupLocation{coordinates} errandBudget purchaseAmount payer amountToCollect
  orderAmount deliveryCharges items{ _id } restaurant{ _id name } recipientName recipientPhone orderStatus}}"""
OFFICE = """mutation($i:OfficeErrandInput!){officeCreateErrand(input:$i){
  _id kind source orderAmount user{ phone } recipientPhone}}"""
PURCHASE = "mutation($id:String!,$a:Float!){riderSetPurchase(id:$id,amount:$a){_id purchaseAmount amountToCollect orderAmount}}"
QUOTE = """query($k:String!,$la:Float!,$lo:Float!,$pla:Float,$plo:Float){
  errandQuote(kind:$k,latitude:$la,longitude:$lo,pickupLatitude:$pla,pickupLongitude:$plo){
    available fee baseFee freeFrom areaTitle message}}"""
ACCEPT = "mutation($o:ID!){officeAcceptOrder(orderId:$o){_id orderStatus}}"
STATUS = "mutation($id:String!,$s:String!){updateOrderStatusRider(id:$id,status:$s){_id orderStatus}}"
MINE = "query{orders{ _id kind items{ _id } amountToCollect restaurant{ name } }}"
RIDER_ORDERS = "query{riderOrders{ _id kind amountToCollect items{ _id } }}"


def last_note(user):
    return Notification.objects.filter(user=user).order_by("-pk").first()


@pytest.fixture
def service(zone, config):
    r = Restaurant.objects.create(
        name="Dastras Errands", slug="errands", address="Office", location=Point(LNG, LAT, srid=4326), zone=zone,
        is_active=True, delivery_time=30, phone="+992900000011",
        opening_times=[{"day": d, "times": [{"startTime": ["00", "00"], "endTime": ["23", "59"]}]}
                       for d in ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]],
    )
    config.errand_restaurant = r
    config.errand_fee = Decimal(5)
    config.errand_max_purchase = Decimal(500)
    config.save()
    return r


def addr(dlat=0.01, dlng=0.01):
    return {"label": "Home", "deliveryAddress": "Rudaki 5", "details": "", "latitude": LAT + dlat, "longitude": LNG + dlng}


def shopping(**kw):
    return {"kind": "SHOPPING", "details": "2 kg tomatoes, bread", "address": addr(), **kw}


def parcel(**kw):
    return {"kind": "PARCEL", "details": "Documents in an envelope", "address": addr(),
            "pickup": {"address": "Market, row 3", "latitude": LAT - 0.01, "longitude": LNG - 0.01},
            "recipient": {"name": "Anvar", "phone": "+992900000099"}, "payer": "RECIPIENT", **kw}


def place(api, customer, data, **kw):
    return api(PLACE, {"i": data}, token=token_for(customer), **kw)


def staff_flow(order, rider):
    """The office accepts, the courier takes it."""
    services.merchant_accept(order.pk, None, _staff_with_role("disp", "Диспетчер"), 5)
    services.rider_take(order.pk, rider, rider.user)


# ---------- placing ----------

def test_shopping_order(api, customer, service):
    o = place(api, customer, shopping(budget=100))["placeErrand"]
    assert o["kind"] == "SHOPPING" and o["errandDetails"] == "2 kg tomatoes, bread"
    assert o["items"] == [] and o["restaurant"]["name"] == "Dastras Errands"
    assert o["orderAmount"] == o["deliveryCharges"] == 15.0  # delivery 10 + errand surcharge 5
    assert o["amountToCollect"] == 15.0 and o["purchaseAmount"] is None and o["payer"] is None and o["errandBudget"] == 100.0
    order = Order.objects.get(pk=o["_id"])
    assert order.items_total == 0 and order.taxation_amount == 0 and order.discount_amount == 0
    assert order.order_status == "PENDING" and not order.items.exists()


def test_shopping_price_from_pickup_point_per_km(api, customer, service, config):
    config.cost_type = Configuration.CostType.PER_KM
    config.delivery_rate = 4
    config.save()
    near = place(api, customer, shopping())["placeErrand"]["deliveryCharges"]
    far = place(api, customer, shopping(pickup={"latitude": LAT - 0.04, "longitude": LNG - 0.04}))["placeErrand"]["deliveryCharges"]
    assert far > near > 5


def test_parcel_order(api, customer, service):
    o = place(api, customer, parcel(tipping=3))["placeErrand"]
    assert o["kind"] == "PARCEL" and o["payer"] == "RECIPIENT" and o["pickupAddress"] == "Market, row 3"
    assert o["pickupLocation"]["coordinates"] == [LNG - 0.01, LAT - 0.01]
    assert o["recipientPhone"] == "+992900000099"
    assert o["orderAmount"] == 13.0  # delivery 10 (no surcharge for a parcel) + tip 3


def test_parcel_to_self_keeps_recipient(api, customer, service):
    data = parcel(recipient={"name": "Me", "phone": customer.phone_str})
    assert place(api, customer, data)["placeErrand"]["recipientPhone"] == customer.phone_str


def test_area_fee_and_no_free_delivery(api, customer, service, config):
    config.free_delivery_from = Decimal(1)
    config.save()
    DeliveryArea.objects.create(
        title="Village", area=services.zone_for(Point(LNG, LAT, srid=4326)).area, fee=Decimal(22),
        free_delivery_from=Decimal(1))
    o = place(api, customer, shopping())["placeErrand"]
    assert o["deliveryCharges"] == 27.0


@pytest.mark.parametrize("data, text", [
    (shopping(details="  "), "Опишите"),
    (shopping(details="x" * 2001), "Опишите"),
    (shopping(budget=501), "Бюджет"),
    (shopping(address=addr(1, 1)), "не доставляем"),
    (shopping(pickup={"address": "far", "latitude": LAT + 1, "longitude": LNG + 1}), "не доставляем"),
    (shopping(kind="TAXI"), "Неизвестный"),
    (parcel(recipient=None), "кто получит"),
    (parcel(payer=""), "кто платит"),
    (parcel(pickup=None), "забрать посылку"),
    (parcel(pickup={"address": "x"}), "забрать посылку"),
    (parcel(pickup={"address": "Far", "latitude": LAT + 1, "longitude": LNG + 1}), "не доставляем"),
    (shopping(tipping=5000), "Чаевые"),
])
def test_rejected(api, customer, service, data, text):
    body = place(api, customer, data, expect_errors=True)
    assert text in body["errors"][0]["message"]
    assert not Order.objects.exists()


def test_off_and_inactive(api, customer, config, service):
    config.errand_restaurant = None
    config.save()
    assert "недоступна" in place(api, customer, shopping(), expect_errors=True)["errors"][0]["message"]
    config.errand_restaurant = service
    config.save()
    service.is_active = False
    service.save()
    assert "недоступна" in place(api, customer, shopping(), expect_errors=True)["errors"][0]["message"]


def test_closed_service(api, customer, service):
    service.opening_times = []
    service.save()
    assert "закрыты" in place(api, customer, shopping(), expect_errors=True)["errors"][0]["message"]


def test_idempotency(api, customer, service):
    data = shopping(idempotencyKey="abc-1")
    a = place(api, customer, data)["placeErrand"]["_id"]
    assert place(api, customer, data)["placeErrand"]["_id"] == a
    assert Order.objects.count() == 1


def test_bad_idempotency_key(api, customer, service):
    assert place(api, customer, shopping(idempotencyKey="no spaces!"), expect_errors=True)["errors"]


def test_scheduled_errand(customer, service):
    from django.utils import timezone

    when = timezone.now() + timezone.timedelta(hours=3)
    order = services.place_errand(customer, kind="SHOPPING", details="milk", address=addr(), scheduled_for=when)
    assert order.scheduled_for == when
    with pytest.raises(OrderError):
        services.place_errand(customer, kind="SHOPPING", details="milk", address=addr(),
                              scheduled_for=timezone.now() + timezone.timedelta(minutes=5))


# ---------- the office and the courier ----------

def test_office_accepts_then_courier_delivers_shopping(api, customer, service, rider, config):
    order = services.place_errand(customer, kind="SHOPPING", details="medicine: paracetamol", address=addr())
    disp = _staff_with_role("disp", "Диспетчер")
    body = api(ACCEPT, {"o": str(order.pk)}, token=token_for(disp))
    assert body["officeAcceptOrder"]["orderStatus"] == "ACCEPTED"
    assert "ищем курьера" in last_note(customer).body
    services.rider_take(order.pk, rider, rider.user)
    rt = token_for(rider.user)
    # not delivered without the purchase amount
    with pytest.raises(OrderError, match="сумму покупки"):
        services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    Notification.objects.all().delete()
    r = api(PURCHASE, {"id": str(order.pk), "a": 120.5}, token=rt)["riderSetPurchase"]
    assert r["purchaseAmount"] == 120.5 and r["orderAmount"] == 15.0 and r["amountToCollect"] == 135.5
    msg = last_note(customer)
    assert msg.title == "Покупка сделана" and "120.50" in msg.body and "135.50" in msg.body
    api(PURCHASE, {"id": str(order.pk), "a": 99}, token=rt)  # can be corrected
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    order.refresh_from_db()
    assert order.order_status == "DELIVERED" and order.purchase_amount == 99 and order.paid_amount == 15
    # the till gets the delivery only; the purchase is the courier's own money
    entries = {(e.kind, e.amount) for e in WalletEntry.objects.filter(order=order)}
    cash = WalletEntry.objects.get(order=order, kind="CASH_COLLECTED")
    assert cash.amount == Decimal("15.00")
    assert not WalletEntry.objects.filter(order=order, restaurant=service).exists()
    assert ("EARNING", Decimal("5.00")) in entries or any(k == "EARNING" for k, _a in entries)
    w = rider_wallet(rider)
    assert w["cash_held"] == Decimal("15.00")


def test_purchase_rules(api, customer, service, rider, config):
    order = services.place_errand(customer, kind="SHOPPING", details="bread", address=addr())
    rt = token_for(rider.user)

    def err(amount, who=rt):
        return api(PURCHASE, {"id": str(order.pk), "a": amount}, token=who, expect_errors=True)["errors"][0]["message"]

    assert "назначен не вам" in err(10)  # not assigned yet
    staff_flow(order, rider)
    assert "больше 0" in err(0)
    assert "больше 0" in err(-5)
    assert "не более 500" in err(500.01)
    api(PURCHASE, {"id": str(order.pk), "a": 500}, token=rt)
    other = User.objects.create_user(username="r2", password="x-pass-123", role=User.Role.RIDER, name="R2")
    Rider.objects.create(user=other, zone=rider.zone, available=True)
    assert "назначен не вам" in err(10, token_for(other))


def test_purchase_only_for_shopping(api, customer, service, rider):
    order = services.place_errand(
        customer, kind="PARCEL", details="docs", address=addr(),
        pickup={"address": "A", "latitude": LAT, "longitude": LNG}, recipient={"name": "B", "phone": "+992900000098"},
        payer="SENDER")
    staff_flow(order, rider)
    body = api(PURCHASE, {"id": str(order.pk), "a": 10}, token=token_for(rider.user), expect_errors=True)
    assert "нельзя так изменить" in body["errors"][0]["message"]
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    assert Order.objects.get(pk=order.pk).order_status == "DELIVERED"
    assert rider_wallet(rider)["cash_held"] == Decimal("10.00")  # parcel: delivery only, no surcharge


def test_office_rejects_with_reason(customer, service):
    order = services.place_errand(customer, kind="SHOPPING", details="prescription drug X", address=addr())
    services.merchant_reject(order.pk, None, _staff_with_role("disp", "Диспетчер"), "prescription drugs are not delivered")
    assert Order.objects.get(pk=order.pk).order_status == "CANCELLEDBYREST"


# ---------- office order, quote, lists ----------

def test_office_create_errand(api, service):
    op = _staff_with_role("operator", "Диспетчер")
    data = {"phone": "+992900000077", "name": "Said", **parcel()}
    o = api(OFFICE, {"i": data}, token=token_for(op))["officeCreateErrand"]
    assert o["kind"] == "PARCEL" and o["source"] == "OFFICE" and o["user"]["phone"] == "+992900000077"
    order = Order.objects.get(pk=o["_id"])
    assert order.placed_by == op


def test_office_create_errand_needs_permission(api, service, customer):
    body = api(OFFICE, {"i": {"phone": "+992900000077", **shopping()}}, token=token_for(customer), expect_errors=True)
    assert body["errors"]


def test_errand_quote(api, service, config):
    q = api(QUOTE, {"k": "SHOPPING", "la": LAT + 0.01, "lo": LNG + 0.01})["errandQuote"]
    assert q == {"available": True, "fee": 15.0, "baseFee": 15.0, "freeFrom": None, "areaTitle": None, "message": None}
    q = api(QUOTE, {"k": "PARCEL", "la": LAT + 0.01, "lo": LNG + 0.01, "pla": LAT, "plo": LNG})["errandQuote"]
    assert q["fee"] == 10.0
    q = api(QUOTE, {"k": "PARCEL", "la": LAT + 0.01, "lo": LNG + 0.01})["errandQuote"]
    assert not q["available"] and "забрать посылку" in q["message"]
    q = api(QUOTE, {"k": "SHOPPING", "la": LAT + 1, "lo": LNG + 1})["errandQuote"]
    assert not q["available"]
    q = api(QUOTE, {"k": "PARCEL", "la": LAT, "lo": LNG, "pla": LAT + 1, "plo": LNG + 1})["errandQuote"]
    assert not q["available"]
    assert not api(QUOTE, {"k": "X", "la": LAT, "lo": LNG})["errandQuote"]["available"]


def test_errand_quote_off(api, config):
    q = api(QUOTE, {"k": "SHOPPING", "la": LAT, "lo": LNG})["errandQuote"]
    assert not q["available"] and "недоступна" in q["message"]


def test_configuration_flags(api, service, config):
    cfg = "query{configuration{ errandEnabled errandMaxPurchase }}"
    assert api(cfg)["configuration"] == {"errandEnabled": True, "errandMaxPurchase": 500.0}
    config.errand_restaurant = None
    config.save()
    assert api(cfg)["configuration"]["errandEnabled"] is False


def test_lists_with_errands(api, customer, service, rider, restaurant):
    order = services.place_errand(customer, kind="SHOPPING", details="bread", address=addr())
    mine = api(MINE, token=token_for(customer))["orders"]
    assert mine[0]["kind"] == "SHOPPING" and mine[0]["items"] == [] and mine[0]["restaurant"]["name"] == "Dastras Errands"
    staff_flow(order, rider)
    ro = api(RIDER_ORDERS, token=token_for(rider.user))["riderOrders"]
    assert [o["kind"] for o in ro] == ["SHOPPING"]
    disp = _staff_with_role("disp2", "Диспетчер")
    q = "query{officeOrders(queue:\"active\"){ _id kind amountToCollect items{ _id } }}"
    assert api(q, token=token_for(disp))["officeOrders"][0]["kind"] == "SHOPPING"
    assert OrderEvent.objects.filter(order=order).exists()


def test_service_merchant_is_not_listed(api, service, restaurant, customer):
    q = "query($la:Float,$lo:Float){nearByRestaurants(latitude:$la,longitude:$lo){restaurants{ _id name }}}"
    names = [r["name"] for r in api(q, {"la": LAT, "lo": LNG})["nearByRestaurants"]["restaurants"]]
    assert names == [restaurant.name]
    services.place_errand(customer, kind="SHOPPING", details="bread", address=addr())
    q = "query($la:Float!,$lo:Float!){recentOrderRestaurants(latitude:$la,longitude:$lo){ name }}"
    assert api(q, {"la": LAT, "lo": LNG}, token=token_for(customer))["recentOrderRestaurants"] == []
