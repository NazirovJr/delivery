"""Office: dispatch modes, office-run merchants, courier chat, the admin app's API and uploads."""
import io
from datetime import timedelta

import pytest
from django.contrib import admin
from django.contrib.auth.models import Group, Permission
from django.contrib.gis.geos import Point
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.utils import timezone
from PIL import Image

from apps.accounts import push
from apps.accounts.models import User
from apps.accounts.sms import ConsoleSender
from apps.catalog.admin import RestaurantAdmin
from apps.catalog.models import Addon, Category, Food, Option, Restaurant, Variation
from apps.core.models import Configuration, ShopType
from apps.core.roles import ensure_roles
from apps.delivery import office_chat
from apps.delivery.models import OfficeMessage, Rider
from apps.orders import dispatch, services, tasks
from apps.orders.models import Order, OrderEvent, OrderStatus

from .conftest import PANJAKENT, token_for

LNG, LAT = PANJAKENT


# ---------- fixtures and helpers ----------

@pytest.fixture
def staff(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss")


def _staff_with_role(username, role):
    ensure_roles()
    u = User.objects.create_user(username=username, password="office-pass-1", role=User.Role.STAFF, is_staff=True,
                                 name=username)
    u.groups.add(Group.objects.get(name=role))
    return u


@pytest.fixture
def dispatcher(db):
    return _staff_with_role("dispatcher", "Диспетчер")


@pytest.fixture
def support(db):
    return _staff_with_role("support", "Поддержка")


@pytest.fixture
def office_shop(zone, config):
    """A merchant without a staff account."""
    r = Restaurant.objects.create(
        name="Apteka", slug="apteka", address="Rudaki 30", location=Point(LNG, LAT, srid=4326), zone=zone,
        is_active=True, minimum_order=0, phone="+992900000050",
        opening_times=[{"day": d, "times": [{"startTime": ["00", "00"], "endTime": ["23", "59"]}]}
                       for d in ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]],
    )
    f = Food.objects.create(category=Category.objects.create(restaurant=r, title="Pills"), title="Aspirin")
    Variation.objects.create(food=f, title="Box", price=10)
    return r


def place(customer, restaurant, pickup=False):
    food = Food.objects.get(category__restaurant=restaurant)
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=pickup,
        order_input=[{"food": food.pk, "variation": food.variations.first().pk, "quantity": 3}],
        address={"latitude": LAT + 0.01, "longitude": LNG + 0.01, "deliveryAddress": "Somewhere"})


def accepted(customer, restaurant, store_user=None):
    order = place(customer, restaurant)
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    return Order.objects.get(pk=order.pk)


def make_rider(zone, name, lat=None, lng=None, minutes_ago=0, online=True, token=""):
    u = User.objects.create_user(username=name, password="x-pass-123", role=User.Role.RIDER, name=name,
                                 notification_token=token)
    kw = {}
    if lat is not None:
        kw = {"location": Point(lng, lat, srid=4326), "location_updated_at": timezone.now() - timedelta(minutes=minutes_ago)}
    return Rider.objects.create(user=u, zone=zone, available=online, **kw)


def set_mode(mode, **extra):
    Configuration.objects.filter(pk=1).update(dispatch_mode=mode, **extra)


def pushes(kind):
    return [m for m in push.console_outbox if m["data"].get("type") == kind]


@pytest.fixture(autouse=True)
def _run_on_commit_now(monkeypatch):
    """Tests run inside a transaction that never commits: run the after-commit side effects at once."""
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


@pytest.fixture(autouse=True)
def _clean_outbox():
    push.console_outbox.clear()
    ConsoleSender.sent.clear()


OFFICE_ORDER = "{ _id orderStatus rider { _id } restaurant { phone } }"


# ---------- dispatch ----------

def test_suggestions_order_by_load_then_distance(zone, restaurant, customer, store_user):
    a = make_rider(zone, "a-busy-near", LAT + 0.001, LNG)
    b = make_rider(zone, "b-free-far", LAT + 0.03, LNG)
    c = make_rider(zone, "c-free-near", LAT + 0.002, LNG)
    d = make_rider(zone, "d-free-stale", LAT, LNG, minutes_ago=30)
    make_rider(zone, "offline", LAT, LNG, online=False)
    services.staff_assign(accepted(customer, restaurant, store_user).pk, a, None)

    got = dispatch.rider_suggestions(accepted(customer, restaurant, store_user))
    assert [s["rider"].pk for s in got] == [c.pk, b.pk, d.pk, a.pk]
    assert [s["active_orders"] for s in got] == [0, 0, 0, 1]
    assert got[2]["distance_km"] is None and got[0]["distance_km"] < got[1]["distance_km"]


def test_suggestions_tie_goes_to_who_waited_longest(zone, restaurant, customer, store_user):
    recent = make_rider(zone, "recent")
    waited = make_rider(zone, "waited")
    o = accepted(customer, restaurant, store_user)
    services.staff_assign(o.pk, recent, None)
    services.rider_set_status(o.pk, recent, recent.user, "PICKED")
    services.rider_set_status(o.pk, recent, recent.user, "DELIVERED")
    got = dispatch.rider_suggestions(accepted(customer, restaurant, store_user))
    assert [s["rider"].pk for s in got] == [waited.pk, recent.pk]


