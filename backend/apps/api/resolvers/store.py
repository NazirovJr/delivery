"""Merchant (store) app."""
from datetime import timedelta

from django.conf import settings
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.api import inputs
from apps.api import serializers as S
from apps.api.auth import MONEY_PERMS, issue_session, session_payload
from apps.core.validators import is_id
from apps.delivery.models import WithdrawRequest
from apps.delivery.wallet import earning_days, total_earned
from apps.orders import services
from apps.orders.models import ACTIVE_STATUSES, Order

from .common import UserError, as_dict, authenticate_throttled, ctx, guarded, paginate, window
from .config import mutation, query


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
    return {**session_payload(*issue_session(user, rid=restaurant.pk)), "restaurantId": str(restaurant.pk),
            "role": S.staff_role(restaurant, user)}


def _mine(info, restaurant_id=None, perms=("catalog.change_restaurant",), owner=False):
    return ctx(info).require_restaurant(restaurant_id if is_id(restaurant_id) else None, perms, owner)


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
    qs = S.orders_qs(
        Order.objects.filter(restaurant=r).filter(Q(order_status__in=ACTIVE_STATUSES) | Q(updated_at__gte=since))
    )
    return [S.order(o) for o in paginate(qs, limit=limit, offset=offset, default=200, maximum=settings.MAX_FEED_SIZE)]


@mutation.field("acceptOrder")
@guarded
def resolve_accept(obj, info, _id, time=None):
    r = _mine(info)
    return S.order(services.merchant_accept(_id, r, ctx(info).user, time))


@mutation.field("storeOrderReady")
@guarded
def resolve_store_ready(obj, info, orderId):
    r = _mine(info)
    return S.order(services.merchant_ready(orderId, r, ctx(info).user))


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


@mutation.field("storeOrderDelivered")
@guarded
def resolve_store_delivered(obj, info, orderId):
    r = _mine(info)
    return S.order(services.merchant_delivered(orderId, r, ctx(info).user))


@mutation.field("muteRing")
@guarded
def resolve_mute(obj, info, orderId=None):
    r = _mine(info)
    Order.objects.filter(restaurant=r, pk=inputs.pk(orderId)).update(is_ringed=False)
    return True


def clean_opening_times(opening_times):
    return inputs.opening_times(opening_times)


@mutation.field("updateTimings")
@guarded
def resolve_timings(obj, info, id, openingTimes=None):
    r = _mine(info, id, owner=True)
    r.opening_times = clean_opening_times(openingTimes)
    r.save(update_fields=["opening_times"])
    return S.restaurant(r)


@mutation.field("updateRestaurantBussinessDetails")
@guarded
def resolve_store_bank(obj, info, id, bussinessDetails=None):
    r = _mine(info, id, MONEY_PERMS, owner=True)
    data = as_dict(bussinessDetails)
    keys = ["bankName", "accountName", "accountCode", "accountNumber"]
    r.business_details = {**(r.business_details or {}), **{k: str(data[k])[:255] for k in keys if k in data}}
    r.save(update_fields=["business_details"])
    return {"success": True, "message": "", "data": S.restaurant(r)}


@query.field("storeEarningsGraph")
@guarded
def resolve_store_earnings(obj, info, storeId, page=None, limit=None, startDate=None, endDate=None):
    r = _mine(info, storeId, owner=True)

    def entry(e):
        o = e.order
        return {
            "totalOrderAmount": float(o.order_amount),
            "totalEarnings": float(e.amount),
            "date": S.iso(o.delivered_at),
            "orderDetails": {"orderId": o.order_id, "orderType": "PICKUP" if o.is_picked_up else "DELIVERY",
                             "paymentMethod": o.payment_method},
        }

    offset, size = window(page, limit, default=10)
    total_days, days = earning_days({"restaurant": r}, startDate, endDate, offset, size)
    out = []
    for d, rows in days.items():
        items = [entry(e) for e in rows]
        out.append({"_id": d, "date": d, "totalEarningsSum": round(sum(i["totalEarnings"] for i in items), 2),
                    "earningsArray": items})
    return {"totalCount": total_days, "earnings": out}


@query.field("storeCurrentWithdrawRequest")
@guarded
def resolve_store_withdraw(obj, info, storeId=None):
    r = _mine(info, storeId, owner=True)
    return S.withdraw_request(r.withdrawals.filter(status=WithdrawRequest.Status.REQUESTED).first())


@query.field("earnings")
@guarded
def resolve_earnings(obj, info, userId=None, **_filters):
    r = _mine(info, userId, owner=True)
    total = total_earned(restaurant=r)
    return {
        "message": "",
        "data": {"grandTotalEarnings": {"storeTotal": float(total)},
                 "earnings": [{"storeEarnings": {"totalEarnings": float(total)}}]},
    }
