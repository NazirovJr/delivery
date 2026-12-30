"""Changes the customer confirms: money after an accepted one, who may ask and answer, and when."""
from decimal import Decimal

import pytest
from django.utils.translation import override

from apps.accounts import push
from apps.accounts.models import User
from apps.api import serializers as S
from apps.api.auth import Ctx
from apps.api.resolvers.subscriptions import _materialize
from apps.catalog.models import Coupon, Food, Variation
from apps.core.models import Configuration
from apps.delivery.models import WalletEntry
from apps.orders import services, transfers
from apps.orders.models import Order, OrderChange, OrderEvent, OrderStatus

from .conftest import PANJAKENT, token_for
from .test_office import make_rider

pytestmark = pytest.mark.django_db

LNG, LAT = PANJAKENT


@pytest.fixture(autouse=True)
def _run_on_commit_now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


@pytest.fixture(autouse=True)
def _self_dispatch(config):
    Configuration.objects.filter(pk=1).update(dispatch_mode=Configuration.DispatchMode.SELF)


def dish(restaurant, title, price):
    food = Food.objects.create(category=restaurant.categories.first(), title=title)
    Variation.objects.create(food=food, title="Portion", price=price)
    return food


def place(customer, restaurant, *dishes, **kw):
    """dishes: (food, quantity) pairs; the default is three plates of the only dish."""
    dishes = dishes or ((Food.objects.filter(category__restaurant=restaurant).order_by("pk").first(), 3),)
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": f.pk, "variation": f.variations.first().pk, "quantity": n} for f, n in dishes],
        address={"latitude": LAT + 0.01, "longitude": LNG + 0.01, "deliveryAddress": "Somewhere"}, **kw)


def offer(order, restaurant, store_user, **kw):
    return services.propose_change(order.pk, store_user, restaurant=restaurant, **kw)


MONEY = ["items_total", "discount_amount", "delivery_charges", "delivery_subsidy", "taxation_amount", "order_amount"]


def money_of(order):
    return {f: getattr(Order.objects.get(pk=order.pk), f) for f in MONEY}


@pytest.fixture
def priced(restaurant, config, customer):
    """10% tax, a 10% coupon, delivery 10, free from 80: every part of the total is in play."""
    restaurant.tax = Decimal("10")
    restaurant.save()
    config.free_delivery_from = 80
    config.save()
    Coupon.objects.create(title="TEN", discount=10, enabled=True)
    return dish(restaurant, "Lagman", "17.35"), dish(restaurant, "Manti", "33.33")


@pytest.mark.parametrize("kind", ["REPLACE", "REMOVE"])
def test_accepted_change_costs_the_same_as_a_fresh_order(kind, priced, restaurant, customer, store_user):
    lagman, manti = priced
    plov = restaurant.categories.first().foods.order_by("pk").first()
    order = place(customer, restaurant, (plov, 3), (manti, 1), coupon_code="TEN", tipping=5)
    assert order.delivery_charges == 0 and order.delivery_subsidy == 10  # 97.50 after discount: free
    line = order.items.get(title="Manti")
    if kind == "REPLACE":  # 75 + 17.35 = 92.35, still free
        change = offer(order, restaurant, store_user, kind=kind, line_id=line.pk, text="Lagman", amount="17.35")
        same = place(customer, restaurant, (plov, 3), (lagman, 1), coupon_code="TEN", tipping=5)
    else:  # 75 - 7.50 falls under the threshold: delivery is charged again
        change = offer(order, restaurant, store_user, kind=kind, line_id=line.pk)
        same = place(customer, restaurant, (plov, 3), coupon_code="TEN", tipping=5)
    assert money_of(order)["order_amount"] == order.order_amount  # nothing moves before the answer
    assert services.change_total(order, change) == same.order_amount

    services.answer_change(change.pk, customer, True)
    assert money_of(order) == money_of(same)
    titles = [(i.title, i.quantity) for i in Order.objects.get(pk=order.pk).items.all()]
    assert titles == [("Osh plov", 3)] + ([("Lagman", 1)] if kind == "REPLACE" else [])
    note = OrderEvent.objects.filter(order=order, note__startswith="accepted").get().note
    assert "1 × Manti" in note and str(same.order_amount) in note