def test_self_mode_offers_the_zone(api, zone, restaurant, customer, store_user):
    rd = make_rider(zone, "r1", token="ExponentPushToken[r1]")
    order = accepted(customer, restaurant, store_user)
    assert [m["to"] for m in pushes("zone_order")] == ["ExponentPushToken[r1]"]
    assert pushes("zone_order")[0]["channel_id"] == "new-order"
    offers = api("{ riderOrders { _id } }", token=token_for(rd.user))["riderOrders"]
    assert [o["_id"] for o in offers] == [str(order.pk)]


def test_recommend_mode_does_not_offer_couriers(api, zone, restaurant, customer, store_user, staff, dispatcher):
    set_mode(Configuration.DispatchMode.RECOMMEND)
    staff.notification_token = "ExponentPushToken[boss]"
    staff.save()
    rd = make_rider(zone, "r1", token="ExponentPushToken[r1]")
    order = accepted(customer, restaurant, store_user)
    assert not pushes("zone_order")
    assert [m["to"] for m in pushes("office_order")] == ["ExponentPushToken[boss]"]
    assert api("{ riderOrders { _id } }", token=token_for(rd.user))["riderOrders"] == []
    err = api("mutation($id:String!){assignOrder(id:$id){_id}}", {"id": str(order.pk)}, token=token_for(rd.user),
              expect_errors=True)
    assert "assigned by the office" in err["errors"][0]["message"] or "офис" in err["errors"][0]["message"].lower()

    # the office assigns by hand
    done = api("mutation($o:ID!,$r:ID!){officeAssignRider(orderId:$o,riderId:$r)" + OFFICE_ORDER + "}",
               {"o": str(order.pk), "r": str(rd.pk)}, token=token_for(dispatcher))["officeAssignRider"]
    assert done["orderStatus"] == "ASSIGNED" and done["rider"]["_id"] == str(rd.pk)
    assert pushes("assigned_order")[-1]["to"] == "ExponentPushToken[r1]"
    assert pushes("assigned_order")[-1]["channel_id"] == "new-order"


def test_auto_mode_assigns_the_best_courier(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.AUTO)
    far = make_rider(zone, "far", LAT + 0.03, LNG)
    near = make_rider(zone, "near", LAT + 0.002, LNG)
    order = accepted(customer, restaurant, store_user)
    assert order.order_status == OrderStatus.ASSIGNED and order.rider_id == near.pk
    ev = OrderEvent.objects.filter(order=order, status=OrderStatus.ASSIGNED).get()
    assert ev.actor is None and ev.note == "auto"
    assert far.orders.count() == 0


def test_auto_mode_falls_back_to_self_and_alerts_the_office(api, zone, restaurant, customer, store_user, staff):
    set_mode(Configuration.DispatchMode.AUTO, max_rider_load=1)
    staff.notification_token = "ExponentPushToken[boss]"
    staff.save()
    busy = make_rider(zone, "busy", token="ExponentPushToken[busy]")
    first = accepted(customer, restaurant, store_user)
    assert first.rider_id == busy.pk

    second = accepted(customer, restaurant, store_user)  # the only courier is at the limit
    assert second.order_status == OrderStatus.ACCEPTED and second.rider_id is None
    assert [m["to"] for m in pushes("zone_order")] == ["ExponentPushToken[busy]"]
    assert [m["to"] for m in pushes("office_order")] == ["ExponentPushToken[boss]"]
    offers = api("{ riderOrders { _id orderStatus } }", token=token_for(busy.user))["riderOrders"]
    assert {o["_id"] for o in offers} == {str(first.pk), str(second.pk)}


def test_unassigned_alert_retries_auto_first(zone, restaurant, customer, store_user):
    set_mode(Configuration.DispatchMode.AUTO)
    order = accepted(customer, restaurant, store_user)  # nobody online yet
    assert order.rider_id is None
    rd = make_rider(zone, "late-shift")
    Order.objects.filter(pk=order.pk).update(accepted_at=timezone.now() - timedelta(minutes=10))
    assert tasks.unassigned_alert_task(order.pk) == "assigned"
    assert Order.objects.get(pk=order.pk).rider_id == rd.pk


def test_recommend_alert_reminds_office_not_couriers(zone, restaurant, customer, store_user, staff):
    set_mode(Configuration.DispatchMode.RECOMMEND)
    staff.notification_token = "ExponentPushToken[boss]"
    staff.save()
    make_rider(zone, "r1", token="ExponentPushToken[r1]")
    order = accepted(customer, restaurant, store_user)
    push.console_outbox.clear()
    Order.objects.filter(pk=order.pk).update(accepted_at=timezone.now() - timedelta(minutes=10))
    tasks.unassigned_alert_task(order.pk)
    assert not pushes("zone_order") and len(pushes("office_order")) == 1


# ---------- office-run merchants ----------

def test_office_run_order_goes_to_the_office_queue(api, office_shop, restaurant, customer, staff, dispatcher):
    staff.notification_token = "ExponentPushToken[boss]"
    staff.save()
    mine = place(customer, office_shop)
    place(customer, restaurant)
    assert [m["title"] for m in push.console_outbox if m["to"] == "ExponentPushToken[boss]"] == [
        "Новый заказ без аккаунта магазина"]
    assert not pushes("new_order")
    assert tasks.merchant_sms_fallback_task(mine.pk) == "skipped" and not ConsoleSender.sent

    q = "query($q:String!){officeOrders(queue:$q)" + OFFICE_ORDER + "}"
    queue = api(q, {"q": "officeQueue"}, token=token_for(dispatcher))["officeOrders"]
    assert [o["_id"] for o in queue] == [str(mine.pk)] and queue[0]["restaurant"]["phone"] == "+992900000050"
    assert len(api(q, {"q": "pending"}, token=token_for(dispatcher))["officeOrders"]) == 2


