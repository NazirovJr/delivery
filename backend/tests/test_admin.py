"""Every back-office page renders for a superuser."""
import pytest
from django.contrib import admin
from django.urls import reverse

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
