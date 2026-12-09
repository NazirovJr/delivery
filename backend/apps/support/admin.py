from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from .models import SupportTicket, TicketMessage


class MessageInline(TabularInline):
    """Staff answer here; new rows are sent as 'Support'."""

    model = TicketMessage
    extra = 1
    fields = ["created_at", "sender_type", "content", "is_read"]
    readonly_fields = ["created_at", "sender_type", "is_read"]


@admin.register(SupportTicket)
class SupportTicketAdmin(ModelAdmin):
    list_display = ["title", "user", "author_role", "about", "category", "order", "status", "updated_at"]
    list_filter = ["status", "about", "author_role", "category"]
    search_fields = ["title", "user__phone", "order__order_id"]
    list_editable = ["status"]
    readonly_fields = ["user", "order", "author_role", "restaurant", "about", "about_restaurant", "about_rider",
                       "about_customer", "handled_by", "closed_at", "created_at"]
    inlines = [MessageInline]

    def save_formset(self, request, form, formset, change):
        for obj in formset.save(commit=False):
            if not obj.pk:
                obj.sender = request.user
                obj.sender_type = TicketMessage.SenderType.ADMIN
            obj.save()
        formset.save_m2m()