def test_office_lists_page_with_limit_and_offset(api, office_shop, customer, dispatcher, zone):
    placed = [place(customer, office_shop) for _ in range(3)]
    tok = token_for(dispatcher)
    q = "query($l:Int,$o:Int){officeOrders(queue:\"pending\",limit:$l,offset:$o){_id}}"
    def ids(**v):
        return [o["_id"] for o in api(q, v, token=tok)["officeOrders"]]

    full = ids()
    assert sorted(full) == sorted(str(o.pk) for o in placed)  # no args: the old behaviour
    assert ids(l=2, o=0) == full[:2] and ids(l=2, o=2) == full[2:]
    assert ids(l=2, o=5) == [] and ids(l=-1, o=-3) == full[:1]  # bad values are clamped, not errors

    make_rider(zone, "a", LAT, LNG)
    make_rider(zone, "b", LAT, LNG)
    def names(f, a):
        return [r["name"] for r in api("{ %s(%s) { name } }" % (f, a), token=tok)[f]]

    assert names("officeRiders", "limit:1") == ["a"] and names("officeRiders", "limit:1,offset:1") == ["b"]
    assert len(names("officeMerchants", "limit:1,offset:0")) == 1 and names("officeMerchants", "offset:9") == []


def test_staff_accepts_rejects_and_hands_over_for_a_merchant(api, office_shop, restaurant, customer, dispatcher):
    tok = token_for(dispatcher)
    o1, o2, o3 = place(customer, office_shop), place(customer, office_shop), place(customer, office_shop, pickup=True)
    got = api("mutation($o:ID!){officeAcceptOrder(orderId:$o,minutes:15)" + OFFICE_ORDER + "}",
              {"o": str(o1.pk)}, token=tok)["officeAcceptOrder"]
    assert got["orderStatus"] == "ACCEPTED"
    assert OrderEvent.objects.filter(order=o1, actor=dispatcher).exists()
    got = api("mutation($o:ID!){officeRejectOrder(orderId:$o,reason:\"closed\")" + OFFICE_ORDER + "}",
              {"o": str(o2.pk)}, token=tok)["officeRejectOrder"]
    assert got["orderStatus"] == "CANCELLEDBYREST" and Order.objects.get(pk=o2.pk).reason == "closed"
    services.merchant_accept(o3.pk, None, dispatcher)
    got = api("mutation($o:ID!){officeHandedOver(orderId:$o)" + OFFICE_ORDER + "}", {"o": str(o3.pk)}, token=tok)
    assert got["officeHandedOver"]["orderStatus"] == "DELIVERED"
    got = api("mutation($o:ID!){officeCancelOrder(orderId:$o,reason:\"x\")" + OFFICE_ORDER + "}",
              {"o": str(o1.pk)}, token=tok)["officeCancelOrder"]
    assert got["orderStatus"] == "CANCELLED"


def test_merchant_staff_still_cannot_touch_other_merchants(restaurant, office_shop, customer, store_user):
    order = place(customer, office_shop)
    with pytest.raises(services.OrderError):
        services.merchant_accept(order.pk, restaurant, store_user)
    with pytest.raises(services.OrderError):
        services.merchant_accept(order.pk, None, store_user)  # not staff


def test_office_run_follows_the_staff_accounts(office_shop, store_user):
    assert office_shop.office_run
    office_shop.staff.add(store_user)
    assert not office_shop.office_run


# ---------- admin app: sign-in and capabilities ----------

LOGIN = "mutation($u:String!,$p:String!){officeLogin(username:$u,password:$p){token tokenExpiry me{_id username capabilities}}}"


def test_office_login_only_for_staff(api, staff, dispatcher, store_user, rider):
    ok = api(LOGIN, {"u": "boss", "p": "boss-pass-1"})["officeLogin"]
    assert ok["token"] and ok["me"]["capabilities"] == ["dispatch", "couriers", "merchants", "settings"]
    caps = api(LOGIN, {"u": "dispatcher", "p": "office-pass-1"})["officeLogin"]["me"]["capabilities"]
    assert caps == ["dispatch", "couriers", "merchants"]
    for user, pw in (("osh-markazi", "secret-pass-1"), ("rider1", "rider-pass-1")):
        err = api(LOGIN, {"u": user, "p": pw}, expect_errors=True)
        assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    me = api("{ officeMe { username } }", token=ok["token"])["officeMe"]
    assert me == {"username": "boss"}
    assert api("{ officeMe { username } }", token=token_for(store_user))["officeMe"] is None


def test_office_login_is_throttled(api, staff):
    for _ in range(5):
        api(LOGIN, {"u": "boss", "p": "wrong"}, expect_errors=True)
    err = api(LOGIN, {"u": "boss", "p": "boss-pass-1"}, expect_errors=True)
    assert "Too many" in err["errors"][0]["message"] or "Слишком" in err["errors"][0]["message"]


