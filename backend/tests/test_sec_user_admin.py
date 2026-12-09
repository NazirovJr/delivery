"""The «Поддержка» role edits customers, not access: no self-promotion, no touching office accounts."""
import pytest
from auditlog.models import LogEntry
from django.contrib.auth.models import Group
from django.urls import reverse

from apps.accounts.models import User
from apps.core.roles import ensure_roles


@pytest.fixture
def support(client, db):
    ensure_roles()
    u = User.objects.create_user("sup", password="x", is_staff=True, role="staff")
    u.groups.add(Group.objects.get(name="Поддержка"))
    client.force_login(u)
    return u


def change_url(user):
    return reverse("admin:accounts_user_change", args=[user.pk])


def password_url(user):
    return reverse("admin:auth_user_password_change", args=[user.pk])


def form(user, **over):
    data = {"username": user.username, "name": user.name, "role": user.role, "is_active": "on",
            "notification_token": "", "is_order_notification": "on", "is_offer_notification": "on",
            "addresses-TOTAL_FORMS": "0", "addresses-INITIAL_FORMS": "0"}
    return {**data, **over}


def test_support_cannot_promote_or_change_phone(client, support, customer):
    r = client.post(change_url(customer), form(customer, name="Renamed", is_superuser="on", is_staff="on",
                                               phone="+992900009999"))
    assert r.status_code == 302
    customer.refresh_from_db()
    assert customer.name == "Renamed"
    assert not customer.is_superuser and not customer.is_staff
    assert customer.phone == "+992900000030"


def test_support_cannot_edit_office_accounts(client, support):
    boss = User.objects.create_superuser("boss", password="x", role="staff")
    colleague = User.objects.create_user("col", password="x", is_staff=True)
    for target in (boss, colleague):
        assert client.post(change_url(target), form(target, name="Hacked")).status_code == 403
        assert client.get(password_url(target)).status_code == 403
        assert client.post(password_url(target), {"password1": "Zx-9143-pass", "password2": "Zx-9143-pass"}
                           ).status_code == 403
        target.refresh_from_db()
        assert target.name != "Hacked" and not target.check_password("Zx-9143-pass")


def test_customer_edit_is_audited(client, support, customer):
    client.post(change_url(customer), form(customer, name="Audited"))
    entry = LogEntry.objects.get_for_object(customer).latest("timestamp")
    assert "name" in entry.changes_dict
    assert "password" not in entry.changes_dict


def test_superuser_still_grants_staff(client, customer):
    client.force_login(User.objects.create_superuser("boss", password="x", role="staff"))
    r = client.post(change_url(customer), form(customer, is_staff="on"))
    assert r.status_code == 302
    customer.refresh_from_db()
    assert customer.is_staff
