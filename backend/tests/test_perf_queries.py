"""List queries cost the same number of SQL statements for 2 items and for 6."""
import pytest
from django.contrib.gis.geos import Point
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.accounts.models import User
from apps.catalog.models import Category, Food, Restaurant, Review, Variation
from apps.delivery.models import Rider
from apps.orders import services
from apps.orders.models import Order, OrderStatus

from .conftest import PANJAKENT, token_for
from .test_office import _staff_with_role

LNG, LAT = PANJAKENT
SMALL, BIG = 2, 6


@pytest.fixture
def dispatcher(db):
    return _staff_with_role("dispatcher", "Диспетчер")


def count(api, query, variables=None, token=None):
    with CaptureQueriesContext(connection) as ctx:
        data = api(query, variables, token=token)
    return data, len(ctx.captured_queries)


def assert_flat(grow, measure, ceiling):
    """`measure` runs after `grow(n)` added n more items; the count must not depend on how many there are."""
    grow(SMALL)
    measure()  # warm-up: one-off lookups such as spatial_ref_sys
    small = measure()
    grow(BIG - SMALL)
    big = measure()
    print(f"QUERIES small={small} big={big}")
    assert small == big <= ceiling


def shop(zone, template, i, staff=True, **kw):
    r = Restaurant.objects.create(
        name=f"Shop {i}", slug=f"perf-shop-{i}", address="x", location=Point(LNG, LAT, srid=4326), zone=zone,
        is_active=True, minimum_order=0, phone=f"+99290001{i:04d}", opening_times=template.opening_times, **kw)
    if staff:
        r.staff.add(User.objects.create_user(username=f"perf-store-{i}", password="x-pass-123", role=User.Role.STORE))
    return r


def menu_for(r, cats=1, foods=1, price=10):
    for c in range(cats):
        cat = Category.objects.create(restaurant=r, title=f"c{c}")
        for f in range(foods):
            fd = Food.objects.create(category=cat, title=f"f{c}{f}")
            Variation.objects.create(food=fd, title="v", price=price)


def place(customer, r, n_items=3):
    food = Food.objects.filter(category__restaurant=r).first()
    v = food.variations.first()
    return services.place_order(
        customer, restaurant_id=r.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": food.pk, "variation": v.pk, "quantity": 1} for _ in range(n_items)],
        address={"latitude": LAT + 0.01, "longitude": LNG + 0.01, "deliveryAddress": "Somewhere"})


def customer_n(i):
    return User.objects.create(username=f"+99290002{i:04d}", phone=f"+99290002{i:04d}", name=f"C{i}",
                               phone_is_verified=True, role=User.Role.CUSTOMER)


def rider_n(zone, i):
    u = User.objects.create_user(username=f"perf-rider-{i}", password="x-pass-123", role=User.Role.RIDER, name=f"R{i}")
    return Rider.objects.create(user=u, zone=zone, available=True)


ORDER_FIELDS = """_id orderStatus items { title quantity } user { name } rider { name phone zone { title } }
  restaurant { name officeRun cuisines rating zone { title } } review { rating } zone { title }"""


def test_menu_query_count_is_flat(api, zone, restaurant):
    r = shop(zone, restaurant, 0)
    q = ("query($id:String){ restaurant(id:$id) { _id name rating officeRun options { _id } addons { _id options }"
         " categories { _id title foods { _id title variations { _id price addons } } } } }")
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            menu_for(r, cats=1, foods=5)

    def measure():
        data, n = count(api, q, {"id": str(r.pk)})
        assert len(data["restaurant"]["categories"]) == state["n"]
        return n

    assert_flat(grow, measure, 12)


def test_customer_orders_query_count_is_flat(api, zone, restaurant):
    me = customer_n(0)
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            r = shop(zone, restaurant, state["n"])
            menu_for(r)
            o = place(me, r)
            rd = rider_n(zone, state["n"])
            Order.objects.filter(pk=o.pk).update(rider=rd, order_status=OrderStatus.ASSIGNED)
            Review.objects.create(order=o, restaurant=r, rating=4)

    def measure():
        data, n = count(api, f"{{ orders {{ {ORDER_FIELDS} }} }}", token=token_for(me))
        assert len(data["orders"]) == state["n"]
        assert all(len(o["items"]) == 3 for o in data["orders"])
        return n

    assert_flat(grow, measure, 16)


