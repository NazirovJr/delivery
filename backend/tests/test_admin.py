"""Every back-office page renders for a superuser."""
from datetime import timedelta

import pytest
from django.contrib import admin
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User


@pytest.mark.parametrize("view", ["changelist", "add"])
def test_admin_pages_render(client, restaurant, menu, rider, customer, view):
    from apps.orders import services

    from .conftest import PANJAKENT

    services.place_order(customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
                         order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
                         address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    boss = User.objects.create_superuser("boss", password="x", role="staff")
    client.force_login(boss)
    for model, model_admin in admin.site._registry.items():
        meta = model._meta
        url = reverse(f"admin:{meta.app_label}_{meta.model_name}_{view}")
        if view == "add" and not model_admin.has_add_permission(type("R", (), {"user": boss})()):
            continue
        r = client.get(url)
        assert r.status_code == 200, (url, r.status_code)
        if view == "changelist":
            obj = model.objects.first()
            if obj is not None:
                r = client.get(reverse(f"admin:{meta.app_label}_{meta.model_name}_change", args=[obj.pk]))
                assert r.status_code == 200, (meta.model_name, r.status_code)


def test_legal_pages(client, db, settings):
    settings.PUBLIC_BASE_URL = "https://api.example.tj"
    ru = client.get("/terms?lang=ru").content.decode()
    tg = client.get("/privacy", HTTP_ACCEPT_LANGUAGE="tg").content.decode()
    assert "Условия использования" in ru and "Сиёсати махфият" in tg
    assert client.get("/privacy?lang=ru").status_code == 200
    from apps.api.resolvers.config import _site_url

    assert _site_url("terms") == "https://api.example.tj/terms"


def test_dashboard_shows_late_orders_and_cash(client, restaurant, menu, rider, customer, config):
    from datetime import timedelta

    from django.utils import timezone

    from apps.orders import services

    from .conftest import PANJAKENT

    def place():
        return services.place_order(
            customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
            order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
            address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})

    late = place()
    services.merchant_accept(late.pk, restaurant, None, 10)
    late.__class__.objects.filter(pk=late.pk).update(accepted_at=timezone.now() - timedelta(minutes=12))
    done = place()
    services.merchant_accept(done.pk, restaurant, None, 10)
    services.rider_take(done.pk, rider, rider.user)
    services.rider_set_status(done.pk, rider, rider.user, "PICKED")
    services.rider_set_status(done.pk, rider, rider.user, "DELIVERED")

    client.force_login(User.objects.create_superuser("boss", password="x", role="staff"))
    page = client.get(reverse("admin:index"), HTTP_ACCEPT_LANGUAGE="ru").content.decode()
    assert late.order_id in page and "12 мин" in page          # waiting for a courier
    assert rider.user.name in page                              # holds the cash of the delivered order


def test_unassigned_alert_texts_the_office(restaurant, menu, rider, customer, config):
    from apps.accounts.sms import ConsoleSender
    from apps.orders import services, tasks

    from .conftest import PANJAKENT

    config.dispatcher_phone = "+992920000000"
    config.save()
    o = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    services.merchant_accept(o.pk, restaurant, None, 10)
    o.__class__.objects.filter(pk=o.pk).update(accepted_at=timezone.now() - timedelta(minutes=10))
    assert tasks.unassigned_alert_task(o.pk) == "sent"
    assert ConsoleSender.sent[-1][0] == "+992920000000" and o.order_id in ConsoleSender.sent[-1][1]
    services.rider_take(o.pk, rider, rider.user)
    assert tasks.unassigned_alert_task(o.pk) == "skipped"


def test_money_report_and_csv(client, restaurant, menu, rider, customer, config):
    from apps.orders import services

    from .conftest import PANJAKENT

    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 2}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    services.merchant_accept(order.pk, restaurant, None, 10)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    order.refresh_from_db()

    from apps.delivery.wallet import restaurant_wallet, rider_wallet

    client.force_login(User.objects.create_superuser("boss", password="x", role="staff"))
    url = reverse("money_report")
    page = client.get(url, HTTP_ACCEPT_LANGUAGE="ru").content.decode()
    owed = f"{restaurant_wallet(restaurant)['total']:.2f}"
    earned = f"{rider_wallet(rider)['total']:.2f}"
    assert "Денежный отчёт" in page and restaurant.name in page and rider.user.name in page
    assert owed in page and earned in page                 # same numbers as the apps' wallets

    csv_text = client.get(url, {"download": "merchants"}).content.decode("utf-8-sig")
    header, row = csv_text.strip().splitlines()
    assert row.split(";")[0] == restaurant.name and row.split(";")[-1] == owed.replace(".", ",")

    old = client.get(url, {"from": "2020-01-01", "to": "2020-01-31"}).content.decode()
    assert restaurant.name not in old                       # outside the period

    client.logout()
    assert client.get(url).status_code == 302               # office staff only


