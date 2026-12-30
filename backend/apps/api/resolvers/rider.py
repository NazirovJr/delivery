"""Courier (rider) app."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.api import inputs
from apps.api import serializers as S
from apps.api.auth import MONEY_PERMS, issue_session, session_payload
from apps.core.models import Configuration
from apps.core.validators import is_id
from apps.delivery import services as wallet_services
from apps.delivery.models import Rider, WithdrawRequest
from apps.delivery.wallet import earning_days, rider_cash
from apps.orders import services, transfers
from apps.orders.models import ACTIVE_STATUSES, HELD, Order, OrderStatus

from .common import (
    UserError,
    as_dict,
    authenticate_throttled,
    check_current_password,
    ctx,
    guarded,
    paginate,
    set_new_password,
    window,
)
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
        user.set_push_token(notificationToken)
    if timeZone:
        rider.time_zone = timeZone[:40]
        rider.save(update_fields=["time_zone"])
    return {"userId": str(rider.pk), **session_payload(*issue_session(user)), "isActive": True,
            "name": user.name, "phone": user.phone_str}


def _me(info, rider_id=None):
    rider = ctx(info).require_rider()
    if rider_id and str(rider_id) != str(rider.pk) and not ctx(info).is_office:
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
    rd = Rider.objects.select_related("user").filter(pk=inputs.pk(id), orders__user=user,
                                                     orders__order_status__in=ACTIVE_STATUSES).first()
    return S.rider(rd) if rd else None


@query.field("riderOrders")
@guarded
def resolve_rider_orders(obj, info, limit=None, offset=None):
    """Own active and recent orders, plus unassigned orders waiting in the zone."""
    rider = ctx(info).require_rider()
    since = timezone.now() - timedelta(days=2)
    cond = Q(rider=rider) & (Q(order_status__in=ACTIVE_STATUSES) | Q(updated_at__gte=since))
    # RECOMMEND: the office assigns, couriers are not offered anything; AUTO: only what no courier fit is offered
    if rider.available and rider.is_active and Configuration.get().dispatch_mode != Configuration.DispatchMode.RECOMMEND:
        cond |= Q(zone_id=rider.zone_id, order_status=OrderStatus.ACCEPTED, rider__isnull=True, is_picked_up=False, own_delivery=False) & ~HELD
    qs = S.orders_qs(Order.objects.filter(cond)).order_by("-created_at")
    return [S.order(o) for o in paginate(qs, limit=limit, offset=offset, default=100, maximum=settings.MAX_FEED_SIZE)]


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


@mutation.field("riderSetPurchase")
@guarded
def resolve_rider_purchase(obj, info, id, amount):
    rider = ctx(info).require_rider()
    return S.order(services.rider_set_purchase(id, rider, ctx(info).user, amount))


@mutation.field("riderMarkOrder")
@guarded
def resolve_rider_mark(obj, info, id, mark):
    rider = ctx(info).require_rider()
    return S.order(services.rider_mark(id, rider, ctx(info).user, mark))


@mutation.field("riderReleaseOrder")
@guarded
def resolve_rider_release(obj, info, id, reason):
    rider = ctx(info).require_rider()
    return S.order(services.rider_release(id, rider, ctx(info).user, reason))


@mutation.field("riderMarkTransfer")
@guarded
def resolve_rider_mark_transfer(obj, info, id):
    rider = ctx(info).require_rider()
    return S.order(transfers.rider_mark(id, rider, ctx(info).user))


@mutation.field("riderUnmarkTransfer")
@guarded
def resolve_rider_unmark_transfer(obj, info, id):
    rider = ctx(info).require_rider()
    return S.order(transfers.rider_unmark(id, rider, ctx(info).user))


@query.field("riderCash")
@guarded
def resolve_rider_cash(obj, info):
    return S.rider_cash(rider_cash(ctx(info).require_rider()))


@mutation.field("updateRiderLocation")
@guarded
def resolve_location(obj, info, latitude, longitude, accuracy=None, heading=None, speed=None, deviceTimestamp=None):
    rider = ctx(info).require_rider()
    wallet_services.update_location(rider, latitude, longitude, accuracy, heading, speed)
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
        # no released app sends a password here, so demanding the old one breaks nothing
        check_current_password(info, user, data.get("oldPassword"))
        set_new_password(user, data["password"])
    user.save()
    if data.get("vehicleType") in Rider.Vehicle.values:
        rider.vehicle_type = data["vehicleType"]
        rider.save(update_fields=["vehicle_type"])
    return S.rider(rider)


@mutation.field("updateWorkSchedule")
@guarded
def resolve_schedule(obj, info, riderId, workSchedule, timeZone):
    rider = _me(info, riderId)
    rider.work_schedule = inputs.items(workSchedule, "workSchedule", 7)  # cleaned by DayScheduleInput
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

@query.field("riderEarningsGraph")
@guarded
def resolve_rider_earnings(obj, info, riderId, page=None, limit=None, startDate=None, endDate=None):
    rider = _me(info, riderId)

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

    offset, size = window(page, limit, default=10)
    total_days, days = earning_days({"rider": rider}, startDate, endDate, offset, size)
    out = []
    for day, rows in days.items():
        items = [entry(e) for e in rows]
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
    amount = inputs.money(requestAmount, _("The amount"))
    if amount <= 0:
        raise UserError(_("Enter an amount"))
    rider = getattr(user, "rider", None)
    if rider is not None:
        owner = ctx(info).require_rider()
    else:
        owner = ctx(info).require_restaurant(userId if is_id(userId) else None, MONEY_PERMS, owner=True)
    return S.withdraw_request(wallet_services.request_withdraw(owner, amount))


@query.field("transactionHistory")
def resolve_transactions(obj, info, **_kw):
    user = ctx(info).require_user()
    rider = getattr(user, "rider", None)
    if rider is not None:
        qs = ctx(info).require_rider().withdrawals.all()
    else:
        qs = ctx(info).require_restaurant(owner=True).withdrawals.all()
    return {"data": [
        {"status": w.status, "amountTransferred": float(w.request_amount), "createdAt": S.iso(w.created_at)}
        for w in qs.filter(status=WithdrawRequest.Status.TRANSFERRED)[:100]
    ]}

