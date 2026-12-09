"""Push notifications.

The Enatega apps register Expo push tokens (Notifications.getExpoPushTokenAsync),
so we send through Expo's push service, which forwards to FCM (Android) and
APNs (iOS). Our own Firebase/Apple credentials are uploaded to the Expo project.
"""
import logging

from django.conf import settings

log = logging.getLogger(__name__)
console_outbox = []  # kept for tests
EXPO_BATCH = 100
EXPO_TIMEOUT = 10
# Loud Android channel + bundled sound file of the store/courier apps (packages/core/device/push.ts)
NEW_ORDER = {"channel_id": "new-order", "sound": "beep3.mp3"}


def _unpack(m):
    """(token, title, body, data[, extra]): extra is an optional dict with channel_id/sound; old 4-tuples stay valid."""
    token, title, body, data, *rest = m
    return token, title, body, data or {}, (rest[0] if rest else None) or {}


def send_pushes(messages) -> list[bool]:
    """Send [(token, title, body, data[, extra])] and return per-message success. Network I/O: call from Celery only."""
    messages = [m for m in messages if m[0]]
    if not messages:
        return []
    if settings.PUSH_BACKEND != "expo":
        for token, title, body, data, extra in map(_unpack, messages):
            console_outbox.append({"to": token, "title": title, "body": body, "data": data, **extra})
            log.info("PUSH %s: %s / %s", token[:24], title, body)
        return [True] * len(messages)
    import requests
    from exponent_server_sdk import PushClient, PushMessage

    session = requests.Session()
    if settings.EXPO_ACCESS_TOKEN:
        session.headers["Authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"
    client = PushClient(session=session, timeout=EXPO_TIMEOUT)
    results = []
    for i in range(0, len(messages), EXPO_BATCH):  # Expo takes at most 100 messages per request
        chunk = messages[i:i + EXPO_BATCH]
        try:
            tickets = client.publish_multiple([
                PushMessage(to=t, title=ti, body=b, data=d, priority="high", **{"sound": "default", **x})
                for t, ti, b, d, x in map(_unpack, chunk)
            ])
            results += [tk.is_success() for tk in tickets]
        except Exception as e:  # network errors, invalid/expired tokens
            log.warning("push batch of %d failed: %s", len(chunk), e)
            results += [False] * len(chunk)
    return results


def send_push(token: str, title: str, body: str, data: dict | None = None, extra: dict | None = None) -> bool:
    """Queue one push; the HTTP call happens in a Celery worker, never in the request."""
    if not token:
        return False
    if settings.PUSH_BACKEND != "expo":
        return send_pushes([(token, title, body, data, extra)])[0]
    try:
        from .tasks import send_pushes_task

        send_pushes_task.delay([(token, title, body, data or {}, extra or {})])
    except Exception:
        log.exception("could not queue push to %s", token[:24])
        return False
    return True


def notify_user(user, title, body, data=None):
    """Push to a user and keep a copy in their notification list."""
    from .models import Notification

    ok = send_pushes([(user.notification_token, title, body, data)])[0] if user.is_order_notification and user.notification_token else False
    Notification.objects.create(user=user, title=title, body=body, data=data or {}, delivered=ok)
    return ok
