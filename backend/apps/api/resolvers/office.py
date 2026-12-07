"""Office app («Dastras Офис») and the courier's side of the office chat. See docs/office.md.

Everything here needs a staff user; what a person may do comes from Django permissions.
"""
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse

from django.conf import settings
from django.contrib.gis.geos import Point
from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.text import slugify
from django.utils.translation import gettext as _

from apps.api import serializers as S
from apps.api.auth import issue_token
from apps.api.upload import UPLOAD_PREFIX
from apps.catalog.models import Addon, Category, Food, Option, Restaurant, Variation
from apps.core.models import Configuration, ShopType, Zone
from apps.delivery import office_chat
from apps.delivery.models import Rider
from apps.orders import dispatch, services
from apps.orders.models import ACTIVE_STATUSES, CLOSED_STATUSES, Order, OrderStatus

from .common import UserError, authenticate_throttled, ctx, guarded
from .config import mutation, query
from .store import clean_opening_times
from .store_menu import _menu, _price, _text

PERM = {
    "dispatch": "orders.change_order",
    "couriers": "delivery.view_rider",
    "merchants": "catalog.change_restaurant",
    "settings": "core.change_configuration",
}
SEND_PERM = "delivery.add_officemessage"
ORDER_RELATED = ("restaurant__created_by", "user", "rider__user", "zone")
ORDER_LIMIT = 300


def _need(info, capability=None, perm=None):
    return ctx(info).require_office(perm or (PERM[capability] if capability else None))


def _me(user):
    return {"_id": str(user.pk), "username": user.username, "name": user.name or None,
            "capabilities": [c for c, perm in PERM.items() if user.has_perm(perm)]}


def _order_id(value):
    if not str(value).isdigit():
        raise UserError(_("Order not found"))
    return value


def _get(model, pk, what, **filters):
    qs = model if hasattr(model, "filter") else model.objects  # a model or a queryset
    obj = qs.filter(pk=pk, **filters).first() if str(pk).isdigit() else None
    if obj is None:
        raise UserError(_("%(what)s not found") % {"what": what})
    return obj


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
    token, exp = issue_token(user, office=True)
    return {"token": token, "tokenExpiry": exp.isoformat(), "me": _me(user)}


@query.field("officeMe")
def resolve_office_me(obj, info):
    user = ctx(info).user
    return _me(user) if user is not None and user.is_staff else None


@mutation.field("officeSaveToken")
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
        return Q(order_status=OrderStatus.ACCEPTED, is_picked_up=False, rider__isnull=True)
    if name == "active":
        return Q(order_status__in=ACTIVE_STATUSES)
    if name == "done":
        return Q(order_status__in=CLOSED_STATUSES, updated_at__gte=now - timedelta(hours=24))
    raise UserError(_("Unknown list"))


@query.field("officeOrders")
@guarded
def resolve_office_orders(obj, info, queue):
    _need(info, "dispatch")
    qs = Order.objects.filter(_queue(queue)).select_related(*ORDER_RELATED).prefetch_related("restaurant__staff")
    return [S.order(o) for o in qs[:ORDER_LIMIT]]


@query.field("officeOrder")
@guarded
def resolve_office_order(obj, info, id):
    _need(info, "dispatch")
    o = Order.objects.select_related(*ORDER_RELATED).filter(pk=id).first() if str(id).isdigit() else None
    return S.order(o) if o else None


@query.field("riderSuggestions")
@guarded
def resolve_rider_suggestions(obj, info, orderId):
    _need(info, "dispatch")
    order = _get(Order.objects.select_related("restaurant"), orderId, _("Order"))
    return [{"rider": S.office_rider(s["rider"], active_orders=s["active_orders"]),
             "distanceKm": s["distance_km"], "activeOrders": s["active_orders"]}
            for s in dispatch.rider_suggestions(order)]


@mutation.field("officeAssignRider")
@guarded
def resolve_office_assign(obj, info, orderId, riderId):
    user = _need(info, "dispatch")
    rider = _get(Rider, riderId, _("Courier"), is_active=True)
    return S.order(services.staff_assign(_order_id(orderId), rider, user))


