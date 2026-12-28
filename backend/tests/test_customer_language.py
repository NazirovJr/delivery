"""Pushes and SMS to the customer come in the language they chose in the app."""
import json

import pytest
from django.test import Client

from apps.accounts import push
from apps.accounts.sms import ConsoleSender
from apps.orders import events, services

from .conftest import token_for
from .contract import operation as op
from .test_office_order import RECIPIENT, RECIPIENT_E164, _place

PHONE = "+992900000055"


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())
    push.console_outbox.clear()
    ConsoleSender.sent.clear()


def gql(query, variables=None, token=None, language=None):
    headers = {"HTTP_ACCEPT_LANGUAGE": language} if language else {}
    if token:
        headers["HTTP_AUTHORIZATION"] = f"Bearer {token}"
    body = json.dumps({"query": query, "variables": variables or {}})
    result = Client().post("/graphql", data=body, content_type="application/json", **headers).json()
    assert "errors" not in result, result
    return result["data"]


def test_language_is_saved(customer):
    token = token_for(customer)
    gql(op("pushToken", "customer"), {"token": "ExponentPushToken[c]"}, token, "tg")
    customer.refresh_from_db()
    assert customer.language == "tg"
    gql(op("updateLanguage", "customer"), {"language": "en"}, token, "tg")
    customer.refresh_from_db()
    assert customer.language == "en"
    gql(op("updateLanguage", "customer"), {"language": "de"}, token)
    customer.refresh_from_db()
    assert customer.language == "en"


def test_sign_in_sends_the_code_in_the_app_language_and_saves_it(db, settings):
    gql(op("sendOtpToPhoneNumber", "customer"), {"phone": PHONE}, language="tg")
    text = ConsoleSender.sent[-1][1]
    code = text.split()[0]
    assert code.isdigit() and "рамзи" in text and "\n" not in text
    data = gql("mutation($o:String!,$p:String){verifyOtp(otp:$o,phone:$p){userId}}",
               {"o": code, "p": PHONE}, language="tg")
    from apps.accounts.models import User

    assert User.objects.get(pk=data["verifyOtp"]["userId"]).language == "tg"
    settings.SMS_ANDROID_APP_HASH = "AbCdEfGhIjK"
    gql(op("sendOtpToPhoneNumber", "customer"), {"phone": PHONE})  # no language sent: the saved one
    lines = ConsoleSender.sent[-1][1].split("\n")
    assert "рамзи" in lines[0] and lines[-1] == "AbCdEfGhIjK"


@pytest.mark.parametrize("app_header", ["en-US", None])
def test_old_client_gets_russian(customer, app_header):
    gql(op("pushToken", "customer"), {"token": "ExponentPushToken[c]"}, token_for(customer), app_header)
    customer.refresh_from_db()
    assert customer.language == "" and customer.message_language == "ru"
    gql(op("sendOtpToPhoneNumber", "customer"), {"phone": PHONE}, language=app_header)
    assert "ваш код" in ConsoleSender.sent[-1][1]


@pytest.mark.parametrize("language,title,money", [
    ("ru", "Заказ принят", "сомони"), ("tg", "Фармоиш қабул шуд", "сомонӣ"), ("en", "Order accepted", "somoni"),
])
def test_push_and_recipient_sms_in_the_customers_language(api, customer, restaurant, menu, store_user,
                                                         language, title, money):
    customer.language, customer.notification_token = language, "ExponentPushToken[c]"
    customer.save()
    order = _place(api, customer, restaurant, menu, {"name": "Mom", "phone": RECIPIENT})["placeOrder"]
    push.console_outbox.clear()
    services.merchant_accept(order["_id"], restaurant, store_user, 10)
    [accepted] = [m for m in push.console_outbox if m["to"] == "ExponentPushToken[c]"]
    assert accepted["title"] == title
    assert customer.notifications.get(title=title).body == accepted["body"]
    [sms] = [text for phone, text in ConsoleSender.sent if phone == RECIPIENT_E164]
    assert money in sms

    from apps.orders.models import Order

    push.console_outbox.clear()
    events.order_changed(Order.objects.get(pk=order["_id"]), "update", skip=("dispatch",))
    assert [m["title"] for m in push.console_outbox if m["to"] == "ExponentPushToken[c]"] == [title]
