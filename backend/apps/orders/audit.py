"""Removes a deleted customer's personal data from the change history; the entries themselves stay."""
from auditlog.models import LogEntry
from django.contrib.admin.models import LogEntry as AdminLogEntry
from django.contrib.contenttypes.models import ContentType
from django.db.models import Q

from .models import Order

# User entries keep only what is known to be impersonal; a new field is dropped until it is listed here.
USER_KEPT = frozenset({"id", "is_active", "role", "is_staff", "is_superuser", "groups", "user_permissions",
                       "token_version", "phone_is_verified", "email_is_verified", "date_joined", "updated_at"})
ORDER_PERSONAL = frozenset({"user", "delivery_address", "delivery_details", "delivery_label", "delivery_location",
                            "delivery_voice", "recipient_name", "recipient_phone", "instructions", "errand_details",
                            "pickup_address", "pickup_location"})
# What a deleted customer's order rows are reset to; the delivery point is only rounded (deactivate_account).
ORDER_ERASED = {"delivery_address": "", "delivery_details": "", "delivery_label": "", "instructions": "",
                "recipient_name": "", "recipient_phone": "", "errand_details": "", "pickup_address": "",
                "pickup_location": None}
FIELDS = ["changes", "changes_text", "object_repr", "serialized_data", "additional_data"]


def scrub_audit_log(user, apply=True) -> int:
    """Scrub the entries about this customer and their orders. Returns how many entries needed it."""
    orders = [str(pk) for pk in Order.objects.filter(user=user).values_list("pk", flat=True)]
    found = _scrub(type(user), [str(user.pk)], lambda name: name in USER_KEPT, f"deleted-{user.pk}", apply)
    found |= _scrub(Order, orders, lambda name: name not in ORDER_PERSONAL, None, apply)

    acted = LogEntry.objects.filter(actor=user).filter(
        Q(remote_addr__isnull=False) | Q(remote_port__isnull=False) | Q(actor_email__gt=""))
    found |= set(acted.values_list("pk", flat=True))
    if apply:
        acted.update(remote_addr=None, remote_port=None, actor_email=None)

    # the admin site's own log names the user and, in the message, their addresses
    neutral = {"object_repr": f"deleted-{user.pk}", "change_message": ""}
    admin = AdminLogEntry.objects.filter(
        content_type=ContentType.objects.get_for_model(user), object_id=str(user.pk)).exclude(**neutral)
    count = len(found) + admin.count()
    if apply:
        admin.update(**neutral)
    return count


def _scrub(model, pks, keep, object_repr, apply) -> set:
    """By content type and object_pk (both indexed), so the rest of the log is neither read nor locked."""
    dirty = []
    entries = LogEntry.objects.filter(content_type=ContentType.objects.get_for_model(model), object_pk__in=pks)
    for entry in entries.only("pk", *FIELDS):
        before = [getattr(entry, f) for f in FIELDS]
        if entry.changes is not None:
            entry.changes = {name: value for name, value in entry.changes.items() if keep(name)}
        entry.changes_text = ""
        entry.object_repr = object_repr or entry.object_repr
        entry.serialized_data = entry.additional_data = None
        if before != [getattr(entry, f) for f in FIELDS]:
            dirty.append(entry)
    if apply:
        LogEntry.objects.bulk_update(dirty, FIELDS, batch_size=500)
    return {entry.pk for entry in dirty}
