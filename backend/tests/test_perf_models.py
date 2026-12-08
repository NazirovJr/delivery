"""PERF-5: money snapshots, payment status, tip cap, night windows, order counter, PROTECT, FSM guard, validators."""
import importlib
from datetime import datetime
from decimal import Decimal

import pytest
from django.apps import apps as django_apps
from django.core.exceptions import ValidationError
from django.db.models import ProtectedError
from django.utils import timezone

from apps.accounts.models import User
from apps.api import serializers as S
from apps.catalog.models import Coupon, Restaurant, Variation
from apps.core.models import Configuration, Zone
from apps.delivery.models import Rider
from apps.orders import services
from apps.orders.models import Order, OrderItem, OrderStatus, PaymentStatus

from .conftest import PANJAKENT, token_for
from .contract import operation as op
from .test_office import accepted, make_rider
from .test_ord_concurrency import race
from .test_ord_place_idempotency import variables

ADDRESS = {"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"}


def order_with(customer, restaurant, menu, **kw):
    return services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False, address=ADDRESS,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": kw.pop("qty", 1)}], **kw)


# ---------- 1. Decimal snapshots ----------

@pytest.mark.django_db
def test_snapshot_totals_are_exact_decimals(customer, restaurant, menu):
    Variation.objects.filter(pk=menu["variation"].pk).update(price=Decimal("0.10"))
    restaurant.minimum_order = 0
    restaurant.save()
    order = order_with(customer, restaurant, menu, qty=3)
    order.refresh_from_db()
    assert order.items_total == Decimal("0.30")  # a float sum would give 0.30000000000000004
    item = order.items.get()
    assert item.unit_price == Decimal("0.10")
    assert item.variation["price"] == "0.10" and item.variation["discounted"] == "0.00"
    assert S.order_item(item)["variation"]["price"] == 0.1  # the API still returns Float


@pytest.mark.django_db
def test_snapshot_addon_prices_are_strings(customer, restaurant, menu):
    services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False, address=ADDRESS,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1,
                      "addons": [{"_id": menu["addon"].pk, "options": [menu["option"].pk]}]}])
    item = OrderItem.objects.get()
    assert item.addons[0]["options"][0]["price"] == "5.00"
    assert S.order_item(item)["addons"][0]["options"][0]["price"] == 5.0


@pytest.mark.django_db
def test_old_float_snapshots_are_still_readable(customer, restaurant, menu):
    order = order_with(customer, restaurant, menu)
    item = order.items.get()
    item.variation = {"_id": "1", "title": "Portion", "price": 25.5, "discounted": 0.0}
    item.addons = [{"_id": "2", "title": "Salad", "options": [{"_id": "3", "title": "x", "price": 5.25}]}]
    item.save()
    out = S.order_item(OrderItem.objects.get(pk=item.pk))
    assert out["variation"]["price"] == 25.5 and out["variation"]["discounted"] == 0.0
    assert out["addons"][0]["options"][0]["price"] == 5.25


# ---------- 2. payment_status ----------

@pytest.mark.django_db
def test_payment_status_migration_normalises_strays(customer, restaurant, menu):
    ids = []
    for i, raw in enumerate(["paid", " PAID ", "cash", "", "PENDING", "PAID"]):
        o = order_with(customer, restaurant, menu)
        Order.objects.filter(pk=o.pk).update(payment_status=raw)
        ids.append(o.pk)
    mod = importlib.import_module("apps.orders.migrations.0007_normalise_payment_status")
    mod.normalise(django_apps, None)
    got = list(Order.objects.filter(pk__in=ids).order_by("pk").values_list("payment_status", flat=True))
    assert got == ["PAID", "PAID", "PENDING", "PENDING", "PENDING", "PAID"]


@pytest.mark.django_db
def test_payment_status_choices(customer, restaurant, menu):
    order = order_with(customer, restaurant, menu)
    assert order.payment_status == PaymentStatus.PENDING
    with pytest.raises(ValidationError):
        Order(payment_status="paid-ish").clean_fields(exclude=[f.name for f in Order._meta.fields
                                                               if f.name != "payment_status"])


# ---------- 3. tip cap ----------

