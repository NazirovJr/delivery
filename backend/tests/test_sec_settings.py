import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.models import User

BACKEND = Path(__file__).resolve().parent.parent
GOOD = {
    "DJANGO_SECRET_KEY": "a" * 40,
    "JWT_SECRET": "b" * 40,
    "REDIS_URL": "redis://localhost:6379/0",
    "DJANGO_DEBUG": "0",
}
CLEARED = ("DJANGO_", "JWT_", "CELERY_", "OTP_", "DASTRAS_", "REDIS_", "CORS_", "ALLOW_")


def load_settings(**env):
    """Import config.settings in a fresh interpreter; returns (exit code, stderr)."""
    base = {k: v for k, v in os.environ.items() if not k.startswith(CLEARED)}
    base.update(env)
    r = subprocess.run([sys.executable, "-c", "import config.settings"], cwd=BACKEND, env=base, capture_output=True, text=True)
    return r.returncode, r.stderr


def test_production_settings_load_with_real_secrets():
    code, err = load_settings(**GOOD)
    assert code == 0, err


@pytest.mark.parametrize("override", [
    {"DJANGO_SECRET_KEY": None},
    {"DJANGO_SECRET_KEY": "dev-insecure-change-me"},
    {"DJANGO_SECRET_KEY": "short"},
    {"JWT_SECRET": None},
    {"JWT_SECRET": "a" * 40},  # equal to the secret key
    {"REDIS_URL": ""},  # Celery would run eagerly
    {"OTP_TEST_NUMBERS": "+992900000099:123456"},
])
def test_production_refuses_unsafe_settings(override):
    env = {k: v for k, v in {**GOOD, **override}.items() if v is not None}
    code, err = load_settings(**env)
    assert code != 0 and "ImproperlyConfigured" in err


def test_demo_mode_allows_test_numbers_and_eager_celery():
    code, err = load_settings(**{**GOOD, "REDIS_URL": "", "ALLOW_CELERY_EAGER": "1", "DASTRAS_DEMO": "1",
                                 "OTP_TEST_NUMBERS": "+992900000099:123456"})
    assert code == 0, err


def test_debug_needs_no_secrets():
    code, err = load_settings(DJANGO_DEBUG="1")
    assert code == 0, err


@pytest.mark.django_db
def test_seed_demo_refuses_without_opt_in(settings):
    settings.DEBUG = False
    settings.DEMO_MODE = False
    with pytest.raises(CommandError):
        call_command("seed_demo")
    assert not User.objects.filter(username="demo-store").exists()


@pytest.mark.django_db
def test_seed_demo_keeps_existing_passwords(settings):
    settings.DEMO_MODE = True
    call_command("seed_demo", stdout=open(os.devnull, "w"))
    store = User.objects.get(username="demo-store")
    store.set_password("changed-by-owner")
    store.save()
    call_command("seed_demo", stdout=open(os.devnull, "w"))
    store.refresh_from_db()
    assert store.check_password("changed-by-owner")


@pytest.mark.django_db
def test_graphql_post_is_throttled_per_address(client, settings):
    settings.THROTTLE_GRAPHQL_PER_MINUTE = 3
    body = {"query": "{ __typename }"}

    def post(ip):
        return client.post("/graphql", body, content_type="application/json", REMOTE_ADDR=ip).status_code

    assert [post("10.0.0.1") for _ in range(5)] == [200, 200, 200, 429, 429]
    assert post("10.0.0.2") == 200  # another address is unaffected


@pytest.mark.django_db
def test_admin_login_is_throttled(client, settings):
    settings.THROTTLE_ADMIN_LOGIN_PER_5MIN = 2
    codes = [client.post("/admin/login/", {"username": "x", "password": "y"}, REMOTE_ADDR="10.0.0.3").status_code
             for _ in range(4)]
    assert codes[:2] == [200, 200] and codes[2:] == [429, 429]
    assert client.get("/admin/login/", REMOTE_ADDR="10.0.0.3").status_code == 200
