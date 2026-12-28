"""Visits per step of the customer app, counted without knowing whose they are."""
import pytest
from django.contrib.admin.sites import site
from django.test import RequestFactory
from django.utils import timezone

from apps.core.models import FunnelDay

from .contract import operation as op

pytestmark = pytest.mark.django_db


def test_steps_are_counted_per_day_without_sign_in(api):
    for step in ("opened", "opened", "merchant"):
        assert api(op("countStep", "customer"), {"step": step})["countStep"] is True
    day = FunnelDay.objects.get()
    assert day.day == timezone.localdate()
    assert (day.opened, day.merchant, day.ordered) == (2, 1, 0)


@pytest.mark.parametrize("step", ["id", "day", "", "unknown"])
def test_other_words_change_nothing(api, step):
    assert api(op("countStep", "customer"), {"step": step})["countStep"] is False
    assert not FunnelDay.objects.exists()


def test_admin_shows_the_share_and_is_read_only():
    admin = site._registry[FunnelDay]
    assert admin.result(FunnelDay(opened=40, ordered=5)) == "12%"
    assert admin.result(FunnelDay()) == "–"
    request = RequestFactory().get("/")
    assert not admin.has_add_permission(request)
    assert not admin.has_change_permission(request)
    assert not admin.has_delete_permission(request)
