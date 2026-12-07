"""Courier (rider) app."""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.translation import gettext as _

from apps.api import pubsub
from apps.api import serializers as S
from apps.api.auth import MONEY_PERMS, issue_token
from apps.core.models import Configuration
from apps.delivery.models import Rider, WalletEntry, WithdrawRequest
from apps.delivery.wallet import restaurant_wallet, rider_wallet
from apps.orders import services
from apps.orders.models import ACTIVE_STATUSES, Order, OrderStatus

from .common import UserError, as_dict, authenticate_throttled, ctx, guarded, window
from .config import mutation, query

User = get_user_model()


@mutation.field("riderLogin")
@guarded
def resolve_rider_login(obj, info, username=None, password=None, notificationToken=None, timeZone=None):
    user = authenticate_throttled(info, username, password)
    rider = getattr(user, "rider", None) if user else None
    if rider is None:
        raise UserError(_("Wrong username or password"))
    if not rider.is_active:
        raise UserError(_("Your account is not active. Contact the office."))
    if notificationToken:
        user.notification_token = notificationToken
        user.save(update_fields=["notification_token"])
    if timeZone:
        rider.time_zone = timeZone[:40]
        rider.save(update_fields=["time_zone"])
    token, exp = issue_token(user)
    return {"userId": str(rider.pk), "token": token, "tokenExpiration": exp.timestamp(), "isActive": True,
            "name": user.name, "phone": user.phone_str}


def _me(info, rider_id=None):
    rider = ctx(info).require_rider()
    if rider_id and str(rider_id) != str(rider.pk) and not ctx(info).user.is_staff:
        raise UserError(_("Rider not found"))
    return rider


@query.field("rider")
@guarded
def resolve_rider(obj, info, id=None):
    user = ctx(info).user
    if user is not None and getattr(user, "rider", None) is not None:
        return S.rider(_me(info, id))
    # customer app: the courier of one of my orders (name, phone, location)
    if user is None or not id:
        return None
    rd = Rider.objects.select_related("user").filter(pk=id, orders__user=user,
                                                     orders__order_status__in=ACTIVE_STATUSES).first()
    return S.rider(rd) if rd else None


@query.field("riderOrders")
def resolve_rider_orders(obj, info, limit=None, offset=None):
    """Own active and recent orders, plus unassigned orders waiting in the zone."""
    rider = ctx(info).require_rider()
    since = timezone.now() - timedelta(days=2)
    cond = Q(rider=rider) & (Q(order_status__in=ACTIVE_STATUSES) | Q(updated_at__gte=since))
    # RECOMMEND: the office assigns, couriers are not offered anything; AUTO: only what no courier fit is offered
    if rider.available and Configuration.get().dispatch_mode != Configuration.DispatchMode.RECOMMEND:
        cond |= Q(zone_id=rider.zone_id, order_status=OrderStatus.ACCEPTED, rider__isnull=True, is_picked_up=False)
    qs = S.orders_qs(Order.objects.filter(cond)).order_by("-created_at")
    off, size = window(None, limit, offset, default=100, maximum=settings.MAX_FEED_SIZE)
    return [S.order(o) for o in qs[off: off + size]]


@mutation.field("toggleAvailablity")
@guarded
def resolve_toggle(obj, info, id=None):
    rider = _me(info, id)
    rider.available = not rider.available
    rider.save(update_fields=["available", "updated_at"])
    return S.rider(rider)


@mutation.field("assignOrder")
@guarded
def resolve_assign(obj, info, id):
    rider = ctx(info).require_rider()
    return S.order(services.rider_take(id, rider, ctx(info).user))


@mutation.field("updateOrderStatusRider")
@guarded
def resolve_rider_status(obj, info, id, status):
    rider = ctx(info).require_rider()
    return S.order(services.rider_set_status(id, rider, ctx(info).user, status))


