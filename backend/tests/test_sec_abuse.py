"""Who may receive SMS and how many, what a staff login may be, and when an order chat is open."""
import logging
from datetime import timedelta
from io import StringIO

import pytest
from asgiref.sync import async_to_sync
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone

from apps.accounts import otp, sms
from apps.accounts.models import OtpCode, User
from apps.accounts.sms import ConsoleSender
from apps.accounts.validators import looks_like_phone
from apps.api import serializers as S
from apps.api import voice
from apps.api.resolvers.subscriptions import _can_see_order
from apps.orders import events, services
from apps.orders.models import Order, OrderStatus

from .conftest import PANJAKENT, token_for

SEND_CODE = "mutation($p:String!){sendOtpToPhoneNumber(phone:$p){result}}"
VERIFY = "mutation($o:String!,$p:String){verifyOtp(otp:$o,phone:$p){result}}"
ADD_STAFF = 'mutation($n:String!){storeAddStaff(username:$n, password:"long-pass-123"){username}}'
SEND = 'mutation($o:ID!){sendChatMessage(message:{message:"hi"}, orderId:$o){success message}}'
READ = "query($o:ID!){chat(order:$o){message}}"
OFFICE_SEND = 'mutation{riderSendOfficeMessage(message:"hi"){message}}'
ABROAD = "+12025550123"


@pytest.fixture(autouse=True)
def sent():
    ConsoleSender.sent.clear()
    return ConsoleSender.sent


@pytest.fixture
def order(customer, restaurant, menu, rider):
    o = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    Order.objects.filter(pk=o.pk).update(rider=rider, order_status=OrderStatus.ASSIGNED)
    ConsoleSender.sent.clear()
    return Order.objects.get(pk=o.pk)


def message(body):
    return body["errors"][0]["message"]


# ---------------- SMS ----------------

def test_other_countries_get_no_code(api, db, sent):
    body = api(SEND_CODE, {"p": ABROAD}, expect_errors=True)
    assert body["errors"][0]["extensions"]["reason"] == "OTP_COUNTRY_NOT_SUPPORTED"
    assert not OtpCode.objects.exists() and not sent
    for phone in ("+992900000123", "+79161234567"):
        api(SEND_CODE, {"p": phone})
    assert len(sent) == 2


def test_test_numbers_work_outside_the_list(db, settings, sent):
    settings.OTP_TEST_NUMBERS = {ABROAD: "111111"}
    settings.SMS_MAX_PER_HOUR = 1
    otp.send_code("+992900000123")
    assert otp.send_code(ABROAD).provider == "test-number"
    assert len(sent) == 1


@pytest.mark.parametrize("hour,day", [(2, 0), (0, 2)])
def test_cap_counts_all_numbers_and_addresses(api, db, settings, sent, caplog, hour, day):
    settings.SMS_MAX_PER_HOUR, settings.SMS_MAX_PER_DAY = hour, day
    api(SEND_CODE, {"p": "+992900000101"}, ip="10.0.0.1")
    api(SEND_CODE, {"p": "+992900000102"}, ip="10.0.0.2")
    with caplog.at_level(logging.WARNING, logger="apps.accounts.otp"):
        for n in (3, 4):
            body = api(SEND_CODE, {"p": f"+99290000010{n}"}, ip=f"10.0.0.{n}", expect_errors=True)
            assert body["errors"][0]["extensions"]["reason"] == "OTP_UNAVAILABLE"
    assert OtpCode.objects.count() == len(sent) == 2
    assert len([r for r in caplog.records if r.name == "apps.accounts.otp"]) == 1


def test_no_cap_when_zero(db, settings, sent):
    settings.SMS_MAX_PER_HOUR = settings.SMS_MAX_PER_DAY = 0
    for i in range(3):
        otp.send_code(f"+99290000020{i}")
    assert len(sent) == 3


def test_order_sms_abroad_is_skipped_without_breaking_the_order(order, sent, caplog):
    with caplog.at_level(logging.WARNING, logger="apps.accounts.sms"):
        events._send_sms(order, ABROAD, "text", "noa1")
    assert not sent
    assert "noa1" in caplog.text and ABROAD not in caplog.text


def test_numbers_without_a_country_code_are_local(db):
    assert sms.number_allowed("900 00 00 10")
    assert not sms.number_allowed("not a phone")


# ---------------- staff logins ----------------

@pytest.mark.parametrize("login,phone_like", [
    ("+992900000777", True), ("992 90 000-07-77", True), ("(992) 900000777", True),
    ("kassir", False), ("kassir992900000777", False), ("12345678", False),
])
def test_phone_like(login, phone_like):
    assert looks_like_phone(login) is phone_like


