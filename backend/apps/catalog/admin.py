from django import forms
from django.contrib import admin
from django.db.models import Count
from django.utils.translation import gettext_lazy as _
from import_export.admin import ImportExportModelAdmin
from leaflet.admin import LeafletGeoAdminMixin
from modeltranslation.admin import TranslationTabularInline
from unfold.admin import ModelAdmin, TabularInline
from unfold.contrib.import_export.forms import ExportForm, ImportForm

from apps.core.admin import TranslatedAdmin, call_link

from .models import Addon, Category, Coupon, Food, Option, Restaurant, Review, SubCategory, Variation


class CategoryInline(TranslationTabularInline, TabularInline):
    model = Category
    extra = 0
    fields = ["title", "sort_order"]
    show_change_link = True


class RestaurantForm(forms.ModelForm):
    def clean(self):
        data = super().clean()
        staff, owners = data.get("staff"), data.get("owners")
        if staff is not None and owners is not None and not set(owners) <= set(staff):
            self.add_error("owners", _("An owner must be on the staff."))
        return data


@admin.register(Restaurant)
class RestaurantAdmin(LeafletGeoAdminMixin, TranslatedAdmin):
    form = RestaurantForm
    list_display = ["name", "zone", "shop_type", "is_active", "is_available", "call", "account"]
    list_filter = ["is_active", "is_available", "zone", "shop_type"]
    list_editable = ["is_active"]
    search_fields = ["name", "phone", "slug"]
    prepopulated_fields = {"slug": ["name"]}
    filter_horizontal = ["staff", "owners", "cuisines"]
    inlines = [CategoryInline]
    actions = ["approve"]
    settings_overrides = {"DEFAULT_CENTER": (39.4952, 67.6093), "DEFAULT_ZOOM": 15}
    readonly_fields = ["created_by"]
    fieldsets = [
        (None, {"fields": ["name", "slug", "shop_type", "cuisines", "tags", "image", "logo", "phone"]}),
        (_("Where"), {"fields": ["address", "location", "zone"]}),
        (_("Ordering"), {"fields": ["is_active", "is_available", "opening_times", "delivery_time", "minimum_order",
                                    "tax", "commission_rate", "order_prefix"]}),
        (_("Delivery"), {"fields": ["own_delivery", "own_delivery_fee"]}),
        (_("Access and payouts"), {"fields": ["staff", "owners", "created_by", "business_details", "enable_notification"]}),
    ]

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(staff_n=Count("staff"))

    def save_model(self, request, obj, form, change):
        if not change and obj.created_by_id is None:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)

    @admin.display(description=_("phone"), ordering="phone")
    def call(self, obj):
        return call_link(obj.phone)

    @admin.display(description=_("store app account"))
    def account(self, obj):
        return _("no account (run by the office)") if not obj.staff_n else _("yes")

    @admin.action(description=_("Approve (show in the app)"), permissions=["change"])
    def approve(self, request, queryset):
        queryset.update(is_active=True)


class VariationInline(TranslationTabularInline, TabularInline):
    model = Variation
    extra = 1
    fields = ["title", "price", "discounted", "addons", "is_out_of_stock"]
    filter_horizontal = ["addons"]


@admin.register(Food)
class FoodAdmin(TranslatedAdmin, ImportExportModelAdmin):
    import_form_class = ImportForm
    export_form_class = ExportForm
    list_display = ["title", "category", "restaurant_name", "is_active", "is_out_of_stock", "is_popular"]
    list_filter = ["category__restaurant", "is_active", "is_out_of_stock"]
    list_editable = ["is_active", "is_out_of_stock"]
    search_fields = ["title", "category__restaurant__name"]
    autocomplete_fields = ["category"]
    inlines = [VariationInline]

    @admin.display(description=_("merchant"))
    def restaurant_name(self, obj):
        return obj.category.restaurant.name


@admin.register(Category)
class CategoryAdmin(TranslatedAdmin):
    list_display = ["title", "restaurant", "sort_order"]
    list_filter = ["restaurant"]
    search_fields = ["title", "restaurant__name"]


@admin.register(SubCategory)
class SubCategoryAdmin(TranslatedAdmin):
    list_display = ["title", "parent"]


@admin.register(Option)
class OptionAdmin(TranslatedAdmin):
    list_display = ["title", "price", "restaurant"]
    list_filter = ["restaurant"]
    search_fields = ["title"]


@admin.register(Addon)
class AddonAdmin(TranslatedAdmin):
    list_display = ["title", "restaurant", "quantity_minimum", "quantity_maximum"]
    list_filter = ["restaurant"]
    filter_horizontal = ["options"]


@admin.register(Coupon)
class CouponAdmin(ModelAdmin):
    list_display = ["title", "discount", "restaurant", "enabled", "valid_until"]
    list_filter = ["enabled"]


@admin.register(Review)
class ReviewAdmin(ModelAdmin):
    list_display = ["order", "restaurant", "rating", "is_active", "created_at"]
    list_filter = ["rating", "is_active", "restaurant"]
    list_editable = ["is_active"]
    readonly_fields = ["order", "restaurant", "rating", "description", "created_at"]
