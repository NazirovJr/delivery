"""Payment by wallet transfer to the company: a courier or the office marks it, the office checks it.

No payment system is connected: the customer transfers by the company's QR or number, the courier (or the office, for a
prepayment) marks the order, the office compares the marks with the wallet statement. A transfer rejected after
delivery means the courier took the money in cash: it goes to their cash on hand.
"""
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.core.models import Configuration

from . import events
from .models import ACTIVE_STATUSES, OrderStatus, PaymentMethod, PaymentStatus, TransferPayment
from .services import OrderError, _locked

Status = TransferPayment.Status


def _own_picked(order_id, rider):
    order = _locked(order_id)
    if order.rider_id != rider.pk:
        raise OrderError(_("This order is not assigned to you"))
    if order.order_status != OrderStatus.PICKED:
        raise OrderError(_("This order can no longer be changed this way"))
    return order


def _existing(order):
    return TransferPayment.objects.select_for_update().filter(order=order).first()


def _to_cod(order, actor, note):
    order.payment_method = PaymentMethod.COD
    if order.order_status != OrderStatus.DELIVERED:
        order.payment_status = PaymentStatus.PENDING
    order.save(update_fields=["payment_method", "payment_status", "updated_at"])
    events.order_changed(order, "update", actor=actor, note=note, skip=("customer",))


@transaction.atomic
def rider_mark(order_id, rider, actor):
    """The courier at the door: the customer paid by transfer. Repeats do nothing."""
    if not Configuration.get().transfer_enabled:
        raise OrderError(_("Payment by transfer is not available"))
    order = _own_picked(order_id, rider)
    tp = _existing(order)
    if tp and tp.status != Status.REJECTED:
        return order
    if tp:
        tp.status, tp.reviewed_by, tp.reviewed_at = Status.PENDING, None, None
    else:
        tp = TransferPayment(order=order)
    tp.amount, tp.marked_by, tp.rider, tp.note = order.order_amount, actor, rider, ""
    tp.save()
    order.payment_method = PaymentMethod.TRANSFER
    order.save(update_fields=["payment_method", "updated_at"])
    events.order_changed(order, "update", actor=actor, note="paid by transfer (courier)", skip=("customer",))
    events.transfer_marked(order, rider)
    return order


@transaction.atomic
def rider_unmark(order_id, rider, actor):
    order = _own_picked(order_id, rider)
    tp = _existing(order)
    if tp is None:
        return order
    if tp.status == Status.CONFIRMED:
        raise OrderError(_("The office has confirmed this transfer"))
    tp.delete()
    _to_cod(order, actor, "transfer mark removed")
    return order


@transaction.atomic
def office_mark(order_id, actor, note=""):
    """A prepayment the office has seen: confirmed at once, the courier takes no cash."""
    order = _locked(order_id)
    if order.order_status not in ACTIVE_STATUSES:
        raise OrderError(_("This order can no longer be changed this way"))
    if order.own_delivery:  # the merchant collects the money itself
        raise OrderError(_("The merchant delivers this order"))
    tp = _existing(order) or TransferPayment(order=order)
    tp.amount, tp.status, tp.marked_by, tp.reviewed_by, tp.reviewed_at = order.order_amount, Status.CONFIRMED, actor, actor, timezone.now()
    tp.rider, tp.note = order.rider, (note or "")[:255]
    tp.save()
    order.payment_method, order.payment_status = PaymentMethod.TRANSFER, PaymentStatus.PAID
    order.save(update_fields=["payment_method", "payment_status", "updated_at"])
    events.order_changed(order, "update", actor=actor, note="paid by transfer (office)")
    return order


@transaction.atomic
def office_unmark(order_id, actor):
    order = _locked(order_id)
    if order.order_status not in ACTIVE_STATUSES:
        raise OrderError(_("This order can no longer be changed this way"))
    tp = _existing(order)
    if tp is not None:
        tp.delete()
    _to_cod(order, actor, "transfer mark removed by office")
    return order


@transaction.atomic
def review(transfer_id, actor, confirm, note=""):
    """Confirm the transfer, or reject it: before delivery the order goes back to cash, after it the courier owes the cash."""
    from apps.delivery.wallet import record_cash_collected

    order_id = TransferPayment.objects.filter(pk=transfer_id).values_list("order_id", flat=True).first()
    order = _locked(order_id)  # the order first, as every other writer
    tp = _existing(order)
    if tp is None:
        raise OrderError(_("Transfer not found"))
    if tp.status != Status.PENDING:
        raise OrderError(_("This transfer has already been checked"))
    tp.status = Status.CONFIRMED if confirm else Status.REJECTED
    tp.reviewed_by, tp.reviewed_at = actor, timezone.now()
    tp.note = (note or tp.note)[:255]
    tp.save()
    if not confirm:
        _to_cod(order, actor, "transfer rejected")
        if order.order_status in ACTIVE_STATUSES:
            events.transfer_rejected(order)
        if order.order_status == OrderStatus.DELIVERED and order.rider_id:
            record_cash_collected(order, order.delivered_at)
    elif order.order_status in ACTIVE_STATUSES:  # the open order screen says "checking" until it hears of this
        events.order_changed(order, "update", actor=actor, note="transfer confirmed", skip=("customer", "dispatch"))
    return tp


def status_of(order):
    """The transfer's status for an order, or None (reads the order's cached relation when it was selected)."""
    try:
        return order.transfer.status
    except TransferPayment.DoesNotExist:
        return None