@mutation.field("officeAcceptOrder")
@guarded
def resolve_office_accept(obj, info, orderId, minutes=None):
    user = _need(info, "dispatch")
    return S.order(services.merchant_accept(_order_id(orderId), None, user, minutes))


@mutation.field("officeRejectOrder")
@guarded
def resolve_office_reject(obj, info, orderId, reason):
    user = _need(info, "dispatch")
    return S.order(services.merchant_reject(_order_id(orderId), None, user, _text(reason, _("a reason"), 255)))


@mutation.field("officeHandedOver")
@guarded
def resolve_office_handed(obj, info, orderId):
    user = _need(info, "dispatch")
    return S.order(services.merchant_handed_to_customer(_order_id(orderId), None, user))


@mutation.field("officeCancelOrder")
@guarded
def resolve_office_cancel(obj, info, orderId, reason):
    user = _need(info, "dispatch")
    return S.order(services.staff_cancel(_order_id(orderId), user, _text(reason, _("a reason"), 255)))


# ---------------- couriers and chat ----------------

def _riders():
    return Rider.objects.select_related("user", "zone").annotate(
        load=Count("orders", filter=Q(orders__order_status__in=dispatch.LOAD_STATUSES), distinct=True),
        unread_n=Count("office_messages", filter=Q(office_messages__from_office=False,
                                                   office_messages__read_at__isnull=True), distinct=True))


def _office_rider(rd):
    return S.office_rider(rd, active_orders=rd.load, unread=rd.unread_n)


@query.field("officeRiders")
@guarded
def resolve_office_riders(obj, info, search=None, onlineOnly=None):
    _need(info, "couriers")
    qs = _riders()
    if onlineOnly:
        qs = qs.filter(available=True)
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(Q(user__name__icontains=s) | Q(user__username__icontains=s) | Q(user__phone__icontains=s))
    return [_office_rider(rd) for rd in qs.order_by("-available", "user__name", "pk")]


@query.field("officeRider")
@guarded
def resolve_office_rider(obj, info, id):
    _need(info, "couriers")
    rd = _riders().filter(pk=id).first() if str(id).isdigit() else None
    return _office_rider(rd) if rd else None


@query.field("officeChat")
@guarded
def resolve_office_chat(obj, info, riderId):
    _need(info, "couriers")
    rider = _get(Rider, riderId, _("Courier"))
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
    return _send(_get(Rider, riderId, _("Courier")), user, message, True)


@mutation.field("officeMarkChatRead")
@guarded
def resolve_office_mark_read(obj, info, riderId):
    _need(info, "couriers")
    office_chat.mark_read(_get(Rider, riderId, _("Courier")), by_office=True)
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

def _merchants():
    return Restaurant.objects.select_related("shop_type", "created_by", "zone").annotate(staff_n=Count("staff"))


def _tr(obj, field, value):
    """Set a translated text: Russian and base always, Tajik only if nobody translated it separately."""
    old_ru, old_tg = getattr(obj, f"{field}_ru"), getattr(obj, f"{field}_tg")
    setattr(obj, field, value)
    setattr(obj, f"{field}_ru", value)
    setattr(obj, f"{field}_tg", value if not old_tg or old_tg == old_ru else old_tg)


def _image(obj, attr, data, key):
    """Point an image field at a file already in media (uploaded through /office/upload).

    Key omitted: keep the picture. Explicit null or "": remove it.
    """
    if key not in data:
        return
    url = data[key]
    if not url:
        setattr(obj, attr, "")
        return
    path = urlparse(url).path
    prefix = settings.MEDIA_URL
    name = path[len(prefix):] if path.startswith(prefix) else ""
    if not name.startswith(UPLOAD_PREFIX) or ".." in name or not default_storage.exists(name):
        raise UserError(_("Upload the image first"))
    setattr(obj, attr, name)


def _unique_slug(name, exclude_pk=None):
    base = slugify(name)[:40] or "shop"
    slug, n = base, 1
    while Restaurant.objects.filter(slug=slug).exclude(pk=exclude_pk).exists():
        n += 1
        slug = f"{base}-{n}"
    return slug


