"""Size limits of one request: GraphQL documents, websocket operations, carts, coupons and paid map calls."""
import asyncio
import json
import logging
import time
from pathlib import Path

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.accounts.models import OtpCode
from apps.api import limits
from apps.api.resolvers.customer import COUPON_LIMITS
from apps.orders import services

from .conftest import token_for
from .test_maps import LL, fake_google, get
from .test_ws_transport import Socket, hub_cleanup, query  # noqa: F401 (fixture)

CONTRACT = Path(__file__).resolve().parent.parent / "contract" / "operations.graphql"


def post(client, payload):
    return client.post("/graphql", data=json.dumps(payload), content_type="application/json")


def refusal(response):
    assert response.status_code == 400, response.content
    body = response.json()
    assert "data" not in body
    return body["errors"][0]["extensions"]["code"]


def aliases(count, field="restaurant(id: 1) { _id }"):
    return " ".join(f"a{i}: {field}" for i in range(count))


def test_every_app_operation_is_within_the_limits():
    blocks = [b for b in CONTRACT.read_text(encoding="utf-8").split("\n\n") if b.strip()]
    assert len(blocks) > 200
    for block in blocks:
        limits.parse_document({"query": block})


def test_many_aliases_are_refused_without_a_query(api, restaurant, django_assert_num_queries, caplog):
    with django_assert_num_queries(0):
        response = post(api.client, {"query": "query { %s }" % aliases(500)})
    assert refusal(response) == "QUERY_TOO_COMPLEX"
    assert not [r for r in caplog.records if r.levelno >= logging.ERROR]


def test_root_field_limit():
    limits.parse_document({"query": "{ %s }" % aliases(limits.MAX_ROOT_FIELDS, "__typename")})
    with pytest.raises(limits.TooComplex):
        limits.parse_document({"query": "{ %s }" % aliases(limits.MAX_ROOT_FIELDS + 1, "__typename")})
    # root fields reached through fragments count too
    spread = "{ ...A } fragment A on Query { %s }" % aliases(limits.MAX_ROOT_FIELDS + 1, "__typename")
    with pytest.raises(limits.TooComplex):
        limits.parse_document({"query": spread})


def nested(depth):
    return "{ " + "a { " * (depth - 1) + "a" + " }" * depth


def test_depth_limit():
    limits.parse_document({"query": nested(limits.MAX_DEPTH)})
    with pytest.raises(limits.TooComplex):
        limits.parse_document({"query": nested(limits.MAX_DEPTH + 1)})
    through_fragment = "{ a { a { a { a { a { ...F } } } } } } fragment F on X { b { b { b { b { b { b } } } } } }"
    with pytest.raises(limits.TooComplex):
        limits.parse_document({"query": through_fragment})


@pytest.mark.parametrize("document", [
    "{ ...A } fragment A on Query { ...B } fragment B on Query { ...A }",
    "{ a } fragment A on Query { x ...A }",
    # every fragment spreads the next one twice: 2**40 fields when expanded
    "{ ...F0 } " + " ".join(f"fragment F{i} on Query {{ ...F{i + 1} ...F{i + 1} }}" for i in range(40))
    + " fragment F40 on Query { a }",
    "{ a } " + " ".join(f"fragment F{i} on Query {{ a }}" for i in range(limits.MAX_FRAGMENTS + 1)),
    "{ a } fragment A on Query { %s } fragment A on Query { a }" % ("a " * 1000),
    "{ a } fragment Unused on Query { %s }" % ("a " * 1000),
    "{ " + "... { " * 200 + "a" + " }" * 201,
    "{ " + "a { " * 5000,
    "{ " + "a " * limits.MAX_TOKENS + "}",
])
def test_hostile_documents_are_refused_quickly(document):
    started = time.monotonic()
    with pytest.raises(limits.Refused):
        limits.parse_document({"query": document})
    assert time.monotonic() - started < 1


