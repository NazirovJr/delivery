"""Optional Sentry/GlitchTip setup; events are scrubbed of credentials and SMS codes."""
import json

SECRET_KEYS = {"otp", "password", "token", "code", "authorization", "cookie", "x-api-key"}
MASK = "[Filtered]"


def _scrub(obj):
    if isinstance(obj, dict):
        return {k: MASK if str(k).lower() in SECRET_KEYS else _scrub(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_scrub(v) for v in obj]
    return obj


def before_send(event, hint):
    req = event.get("request")
    if req:
        req["headers"] = _scrub(req.get("headers") or {})
        req.pop("cookies", None)
        req.pop("query_string", None)
        data = req.get("data")
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except ValueError:
                data = MASK  # an unparseable body may hold secrets
        req["data"] = _scrub(data)
    return event


def before_breadcrumb(crumb, hint):
    # the console SMS backend logs the message text, which contains the code
    if (crumb.get("category") or "").startswith("apps.accounts.sms"):
        return None
    return crumb


def init(dsn, environment, traces_sample_rate):
    import sentry_sdk
    from sentry_sdk.integrations.celery import CeleryIntegration
    from sentry_sdk.integrations.django import DjangoIntegration

    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        traces_sample_rate=traces_sample_rate,
        send_default_pii=False,
        include_local_variables=False,
        integrations=[DjangoIntegration(), CeleryIntegration()],
        before_send=before_send,
        before_breadcrumb=before_breadcrumb,
    )
