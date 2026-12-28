from django import forms
from django.contrib import admin, messages
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.urls import path, reverse
from django.utils import timezone
from django.utils.html import format_html, format_html_join
from django.utils.translation import gettext_lazy as _
from unfold.admin import ModelAdmin, TabularInline

from apps.core.admin import call_link

from . import dispatch, services, transfers, voice
from .models import (
    ACTIVE_STATUSES,
    ChatMessage,
    Order,
    OrderChange,
    OrderEvent,
    OrderItem,
    Rating,
    Refund,
    TransferPayment,
)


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


class RefundFormSet(forms.BaseInlineFormSet):
    def clean(self):
        super().clean()
        new = sum((f.cleaned_data.get("amount") or 0 for f in self.forms
                   if f.cleaned_data and not f.cleaned_data.get("DELETE") and not f.instance.pk), 0)
        order = self.instance
        if new and order.pk:
            done = sum((r.amount for r in order.refunds.all()), 0)
            if done + new > order.order_amount:
                raise forms.ValidationError(_("The refund must be more than 0 and not more than the order total."))


class RefundInline(TabularInline):
    """Record money given back after delivery. Rows cannot be edited later: add a correcting row instead."""

    model = Refund
    formset = RefundFormSet
    extra = 0
    can_delete = False
    fields = ["created_at", "amount", "charged_to", "reason", "created_by"]
    readonly_fields = ["created_at", "created_by"]

    def has_change_permission(self, request, obj=None):
        return False

    def has_add_permission(self, request, obj=None):
        return obj is not None and obj.order_status == "DELIVERED" and super().has_add_permission(request, obj)


class OrderChangeInline(TabularInline):
    """Offer the customer a replacement or an extra cost: add a row. They answer in the app."""

    model = OrderChange
    extra = 0
    can_delete = False
    fields = ["created_at", "kind", "line", "text", "amount", "status", "asked_by"]
    readonly_fields = ["created_at", "status", "asked_by"]

    def has_change_permission(self, request, obj=None):
        return False

    def has_add_permission(self, request, obj=None):
        return obj is not None and obj.is_active and request.user.has_perm("orders.change_order")

    def has_view_permission(self, request, obj=None):
        return request.user.has_perm("orders.view_order")

    def get_formset(self, request, obj=None, **kwargs):
        formset = super().get_formset(request, obj, **kwargs)
        line = formset.form.base_fields.get("line")
        if line is not None:
            line.queryset = obj.items.all() if obj else OrderItem.objects.none()
            line.label_from_instance = lambda i: f"{i.quantity} × {i.title}"
        return formset


class ActiveFilter(admin.SimpleListFilter):
    title = _("state")
    parameter_name = "state"

    def lookups(self, request, model_admin):
        return [("active", _("In progress")), ("unassigned", _("Waiting for a courier")),
                ("office_queue", _("Office queue: merchant without an account"))]

    def queryset(self, request, qs):
        if self.value() == "active":
            return qs.filter(order_status__in=ACTIVE_STATUSES)
        if self.value() == "unassigned":
            return qs.filter(order_status="ACCEPTED", rider__isnull=True, is_picked_up=False, own_delivery=False)
        if self.value() == "office_queue":
            return qs.filter(order_status="PENDING", restaurant__staff__isnull=True)
        return qs


