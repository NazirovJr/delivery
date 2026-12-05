"""One order from sign-in to delivery, using the apps' own GraphQL documents."""
from apps.accounts.sms import ConsoleSender
from apps.orders.models import Order

from .conftest import PANJAKENT
from .contract import operation as op


def sms_code():
    return ConsoleSender.sent[-1][1].split()[1]


def test_full_order_flow(api, restaurant, menu, rider, store_user, settings):
    # --- customer signs in with phone + SMS code ---
    api(op("sendOtpToPhoneNumber", "app"), {"phone": "+992 90 000 0031"})
    data = api(
        "mutation($otp:String!,$phone:String){verifyOtp(otp:$otp,phone:$phone){result token userId isNewUser}}",
        {"otp": sms_code(), "phone": "+992900000031"},
    )["verifyOtp"]
    assert data["result"] and data["isNewUser"]
    customer = data["token"]
    profile = api(op("profile", "app"), token=customer)["profile"]
    assert profile["phone"] == "+992900000031" and profile["phoneIsVerified"]

    # --- browse ---
    lng, lat = PANJAKENT
    near = api(op("nearByRestaurantsPreview", "app"), {"latitude": lat, "longitude": lng}, token=customer)
    assert [r["name"] for r in near["nearByRestaurantsPreview"]["restaurants"]] == ["Oshkhona Markazi"]
    detail = api(op("restaurant", "app"), {"id": str(restaurant.pk)}, token=customer)["restaurant"]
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
    placed = api(op("placeOrder", "app"), variables, token=customer)["placeOrder"]
    # 2 x (25 + 5) + delivery 10 + tip 5
    assert placed["orderAmount"] == 75 and placed["deliveryCharges"] == 10 and placed["orderStatus"] == "PENDING"
    order_id = placed["_id"]

    # --- merchant logs in and accepts ---
    login = api(op("restaurantLogin", "store"), {"username": "osh-markazi", "password": "secret-pass-1"})
    store = login["restaurantLogin"]["token"]
    orders = api(op("restaurantOrders", "store"), token=store)["restaurantOrders"]
    assert [o["_id"] for o in orders] == [order_id]
    accepted = api(op("acceptOrder", "store"), {"_id": order_id, "time": "20"}, token=store)["acceptOrder"]
    assert accepted["orderStatus"] == "ACCEPTED"

    # --- courier sees it in the zone and takes it ---
    r_login = api(op("riderLogin", "rider"), {"username": "rider1", "password": "rider-pass-1",
                                              "notificationToken": "ExponentPushToken[x]", "timeZone": "Asia/Dushanbe"})
    courier = r_login["riderLogin"]["token"]
    offered = api(op("riderOrders", "rider"), token=courier)["riderOrders"]
    assert [o["_id"] for o in offered] == [order_id]
    taken = api(op("assignOrder", "rider"), {"id": order_id}, token=courier)["assignOrder"]
    assert taken["orderStatus"] == "ASSIGNED" and taken["rider"]["name"] == "Farrukh"
    api(op("updateRiderLocation", "rider"), {"latitude": str(lat), "longitude": str(lng)}, token=courier)

    track = api(op("orderTracking", "app"), {"id": order_id}, token=customer)["orderTracking"]
    assert track["riderLocation"]["latitude"] == lat

    for status in ("PICKED", "DELIVERED"):
        res = api(op("updateOrderStatusRider", "rider"), {"id": order_id, "status": status}, token=courier)
        assert res["updateOrderStatusRider"]["orderStatus"] == status

    # --- customer rates; wallets update ---
    api(op("reviewOrder", "app"), {"order": order_id, "rating": 5, "description": "Zo'r!"},
        token=customer)
    reviews = api(op("reviewsByRestaurant", "app"), {"restaurant": str(restaurant.pk)})["reviewsByRestaurant"]
    assert reviews["total"] == 1 and reviews["ratings"] == 5

    me = api(op("rider", "rider"), {"id": str(rider.pk)}, token=courier)["rider"]
    assert me["totalWalletAmount"] == 15  # delivery fee 10 (100% share) + tip 5
    graph = api(op("riderEarningsGraph", "rider"), {"riderId": str(rider.pk)}, token=courier)["riderEarningsGraph"]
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
    api(op("assignOrder", "rider"), {"id": str(order.pk)}, token=token_for(rider.user))
    body = api(op("assignOrder", "rider"), {"id": str(order.pk)}, token=token_for(other.user), expect_errors=True)
    assert "другой курьер" in body["errors"][0]["message"]


def test_order_outside_zone_is_refused(api, restaurant, menu, customer):
    from .conftest import token_for

    body = api(op("placeOrder", "app"), {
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