@mutation.field("updateRiderLocation")
@guarded
def resolve_location(obj, info, latitude, longitude, accuracy=None, heading=None, speed=None, deviceTimestamp=None):
    rider = ctx(info).require_rider()
    try:
        p = Point(float(longitude), float(latitude), srid=4326)
    except (TypeError, ValueError):
        raise UserError("Bad coordinates") from None
    rider.location = p
    rider.location_accuracy, rider.location_heading, rider.location_speed = accuracy, heading, speed
    rider.location_updated_at = timezone.now()
    rider.save(update_fields=["location", "location_accuracy", "location_heading", "location_speed",
                              "location_updated_at"])
    payload = {"rider": rider.pk}
    transaction.on_commit(lambda: pubsub.publish(pubsub.ch_rider_location(rider.pk), payload))
    for oid in rider.orders.filter(order_status__in=[OrderStatus.ASSIGNED, OrderStatus.PICKED]).values_list("pk", flat=True):
        transaction.on_commit(lambda oid=oid: pubsub.publish(pubsub.ch_order(oid), {"order": oid, "origin": "location"}))
    return {"_id": str(rider.pk)}


@mutation.field("editRider")
@guarded
def resolve_edit_rider(obj, info, riderInput):
    rider = ctx(info).require_rider()
    data = as_dict(riderInput, "riderInput")
    user = rider.user
    if data.get("name"):
        user.name = data["name"][:150]
    if data.get("password"):
        user.set_password(data["password"])
    user.save()
    if data.get("vehicleType") in Rider.Vehicle.values:
        rider.vehicle_type = data["vehicleType"]
        rider.save(update_fields=["vehicle_type"])
    return S.rider(rider)


@mutation.field("updateWorkSchedule")
@guarded
def resolve_schedule(obj, info, riderId, workSchedule, timeZone):
    rider = _me(info, riderId)
    clean = []
    for d in workSchedule or []:
        d = as_dict(d, "workSchedule")
        clean.append({
            "day": str(d.get("day", ""))[:3].upper(),
            "enabled": bool(d.get("enabled")),
            "slots": [{"startTime": str(s.get("startTime", ""))[:5], "endTime": str(s.get("endTime", ""))[:5]}
                      for s in d.get("slots") or [] if isinstance(s, dict)],
        })
    rider.work_schedule = clean
    rider.time_zone = (timeZone or rider.time_zone)[:40]
    rider.save(update_fields=["work_schedule", "time_zone"])
    return S.rider(rider)


def _json_update(field, keys):
    def resolver(obj, info, id, **kwargs):
        rider = _me(info, id)
        value = as_dict(next(iter(kwargs.values()), None))
        setattr(rider, field, {**(getattr(rider, field) or {}), **{k: str(value[k])[:255] for k in keys if k in value}})
        rider.save(update_fields=[field])
        return S.rider(rider)

    return guarded(resolver)


mutation.set_field("updateRiderBussinessDetails",
                   _json_update("business_details", ["bankName", "accountName", "accountCode", "accountNumber"]))
mutation.set_field("updateRiderLicenseDetails", _json_update("license_details", ["number", "expiryDate", "image"]))
mutation.set_field("updateRiderVehicleDetails", _json_update("vehicle_details", ["number", "image"]))


# ---------------- money ----------------

def _range(startDate, endDate):
    start = parse_date(startDate[:10]) if startDate else None
    end = parse_date(endDate[:10]) if endDate else None
    return start, end


