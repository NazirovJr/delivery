"""Merchant (store) app."""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.api import serializers as S
from apps.api.auth import MONEY_PERMS, issue_token
from apps.catalog.models import DAYS
from apps.delivery.models import WithdrawRequest
from apps.delivery.wallet import store_earning
from apps.orders import services
from apps.orders.models import ACTIVE_STATUSES, Order, OrderStatus

from .common import UserError, as_dict, authenticate_throttled, ctx, guarded
from .config import mutation, query
from .rider import _group_by_day, _range


@mutation.field("restaurantLogin")
@guarded
def resolve_store_login(obj, info, username, password, notificationToken=None):
    user = authenticate_throttled(info, username, password)
    restaurant = user.restaurants.first() if user else None
    if restaurant is None:
        raise UserError(_("Wrong username or password"))
    if notificationToken:
        user.notification_token = notificationToken
        user.save(update_fields=["notification_token"])
    token, _exp = issue_token(user, rid=restaurant.pk)
    return {"token": token, "restaurantId": str(restaurant.pk)}


def _mine(info, restaurant_id=None, perms=("catalog.change_restaurant",)):
    return ctx(info).require_restaurant(restaurant_id if restaurant_id and str(restaurant_id).isdigit() else None, perms)


@mutation.field("saveRestaurantToken")
@guarded
def resolve_save_token(obj, info, token=None, isEnabled=None):
    r = _mine(info)
    user = ctx(info).user
    user.notification_token = token or ""
    user.save(update_fields=["notification_token"])
    if isEnabled is not None:
        r.enable_notification = bool(isEnabled)
        r.save(update_fields=["enable_notification"])
    return S.restaurant(r)


@mutation.field("toggleStoreAvailability")
@guarded
def resolve_toggle_store(obj, info, restaurantId):
    r = _mine(info, restaurantId)
    r.is_available = not r.is_available
    r.save(update_fields=["is_available"])
    return S.restaurant(r)


@query.field("restaurantOrders")
@guarded
def resolve_restaurant_orders(obj, info, offset=None, limit=None):
    """Active orders plus the last two days of finished ones (the app sorts them into tabs)."""
    r = _mine(info)
    since = timezone.now() - timedelta(days=2)
    qs = (
        Order.objects.filter(restaurant=r)
        .filter(Q(order_status__in=ACTIVE_STATUSES) | Q(updated_at__gte=since))
        .select_related("restaurant", "user", "rider__user")
    )
    off = int(offset or 0)
    return [S.order(o) for o in qs[off: off + int(limit or 200)]]


@mutation.field("acceptOrder")
@guarded
def resolve_accept(obj, info, _id, time=None):
    r = _mine(info)
    return S.order(services.merchant_accept(_id, r, ctx(info).user, time))


@mutation.field("cancelOrder")
@guarded
def resolve_cancel(obj, info, _id, reason):
    r = _mine(info)
    return S.order(services.merchant_reject(_id, r, ctx(info).user, reason[:255]))


@mutation.field("orderPickedUp")
@guarded
def resolve_picked(obj, info, _id):
    r = _mine(info)
    return S.order(services.merchant_handed_to_customer(_id, r, ctx(info).user))


@mutation.field("muteRing")
@guarded
def resolve_mute(obj, info, orderId=None):
    r = _mine(info)
    Order.objects.filter(restaurant=r, pk=orderId).update(is_ringed=False)
    return True


def clean_opening_times(opening_times):
    clean = []
    for entry in opening_times or []:
        entry = as_dict(entry, "openingTimes")
        day = str(entry.get("day", "")).upper()[:3]
        if day not in DAYS:
            raise UserError(_("Unknown day"))
        times = []
        for t in entry.get("times") or []:
            try:
                st = [f"{int(t['startTime'][0]):02d}", f"{int(t['startTime'][1]):02d}"]
                et = [f"{int(t['endTime'][0]):02d}", f"{int(t['endTime'][1]):02d}"]
            except (KeyError, IndexError, TypeError, ValueError):
                raise UserError(_("Invalid time"))
            times.append({"startTime": st, "endTime": et})
        clean.append({"day": day, "times": times})
    return clean


@mutation.field("updateTimings")
@guarded
def resolve_timings(obj, info, id, openingTimes=None):
    r = _mine(info, id)
    r.opening_times = clean_opening_times(openingTimes)
    r.save(update_fields=["opening_times"])
    return S.restaurant(r)


@mutation.field("updateRestaurantBussinessDetails")
@guarded
def resolve_store_bank(obj, info, id, bussinessDetails=None):
    r = _mine(info, id, MONEY_PERMS)
    data = as_dict(bussinessDetails)
    keys = ["bankName", "accountName", "accountCode", "accountNumber"]
    r.business_details = {**(r.business_details or {}), **{k: str(data[k])[:255] for k in keys if k in data}}
    r.save(update_fields=["business_details"])
    return {"success": True, "message": "", "data": S.restaurant(r)}


@query.field("storeEarningsGraph")
@guarded
def resolve_store_earnings(obj, info, storeId, page=None, limit=None, startDate=None, endDate=None):
    r = _mine(info, storeId)
    qs = Order.objects.filter(restaurant=r, order_status=OrderStatus.DELIVERED).order_by("-delivered_at")
    start, end = _range(startDate, endDate)
    if start:
        qs = qs.filter(delivered_at__date__gte=start)
    if end:
        qs = qs.filter(delivered_at__date__lte=end)

    def entry(o):
        return {
            "totalOrderAmount": float(o.order_amount),
            "totalEarnings": float(store_earning(o)),
            "date": S.iso(o.delivered_at),
            "orderDetails": {"orderId": o.order_id, "orderType": "PICKUP" if o.is_picked_up else "DELIVERY",
                             "paymentMethod": o.payment_method},
        }

    days = _group_by_day(qs, entry)
    out = [{"_id": d, "date": d, "totalEarningsSum": round(sum(i["totalEarnings"] for i in items), 2),
            "earningsArray": items} for d, items in days.items()]
    limit = limit or 10
    start_i = max((page or 1) - 1, 0) * limit
    return {"totalCount": len(out), "earnings": out[start_i: start_i + limit]}


@query.field("storeCurrentWithdrawRequest")
@guarded
def resolve_store_withdraw(obj, info, storeId=None):
    r = _mine(info, storeId)
    return S.withdraw_request(r.withdrawals.filter(status=WithdrawRequest.Status.REQUESTED).first())


@query.field("earnings")
@guarded
def resolve_earnings(obj, info, userId=None, **_filters):
    r = _mine(info, userId)
    total = sum((store_earning(o) for o in Order.objects.filter(restaurant=r, order_status=OrderStatus.DELIVERED)), 0)
    return {
        "message": "",
        "data": {"grandTotalEarnings": {"storeTotal": float(total)},
                 "earnings": [{"storeEarnings": {"totalEarnings": float(total)}}]},
    }
