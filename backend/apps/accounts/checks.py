from django.conf import settings
from django.core import checks


@checks.register()
def console_sms_on_server(app_configs, **kwargs):
    """A warning only: staging reads codes from the log on purpose."""
    if settings.DEBUG or settings.DEMO_MODE or settings.SMS_BACKEND != "console":
        return []
    return [checks.Warning(
        "SMS_BACKEND=console writes sign-in codes to the log and sends no SMS.",
        hint="Fine on staging. In production set SMS_BACKEND to osonsms, budgetsms or failover.",
        id="accounts.W001",
    )]