def test_extra_cost_is_a_new_line_and_the_wallet_follows(restaurant, customer, store_user, rider):
    restaurant.tax = Decimal("10")
    restaurant.save()
    order = place(customer, restaurant)  # 75 + 10 delivery + 8.50 tax
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    change = services.propose_change(order.pk, rider.user, rider=rider, kind="EXTRA_COST", text="Big box", amount=5)
    services.answer_change(change.pk, customer, True)
    order = Order.objects.get(pk=order.pk)
    assert (order.items_total, order.taxation_amount, order.order_amount) == (80, 9, 99)
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    cash = WalletEntry.objects.get(order=order, kind=WalletEntry.Kind.CASH_COLLECTED)
    store = WalletEntry.objects.get(order=order, restaurant=restaurant)
    assert cash.amount == 99
    assert store.amount == Decimal("89.00") - (Decimal(80) * order.commission_rate / 100).quantize(Decimal("0.01"))


def test_decline_changes_no_money_and_a_second_answer_is_refused(restaurant, customer, store_user):
    order = place(customer, restaurant)
    before = money_of(order)
    change = offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    services.answer_change(change.pk, customer, False)
    services.answer_change(change.pk, customer, False)  # a retry of the same answer
    with pytest.raises(services.OrderError):
        services.answer_change(change.pk, customer, True)
    assert money_of(order) == before and order.items.count() == 1
    assert OrderEvent.objects.filter(order=order, note__startswith="declined").count() == 1


def test_one_pending_at_a_time_and_cancel(restaurant, customer, store_user):
    order = place(customer, restaurant)
    change = offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    with pytest.raises(services.OrderError):
        offer(order, restaurant, store_user, kind="EXTRA_COST", text="Bread", amount=2)
    with pytest.raises(services.OrderError):
        services.cancel_change(change.pk, customer)  # not the proposer
    services.cancel_change(change.pk, store_user)
    with pytest.raises(services.OrderError):
        services.answer_change(change.pk, customer, True)
    offer(order, restaurant, store_user, kind="EXTRA_COST", text="Bread", amount=2)


def test_strangers_are_refused(restaurant, customer, store_user, rider, zone):
    order = place(customer, restaurant)
    other = User.objects.create(username="+992900000099", phone="+992900000099")
    with pytest.raises(services.OrderError):
        services.propose_change(order.pk, rider.user, rider=rider, kind="EXTRA_COST", text="x1", amount=1)
    with pytest.raises(services.OrderError):
        services.propose_change(order.pk, other, restaurant=None, kind="EXTRA_COST", text="x1", amount=1)
    change = offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    with pytest.raises(services.OrderError):
        services.answer_change(change.pk, other, True)
    with pytest.raises(services.OrderError):
        services.cancel_change(change.pk, make_rider(zone, "x").user)


@pytest.mark.parametrize("kw", [
    {"kind": "NOPE", "text": "x1", "amount": 1},
    {"kind": "EXTRA_COST", "text": "", "amount": 1},
    {"kind": "EXTRA_COST", "text": "x1", "amount": 0},
    {"kind": "EXTRA_COST", "text": "x1", "amount": "abc"},
    {"kind": "EXTRA_COST", "text": "x1", "amount": 100000},
    {"kind": "REPLACE", "text": "x1", "amount": 1},  # no line
])
def test_bad_offers(kw, restaurant, customer, store_user):
    order = place(customer, restaurant)
    with pytest.raises(services.OrderError):
        offer(order, restaurant, store_user, **kw)


def test_removing_the_only_item_is_refused(restaurant, customer, store_user):
    order = place(customer, restaurant)
    with pytest.raises(services.OrderError):
        offer(order, restaurant, store_user, kind="REMOVE", line_id=order.items.get().pk)


