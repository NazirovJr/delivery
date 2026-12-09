"""One order from sign-in to delivery, using the apps' own GraphQL documents."""
from apps.accounts.sms import ConsoleSender
from apps.orders.models import Order

from .conftest import PANJAKENT
from .contract import operation as op


def sms_code():
    return ConsoleSender.sent[-1][1].split()[1]


def test_full_order_flow(api, restaurant, menu, rider, store_user, settings):
    # --- customer signs in with phone + SMS code ---
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": "+992 90 000 0031"})
    data = api(
        "mutation($otp:String!,$phone:String){verifyOtp(otp:$otp,phone:$phone){result token userId isNewUser}}",
        {"otp": sms_code(), "phone": "+992900000031"},
    )["verifyOtp"]
    assert data["result"] and data["isNewUser"]
    customer = data["token"]
    profile = api(op("profile", "customer"), token=customer)["profile"]
    assert profile["phone"] == "+992900000031" and profile["phoneIsVerified"]

    # --- browse ---
    lng, lat = PANJAKENT
    near = api(op("nearByRestaurantsPreview", "customer"), {"latitude": lat, "longitude": lng}, token=customer)
    assert [r["name"] for r in near["nearByRestaurantsPreview"]["restaurants"]] == ["Oshkhona Markazi"]
    detail = api(op("restaurant", "customer"), {"id": str(restaurant.pk)}, token=customer)["restaurant"]
    assert detail["categories"][0]["foods"][0]["variations"][0]["price"] == 25

    # --- place an order; the app's own totals are ignored ---
    variables = {
        "restaurant": str(restaurant.pk),
        "orderInput": [{
            "food": str(menu["food"].pk), "variation": str(menu["variation"].pk), "quantity": 2,
            "addons": [{"_id": str(menu["addon"].pk), "options": [str(menu["option"].pk)]}],
            "specialInstructions": "less salt",
        }],
        "paymentMethod": "COD", "couponCode": None, "tipping": 5, "taxationAmount": 999,
        "address": {"label": "Home", "deliveryAddress": "Near school no. 5", "details": "blue gate",
                    "latitude": str(lat + 0.01), "longitude": str(lng + 0.01)},
        "orderDate": "2026-12-05T12:00:00Z", "isPickedUp": False, "deliveryCharges": 0,
        "instructions": "call me",
    }
    placed = api(op("placeOrder", "customer"), variables, token=customer)["placeOrder"]
    # 2 x (25 + 5) + delivery 10 + tip 5
    assert placed["orderAmount"] == 75 and placed["deliveryCharges"] == 10 and placed["orderStatus"] == "PENDING"
    order_id = placed["_id"]
    snap = Order.objects.get(pk=order_id)
    assert snap.delivery_details == "blue gate" and snap.instructions == "call me"

    # --- merchant logs in and accepts ---
    login = api(op("restaurantLogin", "store"), {"username": "osh-markazi", "password": "secret-pass-1"})
    store = login["restaurantLogin"]["token"]
    orders = api(op("restaurantOrders", "store"), token=store)["restaurantOrders"]
    assert [o["_id"] for o in orders] == [order_id]
    accepted = api(op("acceptOrder", "store"), {"_id": order_id, "time": "20"}, token=store)["acceptOrder"]
    assert accepted["orderStatus"] == "ACCEPTED"

    # --- courier sees it in the zone and takes it ---
    r_login = api(op("riderLogin", "courier"), {"username": "rider1", "password": "rider-pass-1",
                                              "notificationToken": "ExponentPushToken[x]", "timeZone": "Asia/Dushanbe"})
    courier = r_login["riderLogin"]["token"]
    offered = api(op("riderOrders", "courier"), token=courier)["riderOrders"]
    assert [o["_id"] for o in offered] == [order_id]
    assert offered[0]["deliveryAddress"]["details"] == "blue gate" and offered[0]["instructions"] == "call me"
    taken = api(op("assignOrder", "courier"), {"id": order_id}, token=courier)["assignOrder"]
    assert taken["orderStatus"] == "ASSIGNED" and taken["rider"]["name"] == "Farrukh"
    api(op("updateRiderLocation", "courier"), {"latitude": str(lat), "longitude": str(lng)}, token=courier)

    track = api(op("orderTracking", "customer"), {"id": order_id}, token=customer)["orderTracking"]
    assert track["riderLocation"]["latitude"] == lat

    for status in ("PICKED", "DELIVERED"):
        res = api(op("updateOrderStatusRider", "courier"), {"id": order_id, "status": status}, token=courier)
        assert res["updateOrderStatusRider"]["orderStatus"] == status

    # --- customer rates; wallets update ---
    api(op("reviewOrder", "customer"), {"order": order_id, "rating": 5, "description": "Zo'r!"},
        token=customer)
    reviews = api(op("reviewsByRestaurant", "customer"), {"restaurant": str(restaurant.pk)})["reviewsByRestaurant"]
    assert reviews["total"] == 1 and reviews["ratings"] == 5

    me = api(op("rider", "courier"), {"id": str(rider.pk)}, token=courier)["rider"]
    assert me["totalWalletAmount"] == 15  # delivery fee 10 (100% share) + tip 5
    graph = api(op("riderEarningsGraph", "courier"), {"riderId": str(rider.pk)}, token=courier)["riderEarningsGraph"]
    assert graph["earnings"][0]["totalDeliveries"] == 1

    o = Order.objects.get(pk=order_id)
    assert list(o.events.values_list("status", flat=True)) == ["PENDING", "ACCEPTED", "ASSIGNED", "PICKED", "DELIVERED"]
    assert o.paid_amount == o.order_amount