def test_capabilities_are_checked(api, zone, restaurant, customer, store_user, rider, support, dispatcher):
    order = accepted(customer, restaurant, store_user)
    assign = "mutation($o:ID!,$r:ID!){officeAssignRider(orderId:$o,riderId:$r){_id}}"
    err = api(assign, {"o": str(order.pk), "r": str(rider.pk)}, token=token_for(support), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    assert Order.objects.get(pk=order.pk).rider_id is None
    # Поддержка cannot see couriers, the chat or the dispatch queues either
    for q in ("{ officeRiders { _id } }", '{ officeOrders(queue:"active") { _id } }'):
        err = api(q, token=token_for(support), expect_errors=True)
        assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    # the dispatcher may assign but not change platform settings
    api(assign, {"o": str(order.pk), "r": str(rider.pk)}, token=token_for(dispatcher))
    err = api('mutation{setDispatchSettings(mode:"AUTO"){mode}}', token=token_for(dispatcher), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    # a customer or courier token is not an office token
    err = api("{ officeRiders { _id } }", token=token_for(rider.user), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"


def test_dispatch_settings_and_public_office_phone(api, staff, config):
    tok = token_for(staff)
    cur = api("{ dispatchSettings { mode officePhone maxRiderLoad unassignedAlertMinutes } }", token=tok)
    assert cur["dispatchSettings"] == {"mode": "SELF", "officePhone": None, "maxRiderLoad": 2, "unassignedAlertMinutes": 5}
    new = api('mutation{setDispatchSettings(mode:"AUTO",officePhone:"+992 92 111 2233",maxRiderLoad:3){mode officePhone maxRiderLoad}}',
              token=tok)["setDispatchSettings"]
    assert new == {"mode": "AUTO", "officePhone": "+992 92 111 2233", "maxRiderLoad": 3}
    assert api("{ configuration { officePhone } }")["configuration"]["officePhone"] == "+992 92 111 2233"
    err = api('mutation{setDispatchSettings(mode:"NOPE"){mode}}', token=tok, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    Configuration.objects.filter(pk=1).update(office_phone="", dispatcher_phone="+992900000099")
    assert api("{ configuration { officePhone } }")["configuration"]["officePhone"] == "+992900000099"


def test_public_office_hours(api, config):
    assert api("{ configuration { officeHours } }")["configuration"]["officeHours"] is None
    Configuration.objects.filter(pk=1).update(office_hours="09:00–23:00")
    assert api("{ configuration { officeHours } }")["configuration"]["officeHours"] == "09:00–23:00"


def test_suggestions_and_couriers_through_the_api(api, zone, restaurant, customer, store_user, dispatcher):
    near = make_rider(zone, "near", LAT + 0.001, LNG)
    make_rider(zone, "far", LAT + 0.03, LNG)
    order = accepted(customer, restaurant, store_user)
    q = "query($o:ID!){riderSuggestions(orderId:$o){distanceKm activeOrders rider{_id name available activeOrders unread location{latitude}}}}"
    got = api(q, {"o": str(order.pk)}, token=token_for(dispatcher))["riderSuggestions"]
    assert [s["rider"]["name"] for s in got] == ["near", "far"]
    assert got[0]["rider"]["_id"] == str(near.pk) and got[0]["distanceKm"] < got[1]["distanceKm"]
    riders = api('{ officeRiders(search:"nea") { name } }', token=token_for(dispatcher))["officeRiders"]
    assert riders == [{"name": "near"}]


# ---------- chat ----------

def test_chat_both_directions(api, zone, rider, staff, dispatcher):
    rider.user.notification_token = "ExponentPushToken[rider]"
    rider.user.save()
    staff.notification_token = "ExponentPushToken[boss]"
    staff.save()
    ctok, otok = token_for(rider.user), token_for(dispatcher)

    sent = api('mutation{riderSendOfficeMessage(message:"Where do I go?"){_id riderId fromOffice isRead senderName message}}',
               token=ctok)["riderSendOfficeMessage"]
    assert sent["fromOffice"] is False and sent["riderId"] == str(rider.pk) and sent["isRead"] is False
    assert [m["to"] for m in pushes("office_chat")] == ["ExponentPushToken[boss]"]

    row = api("{ officeRiders { _id unread lastMessage { message } } }", token=otok)["officeRiders"][0]
    assert row["unread"] == 1 and row["lastMessage"]["message"] == "Where do I go?"
    assert api("query($r:ID!){officeChat(riderId:$r){message}}", {"r": str(rider.pk)}, token=otok)["officeChat"] == [
        {"message": "Where do I go?"}]
    assert api("mutation($r:ID!){officeMarkChatRead(riderId:$r)}", {"r": str(rider.pk)}, token=otok)["officeMarkChatRead"]
    assert api("{ officeRiders { unread } }", token=otok)["officeRiders"] == [{"unread": 0}]

    api("mutation($r:ID!){officeSendMessage(riderId:$r,message:\"Rudaki 1\"){fromOffice senderName}}",
        {"r": str(rider.pk)}, token=otok)
    assert pushes("office_chat")[-1]["to"] == "ExponentPushToken[rider]"
    thread = api("{ riderOfficeChat { message fromOffice isRead } }", token=ctok)["riderOfficeChat"]
    assert [(m["message"], m["fromOffice"], m["isRead"]) for m in thread] == [
        ("Where do I go?", False, True), ("Rudaki 1", True, False)]
    assert api("mutation{riderMarkOfficeChatRead}", token=ctok)["riderMarkOfficeChatRead"]
    assert OfficeMessage.objects.filter(read_at__isnull=True).count() == 0

    err = api('mutation{riderSendOfficeMessage(message:"  "){_id}}', token=ctok, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"


def test_courier_cannot_read_another_couriers_thread(api, zone, rider, dispatcher):
    other = make_rider(zone, "other")
    office_chat.send(rider, rider.user, "private to rider1", from_office=False)
    otok = token_for(other.user)
    assert api("{ riderOfficeChat { message } }", token=otok)["riderOfficeChat"] == []
    err = api("query($r:ID!){officeChat(riderId:$r){message}}", {"r": str(rider.pk)}, token=otok, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    err = api("mutation($r:ID!){officeSendMessage(riderId:$r,message:\"hi\"){_id}}", {"r": str(rider.pk)}, token=otok,
              expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    from apps.api.resolvers.subscriptions import _may_read_chat

    assert _may_read_chat.func(rider.user, rider.pk) and not _may_read_chat.func(other.user, rider.pk)
    assert _may_read_chat.func(dispatcher, rider.pk, True) and not _may_read_chat.func(dispatcher, rider.pk)


def test_office_chat_without_send_permission(api, rider):
    viewer = User.objects.create_user(username="viewer", password="x-pass-123", is_staff=True)
    viewer.user_permissions.add(Permission.objects.get(codename="view_rider"))
    err = api("mutation($r:ID!){officeSendMessage(riderId:$r,message:\"hi\"){_id}}", {"r": str(rider.pk)},
              token=token_for(viewer), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"


def test_chat_web_admin_page(client, rider, staff):
    client.force_login(staff)
    office_chat.send(rider, rider.user, "hello office", from_office=False)
    page = client.get("/admin/couriers/chats/").content.decode()
    assert "Farrukh" in page and "hello office" in page
    thread = client.get(f"/admin/couriers/chats/{rider.pk}/")
    assert thread.status_code == 200 and "tel:" in thread.content.decode()
    assert OfficeMessage.objects.get().read_at is not None
    client.post(f"/admin/couriers/chats/{rider.pk}/", {"message": "on my way"})
    assert OfficeMessage.objects.filter(from_office=True, message="on my way", sender=staff).exists()


# ---------- web admin ----------

def test_order_admin_shows_suggestions_filter_and_actions(client, zone, restaurant, office_shop, customer, store_user,
                                                           staff):
    make_rider(zone, "suggested-one", LAT + 0.001, LNG)
    client.force_login(staff)
    order = accepted(customer, restaurant, store_user)
    page = client.get(f"/admin/orders/order/{order.pk}/change/").content.decode()
    assert "suggested-one" in page and "tel:" in page
    pending = place(customer, office_shop)
    listing = client.get("/admin/orders/order/?state=office_queue").content.decode()
    assert pending.order_id in listing and order.order_id not in listing
    client.post("/admin/orders/order/", {"action": "accept_for_merchant", "_selected_action": [pending.pk]})
    assert Order.objects.get(pk=pending.pk).order_status == OrderStatus.ACCEPTED
    rej = place(customer, office_shop)
    client.post("/admin/orders/order/", {"action": "reject_for_merchant", "_selected_action": [rej.pk]})
    assert Order.objects.get(pk=rej.pk).order_status == OrderStatus.CANCELLEDBYREST


def test_restaurant_admin_marks_office_run_and_sets_creator(client, zone, staff, restaurant, office_shop):
    client.force_login(staff)
    page = client.get("/admin/catalog/restaurant/").content.decode()
    assert "no account" in page.lower() or "нет аккаунта" in page.lower()
    ma = RestaurantAdmin(Restaurant, admin.site)
    r = Restaurant(name="New", slug="new", address="x", location=Point(LNG, LAT, srid=4326), zone=zone)
    ma.save_model(type("R", (), {"user": staff})(), r, None, False)
    assert r.created_by == staff


def test_configuration_admin_has_dispatch_fields(client, staff, config):
    client.force_login(staff)
    page = client.get("/admin/core/configuration/1/change/").content.decode()
    for name in ("dispatch_mode", "max_rider_load", "office_phone"):
        assert f'name="{name}"' in page


# ---------- merchants and menus ----------

SAVE_MERCHANT = """mutation($i:OfficeMerchantInput!){officeSaveMerchant(input:$i){
  _id name officeRun createdByName staffCount isActive phone address deliveryTime minimumOrder image
  shopType{slug} zone{_id} location{latitude longitude} openingTimes{day}}}"""


def test_merchant_create_and_update(api, zone, staff, dispatcher):
    pharmacy = ShopType.objects.create(name="Pharmacy", slug="pharmacy")
    tok = token_for(dispatcher)
    got = api(SAVE_MERCHANT, {"i": {
        "name": "Dorukhona", "address": "Rudaki 5", "latitude": LAT, "longitude": LNG, "phone": "+992900000077",
        "shopTypeId": str(pharmacy.pk), "deliveryTime": 20, "minimumOrder": 15,
        "openingTimes": [{"day": "MON", "times": [{"startTime": ["09", "00"], "endTime": ["18", "00"]}]}],
    }}, token=tok)["officeSaveMerchant"]
    assert got["officeRun"] is True and got["staffCount"] == 0 and got["createdByName"] == "dispatcher"
    assert got["zone"]["_id"] == str(zone.pk) and got["shopType"] == {"slug": "pharmacy"} and got["isActive"] is True
    assert got["deliveryTime"] == 20 and got["minimumOrder"] == 15 and got["openingTimes"] == [{"day": "MON"}]
    rid = got["_id"]
    r = Restaurant.objects.get(pk=rid)
    assert r.created_by == dispatcher and r.slug.startswith("dorukhona")

    upd = api(SAVE_MERCHANT, {"i": {"id": rid, "name": "Dorukhona 2", "address": "Rudaki 6", "latitude": LAT,
                                    "longitude": LNG, "isActive": False}}, token=tok)["officeSaveMerchant"]
    assert upd["name"] == "Dorukhona 2" and upd["isActive"] is False and upd["phone"] == "+992900000077"
    assert Restaurant.objects.count() == 1

    listed = api('{ officeMerchants(search:"doruk") { _id officeRun } officeMerchant(id:%s) { name } }' % rid,
                 token=tok)
    assert listed["officeMerchants"] == [{"_id": rid, "officeRun": True}] and listed["officeMerchant"]["name"] == "Dorukhona 2"

    err = api(SAVE_MERCHANT, {"i": {"name": "Far", "address": "x", "latitude": 10, "longitude": 10}}, token=tok,
              expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    err = api(SAVE_MERCHANT, {"i": {"name": "X", "address": "x", "latitude": LAT, "longitude": LNG}},
              token=token_for(_staff_with_role("sup2", "Поддержка")), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "FORBIDDEN"


def test_zones_and_shop_types_lists(api, zone, staff):
    got = api("{ officeZones { _id title } officeShopTypes { slug } }", token=token_for(staff))
    assert got["officeZones"][0]["title"] == "Panjakent" and got["officeShopTypes"] == []


def test_menu_crud(api, restaurant, menu, staff):
    tok = token_for(staff)
    rid = str(restaurant.pk)
    cat = api("mutation($r:ID!){officeSaveCategory(restaurantId:$r,title:\"Drinks\"){_id title foods{_id}}}",
              {"r": rid}, token=tok)["officeSaveCategory"]
    assert cat["title"] == "Drinks"
    renamed = api("mutation($r:ID!,$i:ID){officeSaveCategory(restaurantId:$r,id:$i,title:\"Cold drinks\"){title}}",
                  {"r": rid, "i": cat["_id"]}, token=tok)["officeSaveCategory"]
    assert renamed["title"] == "Cold drinks"

    save_addon = """mutation($i:OfficeAddonInput!){officeSaveAddon(input:$i){_id title quantityMinimum quantityMaximum options}}"""
    addon = api(save_addon, {"i": {"restaurantId": rid, "title": "Ice", "quantityMinimum": 0, "quantityMaximum": 1,
                                   "options": [{"title": "Cubes", "price": 0}, {"title": "Crushed", "price": 2}]}},
                token=tok)["officeSaveAddon"]
    assert len(addon["options"]) == 2 and all(isinstance(o, str) and o.isdigit() for o in addon["options"])
    listed = api("query($r:ID!){officeAddons(restaurantId:$r){_id options}}", {"r": rid}, token=tok)["officeAddons"]
    assert [a for a in listed if a["_id"] == addon["_id"]][0]["options"] == addon["options"]

    save_food = """mutation($i:OfficeFoodInput!){officeSaveFood(input:$i){_id title isActive
        variations{_id title price discounted addons}}}"""
    food = api(save_food, {"i": {"restaurantId": rid, "categoryId": cat["_id"], "title": "Cola", "isActive": False,
                                 "variations": [{"title": "0.5", "price": 8, "addonIds": [addon["_id"]]},
                                                {"title": "1 l", "price": 12, "discounted": 14}]}},
               token=tok)["officeSaveFood"]
    assert [v["title"] for v in food["variations"]] == ["0.5", "1 l"] and food["isActive"] is False
    assert food["variations"][0]["addons"] == [addon["_id"]] and food["variations"][1]["discounted"] == 14

    # replace semantics: keep the first (new price), drop the second, add a third
    v0 = food["variations"][0]["_id"]
    food2 = api(save_food, {"i": {"id": food["_id"], "restaurantId": rid, "categoryId": cat["_id"], "title": "Cola",
                                  "variations": [{"id": v0, "title": "0.5", "price": 9}, {"title": "2 l", "price": 20}]}},
                token=tok)["officeSaveFood"]
    assert [(v["title"], v["price"]) for v in food2["variations"]] == [("0.5", 9), ("2 l", 20)]
    assert food2["variations"][0]["_id"] == v0 and Variation.objects.filter(food_id=food["_id"]).count() == 2

    menu_now = api("query($r:ID!){officeMenu(restaurantId:$r){title foods{title isActive}}}", {"r": rid}, token=tok)["officeMenu"]
    assert {"title": "Cola", "isActive": False} in [f for c in menu_now for f in c["foods"]]  # hidden items are listed

    err = api("mutation($c:ID!){officeDeleteCategory(id:$c)}", {"c": cat["_id"]}, token=tok, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    err = api(save_food, {"i": {"restaurantId": rid, "categoryId": cat["_id"], "title": "Nothing", "variations": []}},
              token=tok, expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"

    # add-on options: keep one (renamed), drop one, add one
    keep = Addon.objects.get(pk=addon["_id"]).options.get(title="Cubes")
    api(save_addon, {"i": {"id": addon["_id"], "restaurantId": rid, "title": "Ice", "quantityMinimum": 0,
                           "quantityMaximum": 2,
                           "options": [{"id": str(keep.pk), "title": "Big cubes", "price": 1}, {"title": "Slush", "price": 3}]}},
        token=tok)
    titles = sorted(Addon.objects.get(pk=addon["_id"]).options.values_list("title", flat=True))
    assert titles == ["Big cubes", "Slush"] and not Option.objects.filter(title="Crushed").exists()
    opts = api("query($r:ID!){officeOptions(restaurantId:$r){title} officeAddons(restaurantId:$r){title}}", {"r": rid},
               token=tok)
    assert {"title": "Slush"} in opts["officeOptions"] and {"title": "Ice"} in opts["officeAddons"]

    assert api("mutation($a:ID!){officeDeleteAddon(id:$a)}", {"a": addon["_id"]}, token=tok)["officeDeleteAddon"]
    assert not Addon.objects.filter(pk=addon["_id"]).exists() and not Option.objects.filter(title="Slush").exists()
    assert api("mutation($f:ID!){officeDeleteFood(id:$f)}", {"f": food["_id"]}, token=tok)["officeDeleteFood"]
    assert api("mutation($c:ID!){officeDeleteCategory(id:$c)}", {"c": cat["_id"]}, token=tok)["officeDeleteCategory"]
    assert not Category.objects.filter(pk=cat["_id"]).exists()


def test_deleting_a_food_keeps_past_orders(restaurant, menu, customer, api, staff):
    order = place(customer, restaurant)
    api("mutation($f:ID!){officeDeleteFood(id:$f)}", {"f": str(menu["food"].pk)}, token=token_for(staff))
    item = Order.objects.get(pk=order.pk).items.get()
    assert item.title == "Osh plov" and item.food_id is None


def test_menu_item_must_belong_to_the_merchant(api, restaurant, office_shop, menu, staff):
    foreign = Category.objects.get(restaurant=office_shop)
    err = api("""mutation($i:OfficeFoodInput!){officeSaveFood(input:$i){_id}}""",
              {"i": {"id": str(menu["food"].pk), "restaurantId": str(office_shop.pk), "categoryId": str(foreign.pk),
                     "title": "x", "variations": [{"title": "a", "price": 1}]}}, token=token_for(staff), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"


# ---------- upload ----------

def _png_as(fmt="PNG"):
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), "red").save(buf, fmt)
    return buf.getvalue()


PNG = _png_as()


def _upload(client, token, data, name="a.png", ctype="image/png"):
    headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"} if token else {}
    return client.post("/office/upload", {"file": SimpleUploadedFile(name, data, content_type=ctype)}, **headers)


def test_upload_saves_an_image_and_returns_an_absolute_url(client, api, staff, zone, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    settings.PUBLIC_BASE_URL = ""
    r = _upload(client, token_for(staff), PNG)
    assert r.status_code == 200
    url = r.json()["url"]
    assert url.startswith("http") and url.endswith(".jpg") and "/media/office/" in url
    assert len(list((tmp_path / "office").iterdir())) == 1
    # the url goes back into a merchant
    got = api(SAVE_MERCHANT, {"i": {"name": "Pic", "address": "x", "latitude": LAT, "longitude": LNG, "image": url}},
              token=token_for(staff))["officeSaveMerchant"]
    assert got["image"].endswith(url.split("/media/")[1])
    kept = api(SAVE_MERCHANT, {"i": {"id": got["_id"], "name": "Pic", "address": "x", "latitude": LAT, "longitude": LNG}},
               token=token_for(staff))["officeSaveMerchant"]
    assert kept["image"] == got["image"]  # omitted = keep
    gone = api(SAVE_MERCHANT, {"i": {"id": got["_id"], "name": "Pic", "address": "x", "latitude": LAT, "longitude": LNG,
                                     "image": None}}, token=token_for(staff))["officeSaveMerchant"]
    assert gone["image"] == ""  # explicit null = remove
    assert len(gone["openingTimes"]) == 7  # omitted hours are kept
    err = api(SAVE_MERCHANT, {"i": {"name": "Pic2", "address": "x", "latitude": LAT, "longitude": LNG,
                                    "image": "https://evil.example/x.png"}}, token=token_for(staff), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"


def test_upload_rejects_bad_requests(client, staff, store_user, support, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    assert _upload(client, None, PNG).status_code == 403
    assert _upload(client, token_for(store_user), PNG).status_code == 403
    assert _upload(client, token_for(support), PNG).status_code == 403
    tok = token_for(staff)
    assert _upload(client, tok, b"<html>not an image</html>", "x.png").status_code == 415
    assert _upload(client, tok, PNG + b"\x00" * (5 * 1024 * 1024)).status_code == 413
    assert client.get("/office/upload").status_code == 405
    assert client.post("/office/upload", HTTP_AUTHORIZATION=f"Bearer {tok}").status_code == 400
    assert not (tmp_path / "office").exists() or not list((tmp_path / "office").iterdir())
    jpeg = _upload(client, tok, _png_as("JPEG"), "p.jpg", "image/jpeg")
    webp = _upload(client, tok, _png_as("WEBP"), "p.webp", "image/webp")
    assert jpeg.status_code == webp.status_code == 200


def test_office_orders_expose_office_run_without_n_plus_one(api, zone, office_shop, restaurant, customer, store_user,
                                                           dispatcher, django_assert_max_num_queries):
    tok = token_for(dispatcher)
    q = "{ officeOrders(queue:\"pending\") { _id restaurant { officeRun createdByName } } }"
    office_shop.created_by = dispatcher
    office_shop.save()
    place(customer, office_shop)
    place(customer, restaurant)
    with django_assert_max_num_queries(25) as ctx:
        got = api(q, token=tok)["officeOrders"]
    by = {o["restaurant"]["officeRun"]: o["restaurant"]["createdByName"] for o in got}
    assert by == {True: "dispatcher", False: None}
    base = len(ctx.captured_queries)
    for _ in range(3):
        extra = Restaurant.objects.create(name="Extra", slug=f"extra{_}", address="x", location=office_shop.location,
                                          zone=zone, is_active=True, created_by=dispatcher, phone="+992900000060",
                                          opening_times=office_shop.opening_times)
        f = Food.objects.create(category=Category.objects.create(restaurant=extra, title="c"), title="f")
        Variation.objects.create(food=f, title="v", price=5)
        place(customer, extra)
    with django_assert_max_num_queries(base + 6):
        assert len(api(q, token=tok)["officeOrders"]) == 5


def test_images_can_be_removed_and_menu_ids_are_strings(api, restaurant, menu, staff, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    tok = token_for(staff)
    rid = str(restaurant.pk)
    cat = Category.objects.filter(restaurant=restaurant).first() or Category.objects.create(restaurant=restaurant, title="C")
    (tmp_path / "office").mkdir()
    (tmp_path / "office" / "p.png").write_bytes(PNG)
    url = "http://testserver" + settings.MEDIA_URL + "office/p.png"
    save_m = SAVE_MERCHANT.replace("minimumOrder image", "minimumOrder image logo")
    base = {"name": "Shop", "address": "x", "latitude": LAT, "longitude": LNG}
    got = api(save_m,
              {"i": {**base, "image": url, "logo": url}}, token=tok)["officeSaveMerchant"]
    assert got["logo"] and got["image"]
    same = api(save_m, {"i": {**base, "id": got["_id"]}},
               token=tok)["officeSaveMerchant"]
    assert same["logo"] == got["logo"] and same["image"] == got["image"]
    cleared = api(save_m,
                  {"i": {**base, "id": got["_id"], "logo": None}}, token=tok)["officeSaveMerchant"]
    assert cleared["logo"] == "" and cleared["image"] == got["image"]

    save_food = "mutation($i:OfficeFoodInput!){officeSaveFood(input:$i){_id image}}"
    fin = {"restaurantId": rid, "categoryId": str(cat.pk), "title": "Pic", "image": url,
           "variations": [{"title": "v", "price": 1}]}
    food = api(save_food, {"i": fin}, token=tok)["officeSaveFood"]
    assert food["image"]
    kept = api(save_food, {"i": {**fin, "id": food["_id"], "image": None, "title": "Pic2"}}, token=tok)["officeSaveFood"]
    assert kept["image"] == ""

    addon = Addon.objects.create(restaurant=restaurant, title="A", quantity_minimum=0, quantity_maximum=1)
    Variation.objects.filter(food_id=food["_id"]).first().addons.add(addon)
    menu_q = api("query($r:ID!){officeMenu(restaurantId:$r){foods{variations{addons}}}}", {"r": rid}, token=tok)["officeMenu"]
    ids = [a for c in menu_q for f in c["foods"] for v in f["variations"] for a in v["addons"]]
    assert str(addon.pk) in ids and all(isinstance(i, str) and i.isdigit() for i in ids)


@pytest.mark.django_db(transaction=True)  # subscription DB reads run in pool threads
def test_office_subscriptions_check_who_listens(rider, staff, customer, support, monkeypatch):
    from types import SimpleNamespace

    from asgiref.sync import async_to_sync
    from graphql import GraphQLError

    from apps.api import pubsub
    from apps.api.auth import Ctx
    from apps.api.resolvers import subscriptions as sub

    async def fake_subscribe(channel):
        yield {"channel": channel}

    monkeypatch.setattr(pubsub, "subscribe", fake_subscribe)

    def listen(source, user, *args):
        async def run():
            return [m async for m in source(None, SimpleNamespace(context=Ctx(user=user, claims={"office": True})), *args)]
        return async_to_sync(run)()

    assert listen(sub.office_orders_source, staff) == [{"channel": "office.orders"}]
    assert listen(sub.office_inbox_source, staff) == [{"channel": "office.inbox"}]
    assert listen(sub.office_chat_source, staff, str(rider.pk)) == [{"channel": f"office.chat.{rider.pk}"}]
    assert listen(sub.office_chat_source, rider.user, str(rider.pk))
    for src, user, args in ((sub.office_orders_source, customer, ()), (sub.office_orders_source, rider.user, ()),
                            (sub.office_inbox_source, support, ()), (sub.office_chat_source, customer, (str(rider.pk),)),
                            (sub.office_chat_source, rider.user, (str(rider.pk + 1),))):
        with pytest.raises(GraphQLError):
            listen(src, user, *args)


# ---------- seed ----------

def test_seed_creates_office_run_merchant_and_dispatcher(db):
    call_command("seed_demo", stdout=io.StringIO())
    shop = Restaurant.objects.get(slug="apteka-zdorovie")
    assert shop.office_run and shop.created_by.username == "admin" and Food.objects.filter(category__restaurant=shop).count() == 5
    d = User.objects.get(username="dispatcher")
    assert d.check_password("dispatcher-change-me") and d.is_staff and d.groups.filter(name="Диспетчер").exists()
    assert d.has_perm("delivery.view_officemessage") and d.has_perm("orders.change_order")
    call_command("seed_demo", stdout=io.StringIO())  # twice is safe
    assert Restaurant.objects.filter(slug="apteka-zdorovie").count() == 1
