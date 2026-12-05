"""Run every query and mutation the three apps send, with plausible variables.

Business errors ("Order not found", "Wrong code"...) are fine here. What must
never happen: a crash (Internal server error) or a document our schema rejects.
"""
import pytest
from graphql.language import ListTypeNode, NonNullTypeNode

from apps.orders import services

from .conftest import PANJAKENT, token_for
from .contract import all_operations

SKIP_ROOTS = {"createActivity", "registerLiveActivitySession", "removeLiveActivitySession",
              "uploadImageToS3", "appleAuthNonce"}


def _named(t):
    while isinstance(t, (NonNullTypeNode, ListTypeNode)):
        t = t.type
    return t.name.value


def _is_list(t):
    if isinstance(t, NonNullTypeNode):
        t = t.type
    return isinstance(t, ListTypeNode)


def fake_value(name, type_node, ids):
    lname = name.lower()
    base = _named(type_node)
    if _is_list(type_node):
        return []
    if base in ("ID", "String"):
        for key, val in ids.items():
            if lname == key or lname.endswith(key):
                return val
        if "lat" in lname:
            return str(PANJAKENT[1])
        if "lon" in lname or "lng" in lname:
            return str(PANJAKENT[0])
        if "phone" in lname:
            return "+992900000030"
        if "date" in lname:
            return "2026-12-05T10:00:00Z"
        return "x"
    if base == "Float":
        return PANJAKENT[1] if "lat" in lname else PANJAKENT[0] if "lon" in lname else 1.0
    if base == "Int":
        return 1
    if base == "Boolean":
        return False
    return {}  # input objects are scalars


@pytest.fixture
def world(restaurant, menu, rider, customer, store_user):
    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
    )
    ids = {
        "orderid": str(order.pk), "order": str(order.pk), "_id": str(order.pk), "id": str(order.pk),
        "restaurantid": str(restaurant.pk), "restaurant": str(restaurant.pk), "storeid": str(restaurant.pk),
        "riderid": str(rider.pk), "zoneid": str(rider.zone_id), "userid": str(customer.pk),
        "foodid": str(menu["food"].pk), "itemid": str(menu["food"].pk), "parentcategoryid": "1",
        "shoptype": "", "iso": "TJ", "type": "default",
    }
    tokens = {
        "enatega-multivendor-app": token_for(customer),
        "enatega-multivendor-rider": token_for(rider.user),
        "enatega-multivendor-store": token_for(store_user, rid=restaurant.pk),
    }
    return ids, tokens


def test_every_app_operation_runs(api, world):
    ids, tokens = world
    ran, problems = 0, []
    for origin, op, text in all_operations():
        if op.operation.value == "subscription":
            continue
        roots = {s.name.value for s in op.selection_set.selections}
        if roots & SKIP_ROOTS:
            continue
        if op.name is None and roots == {"getVersions"} and "android" not in text:
            continue  # dead code in the customer app, see tools/validate_contract.py
        app = origin.split(":")[0]
        variables = {v.variable.name.value: fake_value(v.variable.name.value, v.type, ids)
                     for v in op.variable_definitions or []}
        body = api(text, variables, token=tokens.get(app), expect_errors=True)
        ran += 1
        for e in body.get("errors") or []:
            msg = e["message"]
            if msg == "Internal server error" or "Cannot query field" in msg or "Unknown" in msg:
                problems.append((app, op.name.value if op.name else roots, msg))
    assert ran > 100
    assert not problems, problems