def test_full_demo_data(db, client):
    from django.core.management import call_command

    from apps.catalog.models import Restaurant, Review
    from apps.delivery.models import Rider
    from apps.orders.models import Order

    call_command("seed_demo", "--full", stdout=open("/dev/null", "w"))
    orders = Order.objects.count()
    assert Restaurant.objects.filter(is_active=True).count() == 8  # 7 shops and the errands merchant
    assert Rider.objects.count() == 3
    assert orders > 30 and Order.objects.filter(order_status="DELIVERED").count() > 25
    assert Review.objects.exists()
    pizza = Restaurant.objects.get(slug="pizza-zarafshon")
    assert pizza.name_tg == "Питсаи «Зарафшон»" and pizza.opening_times[0]["times"][0]["startTime"] == ["10", "00"]

    call_command("seed_demo", "--full", stdout=open("/dev/null", "w"))  # safe to run again
    assert Restaurant.objects.count() == 8 and Order.objects.count() == orders

    client.force_login(User.objects.get(username="admin"))
    page = client.get(reverse("money_report"), {"from": "2000-01-01"}, HTTP_ACCEPT_LANGUAGE="ru").content.decode()
    assert "Пицца «Зарафшон»" in page and "Сухроб" in page


def test_refund_lowers_merchant_share_and_roles(client, restaurant, menu, rider, customer, config):
    from django.contrib.auth.models import Group
    from django.core.management import call_command
    from django.utils import timezone

    from apps.core.reports import build
    from apps.delivery.wallet import restaurant_wallet
    from apps.orders import services
    from apps.orders.models import Refund

    from .conftest import PANJAKENT

    call_command("migrate", verbosity=0)  # post_migrate creates the office roles
    assert {"Диспетчер", "Бухгалтер", "Поддержка", "Контент-менеджер"} <= set(Group.objects.values_list("name", flat=True))
    accountant = Group.objects.get(name="Бухгалтер")
    assert accountant.permissions.filter(codename="add_refund").exists()

    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 2}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    services.merchant_accept(order.pk, restaurant, None, 10)
    services.rider_take(order.pk, rider, rider.user)
    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    order.refresh_from_db()
    day = timezone.localdate(order.delivered_at)
    before = restaurant_wallet(restaurant)["total"]
    platform_before = build(day, day)["total"]["platform"]

    # an accountant (not superuser) records a refund on the order page
    clerk = User.objects.create_user("clerk", password="x", role="staff", is_staff=True)
    clerk.groups.add(accountant)
    client.force_login(clerk)
    add = reverse("admin:orders_refund_add")
    assert client.get(add).status_code == 200
    bad = client.post(add, {"order": order.pk, "amount": "9999", "charged_to": "merchant", "reason": "x"})
    assert bad.status_code == 200 and not Refund.objects.exists()            # more than the order total
    client.post(add, {"order": order.pk, "amount": "10", "charged_to": "merchant", "reason": "Нет хлеба в заказе"})
    refund = Refund.objects.get(order=order)
    assert refund.created_by == clerk and refund.amount == 10

    assert restaurant_wallet(restaurant)["total"] == before - 10
    t = build(day, day)["total"]
    assert t["refunds"] == 10 and t["platform"] == platform_before          # merchant pays, platform unchanged
    assert client.get(reverse("money_report")).status_code == 200            # accountant may see the report

    support = User.objects.create_user("helper", password="x", role="staff", is_staff=True)
    support.groups.add(Group.objects.get(name="Контент-менеджер"))
    client.force_login(support)
    assert client.get(reverse("money_report")).status_code == 403          # content manager may not


def test_courier_map_and_report_charts(client, restaurant, menu, rider, customer, config):
    from django.contrib.auth.models import Group
    from django.contrib.gis.geos import Point
    from django.core.management import call_command

    from apps.orders import services

    from .conftest import PANJAKENT

    order = services.place_order(
        customer, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": menu["food"].pk, "variation": menu["variation"].pk, "quantity": 1}],
        address={"latitude": PANJAKENT[1], "longitude": PANJAKENT[0], "deliveryAddress": "x"})
    services.merchant_accept(order.pk, restaurant, None, 10)
    services.rider_take(order.pk, rider, rider.user)
    rider.location = Point(*PANJAKENT, srid=4326)
    rider.save()

    call_command("migrate", verbosity=0)
    dispatcher = User.objects.create_user("disp", password="x", role="staff", is_staff=True)
    dispatcher.groups.add(Group.objects.get(name="Диспетчер"))
    client.force_login(dispatcher)
    assert "Курьеры на карте" in client.get(reverse("courier_map"), HTTP_ACCEPT_LANGUAGE="ru").content.decode()
    data = client.get(reverse("courier_map_data")).json()
    assert data["riders"][0]["name"] == rider.user.name and data["riders"][0]["orders"]
    assert data["riders"][0]["stale"]                          # never sent a fresh position
    assert data["merchants"][0]["name"] == restaurant.name

    content = User.objects.create_user("content", password="x", role="staff", is_staff=True)
    content.groups.add(Group.objects.get(name="Контент-менеджер"))
    client.force_login(content)
    assert client.get(reverse("courier_map_data")).status_code == 403

    services.rider_set_status(order.pk, rider, rider.user, "PICKED")
    services.rider_set_status(order.pk, rider, rider.user, "DELIVERED")
    client.force_login(User.objects.create_superuser("boss", password="x", role="staff"))
    page = client.get(reverse("money_report"), HTTP_ACCEPT_LANGUAGE="ru").content.decode()
    assert "Доставлено заказов по дням" in page and page.count('class="chart-mark"') >= 2
