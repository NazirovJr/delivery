"""Grades and complaints between customers, couriers and merchants."""
from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.accounts import push
from apps.accounts.models import Notification, User
from apps.orders import services
from apps.orders.models import Order, OrderStatus, Rating
from apps.support.models import SupportTicket

from .conftest import token_for
from .test_office import _staff_with_role
from .test_perf_queries import customer_n, place, rider_n

RATE = "mutation($o:ID!,$t:String!,$s:Int!,$c:String){rateOrder(orderId:$o,target:$t,stars:$s,comment:$c){orderId canRate myRatings{target stars comment}}}"
ORDER_Q = "{ %s { _id canRate myRatings { target stars comment } riderRating { average count } customerRating { average count } } }"
COMPLAIN = ("mutation($o:ID!,$a:String!,$c:String!,$t:String!){fileComplaint(orderId:$o,about:$a,category:$c,text:$t)"
            "{_id orderId about category text status authorRole resolution author{name} target{name}}}")


@pytest.fixture(autouse=True)
def _now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())
    push.console_outbox.clear()


@pytest.fixture
def boss(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss",
                                         notification_token="ExponentPushToken[boss]")


@pytest.fixture
def delivered(zone, restaurant, customer, rider):
    o = place(customer, restaurant)
    Order.objects.filter(pk=o.pk).update(rider=rider, order_status=OrderStatus.DELIVERED, delivered_at=timezone.now())
    return Order.objects.get(pk=o.pk)


def rate(api, user, order, target, stars=5, comment="ok", **kw):
    return api(RATE, {"o": str(order.pk), "t": target, "s": stars, "c": comment}, token=token_for(user), **kw)


def test_all_directions(api, delivered, customer, rider, store_user, restaurant):
    assert rate(api, customer, delivered, "RIDER", 5, "fast")["rateOrder"]["myRatings"] == [
        {"target": "RIDER", "stars": 5, "comment": "fast"}]
    rate(api, rider.user, delivered, "CUSTOMER", 4)
    rate(api, rider.user, delivered, "RESTAURANT", 3, "slow kitchen")
    rate(api, store_user, delivered, "RIDER", 5)
    got = rate(api, store_user, delivered, "CUSTOMER", 2, "rude")["rateOrder"]
    assert got["canRate"] == [] and len(got["myRatings"]) == 2
    assert Rating.objects.count() == 5
    assert Rating.objects.get(target="RESTAURANT").restaurant_id == restaurant.pk

    # reviewOrder (customer -> merchant) still works and is not a Rating
    api("mutation($i:ReviewInput!){reviewOrder(reviewInput:$i){_id}}",
        {"i": {"order": str(delivered.pk), "rating": 4, "description": "good"}}, token=token_for(customer))
    assert Rating.objects.count() == 5


def test_rules(api, delivered, customer, rider, store_user, zone):
    stranger = customer_n(9)
    assert rate(api, stranger, delivered, "RIDER", expect_errors=True)["errors"]
    assert rate(api, customer, delivered, "CUSTOMER", expect_errors=True)["errors"]  # not a direction of the customer
    assert rate(api, customer, delivered, "RESTAURANT", expect_errors=True)["errors"]  # that is reviewOrder
    for bad in (0, 6):
        assert rate(api, customer, delivered, "RIDER", bad, expect_errors=True)["errors"]
    rate(api, customer, delivered, "RIDER", 4)
    assert rate(api, customer, delivered, "RIDER", 5, expect_errors=True)["errors"]  # immutable
    assert Rating.objects.get().stars == 4

    Order.objects.filter(pk=delivered.pk).update(delivered_at=timezone.now() - timedelta(days=15))
    assert rate(api, rider.user, delivered, "CUSTOMER", expect_errors=True)["errors"]
    Order.objects.filter(pk=delivered.pk).update(delivered_at=timezone.now(), order_status=OrderStatus.PICKED)
    assert rate(api, rider.user, delivered, "CUSTOMER", expect_errors=True)["errors"]  # not delivered yet
    assert Rating.objects.count() == 1


def test_no_courier_cannot_be_rated(api, delivered, customer, store_user):
    Order.objects.filter(pk=delivered.pk).update(rider=None)
    assert rate(api, customer, delivered, "RIDER", expect_errors=True)["errors"]
    assert rate(api, store_user, delivered, "RIDER", expect_errors=True)["errors"]
    o = api(ORDER_Q % "orders", token=token_for(customer))["orders"][0]
    assert o["canRate"] == [] and o["riderRating"] is None
    assert rate(api, store_user, delivered, "CUSTOMER")["rateOrder"]["canRate"] == []


