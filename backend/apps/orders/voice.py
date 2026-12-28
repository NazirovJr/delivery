"""Voice notes "how to find my house": who keeps one and when it is deleted."""
from datetime import timedelta

from django.conf import settings
from django.db.models import Exists, OuterRef, Q
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.accounts.models import Address, VoiceNote
from apps.core.models import Configuration

from .models import ACTIVE_STATUSES, Order

UNSAVED_TTL = timedelta(days=1)  # uploaded, but the address was never saved


def enabled():
    return Configuration.get().voice_landmark_enabled


def for_order(user, address):
    """The note of the saved address an order is placed to (`address["_id"]`), else None."""
    pk = str(address.get("_id") or "")
    if not pk.isdigit() or not enabled():
        return None
    return Address.objects.filter(user=user, pk=pk).values_list("voice_id", flat=True).first()


def drop_unused(ids):
    """Delete notes that no saved address and no running order still needs."""
    ids = [i for i in ids if i]
    if ids:
        VoiceNote.objects.filter(pk__in=ids).exclude(addresses__isnull=False).exclude(
            orders__order_status__in=ACTIVE_STATUSES).delete()


def purge(now=None):
    """Unlink orders that ended long ago, then delete the notes nothing points to."""
    now = now or timezone.now()
    Order.objects.filter(delivery_voice__isnull=False).exclude(order_status__in=ACTIVE_STATUSES).alias(
        ended=Coalesce("delivered_at", "cancelled_at", "created_at"),
    ).filter(ended__lt=now - timedelta(days=settings.VOICE_RETENTION_DAYS)).update(delivery_voice=None)
    return VoiceNote.objects.filter(
        ~Q(Exists(Address.objects.filter(voice=OuterRef("pk")))),
        ~Q(Exists(Order.objects.filter(delivery_voice=OuterRef("pk")))),
        created_at__lt=now - UNSAVED_TTL,
    ).delete()[0]
