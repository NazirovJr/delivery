"""Office app («Dastras Офис») and the courier's side of the office chat. See docs/office.md.

Everything here needs a staff user; what a person may do comes from Django permissions.
"""
from datetime import timedelta
from decimal import Decimal
from urllib.parse import urlparse

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts import otp
from apps.accounts.models import User
from apps.api import inputs
from apps.api import serializers as S
from apps.api.auth import issue_session
from apps.api.upload import UPLOAD_PREFIX
from apps.catalog import services as catalog
from apps.catalog.models import Restaurant
from apps.catalog.services import UNSET, get_object
from apps.core.models import Configuration, ShopType, Zone
from apps.core.validators import is_id
from apps.delivery import office_chat
from apps.delivery.models import Rider
from apps.delivery.services import accept_cash
from apps.delivery.wallet import cash_held_by_rider, rider_cash
from apps.orders import dispatch, ratings, services, transfers
from apps.orders.models import (
    ACTIVE_STATUSES,
    CLOSED_STATUSES,
    Order,
    OrderSource,
    OrderStatus,
    Rating,
    TransferPayment,
)

from .common import UserError, as_dict, authenticate_throttled, ctx, guarded, paginate, parse_scheduled
from .config import mutation, query
from .customer import IDEMPOTENCY_KEY_RE, errand_args
from .store import clean_opening_times

PERM = {
    "dispatch": "orders.change_order",
    "couriers": "delivery.view_rider",
    "merchants": "catalog.change_restaurant",
    "settings": "core.change_configuration",
}
SEND_PERM = "delivery.add_officemessage"
ORDER_PERM = "orders.add_order"
ORDER_LIMIT = 300


def _need(info, capability=None, perm=None):
    return ctx(info).require_office(perm or (PERM[capability] if capability else None))


def _me(user):
    return {"_id": str(user.pk), "username": user.username, "name": user.name or None,
            "capabilities": [c for c, perm in PERM.items() if user.has_perm(perm)]}


def _order_id(value):
    if not is_id(value):
        raise UserError(_("Order not found"))
    return value


# ---------------- sign-in ----------------

@mutation.field("officeLogin")
@guarded
def resolve_office_login(obj, info, username, password, notificationToken=None):
    user = authenticate_throttled(info, username, password)
    if user is None or not user.is_staff:
        raise UserError(_("Wrong username or password"))
    if notificationToken:
        user.notification_token = notificationToken
        user.save(update_fields=["notification_token"])
    token, exp, refresh, refresh_exp = issue_session(user, office=True)
    return {"token": token, "tokenExpiry": exp.isoformat(), "refreshToken": refresh,
            "refreshTokenExpiration": refresh_exp.timestamp(), "me": _me(user)}


@query.field("officeMe")
def resolve_office_me(obj, info):
    return _me(ctx(info).user) if ctx(info).is_office else None


@mutation.field("officeSaveToken")
@guarded
def resolve_office_save_token(obj, info, token=None):
    user = _need(info)
    user.notification_token = token or ""
    user.save(update_fields=["notification_token"])
    return True


# ---------------- orders ----------------

def _queue(name):
    now = timezone.now()
    if name == "officeQueue":
        return Q(order_status=OrderStatus.PENDING, restaurant__staff__isnull=True)
    if name == "pending":
        return Q(order_status=OrderStatus.PENDING)
    if name == "unassigned":
        return Q(order_status=OrderStatus.ACCEPTED, is_picked_up=False, rider__isnull=True, own_delivery=False)
    if name == "active":
        return Q(order_status__in=ACTIVE_STATUSES)
    if name == "done":
        return Q(order_status__in=CLOSED_STATUSES, updated_at__gte=now - timedelta(hours=24))
    raise UserError(_("Unknown list"))


@query.field("officeOrders")
@guarded
def resolve_office_orders(obj, info, queue, limit=None, offset=None):
    _need(info, "dispatch")
    qs = S.orders_qs(Order.objects.filter(_queue(queue))).order_by("-created_at", "-pk")
    return [S.order(o) for o in paginate(qs, limit=limit, offset=offset, default=ORDER_LIMIT, maximum=ORDER_LIMIT)]