@query.field("officeMerchants")
@guarded
def resolve_office_merchants(obj, info, search=None):
    _need(info, "merchants")
    qs = _merchants()
    if search and search.strip():
        s = search.strip()
        qs = qs.filter(Q(name__icontains=s) | Q(phone__icontains=s) | Q(address__icontains=s))
    return [S.office_merchant(r) for r in qs]


@query.field("officeMerchant")
@guarded
def resolve_office_merchant(obj, info, id):
    _need(info, "merchants")
    r = _merchants().filter(pk=id).first() if str(id).isdigit() else None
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


def _coords(data):
    try:
        lat, lng = float(data["latitude"]), float(data["longitude"])
    except (KeyError, TypeError, ValueError):
        raise UserError(_("Choose the location on the map")) from None
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise UserError(_("Choose the location on the map"))
    return Point(lng, lat, srid=4326)


def _minutes(value):
    if not 1 <= value <= 600:
        raise UserError(_("Enter the delivery time in minutes"))
    return value


@mutation.field("officeSaveMerchant")
@guarded
@transaction.atomic
def resolve_office_save_merchant(obj, info, input):
    user = _need(info, "merchants")
    r = _get(Restaurant, input["id"], _("Merchant")) if input.get("id") else None
    new = r is None
    if new:
        r = Restaurant(created_by=user, is_active=True)
    name, address = _text(input.get("name"), _("a name"), 120), _text(input.get("address"), _("an address"), 255)
    point = _coords(input)
    if input.get("zoneId"):
        zone = _get(Zone, input["zoneId"], _("Zone"))
    else:
        zone = services.zone_for(point)
        if zone is None:
            raise UserError(_("No delivery zone covers this point"))
    _tr(r, "name", name)
    _tr(r, "address", address)
    r.location, r.zone = point, zone
    if "phone" in input:
        r.phone = (input["phone"] or "").strip()[:32]
    if "shopTypeId" in input:
        r.shop_type = _get(ShopType, input["shopTypeId"], _("Shop type")) if input["shopTypeId"] else None
    if input.get("deliveryTime") is not None:
        r.delivery_time = _minutes(input["deliveryTime"])
    if input.get("minimumOrder") is not None:
        if input["minimumOrder"] < 0:
            raise UserError(_("The minimum order cannot be negative"))
        r.minimum_order = _decimal(input["minimumOrder"])
    for key, attr in (("isActive", "is_active"), ("isAvailable", "is_available")):
        if input.get(key) is not None:
            setattr(r, attr, bool(input[key]))
    if input.get("openingTimes") is not None:
        r.opening_times = clean_opening_times(input["openingTimes"])
    _image(r, "image", input, "image")
    _image(r, "logo", input, "logo")
    if new:
        r.slug = _unique_slug(name)
    r.save()
    return S.office_merchant(_merchants().get(pk=r.pk))


# ---------------- menus ----------------

def _decimal(value):
    return Decimal(str(value)).quantize(Decimal("0.01"))


def _restaurant(info, restaurant_id):
    _need(info, "merchants")
    return _get(Restaurant, restaurant_id, _("Merchant"))


def _category_out(c):
    return {**S.category(c), "foods": [S.food(f) for f in c.foods.all()]}


@query.field("officeMenu")
@guarded
def resolve_office_menu(obj, info, restaurantId):
    return _menu(_restaurant(info, restaurantId))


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
    r = _restaurant(info, restaurantId)
    c = _get(Category, id, _("Category"), restaurant=r) if id else Category(restaurant=r, sort_order=r.categories.count())
    _tr(c, "title", _text(title, _("a name")))
    c.save()
    return _category_out(c)


@mutation.field("officeDeleteCategory")
@guarded
def resolve_office_delete_category(obj, info, id):
    _need(info, "merchants")
    c = _get(Category, id, _("Category"))
    if c.foods.exists():
        raise UserError(_("Delete the items first"))
    c.delete()
    return True