@admin.register(Order)
class OrderAdmin(ModelAdmin):
    """Operators watch orders here. Changing the courier reassigns the order."""

    list_display = ["order_id", "created_at", "restaurant", "user", "order_status", "rider", "waiting",
                    "order_amount", "is_picked_up"]
    list_filter = [ActiveFilter, "order_status", "source", "restaurant", "zone", "created_at"]
    search_fields = ["order_id", "user__phone", "user__name", "restaurant__name"]
    date_hierarchy = "created_at"
    autocomplete_fields = ["rider"]
    inlines = [ItemInline, OrderChangeInline, RefundInline, EventInline, ChatInline]
    actions = ["accept_for_merchant", "reject_for_merchant", "cancel_orders", "withdraw_offers"]
    readonly_fields = [
        "order_id", "user", "restaurant", "zone", "order_status", "delivery_address", "delivery_details",
        "delivery_label", "delivery_location", "payment_method", "payment_status", "items_total",
        "discount_amount", "delivery_charges", "tipping", "taxation_amount", "order_amount", "paid_amount",
        "commission_rate", "coupon", "is_picked_up", "instructions", "reason", "order_date", "expected_time",
        "preparation_time", "completion_time", "accepted_at", "assigned_at", "picked_at", "delivered_at",
        "cancelled_at", "ready_at", "arrived_at", "no_answer_at", "created_at", "source", "placed_by",
        "suggested_couriers", "merchant_phone", "rider_phone", "voice_note",
    ]
    fieldsets = [
        (None, {"fields": ["order_id", "order_status", "rider", "rider_phone", "suggested_couriers", "user",
                           "restaurant", "merchant_phone", "zone", "reason"]}),
        (_("Delivery"), {"fields": ["is_picked_up", "delivery_address", "delivery_details", "voice_note",
                                    "delivery_label", "delivery_location", "instructions", "recipient_name", "recipient_phone",
                                    "source", "placed_by"]}),
        (_("Money (TJS)"), {"fields": ["payment_method", "payment_status", "items_total", "discount_amount",
                                       "delivery_charges", "tipping", "taxation_amount", "order_amount",
                                       "paid_amount", "commission_rate", "coupon"]}),
        (_("Times"), {"fields": ["created_at", "order_date", "accepted_at", "preparation_time", "assigned_at",
                                 "picked_at", "delivered_at", "cancelled_at", "ready_at", "arrived_at", "no_answer_at",
                                 "expected_time", "completion_time"]}),
    ]

    def has_add_permission(self, request):
        return False

    def get_urls(self):
        return [path("<int:pk>/voice/", self.admin_site.admin_view(self.voice_view), name="orders_order_voice"),
                *super().get_urls()]

    def voice_view(self, request, pk):
        order = get_object_or_404(Order.objects.select_related("delivery_voice"), pk=pk)
        if not self.has_view_permission(request, order) or order.delivery_voice is None or not voice.enabled():
            raise Http404
        return HttpResponse(bytes(order.delivery_voice.audio), content_type="audio/mp4",
                            headers={"Cache-Control": "private, no-store"})

    @admin.display(description=_("voice note: how to find the house"))
    def voice_note(self, obj):
        if not obj.delivery_voice_id or not voice.enabled():
            return "–"
        return format_html('<audio controls preload="none" src="{}"></audio>',
                           reverse("admin:orders_order_voice", args=[obj.pk]))

    @admin.display(description=_("merchant phone"))
    def merchant_phone(self, obj):
        return call_link(obj.restaurant.phone)

    @admin.display(description=_("courier phone"))
    def rider_phone(self, obj):
        return call_link(obj.rider.user.phone) if obj.rider_id else "–"

    @admin.display(description=_("Suggested couriers"))
    def suggested_couriers(self, obj):
        """Online couriers of the zone, best first: pick one in the courier field above and save."""
        if obj.order_status not in ("ACCEPTED", "ASSIGNED") or obj.is_picked_up:
            return "–"
        rows = dispatch.rider_suggestions(obj)
        if not rows:
            return _("No courier is online in this zone.")
        return format_html_join(
            format_html("<br>"), "{}. <b>{}</b> · {} · {}",
            ((n, s["rider"], _("%(km)s km") % {"km": s["distance_km"]} if s["distance_km"] is not None else _("unknown distance"),
              _("orders: %(n)s") % {"n": s["active_orders"]}) for n, s in enumerate(rows, 1)))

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
            if isinstance(row, OrderChange):  # through the service: lock, checks, push
                try:
                    services.propose_change(row.order_id, request.user, kind=row.kind, text=row.text, amount=row.amount,
                                            line_id=row.line_id, office=True)
                except services.OrderError as e:
                    messages.error(request, str(e))
                continue
            if isinstance(row, Refund) and not row.pk:
                row.created_by = request.user
            row.save()
        formset.save_m2m()

    def save_model(self, request, obj, form, change):
        # The only editable field is the courier, and it goes through the service (row lock, checks, event).
        # Never save the stale form instance: status and money may have changed since it was opened.
        if change and "rider" in form.changed_data and obj.rider_id:
            try:
                services.staff_assign(obj.pk, obj.rider, request.user, reassign=True)
            except services.OrderError as e:
                messages.error(request, str(e))

    @admin.action(description=_("Accept for the merchant (usual preparation time)"), permissions=["change"])
    def accept_for_merchant(self, request, queryset):
        done = 0
        for o in queryset:
            try:
                services.merchant_accept(o.pk, None, request.user)
                done += 1
            except services.OrderError as e:
                messages.warning(request, f"{o.order_id}: {e}")
        messages.success(request, _("%(n)s orders accepted") % {"n": done})

    @admin.action(description=_("Reject for the merchant"), permissions=["change"])
    def reject_for_merchant(self, request, queryset):
        done = 0
        for o in queryset:
            try:
                services.merchant_reject(o.pk, None, request.user, "Заведение не может принять заказ")
                done += 1
            except services.OrderError as e:
                messages.warning(request, f"{o.order_id}: {e}")
        messages.success(request, _("%(n)s orders rejected") % {"n": done})

    @admin.action(description=_("Withdraw the offer waiting for the customer"), permissions=["change"])
    def withdraw_offers(self, request, queryset):
        rows = OrderChange.objects.filter(order__in=queryset, status=OrderChange.Status.PENDING)
        for change_id in list(rows.values_list("pk", flat=True)):
            services.cancel_change(change_id, request.user, office=True)
        messages.success(request, _("Done"))

    @admin.action(description=_("Cancel selected orders"), permissions=["change"])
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

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Rating)
class RatingAdmin(ModelAdmin):
    list_display = ["order", "author_role", "target", "stars", "is_active", "created_at"]
    list_filter = ["target", "stars", "is_active"]
    list_editable = ["is_active"]
    search_fields = ["order__order_id"]
    readonly_fields = ["order", "author", "author_role", "target", "restaurant", "rider", "customer", "stars", "comment",
                       "created_at"]

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(TransferPayment)
class TransferPaymentAdmin(ModelAdmin):
    """Payments by transfer to check against the wallet statement; read-only, decided with the actions."""

    list_display = ["created_at", "order", "amount", "status", "rider", "reviewed_by", "note"]
    list_filter = ["status", "created_at"]
    search_fields = ["order__order_id", "rider__user__name"]
    date_hierarchy = "created_at"
    actions = ["confirm", "reject"]

    def get_readonly_fields(self, request, obj=None):
        return [f.name for f in self.model._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def _review(self, request, queryset, confirm):
        done = 0
        for t in queryset.filter(status=TransferPayment.Status.PENDING):
            try:
                transfers.review(t.pk, request.user, confirm)
                done += 1
            except services.OrderError as e:
                messages.warning(request, f"{t.order.order_id}: {e}")
        messages.success(request, _("%(n)s transfers checked") % {"n": done})

    @admin.action(description=_("Confirm: the money arrived"), permissions=["change"])
    def confirm(self, request, queryset):
        self._review(request, queryset, True)

    @admin.action(description=_("Reject: the courier took cash"), permissions=["change"])
    def reject(self, request, queryset):
        self._review(request, queryset, False)