@pytest.mark.parametrize("how", ["coupon", "tax"])
def test_refused_when_the_prices_cannot_be_reproduced(how, priced, restaurant, customer, store_user):
    order = place(customer, restaurant, coupon_code="TEN")
    if how == "coupon":
        Coupon.objects.all().delete()
    else:
        restaurant.tax = 12
        restaurant.save()
    with pytest.raises(services.OrderError):
        offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    assert not OrderChange.objects.exists()


def test_refused_after_a_transfer_and_for_a_closed_order(restaurant, config, customer, store_user, rider):
    config.transfer_enabled = True
    config.save()
    order = place(customer, restaurant)
    change = offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    transfers.office_mark(order.pk, None)
    with pytest.raises(services.OrderError):
        services.answer_change(change.pk, customer, True)
    services.answer_change(change.pk, customer, False)  # declining is always possible
    with pytest.raises(services.OrderError):
        offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)


def test_closing_the_order_withdraws_the_offer(restaurant, customer, store_user):
    order = place(customer, restaurant)
    change = offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    services.customer_cancel(order.pk, customer)
    change.refresh_from_db()
    assert change.status == "CANCELLED"
    with pytest.raises(services.OrderError):
        services.answer_change(change.pk, customer, True)
    with pytest.raises(services.OrderError):
        offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)


def test_errand_extra_raises_the_budget_only(restaurant, config, customer, rider, store_user):
    config.errand_restaurant = restaurant
    config.errand_max_purchase = 200
    config.save()
    order = services.place_errand(customer, kind="SHOPPING", details="Bread and milk", budget=100,
                                  address={"latitude": LAT, "longitude": LNG, "deliveryAddress": "Home"})
    Order.objects.filter(pk=order.pk).update(rider=rider)
    ask = dict(rider=rider, text="Meat is dearer")
    with pytest.raises(services.OrderError):
        services.propose_change(order.pk, rider.user, kind="EXTRA_COST", amount=150, **ask)  # over the limit
    with pytest.raises(services.OrderError):
        services.propose_change(order.pk, rider.user, kind="REPLACE", amount=5, **ask)
    change = services.propose_change(order.pk, rider.user, kind="EXTRA_COST", amount=20, **ask)
    assert services.change_total(order, change) == order.order_amount + 120
    services.answer_change(change.pk, customer, True)
    after = Order.objects.get(pk=order.pk)
    assert after.errand_budget == 120 and after.order_amount == order.order_amount


def test_pushes_in_the_customers_language_and_to_the_proposer(restaurant, customer, store_user, rider):
    customer.notification_token = "ExponentPushToken[c]"
    customer.save()
    rider.user.notification_token = "ExponentPushToken[r]"
    rider.user.save()
    order = place(customer, restaurant)
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    services.rider_take(order.pk, rider, rider.user)
    push.console_outbox.clear()
    change = services.propose_change(order.pk, rider.user, rider=rider, kind="REPLACE", text="Lagman", amount=30,
                                     line_id=order.items.get().pk)
    (sent,) = [m for m in push.console_outbox if m["to"] == "ExponentPushToken[c]"]
    with override(customer.message_language):
        assert "Lagman" in sent["body"] and "30.00" in sent["body"] and "3 × Osh plov" in sent["body"]
    push.console_outbox.clear()
    services.answer_change(change.pk, customer, True)
    assert [m["data"]["type"] for m in push.console_outbox if m["to"] == "ExponentPushToken[r]"] == ["order_change"]


PENDING = "{ pendingChange { _id kind text lineTitle lineAmount amount newTotal askedBy } orderAmount }"


