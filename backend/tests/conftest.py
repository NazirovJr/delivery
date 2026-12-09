import json

import pytest
from django.contrib.gis.geos import Point, Polygon
from django.core.cache import cache
from django.test import Client

from apps.accounts.models import User
from apps.api.auth import issue_token
from apps.catalog.models import Addon, Category, Food, Option, Restaurant, Variation
from apps.core.models import Configuration, Zone
from apps.delivery.models import Rider

PANJAKENT = (67.6093, 39.4952)  # lng, lat


@pytest.fixture(autouse=True)
def _settings(settings):
    settings.REDIS_URL = ""
    settings.SMS_BACKEND = "console"
    settings.PUSH_BACKEND = "console"
    settings.DEMO_MODE = True  # tests seed the demo data
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.JWT_SECRET = "test-secret-key-that-is-long-enough-for-hs256"
    cache.clear()  # sign-in failure counters must not leak between tests


class Api:
    def __init__(self):
        self.client = Client()

    def __call__(self, query, variables=None, token=None, expect_errors=False, ip=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"} if token else {}
        if ip:
            headers["REMOTE_ADDR"] = ip
        r = self.client.post("/graphql", data=json.dumps({"query": query, "variables": variables or {}}),
                             content_type="application/json", **headers)
        body = r.json()
        if not expect_errors:
            assert not body.get("errors"), body.get("errors")
        return body if expect_errors else body["data"]


@pytest.fixture
def api():
    return Api()


@pytest.fixture
def zone(db):
    lng, lat = PANJAKENT
    d = 0.05
    return Zone.objects.create(
        title="Panjakent",
        area=Polygon(((lng - d, lat - d), (lng + d, lat - d), (lng + d, lat + d), (lng - d, lat + d), (lng - d, lat - d)), srid=4326),
    )


@pytest.fixture
def config(db):
    c = Configuration.get()
    c.delivery_rate = 10
    c.cost_type = Configuration.CostType.FIXED
    c.save()
    return c


@pytest.fixture
def store_user(db):
    u = User.objects.create_user(username="osh-markazi", password="secret-pass-1", role=User.Role.STORE, name="Owner")
    return u


@pytest.fixture
def restaurant(zone, store_user, config):
    r = Restaurant.objects.create(
        name="Oshkhona Markazi", slug="oshkhona-markazi", address="Rudaki 1", location=Point(*PANJAKENT, srid=4326),
        zone=zone, is_active=True, tax=0, minimum_order=20, delivery_time=30, phone="+992900000010",
        opening_times=[{"day": d, "times": [{"startTime": ["00", "00"], "endTime": ["23", "59"]}]}
                       for d in ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]],
    )
    r.staff.add(store_user)
    cat = Category.objects.create(restaurant=r, title="Osh")
    food = Food.objects.create(category=cat, title="Osh plov", description="Rice, carrot, lamb")
    v = Variation.objects.create(food=food, title="Portion", price=25)
    sauce = Addon.objects.create(restaurant=r, title="Salad", quantity_minimum=0, quantity_maximum=2)
    o1 = Option.objects.create(restaurant=r, title="Achichuk", price=5)
    sauce.options.add(o1)
    v.addons.add(sauce)
    return r


@pytest.fixture
def menu(restaurant):
    food = Food.objects.get(category__restaurant=restaurant)
    v = food.variations.first()
    addon = v.addons.first()
    return {"food": food, "variation": v, "addon": addon, "option": addon.options.first()}


@pytest.fixture
def rider(zone):
    u = User.objects.create_user(username="rider1", password="rider-pass-1", role=User.Role.RIDER, name="Farrukh",
                                 phone="+992900000020")
    return Rider.objects.create(user=u, zone=zone, available=True)


@pytest.fixture
def customer(db):
    return User.objects.create(username="+992900000030", phone="+992900000030", name="Malika",
                               phone_is_verified=True, role=User.Role.CUSTOMER)


def token_for(user, **extra):
    """An access token; staff get the office claim unless a test says otherwise."""
    if user.is_staff:
        extra.setdefault("office", True)
    return issue_token(user, **extra)[0]
