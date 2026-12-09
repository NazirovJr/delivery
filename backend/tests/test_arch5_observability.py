import json
import logging
import sys
from types import SimpleNamespace
from unittest import mock

import pytest
from celery.signals import before_task_publish, task_postrun, task_prerun
from django.db import OperationalError
from django.test import Client

from config.observability import JsonFormatter, RequestIdFilter, init_sentry, new_request_id, request_id_var
from tests.test_sec_settings import GOOD, load_settings


def test_json_formatter_carries_request_id_and_traceback():
    token = request_id_var.set("req-12345678")
    try:
        try:
            raise ValueError("boom")
        except ValueError:
            rec = logging.LogRecord("x.y", logging.ERROR, __file__, 1, "bad %s", ("thing",), sys.exc_info())
        RequestIdFilter().filter(rec)
        out = json.loads(JsonFormatter().format(rec))
    finally:
        request_id_var.reset(token)
    assert out["msg"] == "bad thing" and out["level"] == "ERROR" and out["logger"] == "x.y"
    assert out["request_id"] == "req-12345678" and "ValueError: boom" in out["exc"]


def test_request_id_accepts_only_well_formed_values():
    assert new_request_id("abc-DEF_123.45") == "abc-DEF_123.45"
    for bad in ("short", "x" * 65, "has space in it", "line\nbreak12345", "", None):
        got = new_request_id(bad)
        assert got != bad and len(got) == 32


@pytest.mark.django_db
def test_middleware_echoes_or_generates_request_id():
    c = Client()
    assert c.get("/livez", headers={"X-Request-ID": "client-id-0001"})["X-Request-ID"] == "client-id-0001"
    assert len(c.get("/livez")["X-Request-ID"]) == 32
    assert c.get("/livez", headers={"X-Request-ID": "bad id!"})["X-Request-ID"] != "bad id!"
    assert request_id_var.get() == "-"  # not left set after the request


def test_request_id_reaches_the_worker_through_task_headers():
    token = request_id_var.set("req-from-web-1")
    try:
        headers = {}
        before_task_publish.send(sender="t", headers=headers)
    finally:
        request_id_var.reset(token)
    assert headers["request_id"] == "req-from-web-1"
    task = SimpleNamespace(request=SimpleNamespace(request_id=headers["request_id"]))
    task_prerun.send(sender="t", task_id="t1", task=task)
    assert request_id_var.get() == "req-from-web-1"
    task_postrun.send(sender="t", task_id="t1", task=task)
    assert request_id_var.get() == "-"


def test_worker_without_request_id_uses_task_id():
    task = SimpleNamespace(request=SimpleNamespace())
    task_prerun.send(sender="t", task_id="task-77", task=task)
    assert request_id_var.get() == "task-77"
    task_postrun.send(sender="t", task_id="task-77", task=task)


def test_sentry_sends_events_through_the_given_transport_without_pii():
    import sentry_sdk
    from sentry_sdk.transport import Transport

    sent = []

    class Fake(Transport):
        def capture_envelope(self, envelope):
            sent.append(envelope)

    init_sentry("https://key@o0.ingest.sentry.io/1", environment="test", transport=Fake())
    try:
        assert sentry_sdk.get_client().options["send_default_pii"] is False
        sentry_sdk.capture_exception(ValueError("seen"))
        sentry_sdk.flush()
    finally:
        sentry_sdk.init()  # off again
    assert any("seen" in json.dumps(i.payload.json) for e in sent for i in e.items if i.payload.json)


def test_settings_load_with_and_without_sentry_dsn():
    assert load_settings(**GOOD)[0] == 0
    assert load_settings(**GOOD, SENTRY_DSN="https://key@o0.ingest.sentry.io/1")[0] == 0


@pytest.mark.django_db
def test_health_ok(settings):
    settings.REDIS_URL = "redis://x:6379/0"
    with mock.patch("redis.Redis.from_url") as from_url:
        r = Client().get("/health")
    assert r.status_code == 200 and r.json() == {"ok": True}
    from_url.return_value.ping.assert_called_once()


@pytest.mark.django_db
def test_health_without_redis_url_checks_db_only(settings):
    settings.REDIS_URL = ""
    with mock.patch("redis.Redis.from_url") as from_url:
        assert Client().get("/health").status_code == 200
    from_url.assert_not_called()


def test_health_db_down(settings):
    settings.REDIS_URL = ""
    with mock.patch("apps.api.views.connection") as conn:
        conn.cursor.side_effect = OperationalError("down")
        r = Client().get("/health")
    assert r.status_code == 503 and r.json() == {"ok": False, "failed": ["db"]}


@pytest.mark.django_db
def test_health_redis_down(settings):
    settings.REDIS_URL = "redis://x:6379/0"
    with mock.patch("redis.Redis.from_url") as from_url:
        from_url.return_value.ping.side_effect = ConnectionError("no redis")
        r = Client().get("/health")
    assert r.status_code == 503 and r.json() == {"ok": False, "failed": ["redis"]}


def test_livez_stays_cheap_when_dependencies_are_down():
    with mock.patch("apps.api.views.connection") as conn:
        conn.cursor.side_effect = OperationalError("down")
        assert Client().get("/livez").status_code == 200
