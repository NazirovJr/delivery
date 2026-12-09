from django.contrib import admin, messages
from django.db import transaction
from django.db.models import Q, Sum
from django.utils.translation import gettext_lazy as _
from leaflet.admin import LeafletGeoAdminMixin
from unfold.admin import ModelAdmin

from apps.core.admin import call_link

from .models import CashHandIn, OfficeMessage, Rider, WalletEntry, WithdrawRequest
from .wallet import cash_lock, rider_wallet


@admin.register(Rider)
class RiderAdmin(LeafletGeoAdminMixin, ModelAdmin):
    list_display = ["__str__", "phone", "zone", "available", "is_active", "earned", "cash_held", "last_seen"]
    list_filter = ["available", "is_active", "zone"]
    search_fields = ["user__name", "user__username", "user__phone"]
    autocomplete_fields = ["user"]
    readonly_fields = ["location_updated_at", "earned", "cash_held"]
    settings_overrides = {"DEFAULT_CENTER": (39.4952, 67.6093), "DEFAULT_ZOOM": 13}

    @admin.display(description=_("phone"))
    def phone(self, obj):
        return call_link(obj.user.phone)

    def get_queryset(self, request):
        kind = WalletEntry.Kind
        return super().get_queryset(request).select_related("user", "zone").annotate(
            _earned=Sum("wallet_entries__amount", filter=Q(wallet_entries__kind=kind.EARNING)),
            _held=Sum("wallet_entries__amount",
                      filter=Q(wallet_entries__kind__in=[kind.CASH_COLLECTED, kind.CASH_HANDIN])))

    def _annotated(self, obj, attr, key):
        if hasattr(obj, attr):  # the change form has no annotated queryset
            return float(getattr(obj, attr) or 0)
        return float(rider_wallet(obj)[key])

    @admin.display(description=_("earned, TJS"))
    def earned(self, obj):
        return self._annotated(obj, "_earned", "total")

    @admin.display(description=_("cash on hand, TJS"))
    def cash_held(self, obj):
        return self._annotated(obj, "_held", "cash_held")

    @admin.display(description=_("last location"))
    def last_seen(self, obj):
        return obj.location_updated_at


@admin.register(OfficeMessage)
class OfficeMessageAdmin(ModelAdmin):
    """Raw list of courier chats; the «Чаты с курьерами» page is the working view."""

    list_display = ["created_at", "rider", "from_office", "message", "read_at"]
    list_filter = ["from_office"]
    search_fields = ["rider__user__name", "message"]

    def has_add_permission(self, request):
        return False  # replies go through the chat page, which also pushes to the courier

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(CashHandIn)
class CashHandInAdmin(ModelAdmin):
    list_display = ["created_at", "rider", "amount", "received_by", "note"]
    list_filter = ["rider"]
    autocomplete_fields = ["rider"]
    readonly_fields = ["received_by"]

    def get_readonly_fields(self, request, obj=None):
        # the journal entry is written once: a recorded hand-in is corrected with a new row
        return ["rider", "amount", "received_by", "note"] if obj else self.readonly_fields

    def save_model(self, request, obj, form, change):
        if not change:
            obj.received_by = request.user
        super().save_model(request, obj, form, change)


@admin.register(WithdrawRequest)
class WithdrawRequestAdmin(ModelAdmin):
    list_display = ["created_at", "rider", "restaurant", "request_amount", "status"]
    list_filter = ["status"]
    actions = ["mark_transferred", "mark_cancelled"]

    @admin.action(description=_("Mark as paid out"), permissions=["change"])
    def mark_transferred(self, request, queryset):
        n = 0
        with transaction.atomic():  # save() writes the payout entry
            for w in queryset.select_for_update().filter(status=WithdrawRequest.Status.REQUESTED):
                if w.rider_id:
                    money = rider_wallet(w.rider)
                    # the open request is already deducted from current
                    held = cash_lock(money["current"] + w.request_amount, money["cash_held"], w.request_amount)
                    if held is not None:
                        messages.warning(request, _("%(rider)s: hand the cash over to the office first: %(amount)s on hand")
                                         % {"rider": w.rider, "amount": held})
                        continue
                w.status = WithdrawRequest.Status.TRANSFERRED
                w.save()
                n += 1
        messages.success(request, _("%(n)s payouts marked as paid") % {"n": n})

    @admin.action(description=_("Cancel"), permissions=["change"])
    def mark_cancelled(self, request, queryset):
        with transaction.atomic():  # save() instead of update() keeps the audit log entry
            for w in queryset.select_for_update().filter(status=WithdrawRequest.Status.REQUESTED):
                w.status = WithdrawRequest.Status.CANCELLED
                w.save()
