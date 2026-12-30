from django.db import transaction
from django.db.models import F
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver

from .models import User

WATCHED = {"password", "is_active"}


def _end_sessions(user_id):
    """Every token dies and pushes stop; the next sign-in registers the push token again."""
    User.objects.filter(pk=user_id).update(token_version=F("token_version") + 1, notification_token="")


@receiver(pre_save, sender=User)
def revoke_tokens_on_credential_change(sender, instance, raw=False, update_fields=None, **kwargs):
    """A new password or a deactivation signs the user out everywhere."""
    if raw or instance.pk is None or (update_fields is not None and not WATCHED & set(update_fields)):
        return
    old = User.objects.filter(pk=instance.pk).values("password", "is_active", "token_version").first()
    if old is None or instance.token_version != old["token_version"]:
        return  # new row, or the caller already bumped it
    if old["password"] != instance.password or (old["is_active"] and not instance.is_active):
        _end_sessions(instance.pk)
        instance.token_version = old["token_version"] + 1
        instance.notification_token = ""


@receiver(pre_save, sender="delivery.Rider")
def revoke_tokens_on_courier_block(sender, instance, raw=False, update_fields=None, **kwargs):
    """Blocking a courier signs the user out everywhere. QuerySet.update() skips this."""
    if raw or instance.pk is None or instance.is_active or (update_fields is not None and "is_active" not in update_fields):
        return
    if not sender.objects.filter(pk=instance.pk, is_active=True).exists():
        return
    from apps.api.auth import drop_session_state

    _end_sessions(instance.user_id)
    # a later save of this object must not undo it
    instance.user.refresh_from_db(fields=["token_version", "notification_token"])
    transaction.on_commit(lambda: drop_session_state(instance.user_id))


@receiver([post_save, post_delete], sender=User)
def forget_cached_session_state(sender, instance, **kwargs):
    """The websocket keeps a short-lived copy of (active, token_version); drop it as soon as the user changes."""
    from apps.api.auth import drop_session_state

    transaction.on_commit(lambda: drop_session_state(instance.pk))