def test_graphql(api, restaurant, customer, store_user, rider):
    order = place(customer, restaurant)
    propose = ("mutation($o: ID!, $k: String!, $t: String, $a: Float, $l: ID) "
               "{ proposeOrderChange(orderId: $o, kind: $k, text: $t, amount: $a, lineId: $l) " + PENDING + " }")
    args = {"o": order.pk, "k": "REPLACE", "t": "Lagman", "a": 30, "l": order.items.get().pk}
    for stranger in (None, token_for(customer), token_for(rider.user)):
        assert api(propose, args, token=stranger, expect_errors=True)["errors"]
    got = api(propose, args, token=token_for(store_user))["proposeOrderChange"]["pendingChange"]
    assert got == {"_id": got["_id"], "kind": "REPLACE", "text": "Lagman", "lineTitle": "3 × Osh plov",
                   "lineAmount": 75.0, "amount": 30.0, "newTotal": 40.0, "askedBy": "MERCHANT"}

    read = "query($id: String!) { order(id: $id) " + PENDING + " }"
    assert api(read, {"id": str(order.pk)}, token=token_for(customer))["order"]["pendingChange"]["_id"] == got["_id"]
    listed = api("{ orders " + PENDING + " }", token=token_for(customer))["orders"]
    assert listed[0]["pendingChange"]["_id"] == got["_id"]

    answer = "mutation($id: ID!, $ok: Boolean!) { answerOrderChange(id: $id, accept: $ok) " + PENDING + " }"
    for stranger in (None, token_for(store_user), token_for(rider.user)):
        assert api(answer, {"id": got["_id"], "ok": True}, token=stranger, expect_errors=True)["errors"]
    done = api(answer, {"id": got["_id"], "ok": True}, token=token_for(customer))["answerOrderChange"]
    assert done == {"pendingChange": None, "orderAmount": 40.0}

    again = api(propose, {"o": order.pk, "k": "EXTRA_COST", "t": "Sauce", "a": 3}, token=token_for(store_user))
    cancel = "mutation($id: ID!) { cancelOrderChange(id: $id) { pendingChange { _id } } }"
    pending = again["proposeOrderChange"]["pendingChange"]["_id"]
    assert api(cancel, {"id": pending}, token=token_for(customer), expect_errors=True)["errors"]
    assert api(cancel, {"id": pending}, token=token_for(store_user))["cancelOrderChange"]["pendingChange"] is None


def test_hidden_from_couriers_who_only_see_the_offer(restaurant, customer, store_user, rider):
    order = place(customer, restaurant)
    offer(order, restaurant, store_user, kind="EXTRA_COST", text="Sauce", amount=3)
    info = type("I", (), {"context": Ctx(user=rider.user)})
    assert S.order(Order.objects.get(pk=order.pk))["pendingChange"](info) is None
    info.context.user = customer  # the subscription materializes the same lazy dict
    got = _materialize(S.order(Order.objects.get(pk=order.pk)), {"pendingChange": {"newTotal": {}}}, info)
    assert got["pendingChange"]["newTotal"] == float(order.order_amount + 3)


def test_admin_inline_offers_through_the_service(client, restaurant, customer):
    admin = User.objects.create_superuser(username="boss", password="boss-pass-123")
    client.force_login(admin)
    order = place(customer, restaurant)
    url = f"/admin/orders/order/{order.pk}/change/"
    page = client.get(url)
    assert page.status_code == 200
    data = {}
    for fs in page.context["inline_admin_formsets"]:
        management = fs.formset.management_form
        data.update({management.add_prefix(k): v for k, v in management.initial.items()})
        for form in fs.formset.initial_forms:
            data[form.add_prefix("id")] = form.instance.pk
            data[form.add_prefix("order")] = order.pk
    data.update({"changes-TOTAL_FORMS": "1", "changes-0-order": order.pk, "changes-0-kind": "EXTRA_COST",
                 "changes-0-text": "Sauce", "changes-0-amount": "3"})
    assert client.post(url, data).status_code == 302
    change = OrderChange.objects.get()
    assert (change.asked_role, change.amount, change.asked_by) == ("OFFICE", 3, admin)
    assert Order.objects.get(pk=order.pk).order_status == OrderStatus.PENDING
    client.post("/admin/orders/order/", {"action": "withdraw_offers", "_selected_action": [order.pk]})
    change.refresh_from_db()
    assert change.status == "CANCELLED"
