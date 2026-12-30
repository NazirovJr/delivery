import pytest
from django.core import checks
from django.test import override_settings


def found():
    return [w for w in checks.run_checks() if w.id == "accounts.W001"]


@pytest.mark.parametrize(("debug", "demo", "backend", "warns"), [
    (False, False, "console", True),
    (False, False, "osonsms", False),
    (False, True, "console", False),
    (True, False, "console", False),
])
def test_console_sms_warning(debug, demo, backend, warns):
    with override_settings(DEBUG=debug, DEMO_MODE=demo, SMS_BACKEND=backend):
        assert bool(found()) is warns