def test_store_owner_cannot_take_a_phone_as_a_login(api, restaurant, store_user):
    tok = token_for(store_user, rid=restaurant.pk)
    body = api(ADD_STAFF, {"n": "+992 900 00 07 77"}, token=tok, expect_errors=True)
    assert body["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    assert not User.objects.filter(username__contains="900").exclude(pk=store_user.pk).exists()
    assert api(ADD_STAFF, {"n": "kassir-2"}, token=tok)["storeAddStaff"]["username"] == "kassir-2"


def admin_form(username, role, **extra):
    return {"username": username, "name": "", "role": role, "is_active": "on", "notification_token": "",
            "addresses-TOTAL_FORMS": "0", "addresses-INITIAL_FORMS": "0", **extra}


def test_admin_refuses_a_phone_login_for_staff(admin_client):
    add = reverse("admin:accounts_user_add")
    secret = {"password1": "long-pass-123", "password2": "long-pass-123", "usable_password": "true"}
    r = admin_client.post(add, admin_form("+992900000777", "store", **secret))
    assert r.status_code == 200 and "username" in r.context["adminform"].form.errors
    assert admin_client.post(add, admin_form("kassir", "store", **secret)).status_code == 302
    assert admin_client.post(add, admin_form("+992900000778", "customer", **secret)).status_code == 302


def test_admin_checks_a_login_only_when_it_changes(admin_client, customer):
    old = User.objects.create_user("+992900000777", password="x", role=User.Role.STORE)

    def save(user, username):
        url = reverse("admin:accounts_user_change", args=[user.pk])
        return admin_client.post(url, admin_form(username, user.role, name="Renamed"))

    assert save(old, old.username).status_code == 302
    r = save(old, "+992900000779")
    assert r.status_code == 200 and "username" in r.context["adminform"].form.errors
    assert save(customer, "+992900000780").status_code == 302


def test_sign_up_with_a_taken_login_says_so(api, db):
    User.objects.create_user("+992900000777", password="x", role=User.Role.STORE)
    OtpCode.objects.create(phone="+992900000777", code_hash=otp._hash("+992900000777", "123456"),
                           expires_at=timezone.now() + timedelta(minutes=5))
    body = api(VERIFY, {"o": "123456", "p": "+992900000777"}, expect_errors=True)
    assert body["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    assert message(body) != "Internal server error"


def test_a_number_given_up_by_another_customer_can_sign_up(api, db):
    first = User.objects.create_customer("+992900000051")
    first.phone = "+992900000052"
    first.save()
    second = User.objects.create_customer("+992900000051")
    first.refresh_from_db()
    assert (second.username, str(first.phone)) == ("+992900000051", "+992900000052")
    assert first.username == f"customer-{first.pk}"


def test_command_lists_staff_with_phone_logins(customer):
    User.objects.create_user("+992900000777", password="x", role=User.Role.STORE)
    User.objects.create_user("kassir", password="x", role=User.Role.STORE)
    out = StringIO()
    call_command("list_phone_logins", stdout=out)
    assert "+992900000777" in out.getvalue() and "1 account(s)" in out.getvalue()
    assert "kassir" not in out.getvalue() and customer.username not in out.getvalue()


# ---------------- chat ----------------

def send(api, order, user):
    return api(SEND, {"o": str(order.pk)}, token=token_for(user))["sendChatMessage"]


def test_messages_are_limited_per_user(api, order, customer, rider):
    for _ in range(20):
        assert send(api, order, customer)["success"]
    refused = send(api, order, customer)
    assert not refused["success"] and refused["message"]
    assert order.chat.count() == 20
    assert send(api, order, rider.user)["success"]


def test_office_chat_shares_the_courier_limit(api, order, rider):
    tok = token_for(rider.user)
    for _ in range(19):
        api(OFFICE_SEND, token=tok)
    assert send(api, order, rider.user)["success"]
    body = api(OFFICE_SEND, token=tok, expect_errors=True)
    assert body["errors"][0]["extensions"]["reason"] == "RATE_LIMITED"


@pytest.mark.parametrize("status,stamp", [
    (OrderStatus.DELIVERED, "delivered_at"), (OrderStatus.CANCELLED, "cancelled_at"),
    (OrderStatus.CANCELLEDBYREST, "cancelled_at"),
])
def test_chat_closes_after_the_order_ended(api, order, customer, rider, admin_user, settings, status, stamp):
    def ended(hours_ago):
        Order.objects.filter(pk=order.pk).update(order_status=status,
                                                 **{stamp: timezone.now() - timedelta(hours=hours_ago)})

    ended(23)
    assert send(api, order, customer)["success"] and send(api, order, rider.user)["success"]
    ended(25)
    for user in (customer, rider.user):
        refused = send(api, order, user)
        assert not refused["success"] and refused["message"]
        assert len(api(READ, {"o": str(order.pk)}, token=token_for(user))["chat"]) == 2
    assert send(api, order, admin_user)["success"]
    settings.CHAT_CLOSE_HOURS = 0
    assert send(api, order, customer)["success"]


# ---------------- blocked courier ----------------

@pytest.mark.django_db(transaction=True)  # subscription DB reads run in pool threads
def test_blocked_courier_signed_in_as_customer_has_no_part_in_the_order(api, order, rider):
    assert async_to_sync(_can_see_order)(rider.user, order.pk)
    assert voice.may_hear_order(rider.user, order) and S.may_track_rider(rider.user, order.rider, False)
    rider.is_active = False
    rider.save()
    rider.user.refresh_from_db()
    order = Order.objects.select_related("rider__user").get(pk=order.pk)
    tok = token_for(rider.user)
    for query in (READ, SEND):
        assert api(query, {"o": str(order.pk)}, token=tok, expect_errors=True)["errors"]
    assert not voice.may_hear_order(rider.user, order)
    assert not async_to_sync(_can_see_order)(rider.user, order.pk)
    assert not S.may_track_rider(rider.user, order.rider, False)