def test_second_courier_cannot_take_taken_order(api, restaurant, menu, rider, customer, zone):
    from apps.accounts.models import User
    from apps.delivery.models import Rider
    from apps.orders import services

    from .conftest import token_for

    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
    )
    services.merchant_accept(order.pk, restaurant, None, 10)
    other = Rider.objects.create(user=User.objects.create_user("rider2", password="x", role="rider"), zone=zone)
    api(op("assignOrder", "courier"), {"id": str(order.pk)}, token=token_for(rider.user))
    body = api(op("assignOrder", "courier"), {"id": str(order.pk)}, token=token_for(other.user), expect_errors=True)
    assert "другой курьер" in body["errors"][0]["message"]


def test_order_outside_zone_is_refused(api, restaurant, menu, customer):
    from .conftest import token_for

    body = api(op("placeOrder", "customer"), {
        "restaurant": str(restaurant.pk),
        "orderInput": [{"food": str(menu["food"].pk), "variation": str(menu["variation"].pk), "quantity": 1, "addons": []}],
        "paymentMethod": "COD", "tipping": 0, "taxationAmount": 0, "orderDate": "2026-12-05T12:00:00Z",
        "isPickedUp": False, "deliveryCharges": 0,
        "address": {"latitude": "38.56", "longitude": "68.78", "deliveryAddress": "Dushanbe"},
    }, token=token_for(customer), expect_errors=True)
    assert "не доставляем" in body["errors"][0]["message"]


def test_errors_in_tajik_and_russian(api):
    import json

    from django.test import Client

    q = '{"query": "mutation{sendOtpToPhoneNumber(phone:\\"123\\"){result}}"}'
    tg = Client().post("/graphql", data=q, content_type="application/json", HTTP_X_APP_LANGUAGE="tg").json()
    ru = Client().post("/graphql", data=q, content_type="application/json", HTTP_ACCEPT_LANGUAGE="en-US").json()
    assert tg["errors"][0]["message"] == "Рақами телефон нодуруст аст"
    assert ru["errors"][0]["message"] == "Неверный номер телефона"
    assert json


def test_customer_app_phone_sign_in(api, zone, config):
    """The customer app's own documents: send code, verifyOtp without a token, then profile."""
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": "+992900000032"})
    first = api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": "+992900000032"})["verifyOtp"]
    assert first["token"] and first["isNewUser"] and not first["name"]
    api(op("updateUser", "customer"), {"name": "Firuz", "phone": "+992900000032", "phoneIsVerified": True},
        token=first["token"])

    # signing in again on another phone finds the same account, now with a name
    api(op("sendOtpToPhoneNumber", "customer"), {"phone": "+992900000032"})
    again = api(op("verifyOtp", "customer"), {"otp": sms_code(), "phone": "+992900000032"})["verifyOtp"]
    assert again["userId"] == first["userId"] and not again["isNewUser"] and again["name"] == "Firuz"


def test_chat_marks_each_side_by_its_own_profile_id(api, restaurant, menu, rider, customer):
    """Each app puts its own messages on the right by comparing user.id with its profile _id."""
    from apps.orders import services

    from .conftest import token_for

    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"},
    )
    services.merchant_accept(order.pk, restaurant, None, 10)
    courier, buyer = token_for(rider.user), token_for(customer)
    api(op("assignOrder", "courier"), {"id": str(order.pk)}, token=courier)

    def send(app, token, text):
        res = api(op("sendChatMessage", app), {"orderId": str(order.pk), "messageInput": {"message": text}},
                  token=token)["sendChatMessage"]
        assert res["success"]
        return res["data"]["user"]["id"]

    assert send("customer", buyer, "Salom") == api(op("profile", "customer"), token=buyer)["profile"]["_id"]
    assert send("courier", courier, "Edu") == str(rider.pk)
    history = api(op("chat", "courier"), {"order": str(order.pk)}, token=courier)["chat"]
    assert [(m["message"], m["user"]["id"]) for m in history] == [("Salom", str(customer.pk)), ("Edu", str(rider.pk))]
