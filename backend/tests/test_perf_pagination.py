"""Every paginated list clamps page/limit instead of failing, and the order indexes exist."""
import copy

import pytest
from django.db import connection, transaction

from apps.accounts.models import User
from apps.delivery.models import Rider
from apps.orders.models import Order

from .conftest import token_for
from .test_perf_wallet import deliver

CAP = 3
BAD = [
    dict(page=0, limit=5, offset=0),
    dict(page=-4, limit=-1, offset=-7),
    dict(page=1, limit=10**9, offset=0),
    dict(page=2**31 - 1, limit=2**31 - 1, offset=2**31 - 1),
    dict(page=1, limit=0, offset=0),
]


@pytest.fixture
def seeded(customer, restaurant, menu, rider, config, settings):
    settings.MAX_PAGE_SIZE = CAP
    settings.MAX_FEED_SIZE = CAP
    settings.OFFICE_LIST_CAP = CAP
    for _ in range(CAP + 2):
        deliver(customer, restaurant, menu, rider)


@pytest.fixture
def store_token(api, seeded):
    return api('mutation { restaurantLogin(username: "osh-markazi", password: "secret-pass-1") { token } }'
               )["restaurantLogin"]["token"]


@pytest.mark.parametrize("bad", BAD)
def test_bad_page_args_never_fail(api, bad, customer, rider, restaurant, store_token):
    cust, courier = token_for(customer), token_for(rider.user)
    p, lim, off = bad["page"], bad["limit"], bad["offset"]
    for field in ("getUsersActiveOrders", "getUsersPastOrders"):
        out = api(f"query {{ {field}(page: {p}, limit: {lim}, offset: {off}) {{ _id }} }}", token=cust)[field]
        assert len(out) <= CAP
    assert len(api(f"query {{ riderOrders(limit: {lim}, offset: {off}) {{ _id }} }}", token=courier)["riderOrders"]) <= CAP
    out = api(f"query {{ restaurantOrders(limit: {lim}, offset: {off}) {{ _id }} }}", token=store_token)["restaurantOrders"]
    assert len(out) <= CAP
    assert len(api(f"query {{ orders(offset: {off}) {{ _id }} }}", token=cust)["orders"]) <= CAP
    args = f"page: {p}, limit: {lim}"
    api(f'query {{ riderEarningsGraph(riderId: "{rider.pk}", {args}) {{ totalCount }} }}', token=courier)
    api(f'query {{ storeEarningsGraph(storeId: "{restaurant.pk}", {args}) {{ totalCount }} }}', token=store_token)
    api(f"query {{ mostOrderedRestaurantsPreview(latitude: 39.5, longitude: 67.6, {args}) {{ __typename }} }}")
    api(f"query {{ nearByRestaurantsPreview(latitude: 39.5, longitude: 67.6, {args}) {{ __typename }} }}")


def test_free_form_inputs_clamp(api, seeded, customer):
    cust = token_for(customer)
    q = ("query($i: SingleUserSupportTicketsInput) "
         "{ getSingleUserSupportTickets(input: $i) { docsCount totalPages currentPage } }")
    for filters in ({"page": 0, "limit": -3}, {"page": "x", "limit": 10**9}, {"page": 10**30, "limit": None}, {}):
        d = api(q, {"i": {"filters": filters}}, token=cust)["getSingleUserSupportTickets"]
        assert d["currentPage"] >= 1 and d["totalPages"] >= 1
    body = api("query($i: TicketMessagesInput!) { getTicketMessages(input: $i) { page } }",
               {"i": {"ticket": "999999", "page": 0, "limit": -1}}, token=cust, expect_errors=True)
    assert body["errors"]  # unknown ticket: a clean error, not a crash


def test_cap_is_respected(api, seeded, customer, rider, store_token):
    cust, courier = token_for(customer), token_for(rider.user)
    assert Order.objects.count() == CAP + 2
    assert len(api("query { orders(offset: 0) { _id } }", token=cust)["orders"]) == CAP
    big = api("query { getUsersPastOrders(page: 1, limit: 1000, offset: 0) { _id } }", token=cust)["getUsersPastOrders"]
    assert len(big) == CAP
    assert len(api("query { riderOrders(limit: 1000) { _id } }", token=courier)["riderOrders"]) == CAP
    assert len(api("query { restaurantOrders(limit: 1000) { _id } }", token=store_token)["restaurantOrders"]) == CAP
    two = api("query { getUsersPastOrders(page: 1, limit: 2, offset: 0) { _id } }", token=cust)["getUsersPastOrders"]
    assert len(two) == 2


def test_office_lists_are_capped_and_stable(api, seeded, zone):
    for i in range(CAP + 2):
        u = User.objects.create_user(username=f"cap-rider-{i}", password="x-pass-123", role=User.Role.RIDER, name=f"R{i:02d}")
        Rider.objects.create(user=u, zone=zone, available=False)
    boss = User.objects.create_user(username="boss", password="x-pass-123", role=User.Role.STAFF, is_staff=True,
                                    is_superuser=True)
    tok = token_for(boss)
    q = "query { officeRiders { _id name } }"
    first = api(q, token=tok)["officeRiders"]
    assert len(first) == CAP
    assert first == api(q, token=tok)["officeRiders"]
    assert len(api("query { officeMerchants { _id } }", token=tok)["officeMerchants"]) <= CAP


def test_migration_adds_the_indexes(db):
    with connection.cursor() as cur:
        cons = connection.introspection.get_constraints(cur, Order._meta.db_table)
        chat = connection.introspection.get_constraints(cur, "orders_chatmessage")
    cols = {tuple(c["columns"]) for c in cons.values() if c["index"]}
    assert ("rider_id", "order_status") in cols
    assert ("restaurant_id", "order_status", "created_at") in cols
    assert ("user_id", "created_at") in cols
    assert ("delivered_at",) in cols
    assert ("order_id", "created_at") in {tuple(c["columns"]) for c in chat.values() if c["index"]}
    assert cons["order_rest_status_created_idx"]["orders"] == ["ASC", "ASC", "DESC"]


@pytest.fixture
def padded(seeded):
    """Pad the table so the planner has a reason to use an index."""
    base = list(Order.objects.all())
    clones = []
    for i in range(400):
        o = copy.copy(base[i % len(base)])
        o.pk = None
        o.order_id = f"PAD{i:05d}"
        clones.append(o)
    Order.objects.bulk_create(clones)
    Order.objects.filter(order_id__startswith="PAD").update(order_status="CANCELLED")  # most orders are finished
    with connection.cursor() as cur:
        cur.execute("ANALYZE orders_order")


@pytest.mark.parametrize("field,status,index", [
    ("user_id", None, "order_user_created_idx"),
    ("rider_id", "DELIVERED", "order_rider_status_idx"),
    ("restaurant_id", "DELIVERED", "order_rest_status_created_idx"),
])
def test_order_queries_use_the_new_indexes(padded, customer, rider, restaurant, field, status, index):
    value = {"user_id": customer.pk, "rider_id": rider.pk, "restaurant_id": restaurant.pk}[field]
    flt = {field: value, **({"order_status": status} if status else {})}
    sql, params = Order.objects.filter(**flt).order_by("-created_at")[:20].query.sql_with_params()
    with transaction.atomic(), connection.cursor() as cur:
        cur.execute("SET LOCAL enable_seqscan = off")  # tiny table: force the choice the index is for
        cur.execute("EXPLAIN " + sql, params)
        plan = "\n".join(r[0] for r in cur.fetchall())
    assert index in plan, plan