def test_a_batch_shares_the_field_limits(api, db, django_assert_num_queries):
    one = {"query": "{ %s }" % aliases(6, "__typename")}
    assert post(api.client, [one]).status_code == 200
    with django_assert_num_queries(0):
        assert refusal(post(api.client, [one, one])) == "QUERY_TOO_COMPLEX"
    half = {"query": "{ configuration { %s } }" % aliases(limits.MAX_FIELDS // 2, "currency")}
    assert refusal(post(api.client, [half, half])) == "QUERY_TOO_COMPLEX"


def test_a_broken_operation_in_a_batch_does_not_fail_the_others(api, db):
    body = post(api.client, [{"query": "{"}, {"query": "{ __typename }"}, {"query": 1}]).json()
    assert body[0]["errors"][0]["extensions"]["code"] == "GRAPHQL_PARSE_FAILED"
    assert body[1]["data"] == {"__typename": "Query"}
    assert body[2]["errors"]


def test_operation_name_does_not_hide_another_operation(api, db, django_assert_num_queries):
    document = "query Small { __typename } query Big { %s }" % aliases(500)
    with django_assert_num_queries(0):
        response = post(api.client, {"query": document, "operationName": "Small"})
    assert refusal(response) == "QUERY_TOO_COMPLEX"


@pytest.mark.parametrize("document", [
    "{ __schema { types { name } } }",
    '{ __type(name: "User") { fields { name } } }',
    "query { ...A } fragment A on Query { __schema { queryType { name } } }",
])
def test_introspection_is_off_outside_debug(api, db, settings, document):
    settings.DEBUG = False
    assert refusal(post(api.client, {"query": document})) == "INTROSPECTION_DISABLED"
    assert api("{ __typename configuration { __typename } }")["__typename"] == "Query"


def test_introspection_works_in_debug(api, db, settings):
    settings.DEBUG = True
    assert api("{ __schema { queryType { name } } }")["__schema"]["queryType"]["name"] == "Query"
    # the standard introspection query is deeper than the limit
    from graphql import get_introspection_query
    assert api(get_introspection_query())["__schema"]["types"]


# ---- websocket ----

SEND_OTP = 'mutation { sendOtpToPhoneNumber(phone: "+992900000099") { result } }'
PROTOCOLS = {"graphql-transport-ws": ("subscribe", "next", lambda e: e[0]),
             "graphql-ws": ("start", "data", lambda e: e)}


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
@pytest.mark.parametrize("protocol", PROTOCOLS)
@pytest.mark.parametrize("payload", [
    {"query": "{ configuration { currency } }"},
    {"query": SEND_OTP},
    {"query": "subscription S { orderStatusChanged(userId: 1) { origin } } " + SEND_OTP, "operationName": "S"},
    {"query": "fragment A on Query { __typename }"},
])
async def test_websocket_takes_subscriptions_only(protocol, payload, hub_cleanup, caplog):  # noqa: F811
    start, _, first = PROTOCOLS[protocol]
    ws = Socket(protocol)
    assert (await ws.init({}))["type"] == "connection_ack"
    await ws.send({"id": "1", "type": start, "payload": payload})
    msg = await ws.recv()
    while msg["type"] == "ka":
        msg = await ws.recv()
    assert msg["type"] == "error" and msg["id"] == "1", msg
    assert first(msg["payload"])["extensions"]["code"] == "SUBSCRIPTIONS_ONLY"
    assert not await asyncio.to_thread(OtpCode.objects.exists)
    assert not [r for r in caplog.records if r.levelno >= logging.ERROR]


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
@pytest.mark.parametrize("protocol", PROTOCOLS)
async def test_websocket_still_delivers_subscription_events(protocol, customer, hub_cleanup):  # noqa: F811
    from apps.api import pubsub

    start, kind, _ = PROTOCOLS[protocol]
    token = await asyncio.to_thread(token_for, customer)
    ws = Socket(protocol)
    assert (await ws.init({"authorization": f"Bearer {token}"}))["type"] == "connection_ack"
    await ws.send({"id": "1", "type": start, "payload": {"query": query(customer)}})
    await asyncio.sleep(0.2)
    pubsub.publish(pubsub.ch_user_orders(customer.pk), {"order": 0, "origin": "t"})
    msg = await ws.recv()
    while msg["type"] == "ka":
        msg = await ws.recv()
    assert msg["type"] == kind, msg
    assert msg["payload"]["data"]["orderStatusChanged"]["origin"] == "t"


# ---- cart ----

def cart(menu, lines, **extra):
    line = {"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1, **extra}
    return [line] * lines


def place(customer, restaurant, order_input, **kwargs):
    return services.place_order(
        customer, restaurant_id=restaurant.pk, order_input=order_input, payment_method="COD",
        address={"latitude": 39.4952, "longitude": 67.6093}, is_picked_up=False, **kwargs)


def test_a_cart_of_100_lines_is_accepted(customer, restaurant, menu):
    order = place(customer, restaurant, cart(menu, services.MAX_CART_LINES), idempotency_key="k1")
    assert order.items.count() == services.MAX_CART_LINES
    # a repeat of a placed order still returns it, whatever the cart says
    assert place(customer, restaurant, cart(menu, 500), idempotency_key="k1").pk == order.pk


@pytest.mark.parametrize("lines, extra", [
    (services.MAX_CART_LINES + 1, {}),
    (1, {"addons": [{"_id": i, "options": []} for i in range(services.MAX_ADDON_GROUPS + 1)]}),
    (1, {"addons": [{"_id": 1, "options": []}, {"_id": "1", "options": []}]}),  # one group twice
    (1, {"addons": [{"_id": 1, "options": [1] * (services.MAX_ADDON_OPTIONS + 1)}]}),
])
def test_an_oversized_cart_is_refused_before_the_merchant_is_locked(customer, restaurant, menu, lines, extra):
    with CaptureQueriesContext(connection) as queries, pytest.raises(services.OrderError):
        place(customer, restaurant, cart(menu, lines, **extra))
    assert not [q for q in queries if "FOR UPDATE" in q["sql"]]


def test_the_most_add_ons_pass_the_size_check():
    addons = [{"_id": i, "options": [1] * services.MAX_ADDON_OPTIONS} for i in range(services.MAX_ADDON_GROUPS)]
    services._check_cart_size([{"addons": addons}] * services.MAX_CART_LINES)


# ---- coupon ----

COUPON = 'mutation { coupon(coupon: "NOPE", restaurantId: 1) { success } }'


@pytest.mark.parametrize("who", ["user", "ip"])
def test_coupon_attempts_are_capped(api, customer, monkeypatch, who):
    monkeypatch.setitem(COUPON_LIMITS, who, 2)
    token = token_for(customer) if who == "user" else None
    for _attempt in range(2):
        api(COUPON, token=token, ip="10.0.0.1")
    body = api(COUPON, token=token, ip="10.0.0.1", expect_errors=True)
    assert body["errors"][0]["extensions"]["reason"] == "RATE_LIMITED"
    # another address is not affected; a signed-in customer is counted wherever they are
    other = api(COUPON, token=token, ip="10.0.0.2", expect_errors=True)
    assert bool(other.get("errors")) is (who == "user")


# ---- maps ----

def test_paid_map_calls_are_capped_per_day(api, settings, caplog):
    settings.GOOGLE_MAPS_SERVER_API_KEY = "secret-key"
    settings.GOOGLE_MAPS_DAILY_LIMIT = 1
    body = {"status": "OK", "predictions": []}
    with fake_google(body) as google:
        assert get(api.client, "autocomplete", input="one").status_code == 200
        assert get(api.client, "autocomplete", input="one").status_code == 200  # cached: free
        assert get(api.client, "autocomplete", input="two").status_code == 502
        assert get(api.client, "autocomplete", input="three").status_code == 502
        assert get(api.client, "reverse-geocode", **LL).status_code == 502
    assert google.call_count == 1
    assert len([r for r in caplog.records if "daily limit" in r.getMessage()]) == 1