@query.field("officeOrder")
@guarded
def resolve_office_order(obj, info, id):
    _need(info, "dispatch")
    o = S.orders_qs(Order.objects.filter(pk=id)).first() if is_id(id) else None
    return S.order(o) if o else None


def _customer_by_phone(raw_phone, for_update=False):
    """(E.164 phone, the customer with it or None); a staff, courier or blocked account is not a customer to order for."""
    phone = otp.normalize_phone(raw_phone)
    qs = User.objects.select_for_update() if for_update else User.objects
    user = qs.filter(phone=phone).first()
    if user is not None and (user.role != User.Role.CUSTOMER or not user.is_active):
        raise UserError(_("This phone number belongs to another account"))
    return phone, user


@query.field("officeCustomerLookup")
@guarded
def resolve_office_customer_lookup(obj, info, phone):
    _need(info, perm=ORDER_PERM)
    user = _customer_by_phone(phone)[1]
    if user is None:
        return {"user": None, "addresses": [], "ordersCount": 0, "lastOrders": []}
    orders = Order.objects.filter(user=user)
    return {
        "user": {"_id": str(user.pk), "name": user.name or None, "phone": user.phone_str},
        "addresses": [{"_id": str(a.pk), "label": a.label, "deliveryAddress": a.delivery_address,
                       "details": a.details, "latitude": a.location.y, "longitude": a.location.x}
                      for a in user.addresses.all()],
        "ordersCount": orders.count(),
        "lastOrders": [{"_id": str(o.pk), "orderId": o.order_id, "restaurantName": o.restaurant.name,
                        "orderAmount": S.money(o.order_amount), "createdAt": S.iso(o.created_at),
                        "deliveryAddress": o.delivery_address, "details": o.delivery_details,
                        "latitude": o.delivery_location.y, "longitude": o.delivery_location.x}
                       for o in orders.select_related("restaurant").order_by("-created_at", "-pk")[:5]],
    }


def _office_order(info, input, place):
    """An operator takes the order by phone. The customer is found by phone or created (no password, phone unconfirmed).
    place(customer, actor, key) makes the order."""
    actor = _need(info, perm=ORDER_PERM)
    key = input.get("idempotencyKey")
    if key is not None and not IDEMPOTENCY_KEY_RE.fullmatch(key):
        raise UserError(_("Invalid request key"))
    name = (input.get("name") or "").strip()[:150]
    with transaction.atomic():
        phone, customer = _customer_by_phone(input["phone"], for_update=True)
        if customer is None:
            try:
                with transaction.atomic():
                    customer = User.objects.create_customer(phone, name)
            except IntegrityError:  # a parallel request made the account first
                customer = _customer_by_phone(phone, for_update=True)[1]
        elif name and not customer.name:
            customer.name = name
            customer.save(update_fields=["name"])
        order = place(customer, actor, key)
    return S.order(S.orders_qs(Order.objects.filter(pk=order.pk)).get())


@mutation.field("officeCreateOrder")
@guarded
def resolve_office_create_order(obj, info, input):
    return _office_order(info, input, lambda customer, actor, key: services.place_order(
        customer,
        restaurant_id=input["restaurantId"],
        order_input=input["orderInput"],
        payment_method="COD",
        address=as_dict(input.get("address"), "address"),
        is_picked_up=bool(input.get("isPickedUp")),
        instructions=input.get("instructions") or "",
        idempotency_key=key,
        recipient=input.get("recipient"),
        scheduled_for=parse_scheduled(input.get("scheduledFor")),
        source=OrderSource.OFFICE,
        placed_by=actor,
    ))


@mutation.field("officeCreateErrand")
@guarded
def resolve_office_create_errand(obj, info, input):
    return _office_order(info, input, lambda customer, actor, key: services.place_errand(
        customer, **errand_args(input), source=OrderSource.OFFICE, placed_by=actor))


@query.field("riderSuggestions")
@guarded
def resolve_rider_suggestions(obj, info, orderId):
    _need(info, "dispatch")
    order = get_object(Order.objects.select_related("restaurant"), orderId, _("Order"))
    return [{"rider": S.office_rider(s["rider"], active_orders=s["active_orders"]),
             "distanceKm": s["distance_km"], "activeOrders": s["active_orders"]}
            for s in dispatch.rider_suggestions(order)]


