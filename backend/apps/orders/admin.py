from django.contrib import admin, messages
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from unfold.admin import ModelAdmin, TabularInline

from . import services
from .models import ACTIVE_STATUSES, ChatMessage, Order, OrderEvent, OrderItem, Refund


class ItemInline(TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False
    fields = ["title", "quantity", "unit_price", "variation", "addons", "special_instructions"]
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


class EventInline(TabularInline):
    model = OrderEvent
    extra = 0
    can_delete = False
    fields = ["created_at", "status", "actor", "note"]
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


class ChatInline(TabularInline):
    model = ChatMessage
    extra = 0
    can_delete = False
    fields = ["created_at", "sender", "message"]
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


class RefundInline(TabularInline):
    """Record money given back after delivery. Rows cannot be edited later: add a correcting row instead."""

    model = Refund
    extra = 0
    can_delete = False
    fields = ["created_at", "amount", "charged_to", "reason", "created_by"]
    readonly_fields = ["created_at", "created_by"]

    def has_change_permission(self, request, obj=None):
        return False

    def has_add_permission(self, request, obj=None):
        return obj is not None and obj.order_status == "DELIVERED" and super().has_add_permission(request, obj)


class ActiveFilter(admin.SimpleListFilter):
    title = _("state")
    parameter_name = "state"

    def lookups(self, request, model_admin):
        return [("active", _("In progress")), ("unassigned", _("Waiting for a courier"))]

    def queryset(self, request, qs):
        if self.value() == "active":
            return qs.filter(order_status__in=ACTIVE_STATUSES)
        if self.value() == "unassigned":
            return qs.filter(order_status="ACCEPTED", rider__isnull=True, is_picked_up=False)
        return qs


@admin.register(Order)
class OrderAdmin(ModelAdmin):
    """Operators watch orders here. Changing the courier reassigns the order."""

    list_display = ["order_id", "created_at", "restaurant", "user", "order_status", "rider", "waiting",
                    "order_amount", "is_picked_up"]
    list_filter = [ActiveFilter, "order_status", "restaurant", "zone", "created_at"]
    search_fields = ["order_id", "user__phone", "user__name", "restaurant__name"]
    date_hierarchy = "created_at"
    autocomplete_fields = ["rider"]
    inlines = [ItemInline, RefundInline, EventInline, ChatInline]
    actions = ["cancel_orders"]
    readonly_fields = [
        "order_id", "user", "restaurant", "zone", "order_status", "delivery_address", "delivery_details",
        "delivery_label", "delivery_location", "payment_method", "payment_status", "items_total",
        "discount_amount", "delivery_charges", "tipping", "taxation_amount", "order_amount", "paid_amount",
        "commission_rate", "coupon", "is_picked_up", "instructions", "reason", "order_date", "expected_time",
        "preparation_time", "completion_time", "accepted_at", "assigned_at", "picked_at", "delivered_at",
        "cancelled_at", "created_at",
    ]
    fieldsets = [
        (None, {"fields": ["order_id", "order_status", "rider", "user", "restaurant", "zone", "reason"]}),
        (_("Delivery"), {"fields": ["is_picked_up", "delivery_address", "delivery_details", "delivery_label",
                                    "delivery_location", "instructions"]}),
        (_("Money (TJS)"), {"fields": ["payment_method", "payment_status", "items_total", "discount_amount",
                                       "delivery_charges", "tipping", "taxation_amount", "order_amount",
                                       "paid_amount", "commission_rate", "coupon"]}),
        (_("Times"), {"fields": ["created_at", "order_date", "accepted_at", "preparation_time", "assigned_at",
                                 "picked_at", "delivered_at", "cancelled_at", "expected_time", "completion_time"]}),
    ]

    def has_add_permission(self, request):
        return False

    @admin.display(description=_("Waiting"))
    def waiting(self, obj):
        """Minutes an order has been stuck: not accepted yet, or accepted without a courier."""
        if obj.order_status == "PENDING":
            since = obj.created_at
        elif obj.order_status == "ACCEPTED" and not obj.rider_id and not obj.is_picked_up:
            since = obj.accepted_at or obj.created_at
        else:
            return "–"
        return _("%(m)s min") % {"m": int((timezone.now() - since).total_seconds() // 60)}

    def save_formset(self, request, form, formset, change):
        for row in formset.save(commit=False):
            if isinstance(row, Refund) and not row.pk:
                row.created_by = request.user
            row.save()
        formset.save_m2m()

    def save_model(self, request, obj, form, change):
        if change and "rider" in form.changed_data and obj.rider_id:
            try:
                services.staff_assign(obj.pk, obj.rider, request.user)
            except services.OrderError as e:
                messages.error(request, str(e))
            return
        super().save_model(request, obj, form, change)

    @admin.action(description=_("Cancel selected orders"))
    def cancel_orders(self, request, queryset):
        done = 0
        for o in queryset:
            try:
                services.staff_cancel(o.pk, request.user, "cancelled by operator")
                done += 1
            except services.OrderError as e:
                messages.warning(request, f"{o.order_id}: {e}")
        messages.success(request, _("%(n)s orders cancelled") % {"n": done})


@admin.register(Refund)
class RefundAdmin(ModelAdmin):
    """All refunds in one list. Add one here (order number) or on the order page."""

    list_display = ["created_at", "order", "amount", "charged_to", "reason", "created_by"]
    list_filter = ["charged_to", "created_at"]
    search_fields = ["order__order_id", "reason"]
    date_hierarchy = "created_at"
    autocomplete_fields = ["order"]
    fields = ["order", "amount", "charged_to", "reason"]

    def save_model(self, request, obj, form, change):
        if not change:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)

    def has_change_permission(self, request, obj=None):
        return False
