from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class CoreConfig(AppConfig):
    name = "apps.core"
    label = "core"
    verbose_name = _("Settings and zones")

    def ready(self):
        from django.db.models.signals import post_migrate

        from .roles import ensure_roles

        # every app, so the last run sees every app's permissions
        post_migrate.connect(ensure_roles, dispatch_uid="dastras-office-roles")

        from django.db.models.signals import pre_save

        from .images import COMPRESSED_FIELDS, compress_new_upload

        for label in COMPRESSED_FIELDS:
            pre_save.connect(compress_new_upload, sender=label, dispatch_uid=f"dastras-compress-{label}")

        # Change history (who changed what) for the records money and orders depend on.
        from auditlog.registry import auditlog

        from apps.catalog.models import Coupon, Food, Restaurant, Variation
        from apps.delivery.models import CashHandIn, Rider, WithdrawRequest
        from apps.orders.models import Order, OrderChange, Refund

        from .models import Configuration, Zone

        for model in (Configuration, Zone, Food, Variation, Coupon, Order, CashHandIn,
                      WithdrawRequest, Refund, OrderChange):
            auditlog.register(model)
        # the position changes every few seconds: a trail of the courier's movements, not a change to review
        auditlog.register(Rider, exclude_fields=["location", "location_accuracy", "location_heading", "location_speed",
                                                 "location_updated_at"])
        # push tokens are secrets: never written to the history
        auditlog.register(Restaurant, exclude_fields=["notification_token"])

        from apps.accounts.models import User

        auditlog.register(User, exclude_fields=["password", "last_login", "notification_token"], m2m_fields={"groups", "user_permissions"})
