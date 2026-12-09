"""Chat between a courier and the office: one permanent thread per courier."""
from django.db import transaction
from django.db.models import Count, Max, Q
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.api import pubsub

from .models import OfficeMessage, Rider

MAX_LENGTH = 2000


class ChatError(Exception):
    pass


def office_staff():
    """Staff who read courier chats (they get the push)."""
    users = User.objects.filter(is_staff=True, is_active=True).exclude(notification_token="")
    return [u for u in users if u.has_perm("delivery.view_officemessage")]


def send(rider, sender, text, from_office):
    text = (text or "").strip()
    if not text:
        raise ChatError(_("Write a message"))
    m = OfficeMessage.objects.create(rider=rider, sender=sender, from_office=from_office, message=text[:MAX_LENGTH])
    transaction.on_commit(lambda: _notify(m))
    return m


def _notify(m):
    from apps.accounts.push import send_push

    pubsub.publish(pubsub.ch_office_chat(m.rider_id), {"message": m.pk})
    if m.from_office:
        send_push(m.rider.user.notification_token, "Офис", m.message[:140], {"type": "office_chat"})
        return
    pubsub.publish(pubsub.ch_office_inbox(), {"message": m.pk})
    name = m.rider.user.name or m.rider.user.username
    for u in office_staff():
        send_push(u.notification_token, name, m.message[:140], {"type": "office_chat", "riderId": str(m.rider_id)})


def mark_read(rider, by_office):
    """The reader marks the other side's messages as read."""
    return OfficeMessage.objects.filter(rider=rider, from_office=not by_office, read_at__isnull=True).update(
        read_at=timezone.now())


def thread(rider, limit=200):
    last = list(OfficeMessage.objects.filter(rider=rider).select_related("sender").order_by("-created_at", "-id")[:limit])
    return last[::-1]


def threads():
    """Couriers with a chat, newest message first: [(rider, last message, unread count)]."""
    riders = list(
        Rider.objects.select_related("user")
        .annotate(last_id=Max("office_messages__id"),
                  unread=Count("office_messages", filter=Q(office_messages__from_office=False,
                                                           office_messages__read_at__isnull=True)))
        .filter(last_id__isnull=False)
    )
    last = {m.pk: m for m in OfficeMessage.objects.filter(pk__in=[r.last_id for r in riders]).select_related("sender")}
    rows = [(r, last[r.last_id], r.unread) for r in riders]
    rows.sort(key=lambda row: row[1].created_at, reverse=True)
    return rows