def test_customer_active_and_past_orders_are_flat(api, zone, restaurant):
    me = customer_n(0)
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            r = shop(zone, restaurant, state["n"])
            menu_for(r)
            place(me, r)

    q = f"{{ getUsersActiveOrders {{ {ORDER_FIELDS} }} }}"

    def measure():
        data, n = count(api, q, token=token_for(me))
        assert len(data["getUsersActiveOrders"]) == state["n"]
        return n

    assert_flat(grow, measure, 16)


def test_restaurant_orders_query_count_is_flat(api, zone, restaurant):
    r = shop(zone, restaurant, 0)
    menu_for(r)
    store = r.staff.first()
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            o = place(customer_n(state["n"]), r)
            Order.objects.filter(pk=o.pk).update(rider=rider_n(zone, state["n"]), order_status=OrderStatus.ASSIGNED)

    def measure():
        data, n = count(api, f"{{ restaurantOrders {{ {ORDER_FIELDS} }} }}", token=token_for(store))
        assert len(data["restaurantOrders"]) == state["n"]
        return n

    assert_flat(grow, measure, 16)


def test_rider_orders_query_count_is_flat(api, zone, restaurant):
    me = rider_n(zone, 0)
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            r = shop(zone, restaurant, state["n"])
            menu_for(r)
            o = place(customer_n(state["n"]), r)
            Order.objects.filter(pk=o.pk).update(rider=me, order_status=OrderStatus.ASSIGNED)

    def measure():
        data, n = count(api, f"{{ riderOrders {{ {ORDER_FIELDS} }} }}", token=token_for(me.user))
        assert len(data["riderOrders"]) == state["n"]
        return n

    assert_flat(grow, measure, 16)


def test_office_orders_and_merchants_are_flat(api, zone, restaurant, dispatcher):
    tok = token_for(dispatcher)
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            r = shop(zone, restaurant, state["n"], staff=state["n"] % 2 == 0, created_by=dispatcher)
            menu_for(r)
            o = place(customer_n(state["n"]), r)
            Order.objects.filter(pk=o.pk).update(order_status=OrderStatus.ACCEPTED)

    q = f'{{ officeOrders(queue:"active") {{ {ORDER_FIELDS} restaurant {{ createdByName }} }} }}'

    def measure():
        data, n = count(api, q, token=tok)
        assert len(data["officeOrders"]) == state["n"]
        return n

    assert_flat(grow, measure, 22)

    mq = "{ officeMerchants { _id officeRun staffCount createdByName zone { title } shopType { name } } }"
    small = count(api, mq, token=tok)[1]
    grow(3)
    assert count(api, mq, token=tok)[1] == small


def test_restaurant_list_with_review_stats_is_flat(api, zone, restaurant, config):
    cust = customer_n(0)
    state = {"n": 0}

    def grow(k):
        for _ in range(k):
            state["n"] += 1
            r = shop(zone, restaurant, state["n"], staff=state["n"] % 2 == 0)
            menu_for(r)
            Review.objects.create(order=place(cust, r), restaurant=r, rating=state["n"] % 5 + 1)

    q = ("query($lat:Float,$lng:Float){ nearByRestaurants(latitude:$lat, longitude:$lng) { restaurants {"
         " _id name rating reviewAverage reviewCount officeRun createdByName cuisines zone { title } } } }")
    v = {"lat": LAT, "lng": LNG}

    def measure():
        data, n = count(api, q, v)
        rs = [x for x in data["nearByRestaurants"]["restaurants"] if x["name"].startswith("Shop")]
        assert len(rs) == state["n"] and all(x["reviewCount"] == 1 for x in rs)
        return n

    assert_flat(grow, measure, 10)

    top = "query($lat:Float!,$lng:Float!){ topRatedVendors(latitude:$lat, longitude:$lng) { _id rating reviewCount officeRun } }"
    small = count(api, top, v)[1]
    grow(3)
    assert count(api, top, v)[1] == small
