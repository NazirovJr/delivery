from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _
from unfold.admin import ModelAdmin, TabularInline
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from .models import Address, Notification, OtpCode, User
from .validators import validate_staff_login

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


class _StaffLoginRule:
    """A new or changed login of anyone but a customer must not look like a phone number."""

    def clean(self):
        data = super().clean() or self.cleaned_data
        username = data.get("username")
        staff = data.get("role", self.instance.role) != User.Role.CUSTOMER or data.get("is_staff", self.instance.is_staff)
        if username and staff and "username" in self.changed_data:
            try:
                validate_staff_login(username)
            except ValidationError as e:
                self.add_error("username", e)
        return data


class UserEditForm(_StaffLoginRule, UserChangeForm):
    pass


class UserAddForm(_StaffLoginRule, UserCreationForm):
    pass


@admin.register(User)
class UserAdmin(BaseUserAdmin, ModelAdmin):
    form = UserEditForm
    add_form = UserAddForm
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

    # fields that grant access or identify the person: only a superuser edits them
    superuser_only_fields = ("is_staff", "is_superuser", "groups", "user_permissions", "phone", "phone_is_verified")

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        return fields if request.user.is_superuser else [*fields, *self.superuser_only_fields]

    def _guarded(self, request, obj):
        """Office accounts are off-limits (password reset included) to anyone but a superuser."""
        return obj is not None and (obj.is_staff or obj.is_superuser) and not request.user.is_superuser

    def has_change_permission(self, request, obj=None):
        return super().has_change_permission(request, obj) and not self._guarded(request, obj)

    def has_delete_permission(self, request, obj=None):
        return super().has_delete_permission(request, obj) and not self._guarded(request, obj)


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
