from django.contrib import admin
from leaflet.admin import LeafletGeoAdminMixin
from modeltranslation.admin import TabbedTranslationAdmin
from unfold.admin import ModelAdmin

from .models import Banner, Configuration, Cuisine, LegalPage, Section, ShopType, Tipping, Zone


class TranslatedAdmin(ModelAdmin, TabbedTranslationAdmin):
    """Unfold look + Tajik/Russian tabs for translated fields."""


@admin.register(Configuration)
class ConfigurationAdmin(ModelAdmin):
    fieldsets = [
        ("Money", {"fields": ["currency", "currency_symbol", "cost_type", "delivery_rate",
                              "rider_share_of_delivery_fee", "default_commission_rate"]}),
        ("Sign-in", {"fields": ["skip_mobile_verification", "skip_email_verification"]}),
        ("Merchants", {"fields": ["merchant_sms_fallback_minutes"]}),
        ("Dispatch", {"fields": ["unassigned_alert_minutes", "dispatcher_phone"]}),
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


@admin.register(LegalPage)
class LegalPageAdmin(TranslatedAdmin):
    list_display = ["title", "slug", "updated_at"]
