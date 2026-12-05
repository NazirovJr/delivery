from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class CoreConfig(AppConfig):
    name = "apps.core"
    label = "core"
    verbose_name = _("Settings and zones")

    def ready(self):
        # Change history (who changed what) for the records money and orders depend on.
        from auditlog.registry import auditlog

        from apps.catalog.models import Coupon, Food, Restaurant, Variation
        from apps.delivery.models import CashHandIn, Rider, WithdrawRequest
        from apps.orders.models import Order

        from .models import Configuration, Zone

        for model in (Configuration, Zone, Restaurant, Food, Variation, Coupon, Order, Rider, CashHandIn,
                      WithdrawRequest):
            auditlog.register(model)