def test_low_grade_pushes_the_office(api, delivered, customer, rider, boss):
    rate(api, customer, delivered, "RIDER", 5)
    assert not [m for m in push.console_outbox if m["title"] == "Низкая оценка"]
    rate(api, rider.user, delivered, "CUSTOMER", 2)
    low = [m for m in push.console_outbox if m["title"] == "Низкая оценка"]
    assert len(low) == 1 and delivered.order_id in low[0]["body"] and "Курьер поставил 2 покупателю" in low[0]["body"]


def test_totals_and_who_sees_them(api, delivered, customer, rider, store_user, boss, zone, restaurant):
    rate(api, customer, delivered, "RIDER", 5, "great")
    rate(api, store_user, delivered, "RIDER", 4)
    rate(api, rider.user, delivered, "CUSTOMER", 3, "late to open")
    o2 = place(customer, restaurant)
    Order.objects.filter(pk=o2.pk).update(rider=rider, order_status=OrderStatus.DELIVERED, delivered_at=timezone.now())
    rate(api, store_user, o2, "CUSTOMER", 4)

    me = {x["_id"]: x for x in api(ORDER_Q % "orders", token=token_for(customer))["orders"]}[str(delivered.pk)]
    assert me["riderRating"] == {"average": 4.5, "count": 2}
    assert me["customerRating"] is None  # a customer never sees their own grade
    assert me["myRatings"] == [{"target": "RIDER", "stars": 5, "comment": "great"}]

    ro = api(ORDER_Q % "riderOrders", token=token_for(rider.user))["riderOrders"]
    first = {x["_id"]: x for x in ro}[str(delivered.pk)]
    assert first["customerRating"] == {"average": 3.5, "count": 2}
    assert first["myRatings"] == [{"target": "CUSTOMER", "stars": 3, "comment": "late to open"}]

    so = {x["_id"]: x for x in api(ORDER_Q % "restaurantOrders", token=token_for(store_user))["restaurantOrders"]}
    assert so[str(delivered.pk)]["customerRating"]["count"] == 2 and so[str(delivered.pk)]["riderRating"]["average"] == 4.5

    stranger = customer_n(8)  # signed in, not in the order
    assert api(ORDER_Q % "orders", token=token_for(stranger))["orders"] == []

    grade = Rating.objects.get(author=customer)
    dispatcher = _staff_with_role("acc", "Бухгалтер")
    support = _staff_with_role("sup", "Поддержка")
    hide = "mutation($i:ID!,$h:Boolean!){officeHideRating(id:$i,hidden:$h){isActive stars}}"
    body = api(hide, {"i": str(grade.pk), "h": True}, token=token_for(dispatcher), expect_errors=True)
    assert body["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    assert api(hide, {"i": str(grade.pk), "h": True}, token=token_for(support))["officeHideRating"]["isActive"] is False
    me = {x["_id"]: x for x in api(ORDER_Q % "orders", token=token_for(customer))["orders"]}[str(delivered.pk)]
    assert me["riderRating"] == {"average": 4.0, "count": 1}  # the hidden grade is out of the total
    api(hide, {"i": str(grade.pk), "h": False}, token=token_for(support))
    assert Rating.objects.get(pk=grade.pk).is_active


def test_riders_and_stores_see_reviews_without_names(api, delivered, customer, rider, store_user):
    rate(api, customer, delivered, "RIDER", 5, "thanks")
    rate(api, rider.user, delivered, "RESTAURANT", 2, "waited 20 min")
    mine = api("{ riderMyRating { average count reviews { stars comment authorRole createdAt } } }",
               token=token_for(rider.user))["riderMyRating"]
    assert mine["average"] == 5 and mine["count"] == 1
    assert mine["reviews"][0]["comment"] == "thanks" and mine["reviews"][0]["authorRole"] == "CUSTOMER"
    shop = api("{ storeCourierReviews { average count reviews { stars comment authorRole } } }",
               token=token_for(store_user))["storeCourierReviews"]
    assert shop["average"] == 2 and shop["reviews"][0]["comment"] == "waited 20 min"
    assert api("{ riderMyRating { count } }", token=token_for(customer), expect_errors=True)["errors"]


def test_office_lists_ratings_with_authors(api, delivered, customer, rider, store_user, restaurant):
    rate(api, customer, delivered, "RIDER", 1, "rude courier")
    rate(api, rider.user, delivered, "RESTAURANT", 4)
    q = ("query($t:String,$r:ID,$m:Int){officeRatings(target:$t,riderId:$r,maxStars:$m){orderId target stars comment "
         "author{role name phone} subject{role name}}}")
    sup = _staff_with_role("sup", "Поддержка")
    rows = api(q, {"t": "RIDER", "r": str(rider.pk), "m": 2}, token=token_for(sup))["officeRatings"]
    assert len(rows) == 1 and rows[0]["author"]["name"] == "Malika" and rows[0]["subject"]["name"] == "Farrukh"
    assert rows[0]["author"]["phone"]
    assert len(api(q, token=token_for(sup))["officeRatings"]) == 2
    assert api(q, token=token_for(customer), expect_errors=True)["errors"]
    riders = api("{ officeRiders { rating { average count } } officeMerchants { courierRating { average count } } }",
                 token=token_for(sup), expect_errors=True)
    assert "errors" in riders  # Поддержка has no courier/merchant capability
    boss = User.objects.create_superuser("b2", password="x-pass-123", role=User.Role.STAFF)
    got = api("{ officeRiders { rating { average count } } officeMerchants { courierRating { average count } } }",
              token=token_for(boss))
    assert got["officeRiders"][0]["rating"] == {"average": 1.0, "count": 1}
    assert got["officeMerchants"][0]["courierRating"] == {"average": 4.0, "count": 1}


def test_deactivate_account_clears_grade_texts(delivered, customer):
    Rating.objects.create(order=delivered, author=customer, author_role="CUSTOMER", target="RIDER",
                          rider=delivered.rider, stars=3, comment="private words")
    Order.objects.filter(pk=delivered.pk).update(order_status=OrderStatus.DELIVERED)
    services.deactivate_account(customer)
    g = Rating.objects.get()
    assert g.comment == "" and g.stars == 3


def test_ratings_in_lists_are_flat(api, zone, restaurant, customer, rider, store_user):
    from .test_perf_queries import assert_flat

    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            o = place(customer, restaurant)
            rd = rider_n(zone, state["n"])
            Order.objects.filter(pk=o.pk).update(rider=rd, order_status=OrderStatus.DELIVERED, delivered_at=timezone.now())
            o.refresh_from_db()
            services_rate(o, customer, "CUSTOMER", "RIDER")
            services_rate(o, rd.user, "RIDER", "CUSTOMER")

    def measure():
        with CaptureQueriesContext(connection) as c:
            data = api(ORDER_Q % "orders", token=token_for(customer))
        assert len(data["orders"]) == state["n"] and all(o["riderRating"]["count"] == 1 for o in data["orders"])
        assert all(o["customerRating"] is None and len(o["myRatings"]) == 1 for o in data["orders"])
        return len(c.captured_queries)

    assert_flat(grow, measure, 20)


def services_rate(order, user, role, target):
    from apps.orders import ratings

    ratings.rate_order(order.pk, user, role, target, 4, "")


# ---------------- complaints ----------------

def file(api, user, order, about, category="RUDE", text="He was very rude to me", **kw):
    return api(COMPLAIN, {"o": str(order.pk), "a": about, "c": category, "t": text}, token=token_for(user), **kw)


def test_each_role_files_a_complaint(api, delivered, customer, rider, store_user, restaurant, boss):
    got = file(api, customer, delivered, "RIDER", "LATE")["fileComplaint"]
    assert got["status"] == "open" and got["authorRole"] == "CUSTOMER" and got["author"] is None  # no names outside the office
    t = SupportTicket.objects.get(pk=got["_id"])
    assert t.about_rider_id == rider.pk and t.order_id == delivered.pk and delivered.order_id in t.title
    t2 = SupportTicket.objects.get(pk=file(api, rider.user, delivered, "CUSTOMER", "NO_SHOW")["fileComplaint"]["_id"])
    assert t2.author_role == "RIDER" and t2.about_customer_id == customer.pk
    t3 = SupportTicket.objects.get(pk=file(api, store_user, delivered, "RIDER", "MONEY")["fileComplaint"]["_id"])
    assert t3.author_role == "MERCHANT" and t3.restaurant_id == restaurant.pk
    t4 = SupportTicket.objects.get(pk=file(api, rider.user, delivered, "RESTAURANT", "ITEMS")["fileComplaint"]["_id"])
    assert t4.about_restaurant_id == restaurant.pk
    t5 = SupportTicket.objects.get(pk=file(api, customer, delivered, "PLATFORM", "OTHER")["fileComplaint"]["_id"])
    assert t5.about == "PLATFORM" and t5.about_rider_id is None
    assert [m["title"] for m in push.console_outbox].count("Новая жалоба") == 5
    assert any("Курьер -> покупатель" in m["body"] for m in push.console_outbox)


def test_complaint_works_on_a_cancelled_order(api, delivered, customer):
    Order.objects.filter(pk=delivered.pk).update(order_status=OrderStatus.CANCELLED)
    assert file(api, customer, delivered, "RESTAURANT", "ITEMS")["fileComplaint"]["about"] == "RESTAURANT"


def test_complaint_rules(api, delivered, customer, rider, store_user):
    stranger = customer_n(7)
    for user, about, cat, text in [
        (stranger, "RIDER", "RUDE", "A long enough text"),
        (customer, "CUSTOMER", "RUDE", "A long enough text"),  # himself
        (rider.user, "RIDER", "RUDE", "A long enough text"),
        (store_user, "RESTAURANT", "RUDE", "A long enough text"),
        (customer, "RIDER", "BAD", "A long enough text"),
        (customer, "NOBODY", "RUDE", "A long enough text"),
        (customer, "RIDER", "RUDE", "short"),
        (customer, "RIDER", "RUDE", "x" * 2001),
    ]:
        assert file(api, user, delivered, about, cat, text, expect_errors=True)["errors"], (about, cat)
    assert SupportTicket.objects.count() == 0
    file(api, customer, delivered, "RIDER")
    assert file(api, customer, delivered, "RIDER", expect_errors=True)["errors"]  # one open per (order, author, about)
    Order.objects.filter(pk=delivered.pk).update(rider=None)
    assert file(api, customer, delivered, "RIDER", expect_errors=True)["errors"]  # no courier


def test_complaints_are_limited_per_day(api, zone, restaurant, customer, rider):
    orders = [place(customer, restaurant) for _ in range(6)]
    for o in orders[:5]:
        file(api, customer, o, "PLATFORM")
    assert file(api, customer, orders[5], "PLATFORM", expect_errors=True)["errors"]
    SupportTicket.objects.update(created_at=timezone.now() - timedelta(days=2))
    file(api, customer, orders[5], "PLATFORM")


def test_office_closes_a_complaint_and_the_author_is_told(api, delivered, customer, rider, store_user):
    t = SupportTicket.objects.get(pk=file(api, customer, delivered, "RIDER", "RUDE")["fileComplaint"]["_id"])
    sup = _staff_with_role("sup", "Поддержка")
    disp = _staff_with_role("disp", "Диспетчер")
    acc = _staff_with_role("acc", "Бухгалтер")
    q = "query($s:String){officeComplaints(status:$s){_id status about author{role name phone} target{role name} orderPk handledBy}}"
    rows = api(q, token=token_for(acc))["officeComplaints"]  # may view (orders.view_order), not handle
    assert rows[0]["author"]["name"] == "Malika" and rows[0]["target"]["name"] == "Farrukh"
    close = "mutation($i:ID!,$r:String!){officeResolveComplaint(id:$i,resolution:$r){status resolution closedAt handledBy}}"
    assert api(close, {"i": str(t.pk), "r": "Warned"}, token=token_for(acc), expect_errors=True)["errors"]
    push.console_outbox.clear()
    customer.notification_token = "ExponentPushToken[cust]"
    customer.save()
    got = api(close, {"i": str(t.pk), "r": "The courier was warned"}, token=token_for(disp))["officeResolveComplaint"]
    assert got["status"] == "closed" and got["closedAt"] and got["handledBy"] == "disp"
    t.refresh_from_db()
    assert t.resolution == "The courier was warned" and t.handled_by_id == disp.pk
    assert [(m["title"], m["body"]) for m in push.console_outbox] == [("Жалоба рассмотрена", "The courier was warned")]
    assert Notification.objects.filter(user=customer, title="Жалоба рассмотрена").count() == 1
    assert Notification.objects.filter(user=rider.user).count() == 0  # the accused is not told
    assert api(close, {"i": str(t.pk), "r": "again"}, token=token_for(disp), expect_errors=True)["errors"]
    assert api(close, {"i": str(t.pk), "r": " "}, token=token_for(sup), expect_errors=True)["errors"]
    assert api(q, {"s": "open"}, token=token_for(sup))["officeComplaints"] == []


def test_my_complaints_show_status_and_resolution_only_to_the_author(api, delivered, customer, rider):
    t = SupportTicket.objects.get(pk=file(api, customer, delivered, "RIDER")["fileComplaint"]["_id"])
    sup = _staff_with_role("sup", "Поддержка")
    from apps.support.services import resolve_complaint
    resolve_complaint(t.pk, "Checked, thank you", sup)
    q = "{ myComplaints { _id status resolution about category text } }"
    mine = api(q, token=token_for(customer))["myComplaints"]
    assert mine[0]["status"] == "closed" and mine[0]["resolution"] == "Checked, thank you"
    assert api(q, token=token_for(rider.user))["myComplaints"] == []  # the accused does not see it
    assert api(q, expect_errors=True)["errors"]
