"""Attacks on sign-in and tracking that must fail, next to the normal flows that must keep working."""
import asyncio
import json
from datetime import timedelta
from types import SimpleNamespace

import jwt
from asgiref.sync import async_to_sync, sync_to_async
from django.core.cache import cache
from django.test import Client

from apps.accounts.models import User
from apps.api import pubsub
from apps.api.auth import Ctx, claims_still_valid, issue_token, user_from_authorization
from apps.api.resolvers.common import _bump
from apps.api.resolvers.subscriptions import _can_track_rider, rider_location_source
from apps.api.views import MAX_BATCH
from apps.api.ws import REVOKED_CLOSE_CODE, _close_when_revoked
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


def _place(customer, restaurant, menu):
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
    )


def test_unproven_number_signs_in_to_the_same_account_and_cuts_off_old_tokens(api, zone, config, restaurant, menu):
    squatter = User.objects.create_customer(VICTIM)  # e.g. made by the old createUser, number never proved
    squatter.set_password("attacker-pass")
    squatter.save()
    old_token = token_for(squatter)
    order = _place(squatter, restaurant, menu)

    victim = _sign_in(api, VICTIM)
    assert victim["userId"] == str(squatter.pk) and not victim["isNewUser"]
    squatter.refresh_from_db()
    assert squatter.phone_is_verified and not squatter.has_usable_password()

    orders = op("orders", "customer")
    seen = api(orders, {"offset": 0}, token=victim["token"])["orders"]
    assert [o["_id"] for o in seen] == [str(order.pk)]
    body = api(orders, {"offset": 0}, token=old_token, expect_errors=True)
    assert body["errors"] and not (body.get("data") or {}).get("orders")


def test_blocked_unproven_number_cannot_sign_in(api, zone, config):
    squatter = User.objects.create_customer(VICTIM)
    squatter.is_active = False
    squatter.save()
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": VICTIM})
    body = api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": VICTIM}, expect_errors=True)
    assert body["errors"] and not (body.get("data") or {}).get("verifyOtp")
    squatter.refresh_from_db()
    assert not squatter.phone_is_verified


def test_password_change_and_blocking_revoke_tokens(customer, rider):
    old = token_for(rider.user)
    rider.user.set_password("new-pass-123")
    rider.user.save(update_fields=["password"])
    assert user_from_authorization(old) == (None, {})
    assert user_from_authorization(token_for(rider.user))[0] == rider.user

    token = token_for(customer)
    customer.refresh_from_db()
    customer.is_active = False
    customer.save()
    assert user_from_authorization(token) == (None, {})


def test_phone_confirmed_by_someone_else_cannot_be_claimed(api, customer):
    other = User.objects.create(username="+992900000042", phone="+992900000042", role=User.Role.CUSTOMER)
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": VICTIM})
    api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": VICTIM}, token=token_for(other))
    other.phone = None  # the number is free again, but the code was proved by `other`
    other.save()
    body = api(op("updateUser", "customer"), {"name": "x", "phone": VICTIM, "phoneIsVerified": True},
               token=token_for(customer), expect_errors=True)
    assert body["errors"]
    customer.refresh_from_db()
    assert str(customer.phone) == "+992900000030"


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


def test_rider_location_stream_ends_when_rights_are_lost(restaurant, menu, rider, customer, store_user, monkeypatch):
    order = _place(customer, restaurant, menu)
    services.merchant_accept(order.pk, restaurant, store_user)
    services.rider_take(order.pk, rider, rider.user)

    def deliver():
        services.rider_set_status(order.pk, rider, rider.user, "PICKED")
        services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")

    async def fake_subscribe(channel):
        yield {"rider": rider.pk}
        await sync_to_async(deliver)()
        yield {"rider": rider.pk}
        yield {"rider": rider.pk}

    monkeypatch.setattr(pubsub, "subscribe", fake_subscribe)
    info = SimpleNamespace(context=Ctx(user=customer))

    async def collect():
        return [m async for m in rider_location_source(None, info, rider.pk)]

    assert len(async_to_sync(collect)()) == 1