def _addon_ids(r, ids):
    ids = {int(i) for i in ids or [] if str(i).isdigit()}
    addons = list(Addon.objects.filter(pk__in=ids, restaurant=r))
    if len(addons) != len(ids):
        raise UserError(_("Add-on group not found"))
    return addons


@mutation.field("officeSaveFood")
@guarded
@transaction.atomic
def resolve_office_save_food(obj, info, input):
    r = _restaurant(info, input["restaurantId"])
    cat = _get(Category, input["categoryId"], _("Category"), restaurant=r)
    f = _get(Food, input["id"], _("Item"), category__restaurant=r) if input.get("id") else Food(sort_order=cat.foods.count())
    variations = input.get("variations") or []
    if not variations:
        raise UserError(_("Add at least one price"))
    f.category = cat
    _tr(f, "title", _text(input.get("title"), _("a name"), 150))
    _tr(f, "description", (input.get("description") or "").strip()[:500])
    _image(f, "image", input, "image")
    for key, attr in (("isActive", "is_active"), ("isOutOfStock", "is_out_of_stock")):
        if input.get(key) is not None:
            setattr(f, attr, bool(input[key]))
    f.save()
    kept = []
    for raw in variations:
        v = _get(Variation, raw["id"], _("Price option"), food=f) if raw.get("id") else Variation(food=f)
        _tr(v, "title", _text(raw.get("title"), _("a name")))
        v.price = _price(raw.get("price"))
        v.discounted = _price(raw["discounted"]) if raw.get("discounted") else None
        if raw.get("isOutOfStock") is not None:
            v.is_out_of_stock = bool(raw["isOutOfStock"])
        v.save()
        if raw.get("addonIds") is not None:
            v.addons.set(_addon_ids(r, raw["addonIds"]))
        kept.append(v.pk)
    f.variations.exclude(pk__in=kept).delete()
    return S.food(Food.objects.get(pk=f.pk))


@mutation.field("officeDeleteFood")
@guarded
def resolve_office_delete_food(obj, info, id):
    _need(info, "merchants")
    _get(Food, id, _("Item")).delete()
    return True


def _option_price(value):
    try:
        p = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise UserError(_("Enter a price")) from None
    if p < 0 or p > 100000:
        raise UserError(_("Enter a price"))
    return p


@mutation.field("officeSaveAddon")
@guarded
@transaction.atomic
def resolve_office_save_addon(obj, info, input):
    r = _restaurant(info, input["restaurantId"])
    a = _get(Addon, input["id"], _("Add-on group"), restaurant=r) if input.get("id") else Addon(restaurant=r)
    lo, hi = input.get("quantityMinimum"), input.get("quantityMaximum")
    if lo is None or hi is None or lo < 0 or hi < max(lo, 1):
        raise UserError(_("The most picks must be at least 1 and not less than the fewest"))
    options = input.get("options") or []
    if not options:
        raise UserError(_("Add at least one option"))
    _tr(a, "title", _text(input.get("title"), _("a name")))
    _tr(a, "description", (input.get("description") or "").strip()[:255])
    a.quantity_minimum, a.quantity_maximum = lo, hi
    a.save()
    kept = []
    for raw in options:
        o = _get(Option, raw["id"], _("Option"), restaurant=r, addons=a) if raw.get("id") else Option(restaurant=r)
        _tr(o, "title", _text(raw.get("title"), _("a name")))
        _tr(o, "description", (raw.get("description") or "").strip()[:255])
        o.price = _option_price(raw.get("price"))
        o.save()
        kept.append(o)
    dropped = list(a.options.exclude(pk__in=[o.pk for o in kept]))
    a.options.set(kept)
    for o in dropped:
        if not o.addons.exists():  # shared options stay with the other groups
            o.delete()
    return S.addon(Addon.objects.get(pk=a.pk))


@mutation.field("officeDeleteAddon")
@guarded
@transaction.atomic
def resolve_office_delete_addon(obj, info, id):
    _need(info, "merchants")
    a = _get(Addon, id, _("Add-on group"))
    options = list(a.options.all())
    a.delete()
    for o in options:
        if not o.addons.exists():
            o.delete()
    return True
