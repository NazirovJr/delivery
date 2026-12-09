"""Price areas: per-area fee, free delivery from a threshold, runs to villages, deliveryQuote."""
from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.gis.geos import Polygon
from django.core.exceptions import ValidationError
from django.utils import timezone

from apps.catalog.models import Coupon
from apps.core.models import DeliveryArea
from apps.core.validators import validate_run_times
from apps.delivery.wallet import rider_earning
from apps.orders import services
from apps.orders.models import OrderStatus

from .conftest import PANJAKENT, token_for
from .test_ord_scheduled import in_
from .test_perf_wallet import deliver

LNG, LAT = PANJAKENT
QUOTE = """query($r: String!, $lat: Float!, $lng: Float!, $t: Float) {
  deliveryQuote(restaurant: $r, latitude: $lat, longitude: $lng, itemsTotal: $t) {
    available fee baseFee freeFrom areaTitle runTimes nextRuns message } }"""


def box(lat, lng, d):
    return Polygon(((lng - d, lat - d), (lng + d, lat - d), (lng + d, lat + d), (lng - d, lat + d), (lng - d, lat - d)), srid=4326)


def make_area(lat=LAT + 0.01, lng=LNG + 0.01, d=0.005, fee=30, **kw):
    return DeliveryArea.objects.create(title=kw.pop("title", "Village"), area=box(lat, lng, d), fee=fee, **kw)


def place(customer, restaurant, menu, qty=3, lat=LAT + 0.01, lng=LNG + 0.01, pickup=False, **kw):
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=pickup,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": qty}],
        address={"latitude": lat, "longitude": lng, "deliveryAddress": "Somewhere"}, **kw)


def hhmm(when):
    return timezone.localtime(when).strftime("%H:%M")


def runs_at(*deltas):
    return sorted({hhmm(in_(**d)) for d in deltas})


# ---------- fee ----------

def test_fee_in_the_area_and_outside(customer, restaurant, menu, config):
    area = make_area(fee=30)
    order = place(customer, restaurant, menu)
    assert order.delivery_charges == Decimal(30) and order.delivery_area == area and order.delivery_subsidy == 0
    outside = place(customer, restaurant, menu, lat=LAT - 0.02, lng=LNG - 0.02)
    assert outside.delivery_charges == config.delivery_rate and outside.delivery_area is None


def test_inactive_area_is_ignored(customer, restaurant, menu, config):
    make_area(is_active=False)
    assert place(customer, restaurant, menu).delivery_charges == config.delivery_rate


def test_overlap_lowest_sort_order_then_smaller(customer, restaurant, menu, config):
    make_area(title="Big", d=0.01, fee=50, sort_order=1)
    make_area(title="Small", d=0.002, fee=40, sort_order=1)
    assert place(customer, restaurant, menu).delivery_area.title == "Small"
    make_area(title="First", d=0.01, fee=20, sort_order=0)
    assert place(customer, restaurant, menu).delivery_area.title == "First"


def test_area_fee_replaces_per_km_rule(customer, restaurant, menu, config):
    config.cost_type = "perKM"
    config.save()
    assert place(customer, restaurant, menu).delivery_charges > 0
    make_area(fee=12)
    assert place(customer, restaurant, menu).delivery_charges == Decimal(12)


def test_pickup_has_no_fee_and_no_area(customer, restaurant, menu, config):
    make_area()
    order = place(customer, restaurant, menu, pickup=True)
    assert order.delivery_charges == 0 and order.delivery_subsidy == 0 and order.delivery_area is None


# ---------- free delivery ----------

def test_global_threshold(customer, restaurant, menu, config):
    config.free_delivery_from = Decimal(100)
    config.save()
    cheap = place(customer, restaurant, menu, qty=3)  # 75
    assert cheap.delivery_charges == config.delivery_rate and cheap.delivery_subsidy == 0
    free = place(customer, restaurant, menu, qty=4)  # 100
    assert free.delivery_charges == 0 and free.delivery_subsidy == config.delivery_rate
    assert free.order_amount == free.items_total


def test_area_threshold_overrides_global(customer, restaurant, menu, config):
    config.free_delivery_from = Decimal(500)
    config.save()
    make_area(fee=30, free_delivery_from=Decimal(75))
    order = place(customer, restaurant, menu, qty=3)
    assert order.delivery_charges == 0 and order.delivery_subsidy == Decimal(30)
    DeliveryArea.objects.update(free_delivery_from=None)  # no own threshold: the global one applies
    assert place(customer, restaurant, menu, qty=3).delivery_charges == Decimal(30)


def test_threshold_counts_the_discounted_total(customer, restaurant, menu, config):
    Coupon.objects.create(title="half", discount=50)
    config.free_delivery_from = Decimal(75)
    config.save()
    order = place(customer, restaurant, menu, qty=3, coupon_code="half")
    assert order.delivery_charges == config.delivery_rate


def test_courier_earns_as_for_a_paid_delivery(customer, restaurant, menu, rider, config):
    config.rider_share_of_delivery_fee = Decimal(80)
    config.free_delivery_from = Decimal(1)
    config.save()
    order = deliver(customer, restaurant, menu, rider)
    assert order.order_status == OrderStatus.DELIVERED
    assert order.delivery_charges == 0 and order.delivery_subsidy == config.delivery_rate
    assert rider_earning(order, config) == config.delivery_rate * Decimal("0.8")


# ---------- runs ----------

def test_run_is_assigned_automatically(customer, restaurant, menu, config):
    make_area(run_times=runs_at({"hours": 3}, {"hours": 6}))
    order = place(customer, restaurant, menu)
    assert hhmm(order.scheduled_for) == hhmm(in_(hours=3)) and order.expected_time == order.scheduled_for
    assert timezone.now() + timedelta(minutes=60) <= order.scheduled_for <= in_(hours=3, minutes=1)


