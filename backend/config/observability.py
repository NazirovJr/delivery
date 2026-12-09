"""Request id, JSON logs and Sentry; shared by the web process and the Celery worker."""
import contextvars
import json
import logging
import re
import sys
import uuid
from datetime import datetime, timezone

request_id_var = contextvars.ContextVar("request_id", default="-")

REQUEST_ID_HEADER = "X-Request-ID"
_VALID_ID = re.compile(r"^[A-Za-z0-9._-]{8,64}$")  # the id lands in logs and a response header: keep it inert


def new_request_id(incoming=None):
    return incoming if incoming and _VALID_ID.match(incoming) else uuid.uuid4().hex


class RequestIdFilter(logging.Filter):
    def filter(self, record):
        record.request_id = request_id_var.get()
        return True


class JsonFormatter(logging.Formatter):
    """One JSON object per line: time, level, logger, message, request id, traceback."""

    def format(self, record):
        out = {
            "ts": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
            "request_id": getattr(record, "request_id", None) or request_id_var.get(),
        }
        if record.exc_info:
            out["exc"] = self.formatException(record.exc_info)
        return json.dumps(out, ensure_ascii=False, default=str)


class RequestIdMiddleware:
    """Takes a well-formed X-Request-ID from the caller (or makes one) and echoes it in the response."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        rid = new_request_id(request.headers.get(REQUEST_ID_HEADER))
        token = request_id_var.set(rid)
        _tag_sentry(rid)
        try:
            response = self.get_response(request)
        finally:
            request_id_var.reset(token)
        response[REQUEST_ID_HEADER] = rid
        return response


def _tag_sentry(rid):
    sentry_sdk = sys.modules.get("sentry_sdk")  # only when init_sentry ran
    if sentry_sdk is not None:
        sentry_sdk.set_tag("request_id", rid)


def connect_celery_signals():
    """Carry the request id from the web process into tasks, and set up worker logging from LOGGING."""
    from celery.signals import before_task_publish, setup_logging, task_postrun, task_prerun

    tokens = {}

    @before_task_publish.connect(weak=False)
    def _publish(headers=None, **_kw):
        rid = request_id_var.get()
        if headers is not None and rid != "-":
            headers["request_id"] = rid

    @task_prerun.connect(weak=False)
    def _prerun(task_id=None, task=None, **_kw):
        rid = (getattr(task.request, "request_id", None) if task else None) or task_id or "-"
        tokens[task_id] = request_id_var.set(rid)

    @task_postrun.connect(weak=False)
    def _postrun(task_id=None, **_kw):
        token = tokens.pop(task_id, None)
        if token is not None:
            request_id_var.reset(token)

    @setup_logging.connect(weak=False)
    def _logging(**_kw):  # having a receiver stops Celery from replacing our handlers with its own
        import logging.config

        from django.conf import settings

        logging.config.dictConfig(settings.LOGGING)


def init_sentry(dsn, environment="", release="", traces_sample_rate=0.0, transport=None):
    import sentry_sdk
    from sentry_sdk.integrations.celery import CeleryIntegration
    from sentry_sdk.integrations.django import DjangoIntegration

    sentry_sdk.init(
        dsn=dsn,
        integrations=[DjangoIntegration(), CeleryIntegration()],
        send_default_pii=False,
        environment=environment or None,
        release=release or None,
        traces_sample_rate=traces_sample_rate,
        transport=transport,
    )
