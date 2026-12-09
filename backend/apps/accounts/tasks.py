import logging
from datetime import timedelta

import httpx
from celery import shared_task
from django.conf import settings
from django.utils import timezone

log = logging.getLogger(__name__)


@shared_task(autoretry_for=(Exception,), retry_backoff=10, retry_backoff_max=300, retry_jitter=True, max_retries=5)
def send_pushes_task(messages):
    from .push import send_pushes

    return sum(send_pushes([tuple(m) for m in messages]))


def _purge(queryset, batch=5000):
    """Delete in slices so one huge DELETE does not lock the table."""
    total = 0
    while pks := list(queryset.values_list("pk", flat=True)[:batch]):
        total += queryset.model.objects.filter(pk__in=pks).delete()[0]
    return total


@shared_task(autoretry_for=(Exception,), retry_backoff=60, max_retries=3)
def cleanup_task():
    """Beat, daily: drop old SMS codes and notification log rows and expired sessions (retention policy: docs/deploy.md)."""
    from django.core.management import call_command

    from .models import Notification, OtpCode, RefreshToken

    now = timezone.now()
    removed = {
        "otp": _purge(OtpCode.objects.filter(created_at__lt=now - timedelta(days=settings.OTP_RETENTION_DAYS))),
        "notifications": _purge(Notification.objects.filter(created_at__lt=now - timedelta(days=settings.NOTIFICATION_RETENTION_DAYS))),
        "refresh_tokens": _purge(RefreshToken.objects.filter(expires_at__lt=now - timedelta(days=1))),
    }
    call_command("clearsessions")
    return removed


@shared_task(ignore_result=True, expires=240)
def heartbeat_task():
    """Beat, every 5 min: ping HEARTBEAT_PING_URL. A ping means beat scheduled, Redis delivered and a worker ran it."""
    if not settings.HEARTBEAT_PING_URL:
        return
    try:
        httpx.get(settings.HEARTBEAT_PING_URL, timeout=10).raise_for_status()
    except httpx.HTTPError as e:  # no retry: the next beat tick is the retry
        log.warning("heartbeat ping failed: %s", e)