def test_too_close_run_is_skipped(customer, restaurant, menu, config):
    make_area(run_times=runs_at({"minutes": 50}, {"hours": 5}))  # a run needs delivery_time 30 + 30 = 60 minutes
    assert hhmm(place(customer, restaurant, menu).scheduled_for) == hhmm(in_(hours=5))


def test_run_for_tomorrow_when_today_passed(customer, restaurant, menu, config):
    make_area(run_times=runs_at({"minutes": -30}))
    assert place(customer, restaurant, menu).scheduled_for - timezone.now() > timedelta(hours=23)


def test_chosen_time_must_be_a_run(customer, restaurant, menu, config):
    area = make_area(run_times=runs_at({"hours": 3}))
    with pytest.raises(services.OrderError, match=hhmm(in_(hours=3))):
        place(customer, restaurant, menu, scheduled_for=in_(hours=4))
    when = services.next_runs(area, restaurant)[0]
    assert place(customer, restaurant, menu, scheduled_for=when).scheduled_for == when


def test_pickup_ignores_runs(customer, restaurant, menu, config):
    make_area(run_times=runs_at({"hours": 3}))
    assert place(customer, restaurant, menu, pickup=True).scheduled_for is None


def test_outside_the_area_no_runs(customer, restaurant, menu, config):
    make_area(run_times=runs_at({"hours": 3}))
    assert place(customer, restaurant, menu, lat=LAT - 0.02, lng=LNG - 0.02).scheduled_for is None


def test_merchant_must_be_open_when_cooking_starts(customer, restaurant, menu, config):
    run = in_(hours=3)
    make_area(run_times=[hhmm(run)])
    arrive = timezone.localtime(run)
    # open from the arrival minute only: the food would have to be cooked before opening
    restaurant.opening_times = [{"day": services.DAYS[arrive.weekday()], "times": [
        {"startTime": [f"{arrive.hour:02d}", f"{arrive.minute:02d}"], "endTime": ["23", "59"]}]}]
    restaurant.save()
    with pytest.raises(services.OrderError):
        place(customer, restaurant, menu)
    restaurant.opening_times = []
    restaurant.save()
    with pytest.raises(services.OrderError):
        place(customer, restaurant, menu)


# ---------- validation ----------

@pytest.mark.parametrize("value", [["9:00"], ["24:00"], ["10:00", "09:00"], ["09:00", "09:00"], "09:00", [900]])
def test_bad_run_times(value):
    with pytest.raises(ValidationError):
        validate_run_times(value)


def test_good_run_times():
    validate_run_times([])
    validate_run_times(["06:30", "15:00"])


# ---------- GraphQL ----------

def quote(api, restaurant, lat=LAT + 0.01, lng=LNG + 0.01, total=None):
    return api(QUOTE, {"r": str(restaurant.pk), "lat": lat, "lng": lng, "t": total})["deliveryQuote"]


def test_quote_without_area(api, restaurant, config):
    assert quote(api, restaurant) == {
        "available": True, "fee": 10.0, "baseFee": 10.0, "freeFrom": None, "areaTitle": None,
        "runTimes": [], "nextRuns": [], "message": None}


def test_quote_matches_place_order(api, customer, restaurant, menu, config):
    config.free_delivery_from = Decimal(500)
    config.save()
    make_area(fee=30, free_delivery_from=Decimal(75), run_times=runs_at({"hours": 3}, {"hours": 5}))
    paid = quote(api, restaurant, total=50)
    assert (paid["fee"], paid["baseFee"], paid["freeFrom"], paid["areaTitle"]) == (30.0, 30.0, 75.0, "Village")
    free = quote(api, restaurant, total=75)
    assert free["fee"] == 0.0 and free["baseFee"] == 30.0
    assert len(free["nextRuns"]) >= 2 and len(free["runTimes"]) == 2
    order = place(customer, restaurant, menu, qty=3)
    assert float(order.delivery_charges) == free["fee"]
    assert float(order.delivery_charges + order.delivery_subsidy) == free["baseFee"]
    assert order.scheduled_for.isoformat() == free["nextRuns"][0]


def test_quote_outside_the_zone(api, restaurant, config):
    r = quote(api, restaurant, lat=0, lng=0)
    assert r["available"] is False and r["fee"] is None and r["message"]


def test_quote_errors(api, restaurant, config):
    assert api(QUOTE, {"r": "999999", "lat": LAT, "lng": LNG}, expect_errors=True)["errors"]
    assert api(QUOTE, {"r": str(restaurant.pk), "lat": 99, "lng": LNG}, expect_errors=True)["errors"]


def test_order_exposes_subsidy_and_area(api, customer, restaurant, menu, config):
    config.free_delivery_from = Decimal(1)
    config.save()
    make_area(title="Shing", fee=30)
    order = place(customer, restaurant, menu)
    data = api("query($id: String!) { order(id: $id) { deliveryCharges deliverySubsidy deliveryAreaTitle } }",
               {"id": str(order.pk)}, token=token_for(customer))["order"]
    assert data == {"deliveryCharges": 0.0, "deliverySubsidy": 30.0, "deliveryAreaTitle": "Shing"}


def test_configuration_exposes_threshold(api, config):
    q = "{ configuration { freeDeliveryFrom } }"
    assert api(q)["configuration"]["freeDeliveryFrom"] is None
    config.free_delivery_from = Decimal(120)
    config.save()
    assert api(q)["configuration"]["freeDeliveryFrom"] == 120.0
