from django.contrib import admin
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _
from leaflet.admin import LeafletGeoAdminMixin
from modeltranslation.admin import TabbedTranslationAdmin
from unfold.admin import ModelAdmin

from .funnel import STEPS
from .models import Banner, Configuration, Cuisine, DeliveryArea, FunnelDay, LegalPage, Section, ShopType, Tipping, Zone


def call_link(phone):
    """A phone number with a tap-to-call link for the office."""
    phone = str(phone or "")
    if not phone:
        return "–"
    dial = "".join(ch for ch in phone if ch.isdigit() or ch == "+")
    return format_html('{} <a href="tel:{}" class="text-primary-600 font-semibold">{}</a>', phone, dial, _("Call"))


class TranslatedAdmin(ModelAdmin, TabbedTranslationAdmin):
    """Unfold look + Tajik/Russian tabs for translated fields."""


@admin.register(Configuration)
class ConfigurationAdmin(ModelAdmin):
    fieldsets = [
        ("Money", {"fields": ["currency", "currency_symbol", "cost_type", "delivery_rate", "free_delivery_from",
                              "rider_share_of_delivery_fee", "default_commission_rate"]}),
        ("Sign-in", {"fields": ["skip_mobile_verification", "skip_email_verification"]}),
        ("Merchants", {"fields": ["merchant_sms_fallback_minutes", "unaccepted_alert_minutes"]}),
        ("Dispatch", {"fields": ["dispatch_mode", "max_rider_load", "office_phone", "office_hours", "unassigned_alert_minutes",
                                 "dispatcher_phone", "rider_cash_limit"]}),
        ("Errands", {"fields": ["errand_restaurant", "errand_fee", "errand_max_purchase"]}),
        ("Payment by transfer", {"fields": ["transfer_enabled", "transfer_qr", "transfer_account", "transfer_recipient",
                                            "transfer_note"]}),
        ("Address", {"fields": ["voice_landmark_enabled"]}),
        ("Apps", {"fields": ["customer_app_version_android", "customer_app_version_ios", "rider_app_version",
                             "restaurant_app_version", "terms_and_conditions", "privacy_policy", "support_phone"]}),
    ]

    def has_add_permission(self, request):
        return not Configuration.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Zone)
class ZoneAdmin(LeafletGeoAdminMixin, TranslatedAdmin):
    list_display = ["title", "tax", "is_active"]
    list_filter = ["is_active"]
    settings_overrides = {"DEFAULT_CENTER": (39.4952, 67.6093), "DEFAULT_ZOOM": 13}


@admin.register(DeliveryArea)
class DeliveryAreaAdmin(LeafletGeoAdminMixin, ModelAdmin):
    list_display = ["title", "fee", "free_delivery_from", "run_times", "sort_order", "is_active"]
    list_filter = ["is_active"]
    settings_overrides = ZoneAdmin.settings_overrides


@admin.register(ShopType)
class ShopTypeAdmin(TranslatedAdmin):
    list_display = ["name", "slug", "sort_order", "is_active"]
    prepopulated_fields = {"slug": ["name"]}


@admin.register(Cuisine)
class CuisineAdmin(TranslatedAdmin):
    list_display = ["name", "shop_type", "is_active"]


@admin.register(Banner)
class BannerAdmin(TranslatedAdmin):
    list_display = ["title", "action", "parameters", "sort_order", "is_active"]


@admin.register(Section)
class SectionAdmin(TranslatedAdmin):
    list_display = ["name", "kind", "tag", "is_active"]
    filter_horizontal = ["restaurants"]


@admin.register(Tipping)
class TippingAdmin(ModelAdmin):
    list_display = ["tip_variations", "enabled"]


@admin.register(FunnelDay)
class FunnelDayAdmin(ModelAdmin):
    list_display = ["day", *STEPS, "result"]
    date_hierarchy = "day"

    @admin.display(description=_("orders per 100 visits"))
    def result(self, obj):
        return f"{obj.ordered * 100 // obj.opened}%" if obj.opened else "–"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(LegalPage)
class LegalPageAdmin(TranslatedAdmin):
    list_display = ["title", "slug", "updated_at"]