@mutation.field("officeAssignRider")
@guarded
def resolve_office_assign(obj, info, orderId, riderId):
    user = _need(info, "dispatch")
    rider = get_object(Rider, riderId, _("Courier"), is_active=True)
    return S.order(services.staff_assign(_order_id(orderId), rider, user, reassign=True))


@mutation.field("officeAcceptOrder")
@guarded
def resolve_office_accept(obj, info, orderId, minutes=None):
    user = _need(info, "dispatch")
    return S.order(services.merchant_accept(_order_id(orderId), None, user, minutes))


@mutation.field("officeOrderReady")
@guarded
def resolve_office_ready(obj, info, orderId):
    user = _need(info, "dispatch")
    return S.order(services.merchant_ready(_order_id(orderId), None, user))


@mutation.field("officeRejectOrder")
@guarded
def resolve_office_reject(obj, info, orderId, reason):
    user = _need(info, "dispatch")
    return S.order(services.merchant_reject(_order_id(orderId), None, user, catalog.text(reason, _("a reason"), 255)))


@mutation.field("officeHandedOver")
@guarded
def resolve_office_handed(obj, info, orderId):
    user = _need(info, "dispatch")
    return S.order(services.merchant_handed_to_customer(_order_id(orderId), None, user))


@mutation.field("officeOrderDelivered")
@guarded
def resolve_office_delivered(obj, info, orderId):
    user = _need(info, "dispatch")
    return S.order(services.merchant_delivered(_order_id(orderId), None, user))


@mutation.field("officeCancelOrder")
@guarded
def resolve_office_cancel(obj, info, orderId, reason):
    user = _need(info, "dispatch")
    return S.order(services.staff_cancel(_order_id(orderId), user, catalog.text(reason, _("a reason"), 255)))


# ---------------- couriers and chat ----------------

def _riders():
    qs = Rider.objects.select_related("user", "zone").annotate(
        load=Count("orders", filter=Q(orders__order_status__in=dispatch.LOAD_STATUSES), distinct=True),
        unread_n=Count("office_messages", filter=Q(office_messages__from_office=False,
                                                   office_messages__read_at__isnull=True), distinct=True))
    return ratings.annotate(qs, Rating.Target.RIDER, "rating")


def _office_rider(rd, cash=None):
    return S.office_rider(rd, active_orders=rd.load, unread=rd.unread_n,
                          cash_held=None if cash is None else cash.get(rd.pk, Decimal(0)))


@query.field("officeRiders")
@guarded
def resolve_office_riders(obj, info, search=None, onlineOnly=None, limit=None, offset=None):
    _need(info, "couriers")
    qs = _riders()
    if onlineOnly:
        qs = qs.filter(available=True)
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(Q(user__name__icontains=s) | Q(user__username__icontains=s) | Q(user__phone__icontains=s))
    rows = paginate(qs.order_by("-available", "user__name", "pk"), limit=limit, offset=offset,
                    default=settings.OFFICE_LIST_CAP, maximum=settings.OFFICE_LIST_CAP)
    cash = cash_held_by_rider()
    return [_office_rider(rd, cash) for rd in rows]


@query.field("officeRider")
@guarded
def resolve_office_rider(obj, info, id):
    _need(info, "couriers")
    rd = _riders().filter(pk=id).first() if is_id(id) else None
    return _office_rider(rd) if rd else None


@query.field("officeRiderCash")
@guarded
def resolve_office_rider_cash(obj, info, riderId):
    _need(info, "couriers")
    return S.rider_cash(rider_cash(get_object(Rider, riderId, _("Courier"))))


@mutation.field("officeAcceptCash")
@guarded
def resolve_office_accept_cash(obj, info, riderId, amount, note=None):
    user = _need(info, perm="delivery.add_cashhandin")
    rider = get_object(Rider.objects.select_related("user"), riderId, _("Courier"))
    return S.cash_handin(accept_cash(rider, inputs.money(amount, _("The amount")), user, (note or "").strip()))


# ---------------- transfers ----------------

