"""Courier and merchant actions that are not about orders: payout requests and courier location."""
import math

from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.api import pubsub
from apps.core.validators import parse_point
from apps.orders import events
from apps.orders.models import OrderStatus
from apps.orders.services import OrderError

from .models import CashHandIn, Rider, WithdrawRequest
from .wallet import cash_lock, restaurant_wallet, rider_cash_held, rider_wallet


def request_withdraw(owner, amount):
    """Open a payout request for a Rider or Restaurant; amount is a positive Decimal.

    The owner row is locked so parallel requests queue up; the unique constraint is the backstop."""
    field = "rider" if hasattr(owner, "cash_handins") else "restaurant"
    wallet = rider_wallet if field == "rider" else restaurant_wallet
    in_progress = OrderError(_("You already have a payout request in progress"))
    try:
        with transaction.atomic():
            type(owner).objects.select_for_update().get(pk=owner.pk)
            if WithdrawRequest.objects.filter(status=WithdrawRequest.Status.REQUESTED, **{field: owner}).exists():
                raise in_progress
            money = wallet(owner)
            if money["current"] <= 0:
                raise OrderError(_("There is nothing to withdraw: your balance is not positive"))
            if amount > money["current"]:
                raise OrderError(_("The amount is more than your balance"))
            held = cash_lock(money["current"], money.get("cash_held", 0), amount)
            if held is not None:
                raise OrderError(_("Hand the cash over to the office first: you hold %(amount)s") % {"amount": held})
            return WithdrawRequest.objects.create(request_amount=amount, **{field: owner})
    except IntegrityError:
        raise in_progress from None


def accept_cash(rider, amount, actor, note=""):
    """The office takes cash from a courier: up to what they hold. The courier row is locked against a double press."""
    with transaction.atomic():
        Rider.objects.select_for_update().get(pk=rider.pk)
        held = rider_cash_held(rider)
        if amount <= 0:
            raise OrderError(_("Enter an amount"))
        if amount > held:
            raise OrderError(_("The courier holds only %(amount)s") % {"amount": held})
        handin = CashHandIn.objects.create(rider=rider, amount=amount, received_by=actor, note=note[:255])
    events.cash_accepted(rider, amount, held - amount)
    return handin


def update_location(rider, latitude, longitude, accuracy=None, heading=None, speed=None):
    rider.location = parse_point(latitude, longitude, _("Bad coordinates"), OrderError)
    rider.location_accuracy, rider.location_heading, rider.location_speed = (
        v if isinstance(v, (int, float)) and math.isfinite(v) else None for v in (accuracy, heading, speed))
    rider.location_updated_at = timezone.now()
    rider.save(update_fields=["location", "location_accuracy", "location_heading", "location_speed",
                              "location_updated_at"])
    payload = {"rider": rider.pk}
    transaction.on_commit(lambda: pubsub.publish(pubsub.ch_rider_location(rider.pk), payload))
    for oid in rider.orders.filter(order_status__in=[OrderStatus.ASSIGNED, OrderStatus.PICKED]).values_list("pk", flat=True):
        transaction.on_commit(lambda oid=oid: pubsub.publish(pubsub.ch_order(oid), {"order": oid, "origin": "location"}))
