"""Order side effects run in Celery and never break the request that committed the order."""
import json
from unittest import mock

import pytest
from django.contrib.auth.models import Group, Permission

from apps.accounts import push
from apps.accounts.models import User
from apps.orders import events
from apps.orders.models import Order

from .test_office import place


@pytest.fixture(autouse=True)
def _commit_now(monkeypatch):
    monkeypatch.setattr("django.db.transaction.on_commit", lambda func, using=None, robust=False: func())


def test_place_order_survives_a_dead_broker(zone, restaurant, customer):
    with mock.patch("apps.orders.tasks.fan_out_order_event.delay", side_effect=ConnectionError("broker down")):
        order = place(customer, restaurant)
    assert Order.objects.filter(pk=order.pk).exists()


def test_place_order_survives_dead_redis(zone, restaurant, customer, settings):
    settings.REDIS_URL = "redis://127.0.0.1:1/0"
    with mock.patch("apps.api.pubsub._redis_sync", side_effect=ConnectionError("redis down")):
        order = place(customer, restaurant)
    assert Order.objects.filter(pk=order.pk).exists()


def test_expo_pushes_go_out_in_batches_of_100(settings):
    settings.PUSH_BACKEND = "expo"
    settings.EXPO_ACCESS_TOKEN = ""

    def fake_post(self, url, data=None, timeout=None, **kw):
        assert timeout
        resp = mock.Mock()
        resp.json.return_value = {"data": [{"status": "ok", "id": "x"}] * len(json.loads(data))}
        return resp

    msgs = [(f"ExponentPushToken[{i}]", "t", "b", {}) for i in range(150)]
    with mock.patch("requests.Session.post", autospec=True, side_effect=fake_post) as post:
        assert push.send_pushes(msgs) == [True] * 150
    assert post.call_count == 2


def test_new_order_pushes_use_the_loud_channel(zone, restaurant, customer, store_user):
    store_user.notification_token = "ExponentPushToken[shop]"
    store_user.save()
    push.console_outbox.clear()
    place(customer, restaurant)
    [msg] = [m for m in push.console_outbox if m["data"].get("type") == "new_order"]
    assert msg["to"] == "ExponentPushToken[shop]"
    assert msg["channel_id"] == "new-order" and msg["sound"] == "beep3.mp3"


def test_other_pushes_stay_on_the_default_channel():
    push.console_outbox.clear()
    push.send_push("ExponentPushToken[c]", "Chat", "hi", {"type": "chat"})
    assert push.console_outbox[-1].keys() == {"to", "title", "body", "data"}


def test_queued_four_item_push_tasks_still_run():
    from apps.accounts.tasks import send_pushes_task

    push.console_outbox.clear()
    assert send_pushes_task([["ExponentPushToken[a]", "t", "b", {}], ["ExponentPushToken[b]", "t", "b", {}, push.NEW_ORDER]]) == 2
    assert [m.get("channel_id") for m in push.console_outbox] == [None, "new-order"]


def test_office_recipients_come_from_one_query(db, django_assert_num_queries):
    perm = Permission.objects.get(content_type__app_label="orders", codename="change_order")
    via_group = User.objects.create_user("grp", password="x-pass-123", is_staff=True, notification_token="tok-grp")
    group = Group.objects.create(name="dispatchers")
    group.permissions.add(perm)
    via_group.groups.add(group)
    User.objects.create_superuser("boss2", password="boss-pass-1", notification_token="tok-boss")
    User.objects.create_user("nobody", password="x-pass-123", is_staff=True, notification_token="tok-none")
    with django_assert_num_queries(1):
        tokens = set(events._office_tokens("orders", "change_order"))
    assert tokens == {"tok-grp", "tok-boss"}