@query.field("officeTransfers")
@guarded
def resolve_office_transfers(obj, info, status=None, limit=None, offset=None):
    _need(info, "dispatch")
    status = (status or TransferPayment.Status.PENDING).upper()
    if status not in TransferPayment.Status.values:
        raise UserError(_("Unknown list"))
    qs = TransferPayment.objects.filter(status=status).select_related("rider__user").order_by("-created_at", "-pk")
    rows = paginate(qs, limit=limit, offset=offset, default=ORDER_LIMIT, maximum=ORDER_LIMIT)
    orders = S.orders_qs(Order.objects.filter(pk__in=[t.order_id for t in rows])).in_bulk()
    for t in rows:
        t.order = orders[t.order_id]
    return [S.transfer_payment(t) for t in rows]


@mutation.field("officeMarkTransfer")
@guarded
def resolve_office_mark_transfer(obj, info, orderId, note=None):
    user = _need(info, "dispatch")
    return S.order(transfers.office_mark(_order_id(orderId), user, (note or "").strip()))


@mutation.field("officeUnmarkTransfer")
@guarded
def resolve_office_unmark_transfer(obj, info, orderId):
    user = _need(info, "dispatch")
    return S.order(transfers.office_unmark(_order_id(orderId), user))


@mutation.field("officeReviewTransfer")
@guarded
def resolve_office_review_transfer(obj, info, id, confirm, note=None):
    user = _need(info, "dispatch")
    t = transfers.review(id if is_id(id) else 0, user, confirm, (note or "").strip())
    t.order = S.orders_qs(Order.objects.filter(pk=t.order_id)).get()
    return S.transfer_payment(t)


@query.field("officeChat")
@guarded
def resolve_office_chat(obj, info, riderId):
    _need(info, "couriers")
    rider = get_object(Rider, riderId, _("Courier"))
    return [S.office_message(m) for m in office_chat.thread(rider)]


def _send(rider, user, text, from_office):
    try:
        return S.office_message(office_chat.send(rider, user, text, from_office))
    except office_chat.ChatError as e:
        raise UserError(str(e)) from None


@mutation.field("officeSendMessage")
@guarded
def resolve_office_send(obj, info, riderId, message):
    user = _need(info, perm=SEND_PERM)
    return _send(get_object(Rider, riderId, _("Courier")), user, message, True)


@mutation.field("officeMarkChatRead")
@guarded
def resolve_office_mark_read(obj, info, riderId):
    _need(info, "couriers")
    office_chat.mark_read(get_object(Rider, riderId, _("Courier")), by_office=True)
    return True


@query.field("riderOfficeChat")
def resolve_rider_office_chat(obj, info):
    return [S.office_message(m) for m in office_chat.thread(ctx(info).require_rider())]


@mutation.field("riderSendOfficeMessage")
@guarded
def resolve_rider_send(obj, info, message):
    rider = ctx(info).require_rider()
    return _send(rider, ctx(info).user, message, False)


@mutation.field("riderMarkOfficeChatRead")
def resolve_rider_mark_read(obj, info):
    office_chat.mark_read(ctx(info).require_rider(), by_office=False)
    return True


# ---------------- settings ----------------

@query.field("dispatchSettings")
def resolve_dispatch_settings(obj, info):
    _need(info)
    return S.dispatch_settings(Configuration.get())


@mutation.field("setDispatchSettings")
@guarded
def resolve_set_dispatch(obj, info, mode=None, officePhone=None, maxRiderLoad=None):
    _need(info, "settings")
    c = Configuration.get()
    if mode is not None:
        if mode not in Configuration.DispatchMode.values:
            raise UserError(_("Unknown dispatch mode"))
        c.dispatch_mode = mode
    if officePhone is not None:
        c.office_phone = officePhone.strip()[:32]
    if maxRiderLoad is not None:
        if not 1 <= maxRiderLoad <= 20:
            raise UserError(_("A courier can carry from 1 to 20 orders"))
        c.max_rider_load = maxRiderLoad
    c.save()
    return S.dispatch_settings(c)


# ---------------- merchants ----------------

