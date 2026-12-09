"""Merchants that deliver themselves, and the owner role among merchant staff."""
import importlib
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import transaction

from apps.accounts.models import User
from apps.core.models import DeliveryArea
from apps.delivery import services as wallet_services
from apps.delivery.models import WalletEntry
from apps.delivery.wallet import restaurant_wallet, store_commission, store_earning
from apps.orders import dispatch, events, services
from apps.orders.models import OrderStatus

from .conftest import PANJAKENT, token_for
from .test_delivery_areas import LAT, LNG, box, place

Kind = WalletEntry.Kind
pytestmark = pytest.mark.django_db


@pytest.fixture
def own(restaurant):
    restaurant.own_delivery = True
    restaurant.commission_rate = Decimal(10)
    restaurant.save()
    return restaurant


@pytest.fixture
def boss(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss")


def own_order(customer, restaurant, menu, **kw):
    order = place(customer, restaurant, menu, **kw)
    services.merchant_accept(order.pk, restaurant, None, 10)
    order.refresh_from_db()
    return order


# ---------- pricing ----------

def test_own_fee_and_snapshot(customer, own, menu):
    own.own_delivery_fee = Decimal(7)
    own.save(update_fields=["own_delivery_fee"])
    order = place(customer, own, menu)
    assert order.own_delivery and order.delivery_charges == 7 and order.delivery_subsidy == 0
    own.own_delivery = False
    own.save(update_fields=["own_delivery"])
    order.refresh_from_db()
    assert order.own_delivery  # a later setting change does not rewrite the order
    assert not place(customer, own, menu).own_delivery
    assert not place(customer, own, menu, pickup=True).own_delivery


def test_own_delivery_ignores_free_delivery_and_runs(customer, own, menu, config):
    config.free_delivery_from = 10
    config.save()
    DeliveryArea.objects.create(title="Village", area=box(LAT + 0.01, LNG + 0.01, 0.005), fee=30,
                                free_delivery_from=10, run_times=["09:00", "18:00"])
    order = place(customer, own, menu)  # no run time asked, none picked: the platform's rules are off
    assert order.own_delivery and order.delivery_charges == 30 and order.delivery_subsidy == 0
    assert order.scheduled_for is None
    own.own_delivery = False
    own.save(update_fields=["own_delivery"])
    regular = place(customer, own, menu, scheduled_for=None)
    assert regular.delivery_subsidy == 30 and regular.scheduled_for is not None


def test_own_delivery_without_fee_uses_platform_price(customer, own, menu, config):
    assert place(customer, own, menu).delivery_charges == config.delivery_rate


def test_quote_for_own_delivery(api, customer, own, menu):
    own.own_delivery_fee = Decimal(5)
    own.save(update_fields=["own_delivery_fee"])
    DeliveryArea.objects.create(title="Village", area=box(LAT + 0.01, LNG + 0.01, 0.005), fee=30, run_times=["09:00"])
    got = api("""query($r:String!,$a:Float!,$o:Float!){ deliveryQuote(restaurant:$r, latitude:$a, longitude:$o, itemsTotal:500)
                 { available fee baseFee freeFrom runTimes nextRuns } }""",
              {"r": str(own.pk), "a": LAT + 0.01, "o": LNG + 0.01})["deliveryQuote"]
    assert got == {"available": True, "fee": 5, "baseFee": 5, "freeFrom": None, "runTimes": [], "nextRuns": []}


# ---------- dispatch and flow ----------

def test_no_couriers_for_own_delivery(customer, own, menu, rider):
    order = own_order(customer, own, menu)
    assert not dispatch.needs_courier(order)
    with pytest.raises(services.OrderError, match="доставляет заведение"):
        services.rider_take(order.pk, rider, rider.user)
    with pytest.raises(services.OrderError, match="доставляет заведение"):
        services.staff_assign(order.pk, rider, None)
    assert not dispatch.auto_assign(order)
    assert order.order_status == OrderStatus.ACCEPTED and order.rider_id is None


def test_merchant_runs_the_delivery(customer, own, menu):
    order = own_order(customer, own, menu)
    with pytest.raises(services.OrderError):
        services.merchant_delivered(order.pk, own, None)  # not on its way yet
    got = services.merchant_handed_to_customer(order.pk, own, None)
    assert got.order_status == OrderStatus.PICKED and got.rider_id is None
    got = services.merchant_delivered(order.pk, own, None)
    assert got.order_status == OrderStatus.DELIVERED and got.delivered_at


def test_delivered_only_for_own_delivery(customer, restaurant, menu, rider):
    order = place(customer, restaurant, menu)
    services.merchant_accept(order.pk, restaurant, None, 10)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    with pytest.raises(services.OrderError):
        services.merchant_delivered(order.pk, restaurant, None)
    # a regular delivery order still cannot be picked up by the merchant without a courier
    second = place(customer, restaurant, menu)
    services.merchant_accept(second.pk, restaurant, None, 10)
    with pytest.raises(services.OrderError, match="нужен курьер"):
        services.merchant_handed_to_customer(second.pk, restaurant, None)


def test_graphql_store_and_office_mutations(api, customer, own, menu, store_user, boss):
    tok = token_for(store_user, rid=own.pk)
    one, two = (own_order(customer, own, menu) for _ in range(2))
    q = "mutation($o:ID!){ storeOrderDelivered(orderId:$o){ orderStatus ownDelivery } }"
    assert api(q, {"o": one.pk}, token=tok, expect_errors=True)["errors"]
    api("mutation($o:String!){ orderPickedUp(_id:$o){ orderStatus } }", {"o": str(one.pk)}, token=tok)
    assert api(q, {"o": one.pk}, token=tok)["storeOrderDelivered"] == {"orderStatus": "DELIVERED", "ownDelivery": True}
    # the office does the same for the merchant
    otok = token_for(boss)
    got = api("mutation($o:ID!){ officeHandedOver(orderId:$o){ orderStatus } }", {"o": two.pk}, token=otok)
    assert got["officeHandedOver"]["orderStatus"] == "PICKED"
    got = api("mutation($o:ID!){ officeOrderDelivered(orderId:$o){ orderStatus } }", {"o": two.pk}, token=otok)
    assert got["officeOrderDelivered"]["orderStatus"] == "DELIVERED"


def test_customer_messages(customer, own, menu, monkeypatch):
    sent = []
    monkeypatch.setattr("apps.accounts.push.notify_user", lambda user, title, body, data=None: sent.append((title, body)))
    order = own_order(customer, own, menu)
    services.merchant_handed_to_customer(order.pk, own, None)
    order.refresh_from_db()
    events._push_customer(order)
    assert sent[-1][0] == "Заказ в пути" and own.name in sent[-1][1] and f"{order.order_amount}" in sent[-1][1]


def test_courier_cannot_be_rated_on_own_delivery(api, customer, own, menu):
    order = own_order(customer, own, menu)
    services.merchant_handed_to_customer(order.pk, own, None)
    services.merchant_delivered(order.pk, own, None)
    rate = "mutation($o:ID!){ rateOrder(orderId:$o, target:\"RIDER\", stars:5){ orderId } }"
    assert api(rate, {"o": order.pk}, token=token_for(customer), expect_errors=True)["errors"]
    can = api("query($o:String!){ order(id:$o){ canRate } }", {"o": str(order.pk)}, token=token_for(customer))["order"]["canRate"]
    assert "RIDER" not in can


# ---------- money ----------

def test_wallet_for_own_delivery(customer, own, menu):
    order = own_order(customer, own, menu, qty=4)
    services.merchant_handed_to_customer(order.pk, own, None)
    services.merchant_delivered(order.pk, own, None)
    commission = store_commission(order)
    assert commission == Decimal("10.00")
    rows = list(WalletEntry.objects.filter(order=order))
    assert [(r.kind, r.amount, r.restaurant_id, r.rider_id) for r in rows] == [(Kind.EARNING, -commission, own.pk, None)]
    assert store_earning(order) == -commission
    assert restaurant_wallet(own)["current"] == -commission


def test_regular_order_wallet_unchanged(customer, restaurant, menu, rider):
    from .test_perf_wallet import deliver
    order = deliver(customer, restaurant, menu, rider)
    assert not order.own_delivery
    assert store_earning(order) == order.items_total - store_commission(order)
    assert WalletEntry.objects.filter(order=order).count() == 3  # courier earning, cash, merchant earning


def test_no_withdrawal_with_negative_balance(api, customer, own, menu, store_user):
    order = own_order(customer, own, menu)
    services.merchant_handed_to_customer(order.pk, own, None)
    services.merchant_delivered(order.pk, own, None)
    with pytest.raises(services.OrderError, match="Выводить нечего"):
        wallet_services.request_withdraw(own, Decimal(1))
    tok = token_for(store_user, rid=own.pk)
    got = api("query($s:ID!){ storeEarningsGraph(storeId:$s){ totalCount earnings{ totalEarningsSum } } }",
              {"s": str(own.pk)}, token=tok)["storeEarningsGraph"]
    assert got["earnings"][0]["totalEarningsSum"] < 0
    me = api("query{ restaurant{ currentWalletAmount } }", token=tok)["restaurant"]
    assert me["currentWalletAmount"] < 0


# ---------- office: settings ----------

def test_office_sets_own_delivery(api, restaurant, boss):
    tok = token_for(boss)
    q = """mutation($i:OfficeMerchantInput!){officeSaveMerchant(input:$i){ ownDelivery ownDeliveryFee }}"""
    base = {"id": str(restaurant.pk), "name": "Oshkhona", "address": "x", "latitude": PANJAKENT[1], "longitude": PANJAKENT[0]}
    assert api(q, {"i": {**base, "ownDelivery": True, "ownDeliveryFee": 12.5}}, token=tok)["officeSaveMerchant"] == {
        "ownDelivery": True, "ownDeliveryFee": 12.5}
    assert api(q, {"i": base}, token=tok)["officeSaveMerchant"]["ownDeliveryFee"] == 12.5  # omitted = keep
    assert api(q, {"i": {**base, "ownDeliveryFee": None}}, token=tok)["officeSaveMerchant"] == {
        "ownDelivery": True, "ownDeliveryFee": None}
    bad = api(q, {"i": {**base, "ownDeliveryFee": -1}}, token=tok, expect_errors=True)
    assert bad["errors"]
    listed = api("query($r:String!){ restaurant(id:$r){ ownDelivery } }", {"r": str(restaurant.pk)})
    assert listed["restaurant"]["ownDelivery"] is True


# ---------- owner role ----------

@pytest.fixture
def cashier(restaurant):
    u = User.objects.create_user("kassir", password="kassir-pass-1", role=User.Role.STORE, name="Kassir")
    restaurant.staff.add(u)
    return u


def test_migration_makes_current_staff_owners(restaurant, cashier):
    restaurant.owners.clear()
    mod = importlib.import_module("apps.catalog.migrations.0006_owners_own_delivery")
    from django.apps import apps
    mod.staff_become_owners(apps, None)
    assert set(restaurant.owners.values_list("username", flat=True)) == {"osh-markazi", "kassir"}


def test_owner_and_staff_signals(restaurant, store_user, cashier):
    assert list(restaurant.owners.all()) == [store_user]  # the first one to join owns it
    outsider = User.objects.create_user("outsider", password="secret-pass-4", role=User.Role.STORE)
    with pytest.raises(ValidationError), transaction.atomic():
        restaurant.owners.add(outsider)
    restaurant.owners.clear()
    cashier.restaurants.add(restaurant)
    assert restaurant.owners.count() == 0  # already staff: nothing added, so nobody is promoted behind the owners' back
    restaurant.owners.add(store_user, cashier)
    restaurant.staff.remove(cashier)
    assert list(restaurant.owners.all()) == [store_user]
    store_user.restaurants.remove(restaurant)
    assert restaurant.owners.count() == 0
    restaurant.staff.add(cashier)
    assert list(restaurant.owners.all()) == [cashier]
    restaurant.staff.clear()
    assert restaurant.owners.count() == 0


DENIED = [
    ("query($s:ID!){ storeEarningsGraph(storeId:$s){ totalCount } }", {"s": "{r}"}),
    ("query($s:String!){ storeCurrentWithdrawRequest(storeId:$s){ _id } }", {"s": "{r}"}),
    ("mutation{ createWithdrawRequest(requestAmount: 1){ _id } }", {}),
    ("query{ transactionHistory{ data{ status } } }", {}),
    ("query{ earnings{ message } }", {}),
    ("mutation($r:String!){ updateRestaurantBussinessDetails(id:$r, bussinessDetails:{bankName:\"x\"}){ success } }", {"r": "{r}"}),
    ("mutation($r:String!){ updateTimings(id:$r, openingTimes: []){ _id } }", {"r": "{r}"}),
    ("mutation($v:ID!){ storeSetVariationPrice(variationId:$v, price: 30){ price } }", {"v": "{v}"}),
    ("mutation($f:ID!){ storeSetFoodVisible(foodId:$f, visible:false){ isActive } }", {"f": "{f}"}),
    ('mutation{ storeAddCategory(title:"X"){ _id } }', {}),
    ('mutation($c:ID!){ storeAddFood(categoryId:$c, title:"X", price:1){ _id } }', {"c": "{c}"}),
    ("query{ storeStaff{ _id } }", {}),
    ('mutation{ storeAddStaff(username:"nn", password:"long-pass-123"){ _id } }', {}),
    ("mutation($i:ID!){ storeRemoveStaff(id:$i) }", {"i": "{i}"}),
]


def test_staff_cannot_touch_money_prices_or_staff(api, restaurant, menu, store_user, cashier):
    tok = token_for(cashier, rid=restaurant.pk)
    ids = {"{r}": str(restaurant.pk), "{v}": str(menu["variation"].pk), "{f}": str(menu["food"].pk),
           "{c}": str(menu["food"].category_id), "{i}": str(store_user.pk)}
    for query, variables in DENIED:
        got = api(query, {k: ids[v] for k, v in variables.items()}, token=tok, expect_errors=True)
        assert got["errors"][0].get("extensions", {}).get("code") == "FORBIDDEN", (query, got["errors"])
    menu["variation"].refresh_from_db()
    assert menu["variation"].price == 25 and restaurant.staff.count() == 2
    # wallet and bank details stay hidden on the merchant profile
    me = api("query{ restaurant{ role currentWalletAmount bussinessDetails{ bankName } hasBusinessDetails } }", token=tok)["restaurant"]
    assert me == {"role": "STAFF", "currentWalletAmount": None, "bussinessDetails": None, "hasBusinessDetails": None}


def test_staff_can_run_orders_and_stock(api, customer, restaurant, menu, cashier):
    tok = token_for(cashier, rid=restaurant.pk)
    order = place(customer, restaurant, menu)
    api("mutation($o:String!){ acceptOrder(_id:$o, time:\"10\"){ orderStatus } }", {"o": str(order.pk)}, token=tok)
    api("mutation($o:ID!){ storeOrderReady(orderId:$o){ _id } }", {"o": order.pk}, token=tok)
    api("mutation($f:ID!){ storeSetFoodStock(foodId:$f, outOfStock:true){ isOutOfStock } }", {"f": menu["food"].pk}, token=tok)
    api("mutation($r:String!){ toggleStoreAvailability(restaurantId:$r){ isAvailable } }", {"r": str(restaurant.pk)}, token=tok)
    assert api("query{ restaurantOrders{ _id } }", token=tok)["restaurantOrders"]


def test_owner_manages_staff_and_roles(api, restaurant, store_user, cashier):
    tok = token_for(store_user, rid=restaurant.pk)
    me = api("query{ restaurant{ role currentWalletAmount } }", token=tok)["restaurant"]
    assert me["role"] == "OWNER" and me["currentWalletAmount"] == 0
    staff = {s["username"]: s["role"] for s in api("query{ storeStaff{ username role } }", token=tok)["storeStaff"]}
    assert staff == {"osh-markazi": "OWNER", "kassir": "STAFF"}
    add = "mutation($n:String!,$r:String){ storeAddStaff(username:$n, password:\"long-pass-123\", role:$r){ role } }"
    assert api(add, {"n": "newbie"}, token=tok)["storeAddStaff"]["role"] == "STAFF"
    assert api(add, {"n": "second", "r": "owner"}, token=tok)["storeAddStaff"]["role"] == "OWNER"
    assert api(add, {"n": "third", "r": "BOSS"}, token=tok, expect_errors=True)["errors"]
    assert set(restaurant.owners.values_list("username", flat=True)) == {"osh-markazi", "second"}
    assert api("query{ transactionHistory{ data{ status } } }", token=tok)["transactionHistory"] == {"data": []}
    login = api('mutation{ restaurantLogin(username:"kassir", password:"kassir-pass-1"){ role restaurantId } }')
    assert login["restaurantLogin"]["role"] == "STAFF"
    login = api('mutation{ restaurantLogin(username:"osh-markazi", password:"secret-pass-1"){ role } }')
    assert login["restaurantLogin"]["role"] == "OWNER"


def test_last_owner_cannot_be_removed(api, restaurant, store_user, boss):
    otok = token_for(boss, rid=restaurant.pk)
    got = api("mutation($i:ID!){ storeRemoveStaff(id:$i) }", {"i": store_user.pk}, token=otok, expect_errors=True)
    assert "последнего владельца" in got["errors"][0]["message"]
    assert restaurant.owners.count() == 1
    other = User.objects.create_user("co-owner", password="secret-pass-3", role=User.Role.STORE)
    restaurant.staff.add(other)
    restaurant.owners.add(other)
    assert api("mutation($i:ID!){ storeRemoveStaff(id:$i) }", {"i": store_user.pk}, token=otok)["storeRemoveStaff"] is True
    assert list(restaurant.owners.all()) == [other]

def test_own_delivery_order_takes_no_transfer_prepayment(customer, own, menu, boss):
    from apps.orders import transfers

    order = own_order(customer, own, menu)
    with pytest.raises(services.OrderError):
        transfers.office_mark(order.pk, boss)
