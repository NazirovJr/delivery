from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group
from django.utils.translation import gettext_lazy as _
from unfold.admin import ModelAdmin, TabularInline
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from .models import Address, Notification, OtpCode, User

admin.site.unregister(Group)


@admin.register(Group)
class GroupAdmin(ModelAdmin):
    filter_horizontal = ["permissions"]


class AddressInline(TabularInline):
    model = Address
    extra = 0
    fields = ["label", "delivery_address", "details", "selected"]
    readonly_fields = ["label", "delivery_address", "details", "selected"]
    can_delete = False


@admin.register(User)
class UserAdmin(BaseUserAdmin, ModelAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm
    list_display = ["username", "name", "phone", "role", "is_active", "date_joined"]
    list_filter = ["role", "is_active", "is_staff"]
    search_fields = ["username", "name", "phone", "email"]
    fieldsets = [
        (None, {"fields": ["username", "password"]}),
        (_("Person"), {"fields": ["name", "phone", "phone_is_verified", "email", "role"]}),
        (_("Notifications"), {"fields": ["notification_token", "is_order_notification", "is_offer_notification"]}),
        (_("Back-office access"), {"fields": ["is_active", "is_staff", "is_superuser", "groups", "user_permissions"]}),
    ]
    add_fieldsets = [(None, {"classes": ["wide"], "fields": ["username", "name", "phone", "role", "password1", "password2"]})]
    inlines = [AddressInline]


@admin.register(OtpCode)
class OtpCodeAdmin(ModelAdmin):
    """Read-only log of SMS codes (only hashes are stored)."""

    list_display = ["phone", "created_at", "provider", "attempts", "used_at", "ip_address"]
    search_fields = ["phone"]
    readonly_fields = [f.name for f in OtpCode._meta.fields]

    def has_add_permission(self, request):
        return False


@admin.register(Notification)
class NotificationAdmin(ModelAdmin):
    list_display = ["user", "title", "delivered", "created_at"]
    search_fields = ["user__phone", "title"]
    readonly_fields = ["user", "title", "body", "data", "delivered", "error", "created_at"]
