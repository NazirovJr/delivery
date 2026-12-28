import re
from pathlib import Path

import pytest

from apps.api.auth import issue_token
from apps.orders import services
from apps.orders.reasons import reason_code

from .test_ord_scheduled import place_at

APPS = Path(__file__).resolve().parents[2] / "apps"
STORE_KEYS = {"Decline reason: no products": "NO_PRODUCTS", "Decline reason: too many orders": "TOO_BUSY",
              "Decline reason: closing": "CLOSING", "Decline reason: other": "OTHER"}
OFFICE_KEYS = {"reasonOutOfStock": "NO_PRODUCTS", "reasonClosed": "CLOSED", "reasonCustomer": "CUSTOMER_REQUEST"}
ORDER = "query($id: String!) { order(id: $id) { orderStatus reason reasonCode } }"


@pytest.mark.parametrize("app, ext, keys", [("store", "js", STORE_KEYS), ("admin", "ts", OFFICE_KEYS)])
def test_every_fixed_text_of_the_apps_has_its_code(app, ext, keys):
    for lang in ("ru", "tg", "en"):
        source = (APPS / app / "languages" / f"{lang}.{ext}").read_text(encoding="utf-8")
        for key, code in keys.items():
            text = re.search(rf'"?{key}"?: "([^"]+)"', source).group(1)
            assert reason_code(services.Order(order_status="CANCELLEDBYREST", reason=text)) == code, (lang, key)


@pytest.mark.parametrize("reason, code", [("Маҳсулоти лозимӣ нест", "NO_PRODUCTS"), ("Нет света до вечера", None)])
def test_refusal_keeps_the_text_and_adds_the_code(api, zone, restaurant, customer, store_user, reason, code):
    order = place_at(customer, restaurant, None)
    services.merchant_reject(order.pk, restaurant, store_user, reason)
    data = api(ORDER, {"id": str(order.pk)}, token=issue_token(customer)[0])["order"]
    assert data == {"orderStatus": "CANCELLEDBYREST", "reason": reason, "reasonCode": code}


def test_who_cancelled_comes_as_a_code(api, zone, restaurant, customer):
    order = place_at(customer, restaurant, None)
    token = issue_token(customer)[0]
    assert api(ORDER, {"id": str(order.pk)}, token=token)["order"]["reasonCode"] is None
    services.customer_cancel(order.pk, customer)
    assert api(ORDER, {"id": str(order.pk)}, token=token)["order"]["reasonCode"] == "CANCELLED_BY_CUSTOMER"