def _earning_days(entries, startDate, endDate, page, limit, entry):
    """Delivery EARNING rows grouped by local day, newest first. Counts and pages the days in SQL."""
    start, end = _range(startDate, endDate)
    if start:
        entries = entries.filter(order__delivered_at__date__gte=start)
    if end:
        entries = entries.filter(order__delivered_at__date__lte=end)
    entries = entries.annotate(day=TruncDate(Coalesce("order__delivered_at", "order__updated_at")))
    days = entries.order_by().values("day").annotate(n=Count("id")).order_by("-day")
    start_i, size = window(page, limit, default=10)
    page_days = [d["day"] for d in days[start_i: start_i + size]]
    out = {d.isoformat(): [] for d in page_days}
    rows = entries.filter(day__in=page_days).select_related("order").order_by("-day", "-order__delivered_at", "-id")
    for e in rows:
        out[e.day.isoformat()].append(entry(e))
    return days.count(), out


@query.field("riderEarningsGraph")
@guarded
def resolve_rider_earnings(obj, info, riderId, page=None, limit=None, startDate=None, endDate=None):
    rider = _me(info, riderId)
    qs = WalletEntry.objects.filter(rider=rider, kind=WalletEntry.Kind.EARNING)

    def entry(e):
        o = e.order
        return {
            "tip": float(o.tipping),
            "deliveryFee": float(e.amount - o.tipping),
            "totalEarnings": float(e.amount),
            "date": S.iso(o.delivered_at),
            "orderDetails": {"orderId": o.order_id, "orderType": "PICKUP" if o.is_picked_up else "DELIVERY",
                             "paymentMethod": o.payment_method},
        }

    total_days, days = _earning_days(qs, startDate, endDate, page, limit, entry)
    out = []
    for day, items in days.items():
        out.append({
            "_id": day, "date": day,
            "totalEarningsSum": round(sum(i["totalEarnings"] for i in items), 2),
            "totalTipsSum": round(sum(i["tip"] for i in items), 2),
            "totalDeliveries": len(items),
            "totalHours": None,
            "earningsArray": items,
        })
    return {"totalCount": total_days, "earnings": out}


@query.field("riderCurrentWithdrawRequest")
@guarded
def resolve_rider_withdraw(obj, info, riderId=None):
    rider = _me(info, riderId)
    return S.withdraw_request(rider.withdrawals.filter(status=WithdrawRequest.Status.REQUESTED).first())


@mutation.field("createWithdrawRequest")
@guarded
def resolve_create_withdraw(obj, info, requestAmount, userId=None):
    user = ctx(info).require_user()
    amount = Decimal(str(requestAmount)).quantize(Decimal("0.01"))
    if amount <= 0:
        raise UserError(_("Enter an amount"))
    rider = getattr(user, "rider", None)
    if rider is not None:
        owner, wallet_fn = {"rider": rider}, rider_wallet
    else:
        r = ctx(info).require_restaurant(userId if userId and str(userId).isdigit() else None, MONEY_PERMS)
        owner, wallet_fn = {"restaurant": r}, restaurant_wallet
    # Lock the owner row so parallel requests queue up; the unique constraint is the backstop.
    try:
        with transaction.atomic():
            obj = next(iter(owner.values()))
            type(obj).objects.select_for_update().get(pk=obj.pk)
            if WithdrawRequest.objects.filter(status=WithdrawRequest.Status.REQUESTED, **owner).exists():
                raise UserError(_("You already have a payout request in progress"))
            if amount > Decimal(str(wallet_fn(obj)["current"])):
                raise UserError(_("The amount is more than your balance"))
            w = WithdrawRequest.objects.create(request_amount=amount, **owner)
    except IntegrityError:
        raise UserError(_("You already have a payout request in progress")) from None
    return S.withdraw_request(w)


@query.field("transactionHistory")
def resolve_transactions(obj, info, **_kw):
    user = ctx(info).require_user()
    rider = getattr(user, "rider", None)
    if rider is not None:
        qs = rider.withdrawals.all()
    else:
        qs = ctx(info).require_restaurant().withdrawals.all()
    return {"data": [
        {"status": w.status, "amountTransferred": float(w.request_amount), "createdAt": S.iso(w.created_at)}
        for w in qs.filter(status=WithdrawRequest.Status.TRANSFERRED)[:100]
    ]}

