"""Attacks on sign-in and tracking that must fail, next to the normal flows that must keep working."""
import json

from asgiref.sync import async_to_sync
from django.test import Client

from apps.accounts.models import User
from apps.api.resolvers.subscriptions import _can_track_rider
from apps.api.views import MAX_BATCH
from apps.orders import services

from .conftest import PANJAKENT, token_for
from .contract import operation as op
from .test_order_flow import sms_code

VICTIM = "+992900000040"


def _sign_in(api, phone):
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": phone})
    return api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": phone})["verifyOtp"]


def test_no_account_without_sms_and_no_password_sign_in(api, zone, config):
    made = api(op("createUser", "customer"),
               {"phone": VICTIM, "name": "x", "password": "attacker-pass", "email": "a@x.tj"}, expect_errors=True)
    assert made["errors"] and not User.objects.filter(phone=VICTIM).exists()

    victim = _sign_in(api, VICTIM)
    assert victim["token"] and victim["isNewUser"]
    for email in (VICTIM, "a@x.tj"):
        body = api(op("login", "customer"), {"email": email, "password": "attacker-pass", "type": "default"},
                   expect_errors=True)
        assert body["errors"] and not (body.get("data") or {}).get("login")


def test_unproven_number_on_an_account_is_moved_to_its_owner(api, zone, config):
    squatter = User.objects.create_customer(VICTIM)  # e.g. made by the old createUser, number never proved
    squatter.set_password("attacker-pass")
    squatter.save()

    victim = _sign_in(api, VICTIM)
    assert victim["isNewUser"] and victim["userId"] != str(squatter.pk)
    squatter.refresh_from_db()
    assert squatter.phone is None
    assert not User.objects.get(pk=victim["userId"]).has_usable_password()


def test_phone_change_needs_an_sms_check(api, customer):
    token = token_for(customer)
    body = api(op("updateUser", "customer"), {"name": "Malika", "phone": VICTIM, "phoneIsVerified": True},
               token=token, expect_errors=True)
    assert body["errors"]
    customer.refresh_from_db()
    assert str(customer.phone) == "+992900000030"

    # the app's real flow: SMS code while signed in, then updateUser with the same number
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": VICTIM})
    api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": VICTIM}, token=token)
    api(op("updateUser", "customer"), {"name": "Malika", "phone": VICTIM, "phoneIsVerified": True}, token=token)
    customer.refresh_from_db()
    assert str(customer.phone) == VICTIM and customer.phone_is_verified


def test_only_the_customer_of_a_current_order_can_track_its_courier(restaurant, menu, rider, customer, store_user):
    stranger = User.objects.create(username="+992900000041", phone="+992900000041", role=User.Role.CUSTOMER)
    can = async_to_sync(_can_track_rider)
    assert not can(customer, rider.pk) and not can(stranger, rider.pk)

    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
    )
    services.merchant_accept(order.pk, restaurant, store_user)
    services.rider_take(order.pk, rider, rider.user)
    assert can(customer, rider.pk) and can(rider.user, rider.pk)
    assert not can(stranger, rider.pk) and not can(stranger, "abc")

    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    assert not can(customer, rider.pk)


def test_password_guessing_is_capped(api, restaurant, rider):
    courier = op("riderLogin", "courier")
    for _ in range(5):
        body = api(courier, {"username": "rider1", "password": "wrong", "timeZone": "Asia/Dushanbe"}, expect_errors=True)
        assert "Неверное" in body["errors"][0]["message"]
    blocked = api(courier, {"username": "rider1", "password": "rider-pass-1", "timeZone": "Asia/Dushanbe"}, expect_errors=True)
    assert "15" in blocked["errors"][0]["message"]

    # another login from the same address still works until the address itself hits its cap
    store = op("restaurantLogin", "store")
    assert api(store, {"username": "osh-markazi", "password": "secret-pass-1"})["restaurantLogin"]["token"]
    for i in range(15):
        api(store, {"username": f"guess{i}", "password": "wrong"}, expect_errors=True)
    body = api(store, {"username": "osh-markazi", "password": "secret-pass-1"}, expect_errors=True)
    assert "15" in body["errors"][0]["message"]


def test_success_resets_the_login_counter(api, restaurant):
    store = op("restaurantLogin", "store")
    for _ in range(4):
        api(store, {"username": "osh-markazi", "password": "wrong"}, expect_errors=True)
    api(store, {"username": "osh-markazi", "password": "secret-pass-1"})
    for _ in range(4):
        api(store, {"username": "osh-markazi", "password": "wrong"}, expect_errors=True)
    assert api(store, {"username": "osh-markazi", "password": "secret-pass-1"})["restaurantLogin"]["token"]


def test_forwarded_for_header_does_not_change_the_client_address(db, settings):
    settings.OTP_MAX_SENDS_PER_WINDOW = 1  # per-address cap = 5 codes
    q = json.dumps({"query": "mutation($p:String!){sendOtpToPhoneNumber(phone:$p){result}}"})
    c = Client()
    errors = []
    for i in range(6):
        body = json.loads(q)
        body["variables"] = {"p": f"+99290000005{i}"}
        r = c.post("/graphql", data=json.dumps(body), content_type="application/json",
                   HTTP_X_FORWARDED_FOR=f"10.0.0.{i}").json()
        errors.append(bool(r.get("errors")))
    assert errors == [False] * 5 + [True]


def test_batch_size_is_capped(db):
    one = {"query": "{__typename}"}
    c = Client()
    ok = c.post("/graphql", data=json.dumps([one] * MAX_BATCH), content_type="application/json")
    too_many = c.post("/graphql", data=json.dumps([one] * (MAX_BATCH + 1)), content_type="application/json")
    assert ok.status_code == 200 and len(ok.json()) == MAX_BATCH
    assert too_many.status_code == 400
