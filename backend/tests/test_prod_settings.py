"""Settings for running behind a TLS-terminating proxy, CORS defaults and Sentry scrubbing."""
from django.test import Client

from config.sentry import before_breadcrumb, before_send


def test_forwarded_https_is_secure():
    r = Client().get("/health", HTTP_X_FORWARDED_PROTO="https", HTTP_HOST="localhost")
    assert r.status_code == 200
    assert r.wsgi_request.is_secure()
    assert r["Strict-Transport-Security"] == "max-age=31536000"
    assert r["X-Content-Type-Options"] == "nosniff"


def test_plain_http_not_redirected_and_no_hsts():
    r = Client().get("/health", HTTP_HOST="localhost")
    assert r.status_code == 200 and not r.wsgi_request.is_secure()
    assert "Strict-Transport-Security" not in r


def test_cors_closed_by_default():
    r = Client().get("/health", HTTP_ORIGIN="https://evil.example", HTTP_HOST="localhost")
    assert "Access-Control-Allow-Origin" not in r


def test_sentry_before_send_scrubs_secrets():
    event = {"request": {
        "headers": {"Authorization": "Bearer abc", "Cookie": "sessionid=1", "Accept": "*/*"},
        "cookies": {"sessionid": "1"},
        "query_string": "token=zzz",
        "data": '{"query": "mutation", "variables": {"phone": "+992900000001", "otp": "123456", "password": "pw"}}',
    }}
    req = before_send(event, {})["request"]
    assert req["headers"]["Authorization"] == "[Filtered]"
    assert req["headers"]["Cookie"] == "[Filtered]"
    assert req["headers"]["Accept"] == "*/*"
    assert "cookies" not in req and "query_string" not in req
    assert req["data"]["variables"]["otp"] == "[Filtered]"
    assert req["data"]["variables"]["password"] == "[Filtered]"
    assert req["data"]["variables"]["phone"] == "+992900000001"


def test_sentry_drops_sms_log_breadcrumbs():
    assert before_breadcrumb({"category": "apps.accounts.sms", "message": "SMS: code 1234"}, {}) is None
    assert before_breadcrumb({"category": "query"}, {}) == {"category": "query"}
