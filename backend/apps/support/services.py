"""Complaints: a participant of an order reports another one (or the platform) to the office."""
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _
from django.utils.translation import override

from apps.orders import events
from apps.orders.models import Order
from apps.orders.ratings import role_in
from apps.orders.services import OrderError

from .models import SupportTicket

A = SupportTicket.About
MAX_PER_DAY = 5
TEXT_MIN, TEXT_MAX = 10, 2000
ROLE_RU = {"CUSTOMER": "Покупатель", "RIDER": "Курьер", "MERCHANT": "Заведение"}
ABOUT_RU = {A.RESTAURANT: "заведение", A.RIDER: "курьер", A.CUSTOMER: "покупатель", A.PLATFORM: "платформа"}


class ComplaintError(OrderError):
    pass


@transaction.atomic
def file_complaint(actor, order_id, about, category, text):
    """A complaint from a participant of the order (any status) about another participant or the platform."""
    order = Order.objects.select_related("restaurant", "rider__user", "user").filter(pk=order_id).first()
    role = role_in(order, actor) if order else None
    if role is None:
        raise ComplaintError(_("Order not found"))
    if about not in A.values or category not in SupportTicket.Complaint.values:
        raise ComplaintError(_("Unknown complaint type"))
    text = (text or "").strip()
    if not TEXT_MIN <= len(text) <= TEXT_MAX:
        raise ComplaintError(_("Describe the problem in %(min)d to %(max)d characters") % {"min": TEXT_MIN, "max": TEXT_MAX})
    # a merchant's staff speak for the merchant, so "about the merchant" is about themselves
    if about == role or (about == A.RESTAURANT and role == "MERCHANT"):
        raise ComplaintError(_("You cannot complain about yourself"))
    if about == A.RIDER and not order.rider_id:
        raise ComplaintError(_("This order had no courier"))
    # a lock on the author keeps two parallel requests from passing the limits together
    type(actor).objects.select_for_update().filter(pk=actor.pk).first()
    mine = SupportTicket.objects.filter(user=actor).exclude(about="")
    if mine.filter(created_at__gte=timezone.now() - timezone.timedelta(days=1)).count() >= MAX_PER_DAY:
        raise ComplaintError(_("Too many complaints today. Try again tomorrow."))
    if mine.filter(order=order, about=about).exclude(status=SupportTicket.Status.CLOSED).exists():
        raise ComplaintError(_("You already have an open complaint about this"))
    with override("ru"):
        title = _("Complaint: %(category)s, order %(order)s") % {
            "category": SupportTicket.Complaint(category).label, "order": order.order_id}
    t = SupportTicket.objects.create(
        user=actor, title=title, description=text, category=category, order=order, author_role=role, about=about,
        restaurant=order.restaurant if role == "MERCHANT" else None,
        about_restaurant=order.restaurant if about == A.RESTAURANT else None,
        about_rider=order.rider if about == A.RIDER else None,
        about_customer=order.user if about == A.CUSTOMER else None,
    )
    transaction.on_commit(lambda: events._push_office(
        order, "Новая жалоба", f"{ROLE_RU[role]} -> {ABOUT_RU[about]}: заказ {order.order_id}"), robust=True)
    return t


@transaction.atomic
def resolve_complaint(ticket_id, resolution, handler):
    """The office closes a complaint with a decision; its author is told. The accused hears nothing."""
    from apps.accounts.push import notify_user

    t = (SupportTicket.objects.select_for_update(of=("self",)).select_related("user")
         .exclude(about="").filter(pk=ticket_id).first())
    if t is None:
        raise ComplaintError(_("Complaint not found"))
    resolution = (resolution or "").strip()
    if not resolution or len(resolution) > TEXT_MAX:
        raise ComplaintError(_("Write the decision (up to %(max)d characters)") % {"max": TEXT_MAX})
    if t.status == SupportTicket.Status.CLOSED:
        raise ComplaintError(_("The complaint is already closed"))
    t.status, t.resolution, t.handled_by, t.closed_at = SupportTicket.Status.CLOSED, resolution, handler, timezone.now()
    t.save(update_fields=["status", "resolution", "handled_by", "closed_at", "updated_at"])
    # couriers and merchants keep Russian
    with override(t.user.message_language if t.user.role == t.user.Role.CUSTOMER else "ru"):
        title = _("Complaint reviewed")
    transaction.on_commit(lambda: notify_user(
        t.user, title, resolution, {"type": "complaint", "ticketId": str(t.pk)}), robust=True)
    return t
