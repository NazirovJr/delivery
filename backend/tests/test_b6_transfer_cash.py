"""Payment by transfer to the company wallet, and the courier's cash in the apps."""
from decimal import Decimal

import pytest
from django.contrib.admin.sites import site
from django.test import RequestFactory

from apps.accounts import push
from apps.accounts.sms import ConsoleSender
from apps.core.models import Configuration
from apps.delivery import services as cash_services
from apps.delivery.models import CashHandIn
from apps.delivery.wallet import cash_held_by_rider, rider_wallet
from apps.orders import dispatch, events, services, transfers
from apps.orders.models import Order, PaymentMethod, TransferPayment

from .conftest import token_for
from .test_b7_errands import addr, service  # noqa: F401
from .test_office import _run_on_commit_now, _staff_with_role, accepted, make_rider, pushes, set_mode  # noqa: F401

MARK = "mutation($id:String!){riderMarkTransfer(id:$id){_id paymentMethod transferStatus}}"
UNMARK = "mutation($id:String!){riderUnmarkTransfer(id:$id){_id paymentMethod transferStatus}}"
OFFICE_MARK = "mutation($o:ID!,$n:String){officeMarkTransfer(orderId:$o,note:$n){paymentMethod paymentStatus transferStatus}}"
REVIEW = "mutation($i:ID!,$c:Boolean!){officeReviewTransfer(id:$i,confirm:$c){_id status order{_id transferStatus paymentMethod}}}"
ACCEPT = "mutation($r:ID!,$a:Float!){officeAcceptCash(riderId:$r,amount:$a,note:\"x\"){_id amount receivedByName}}"


@pytest.fixture
def dispatcher(db):
    return _staff_with_role("dispatcher", "Диспетчер")


@pytest.fixture
def accountant(db):
    return _staff_with_role("accountant", "Бухгалтер")


@pytest.fixture
def on(config):
    config.transfer_enabled = True
    config.save()
    return config


def picked(customer, restaurant, store_user, rider):
    order = accepted(customer, restaurant, store_user)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    return Order.objects.get(pk=order.pk)


def deliver(order, rider):
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    return Order.objects.get(pk=order.pk)


def held(rider):
    return rider_wallet(rider)["cash_held"]


def err(body):
    return body["errors"][0]["message"]


# ---------- configuration ----------

def test_configuration_exposes_transfer_details(api, on):
    on.transfer_account, on.transfer_recipient, on.transfer_note = "+992900000000", "Dastras", "Alif"
    on.save()
    c = api("{ configuration { transferEnabled transferQr transferAccount transferRecipient transferNote } }")["configuration"]
    assert c == {"transferEnabled": True, "transferQr": None, "transferAccount": "+992900000000",
                 "transferRecipient": "Dastras", "transferNote": "Alif"}


def test_transfer_is_off_by_default(api, config, zone, restaurant, customer, store_user, rider):
    assert api("{ configuration { transferEnabled } }")["configuration"]["transferEnabled"] is False
    order = picked(customer, restaurant, store_user, rider)
    body = api(MARK, {"id": str(order.pk)}, token=token_for(rider.user), expect_errors=True)
    assert "transfer" in err(body).lower() or "перевод" in err(body).lower()
    assert not TransferPayment.objects.exists()


# ---------- courier marks ----------

def test_courier_mark_keeps_cash_out_of_the_wallet(api, on, zone, restaurant, customer, store_user, rider, dispatcher):
    dispatcher.notification_token = "ExponentPushToken[office]"
    dispatcher.save()
    order = picked(customer, restaurant, store_user, rider)
    done = api(MARK, {"id": str(order.pk)}, token=token_for(rider.user))["riderMarkTransfer"]
    assert done["paymentMethod"] == "TRANSFER" and done["transferStatus"] == "PENDING"
    tp = TransferPayment.objects.get()
    assert tp.amount == order.order_amount and tp.rider == rider and tp.status == "PENDING"

    assert pushes("office_order")[-1]["title"] == "Перевод на проверку"
    api(MARK, {"id": str(order.pk)}, token=token_for(rider.user))  # repeat: nothing new
    assert TransferPayment.objects.count() == 1

    order = deliver(order, rider)
    assert held(rider) == 0
    assert rider_wallet(rider)["total"] > 0  # earnings are written as usual
    assert order.payment_method == PaymentMethod.TRANSFER


