"""Push notifications.

The Enatega apps register Expo push tokens (Notifications.getExpoPushTokenAsync),
so we send through Expo's push service, which forwards to FCM (Android) and
APNs (iOS). Our own Firebase/Apple credentials are uploaded to the Expo project.
"""
import logging

from django.conf import settings

log = logging.getLogger(__name__)
console_outbox = []  # kept for tests


def _send_expo(token, title, body, data):
    import requests
    from exponent_server_sdk import PushClient, PushMessage

    session = requests.Session()
    if settings.EXPO_ACCESS_TOKEN:
        session.headers["Authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"
    resp = PushClient(session=session).publish(
        PushMessage(to=token, title=title, body=body, data=data, sound="default", priority="high")
    )
    resp.validate_response()


def send_push(token: str, title: str, body: str, data: dict | None = None) -> bool:
    if not token:
        return False
    data = data or {}
    if settings.PUSH_BACKEND == "expo":
        try:
            _send_expo(token, title, body, data)
            return True
        except Exception as e:  # network errors, invalid/expired tokens
            log.warning("push to %s failed: %s", token[:24], e)
            return False
    console_outbox.append({"to": token, "title": title, "body": body, "data": data})
    log.info("PUSH %s: %s / %s", token[:24], title, body)
    return True


def notify_user(user, title, body, data=None):
    """Push to a user and keep a copy in their notification list."""
    from .models import Notification

    ok = send_push(user.notification_token, title, body, data) if user.is_order_notification else False
    Notification.objects.create(user=user, title=title, body=body, data=data or {}, delivered=ok)
    return ok