@pytest.mark.django_db
def test_tip_cap(customer, restaurant, menu):
    assert order_with(customer, restaurant, menu, tipping=1000).tipping == Decimal("1000.00")
    with pytest.raises(services.OrderError) as e:
        order_with(customer, restaurant, menu, tipping=1000.01)
    assert "1000" in str(e.value)
    for bad in (float("nan"), float("inf")):
        with pytest.raises(services.OrderError):
            order_with(customer, restaurant, menu, tipping=bad)
    assert Order.objects.count() == 1


@pytest.mark.django_db
def test_tip_cap_is_a_clean_api_error(api, customer, restaurant, menu):
    v = variables(restaurant, menu)
    v["tipping"] = 5000
    body = api(op("placeOrder", "customer"), v, token=token_for(customer), expect_errors=True)
    assert body["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
    assert not Order.objects.exists()


# ---------- 4. is_open ----------

def at(day, hour, minute=0):
    """2026-12-07 is a Monday."""
    return timezone.make_aware(datetime(2026, 12, 7 + day, hour, minute))


def shop(day, start, end):
    return Restaurant(opening_times=[{"day": day, "times": [{"startTime": start, "endTime": end}]}])


def test_is_open_same_day():
    r = shop("TUE", ["09", "00"], ["18", "00"])
    assert not services.is_open(r, at(1, 8, 59))
    assert services.is_open(r, at(1, 9, 0))
    assert services.is_open(r, at(1, 12))
    assert services.is_open(r, at(1, 18, 0))
    assert not services.is_open(r, at(1, 18, 1))
    assert not services.is_open(r, at(0, 12))  # Monday: no window


def test_is_open_across_midnight_and_spill():
    r = shop("MON", ["22", "00"], ["02", "00"])
    assert not services.is_open(r, at(0, 21, 59))
    assert services.is_open(r, at(0, 22, 0))
    assert services.is_open(r, at(0, 23, 59))
    assert services.is_open(r, at(1, 0, 0))  # Tuesday, still Monday's window
    assert services.is_open(r, at(1, 2, 0))
    assert not services.is_open(r, at(1, 2, 1))
    assert not services.is_open(r, at(1, 23))  # Tuesday evening: no window
    assert not services.is_open(r, at(0, 1))  # Monday 01:00: Sunday has no window


def test_is_open_sunday_window_spills_into_monday():
    r = shop("SUN", ["20", "00"], ["03", "00"])
    assert services.is_open(r, at(0, 2))  # Monday 02:00
    assert not services.is_open(r, at(0, 3, 1))


# ---------- 5. order counter ----------

@pytest.mark.django_db
def test_order_numbers_are_sequential_and_not_reused(customer, restaurant, menu):
    a, b = (order_with(customer, restaurant, menu) for _ in range(2))
    assert a.order_id == f"DS-{restaurant.pk}-00001" and b.order_id == f"DS-{restaurant.pk}-00002"
    b.delete()
    c = order_with(customer, restaurant, menu)
    assert c.order_id == f"DS-{restaurant.pk}-00003"
    assert Restaurant.objects.get(pk=restaurant.pk).order_seq == 3


@pytest.mark.django_db(transaction=True)
def test_order_numbers_are_unique_under_a_race(customer, restaurant, menu):
    n = 6
    res = race(*[lambda: order_with(customer, restaurant, menu).order_id] * n)
    assert all(e is None for _, e in res), [e for _, e in res if e]
    ids = sorted(r for r, _ in res)
    assert ids == [f"DS-{restaurant.pk}-{i:05d}" for i in range(1, n + 1)]
    assert Restaurant.objects.get(pk=restaurant.pk).order_seq == n


# ---------- 6. PROTECT ----------

@pytest.mark.django_db
def test_rider_with_orders_cannot_be_deleted(zone, restaurant, customer, store_user):
    rider = make_rider(zone, "r1")
    order = accepted(customer, restaurant, store_user)
    services.staff_assign(order.pk, rider, None)
    with pytest.raises(ProtectedError):
        rider.delete()
    with pytest.raises(ProtectedError):
        rider.user.delete()
    assert Order.objects.filter(rider=rider).exists()


@pytest.mark.django_db
def test_rider_user_cannot_be_deleted_while_the_profile_exists(zone):
    rider = make_rider(zone, "r2")
    with pytest.raises(ProtectedError):
        rider.user.delete()
    rider.delete()  # no orders: fine
    rider.user.delete()


@pytest.mark.django_db
def test_admin_delete_pages_do_not_crash(client, zone, restaurant, customer, store_user):
    rider = make_rider(zone, "r3")
    order = accepted(customer, restaurant, store_user)
    services.staff_assign(order.pk, rider, None)
    boss = User.objects.create_superuser("boss", password="x", role="staff")
    client.force_login(boss)
    for url in (f"/admin/delivery/rider/{rider.pk}/delete/", f"/admin/accounts/user/{rider.user_id}/delete/",
                f"/admin/accounts/user/{customer.pk}/delete/"):
        assert client.get(url).status_code == 200, url
        assert client.post(url, {"post": "yes"}).status_code == 200, url
    assert Rider.objects.filter(pk=rider.pk).exists() and User.objects.filter(pk=customer.pk).exists()


@pytest.mark.django_db
def test_customer_deactivate_still_works(api, customer, restaurant, menu):
    order_with(customer, restaurant, menu)
    api("mutation { Deactivate(isActive: false, email: \"x\") { isActive } }", token=token_for(customer))
    customer.refresh_from_db()
    assert not customer.is_active and Order.objects.filter(user=customer).exists()


# ---------- 7. FSM protection ----------

@pytest.mark.django_db
def test_order_status_cannot_be_assigned_directly(customer, restaurant, menu, store_user):
    order = order_with(customer, restaurant, menu)
    with pytest.raises(AttributeError):
        order.order_status = OrderStatus.DELIVERED
    order.refresh_from_db()  # the mixin lets refresh through
    assert order.order_status == OrderStatus.PENDING
    services.merchant_accept(order.pk, restaurant, store_user, 10)
    order.refresh_from_db()
    assert order.order_status == OrderStatus.ACCEPTED
    assert Order.objects.filter(pk=order.pk).update(order_status=OrderStatus.CANCELLED) == 1


# ---------- 8. validators ----------

def test_percentages_are_bounded():
    for bad in (-1, 100.01):
        with pytest.raises(ValidationError):
            Zone(title="z", tax=bad).clean_fields(exclude=["area"])
        with pytest.raises(ValidationError):
            Configuration(default_commission_rate=bad).clean_fields()
        with pytest.raises(ValidationError):
            Coupon(title="c", discount=bad).clean_fields(exclude=["restaurant"])
    Zone(title="z", tax=100).clean_fields(exclude=["area"])


def test_money_cannot_be_negative():
    with pytest.raises(ValidationError):
        Configuration(delivery_rate=-1).clean_fields()
    with pytest.raises(ValidationError):
        Restaurant(minimum_order=-5).clean_fields(exclude=[f.name for f in Restaurant._meta.fields
                                                           if f.name != "minimum_order"])


def test_restaurant_json_shapes(restaurant):
    restaurant.clean()
    for bad in ({}, [{"day": "FUNDAY", "times": []}], [{"day": "MON", "times": [{"startTime": ["25", "00"],
                                                                                  "endTime": ["01", "00"]}]}],
                [{"day": "MON", "times": [{"startTime": "09:00", "endTime": ["10", "00"]}]}]):
        restaurant.opening_times = bad
        with pytest.raises(ValidationError) as e:
            restaurant.clean()
        assert "opening_times" in e.value.message_dict
    restaurant.opening_times = []
    restaurant.business_details = {"bank": 5}
    with pytest.raises(ValidationError) as e:
        restaurant.clean()
    assert "business_details" in e.value.message_dict


@pytest.mark.django_db
def test_rider_json_shapes(rider):
    rider.clean()
    rider.work_schedule = [{"day": "MON", "enabled": "yes", "slots": []}]
    rider.license_details = ["x"]
    with pytest.raises(ValidationError) as e:
        rider.clean()
    assert {"work_schedule", "license_details"} <= set(e.value.message_dict)
    rider.work_schedule = [{"day": "MON", "enabled": True, "slots": [{"startTime": "09:00", "endTime": "22:00"}]}]
    rider.license_details = {"number": "A1"}
    rider.clean()