def _image(data, key):
    """Storage name of a file already in media (uploaded through /office/upload).

    Key omitted: UNSET (keep the picture). Explicit null or "": "" (remove it).
    """
    if key not in data:
        return UNSET
    url = data[key]
    if not url:
        return ""
    path = urlparse(url).path
    prefix = settings.MEDIA_URL
    name = path[len(prefix):] if path.startswith(prefix) else ""
    if not name.startswith(UPLOAD_PREFIX) or ".." in name or not default_storage.exists(name):
        raise UserError(_("Upload the image first"))
    return name


@query.field("officeMerchants")
@guarded
def resolve_office_merchants(obj, info, search=None, limit=None, offset=None):
    _need(info, "merchants")
    qs = ratings.annotate(catalog.merchants(), Rating.Target.RESTAURANT, "rating")
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(Q(name__icontains=s) | Q(phone__icontains=s) | Q(address__icontains=s))
    rows = paginate(qs.order_by("name", "pk"), limit=limit, offset=offset,
                    default=settings.OFFICE_LIST_CAP, maximum=settings.OFFICE_LIST_CAP)
    return [S.office_merchant(r) for r in rows]


@query.field("officeMerchant")
@guarded
def resolve_office_merchant(obj, info, id):
    _need(info, "merchants")
    r = catalog.merchants().filter(pk=id).first() if is_id(id) else None
    return S.office_merchant(r) if r else None


@query.field("officeZones")
def resolve_office_zones(obj, info):
    _need(info)
    return [S.zone(z) for z in Zone.objects.filter(is_active=True)]


@query.field("officeShopTypes")
def resolve_office_shop_types(obj, info):
    _need(info)
    return [{"_id": str(s.pk), "name": s.name, "slug": s.slug, "image": S.media(s.image)}
            for s in ShopType.objects.filter(is_active=True)]


@mutation.field("officeSaveMerchant")
@guarded
def resolve_office_save_merchant(obj, info, input):
    user = _need(info, "merchants")
    times = input.get("openingTimes")
    opening = clean_opening_times(times) if times is not None else UNSET
    pk = catalog.save_merchant(user, input, opening_times=opening,
                               image=_image(input, "image"), logo=_image(input, "logo"))
    return S.office_merchant(catalog.merchants().get(pk=pk))


# ---------------- menus ----------------

def _restaurant(info, restaurant_id):
    _need(info, "merchants")
    return get_object(Restaurant, restaurant_id, _("Merchant"))


@query.field("officeMenu")
@guarded
def resolve_office_menu(obj, info, restaurantId):
    return [S.menu_category(c) for c in catalog.menu(_restaurant(info, restaurantId))]


@query.field("officeAddons")
@guarded
def resolve_office_addons(obj, info, restaurantId):
    r = _restaurant(info, restaurantId)
    return [S.addon(a) for a in r.addons.prefetch_related("options")]


@query.field("officeOptions")
@guarded
def resolve_office_options(obj, info, restaurantId):
    return [S.option(o) for o in _restaurant(info, restaurantId).options.all()]


@mutation.field("officeSaveCategory")
@guarded
def resolve_office_save_category(obj, info, restaurantId, title, id=None):
    return S.menu_category(catalog.save_category(_restaurant(info, restaurantId), title, id))


@mutation.field("officeDeleteCategory")
@guarded
def resolve_office_delete_category(obj, info, id):
    _need(info, "merchants")
    catalog.delete_category(id)
    return True


@mutation.field("officeSaveFood")
@guarded
def resolve_office_save_food(obj, info, input):
    r = _restaurant(info, input["restaurantId"])
    return S.food(catalog.save_food(r, input, image=_image(input, "image")))


@mutation.field("officeDeleteFood")
@guarded
def resolve_office_delete_food(obj, info, id):
    _need(info, "merchants")
    catalog.delete_food(id)
    return True


@mutation.field("officeSaveAddon")
@guarded
def resolve_office_save_addon(obj, info, input):
    return S.addon(catalog.save_addon(_restaurant(info, input["restaurantId"]), input))


@mutation.field("officeDeleteAddon")
@guarded
def resolve_office_delete_addon(obj, info, id):
    _need(info, "merchants")
    catalog.delete_addon(id)
    return True
