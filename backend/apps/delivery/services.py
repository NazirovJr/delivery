"""Courier and merchant actions that are not about orders: payout requests and courier location."""
from django.contrib.gis.geos import Point
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.api import pubsub
from apps.orders.models import OrderStatus
from apps.orders.services import OrderError

from .models import WithdrawRequest
from .wallet import restaurant_wallet, rider_wallet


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
            if amount > wallet(owner)["current"]:
                raise OrderError(_("The amount is more than your balance"))
            return WithdrawRequest.objects.create(request_amount=amount, **{field: owner})
    except IntegrityError:
        raise in_progress from None


def update_location(rider, latitude, longitude, accuracy=None, heading=None, speed=None):
    try:
        rider.location = Point(float(longitude), float(latitude), srid=4326)
    except (TypeError, ValueError):
        raise OrderError("Bad coordinates") from None
    rider.location_accuracy, rider.location_heading, rider.location_speed = accuracy, heading, speed
    rider.location_updated_at = timezone.now()
    rider.save(update_fields=["location", "location_accuracy", "location_heading", "location_speed",
                              "location_updated_at"])
    payload = {"rider": rider.pk}
    transaction.on_commit(lambda: pubsub.publish(pubsub.ch_rider_location(rider.pk), payload))
    for oid in rider.orders.filter(order_status__in=[OrderStatus.ASSIGNED, OrderStatus.PICKED]).values_list("pk", flat=True):
        transaction.on_commit(lambda oid=oid: pubsub.publish(pubsub.ch_order(oid), {"order": oid, "origin": "location"}))
