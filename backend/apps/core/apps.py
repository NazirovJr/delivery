from django.apps import AppConfig


class CoreConfig(AppConfig):
    name = "apps.core"
    label = "core"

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