def test_password_guessing_is_capped_per_login_and_address(api, restaurant, rider):
    courier = op("riderLogin", "courier")
    good = {"username": "rider1", "password": "rider-pass-1", "timeZone": "Asia/Dushanbe"}
    for _ in range(5):
        body = api(courier, {**good, "password": "wrong"}, expect_errors=True, ip="10.0.0.1")
        assert "Неверное" in body["errors"][0]["message"]
    blocked = api(courier, good, expect_errors=True, ip="10.0.0.1")
    assert "15" in blocked["errors"][0]["message"]


def test_strangers_cannot_lock_a_courier_out(api, restaurant, rider):
    courier = op("riderLogin", "courier")
    good = {"username": "rider1", "password": "rider-pass-1", "timeZone": "Asia/Dushanbe"}
    for _ in range(8):
        api(courier, {**good, "password": "wrong"}, expect_errors=True, ip="10.0.0.66")
    assert api(courier, good, ip="10.0.0.2")["riderLogin"]["token"]


def test_one_address_is_capped_across_logins(api, restaurant):
    store = op("restaurantLogin", "store")
    for i in range(20):
        api(store, {"username": f"guess{i}", "password": "wrong"}, expect_errors=True, ip="10.0.0.3")
    body = api(store, {"username": "osh-markazi", "password": "secret-pass-1"}, expect_errors=True, ip="10.0.0.3")
    assert "15" in body["errors"][0]["message"]
    assert api(store, {"username": "osh-markazi", "password": "secret-pass-1"}, ip="10.0.0.4")["restaurantLogin"]["token"]


def test_expired_counter_key_does_not_crash(monkeypatch):
    real_incr = cache.incr
    calls = []

    def incr(key, *a):
        if not calls:  # the key expires right after add() saw it
            calls.append(1)
            cache.delete(key)
        return real_incr(key, *a)

    cache.set("k", 3, 100)
    monkeypatch.setattr(cache, "incr", incr)
    assert _bump("k") == 1


def test_migration_0003_touches_only_customers_with_usable_passwords(db):
    from importlib import import_module

    from django.apps import apps as django_apps
    from django.contrib.auth.hashers import make_password

    forward = import_module("apps.accounts.migrations.0003_customer_passwords_unusable").forward
    users = {}
    for role in ("customer", "rider", "store", "staff"):
        users[role] = User.objects.create(username=role, role=role, password=make_password("pw"))
    users["blank"] = User.objects.create(username="blank", role="customer", password=make_password(None))
    before = users["blank"].password
    forward(django_apps, None)
    for u in users.values():
        u.refresh_from_db()
    assert not users["customer"].has_usable_password()
    assert all(users[r].check_password("pw") for r in ("rider", "store", "staff"))
    assert users["blank"].password == before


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


def _ttl_days(token):
    claims = jwt.decode(token, options={"verify_signature": False})
    return round((claims["exp"] - claims["iat"]) / 86400)


def test_token_lifetime_depends_on_role(customer, rider, store_user, settings):
    settings.JWT_ACCESS_TTL = timedelta(days=30)
    settings.JWT_STAFF_APP_TTL = timedelta(days=7)
    assert _ttl_days(token_for(customer)) == 30
    assert _ttl_days(token_for(rider.user)) == 7
    assert _ttl_days(token_for(store_user)) == 7


def test_expired_token_is_rejected(customer):
    token, _ = issue_token(customer, ttl=timedelta(seconds=-5))
    assert user_from_authorization(token) == (None, {})


def test_open_socket_is_closed_when_the_token_is_revoked(rider, settings):
    settings.WS_REVALIDATE_SECONDS = 0
    user = rider.user
    _, claims = user_from_authorization(token_for(user))
    assert claims_still_valid(claims)

    class Socket:
        code = None

        async def close(self, code):
            self.code = code

    async def watch(socket):
        await asyncio.wait_for(_close_when_revoked(socket, claims), 5)

    user.set_password("new-pass-123")
    user.save(update_fields=["password"])
    assert not claims_still_valid(claims)
    socket = Socket()
    async_to_sync(watch)(socket)
    assert socket.code == REVOKED_CLOSE_CODE


def test_claims_expire_without_a_user_lookup(customer):
    _, claims = user_from_authorization(token_for(customer))
    assert not claims_still_valid({**claims, "exp": 1})