def test_courier_unmark_returns_to_cash(api, on, zone, restaurant, customer, store_user, rider):
    order = picked(customer, restaurant, store_user, rider)
    api(MARK, {"id": str(order.pk)}, token=token_for(rider.user))
    done = api(UNMARK, {"id": str(order.pk)}, token=token_for(rider.user))["riderUnmarkTransfer"]
    assert done["paymentMethod"] == "COD" and done["transferStatus"] is None
    assert not TransferPayment.objects.exists()
    deliver(order, rider)
    assert held(rider) == order.order_amount


def test_courier_mark_conditions(api, on, zone, restaurant, customer, store_user, rider):
    order = accepted(customer, restaurant, store_user)
    other = make_rider(zone, "other")
    services.rider_take(order.pk, rider, rider.user)
    mark = lambda r: api(MARK, {"id": str(order.pk)}, token=token_for(r.user), expect_errors=True)  # noqa: E731
    assert "errors" in mark(rider)  # not picked up yet
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    assert "errors" in mark(other)  # somebody else's order
    deliver(order, rider)
    assert "errors" in mark(rider)  # already delivered
    assert not TransferPayment.objects.exists()


# ---------- office prepayment ----------

def test_office_prepayment_is_confirmed_at_once(api, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = accepted(customer, restaurant, store_user)
    done = api(OFFICE_MARK, {"o": str(order.pk), "n": "from Russia"}, token=token_for(dispatcher))["officeMarkTransfer"]
    assert done == {"paymentMethod": "TRANSFER", "paymentStatus": "PAID", "transferStatus": "CONFIRMED"}
    assert TransferPayment.objects.get().note == "from Russia"
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    deliver(order, rider)
    assert held(rider) == 0
    # the courier cannot take the mark back, nor can the office after delivery
    body = api(UNMARK, {"id": str(order.pk)}, token=token_for(rider.user), expect_errors=True)
    assert "errors" in body
    with pytest.raises(services.OrderError):
        transfers.office_unmark(order.pk, dispatcher)


def test_office_unmark_returns_to_cash(api, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = accepted(customer, restaurant, store_user)
    transfers.office_mark(order.pk, dispatcher)
    done = api("mutation($o:ID!){officeUnmarkTransfer(orderId:$o){paymentMethod paymentStatus transferStatus}}",
               {"o": str(order.pk)}, token=token_for(dispatcher))["officeUnmarkTransfer"]
    assert done == {"paymentMethod": "COD", "paymentStatus": "PENDING", "transferStatus": None}


# ---------- review ----------

def test_confirm_and_list(api, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    token = token_for(dispatcher)
    rows = api("{ officeTransfers { _id amount status riderName order { orderId restaurant { name } } } }",
               token=token)["officeTransfers"]
    assert len(rows) == 1 and rows[0]["status"] == "PENDING" and rows[0]["riderName"] == "Farrukh"
    assert api('{ officeTransfers(status:"CONFIRMED") { _id } }', token=token)["officeTransfers"] == []
    body = api(REVIEW, {"i": rows[0]["_id"], "c": True}, token=token)["officeReviewTransfer"]
    assert body["status"] == "CONFIRMED" and body["order"]["transferStatus"] == "CONFIRMED"
    assert order.events.filter(note="transfer confirmed").exists()  # the customer's open screen is refreshed
    again = api(REVIEW, {"i": rows[0]["_id"], "c": False}, token=token, expect_errors=True)
    assert "errors" in again
    assert TransferPayment.objects.get().status == "CONFIRMED"


def test_reject_after_delivery_makes_the_courier_hold_cash(api, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    order = deliver(order, rider)
    assert held(rider) == 0
    tp = TransferPayment.objects.get()
    body = api(REVIEW, {"i": str(tp.pk), "c": False}, token=token_for(dispatcher))["officeReviewTransfer"]
    assert body["status"] == "REJECTED" and body["order"]["paymentMethod"] == "COD"
    assert held(rider) == order.order_amount
    with pytest.raises(services.OrderError):
        transfers.review(tp.pk, dispatcher, False)
    assert held(rider) == order.order_amount  # not charged twice


def test_reject_before_delivery_goes_back_to_cash(on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    tp = TransferPayment.objects.get()
    transfers.review(tp.pk, dispatcher, False, "no money came")
    order.refresh_from_db()
    assert order.payment_method == PaymentMethod.COD and held(rider) == 0
    tp.refresh_from_db()
    assert tp.note == "no money came" and tp.reviewed_by == dispatcher
    deliver(order, rider)
    assert held(rider) == order.order_amount
    # a rejected mark can be set again before delivery
    order2 = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order2.pk, rider, rider.user)
    transfers.review(TransferPayment.objects.get(order=order2).pk, dispatcher, False)
    transfers.rider_mark(order2.pk, rider, rider.user)
    assert TransferPayment.objects.get(order=order2).status == "PENDING"


def test_transfer_permissions(api, on, zone, restaurant, customer, store_user, rider, accountant):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    tp = TransferPayment.objects.get()
    for token in (token_for(accountant), token_for(rider.user), None):
        body = api(REVIEW, {"i": str(tp.pk), "c": True}, token=token, expect_errors=True)
        assert "errors" in body
        body = api("{ officeTransfers { _id } }", token=token, expect_errors=True)
        assert "errors" in body
    assert TransferPayment.objects.get().status == "PENDING"


def test_admin_actions_review_transfers(on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    model_admin = site._registry[TransferPayment]
    request = RequestFactory().post("/")
    request.user = dispatcher
    request._messages = type("M", (), {"add": lambda *a, **k: None})()
    model_admin.reject(request, TransferPayment.objects.all())
    assert TransferPayment.objects.get().status == "REJECTED"


# ---------- courier cash screens ----------

CASH = """{ riderCash { cashHeld cashCollectedToday pendingTransfers cashLimit
  handIns { amount receivedByName } recentOrders { orderId paymentMethod transferStatus } } }"""


def test_rider_cash_screen(api, on, zone, restaurant, customer, store_user, rider, accountant):
    cash_order = picked(customer, restaurant, store_user, rider)
    deliver(cash_order, rider)
    paid = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(paid.pk, rider, rider.user)
    cash_services.accept_cash(rider, Decimal(10), accountant)
    body = api(CASH, token=token_for(rider.user))["riderCash"]
    assert body["cashHeld"] == float(cash_order.order_amount - 10)
    assert body["cashCollectedToday"] == float(cash_order.order_amount)
    assert body["pendingTransfers"] == float(paid.order_amount)
    assert body["cashLimit"] is None
    assert body["handIns"] == [{"amount": 10.0, "receivedByName": "accountant"}]
    assert [o["orderId"] for o in body["recentOrders"]] == [cash_order.order_id]
    assert body["recentOrders"][0]["paymentMethod"] == "COD"
    assert "errors" in api(CASH, token=token_for(accountant), expect_errors=True)


def test_office_sees_rider_cash(api, config, zone, restaurant, customer, store_user, rider, accountant, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    deliver(order, rider)
    q = "{ officeRiders { _id cashHeld } officeRiderCash(riderId:%d) { cashHeld } }" % rider.pk
    body = api(q, token=token_for(accountant))
    assert body["officeRiders"][0]["cashHeld"] == float(order.order_amount)
    assert body["officeRiderCash"]["cashHeld"] == float(order.order_amount)
    one = api("{ officeRider(id:%d) { cashHeld } }" % rider.pk, token=token_for(accountant))
    assert one["officeRider"]["cashHeld"] == float(order.order_amount)
    assert "errors" in api(q, token=token_for(customer), expect_errors=True)


# ---------- accepting cash ----------

def test_office_accepts_cash(api, config, zone, restaurant, customer, store_user, rider, accountant, dispatcher):
    rider.user.notification_token = "ExponentPushToken[r]"
    rider.user.save()
    order = picked(customer, restaurant, store_user, rider)
    deliver(order, rider)
    total = float(order.order_amount)
    token = token_for(accountant)
    got = api(ACCEPT, {"r": str(rider.pk), "a": 10}, token=token)["officeAcceptCash"]
    assert got["amount"] == 10 and got["receivedByName"] == "accountant"
    handin = CashHandIn.objects.get()
    assert handin.received_by == accountant and handin.note == "x"
    assert held(rider) == Decimal(str(total)) - 10
    msg = pushes("cash")[-1]
    assert msg["title"] == "Офис принял наличные" and "Осталось сдать" in msg["body"]
    # more than they hold, zero, negative
    for amount in (total, 0, -5):
        body = api(ACCEPT, {"r": str(rider.pk), "a": amount}, token=token, expect_errors=True)
        assert "errors" in body
    assert CashHandIn.objects.count() == 1
    # the dispatcher has no right to take cash
    assert "errors" in api(ACCEPT, {"r": str(rider.pk), "a": 1}, token=token_for(dispatcher), expect_errors=True)
    # the rest in two presses: only one gets through
    left = held(rider)
    cash_services.accept_cash(rider, left, accountant)
    with pytest.raises(services.OrderError) as e:
        cash_services.accept_cash(rider, left, accountant)
    assert "0" in str(e.value)
    assert held(rider) == 0 and CashHandIn.objects.count() == 2
    assert push.console_outbox


# ---------- cash limit ----------

def test_cash_limit_blocks_taking_and_auto_assign(zone, restaurant, customer, store_user, rider, config, accountant):
    first = picked(customer, restaurant, store_user, rider)
    deliver(first, rider)
    limit = first.order_amount
    Configuration.objects.filter(pk=1).update(rider_cash_limit=limit)
    second = accepted(customer, restaurant, store_user)
    with pytest.raises(services.OrderError) as e:
        services.rider_take(second.pk, rider, rider.user)
    assert str(limit) in str(e.value)
    # auto-assign skips them, the office may still assign by hand
    set_mode(Configuration.DispatchMode.AUTO, rider_cash_limit=limit)
    assert dispatch.auto_assign(Order.objects.get(pk=second.pk)) is False
    services.staff_assign(second.pk, rider, None)
    assert Order.objects.get(pk=second.pk).rider_id == rider.pk
    # handing the cash in frees the courier
    cash_services.accept_cash(rider, cash_held_by_rider()[rider.pk], accountant)
    assert accepted(customer, restaurant, store_user).rider_id == rider.pk  # AUTO picks them again
    # no limit: nothing is blocked
    assert Configuration.objects.get().rider_cash_limit == limit


# ---------- cash still due, as the customer and the recipient are told ----------

DUE = "query($id:String!){order(id:$id){cashDue amountToCollect transferStatus}}"


def due(api, order, customer):
    return api(DUE, {"id": str(order.pk)}, token=token_for(customer))["order"]


@pytest.fixture
def heard(customer):
    customer.language, customer.notification_token = "en", "ExponentPushToken[customer]"
    customer.save()


def last_body():
    return pushes("order")[-1]["body"]


def shopping(customer, dispatcher, recipient=None):
    order = services.place_errand(customer, kind="SHOPPING", details="bread", address=addr(), recipient=recipient)
    services.merchant_accept(order.pk, None, dispatcher, 5)
    return Order.objects.get(pk=order.pk)


def test_nothing_changes_while_transfers_are_off(heard, api, config, zone, restaurant, customer, store_user, rider):
    order = picked(customer, restaurant, store_user, rider)
    total = float(order.order_amount)
    assert due(api, order, customer) == {"cashDue": total, "amountToCollect": total, "transferStatus": None}
    assert "in cash ready" in last_body() and str(order.order_amount) in last_body()
    services.rider_mark(order.pk, rider, rider.user, "ARRIVED")
    assert f"to pay {order.order_amount} somoni" in last_body()


@pytest.mark.parametrize("confirm", [None, True])
def test_marked_transfer_asks_for_no_cash(heard, api, on, zone, restaurant, customer, store_user, rider, dispatcher, confirm):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    if confirm:
        transfers.review(TransferPayment.objects.get().pk, dispatcher, True)
    got = due(api, order, customer)
    assert got["cashDue"] == 0 and got["amountToCollect"] == float(order.order_amount)
    services.rider_mark(order.pk, rider, rider.user, "ARRIVED")
    assert "no cash needed" in last_body()
    deliver(order, rider)
    assert held(rider) == 0


def test_unmark_and_reject_ask_for_cash_again(heard, api, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    total = float(order.order_amount)
    transfers.rider_mark(order.pk, rider, rider.user)
    transfers.rider_unmark(order.pk, rider, rider.user)
    assert due(api, order, customer)["cashDue"] == total
    transfers.rider_mark(order.pk, rider, rider.user)
    transfers.review(TransferPayment.objects.get().pk, dispatcher, False)
    assert due(api, order, customer) == {"cashDue": total, "amountToCollect": total, "transferStatus": "REJECTED"}
    assert pushes("order")[-1]["title"] == "Transfer not confirmed" and str(order.order_amount) in last_body()


def test_no_push_about_cash_when_rejected_after_delivery(heard, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = picked(customer, restaurant, store_user, rider)
    transfers.rider_mark(order.pk, rider, rider.user)
    deliver(order, rider)
    push.console_outbox.clear()
    transfers.review(TransferPayment.objects.get().pk, dispatcher, False)
    assert not pushes("order")


def test_prepaid_order_says_paid_in_pushes(heard, on, zone, restaurant, customer, store_user, rider, dispatcher):
    order = accepted(customer, restaurant, store_user)
    transfers.office_mark(order.pk, dispatcher)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    assert "on the way" in last_body() and "no cash needed" in last_body()


def test_prepaid_order_recipient_sms(heard, on, zone, restaurant, customer, store_user, dispatcher):
    order = accepted(customer, restaurant, store_user)
    transfers.office_mark(order.pk, dispatcher)
    order = Order.objects.get(pk=order.pk)
    order.recipient_phone = "+992900000099"
    ConsoleSender.sent.clear()
    events._sms_recipient(order)
    text = str(ConsoleSender.sent[-1])
    assert "You have nothing to pay" in text and "Pay the courier" not in text


@pytest.mark.parametrize("confirm", [True, False])
def test_errand_transfer_covers_delivery_only(heard, api, on, service, rider, customer, dispatcher, confirm):  # noqa: F811
    order = shopping(customer, dispatcher)
    services.rider_take(order.pk, rider, rider.user)
    if confirm:  # prepaid to the office, before the courier bought anything
        transfers.office_mark(order.pk, dispatcher)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    if confirm:
        assert "Pay for the purchases in cash" in last_body()
    else:  # marked by the courier at the door
        transfers.rider_mark(order.pk, rider, rider.user)
    services.rider_set_purchase(order.pk, rider, rider.user, 40)
    if confirm:
        assert "Pay 40.00 somoni in cash for the purchases" in last_body()
    order = Order.objects.get(pk=order.pk)
    assert TransferPayment.objects.get().amount == order.order_amount
    assert due(api, order, customer)["cashDue"] == 40
    services.rider_mark(order.pk, rider, rider.user, "ARRIVED")
    assert "Pay 40.00 somoni in cash for the purchases" in last_body()
    deliver(order, rider)
    assert held(rider) == 0  # the purchase is the courier's own money, never in the till
    if not confirm:
        transfers.review(TransferPayment.objects.get().pk, dispatcher, False)
        assert held(rider) == order.order_amount  # the delivery only


@pytest.mark.parametrize("purchase", [None, 40])
def test_somebody_else_receives_a_prepaid_errand(heard, on, service, rider, customer, dispatcher, purchase):  # noqa: F811
    order = shopping(customer, dispatcher, recipient={"name": "Anvar", "phone": "+992900000099"})
    services.rider_take(order.pk, rider, rider.user)
    transfers.office_mark(order.pk, dispatcher)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    assert "to the recipient" in last_body()  # the orderer is not asked for anything on the way
    if purchase:
        services.rider_set_purchase(order.pk, rider, rider.user, purchase)
    ConsoleSender.sent.clear()
    services.rider_mark(order.pk, rider, rider.user, "ARRIVED")
    text = ConsoleSender.sent[-1][1]
    assert ("40.00 somoni in cash for the purchases" if purchase else "Pay for the purchases in cash") in text
