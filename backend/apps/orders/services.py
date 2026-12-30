"""Order business rules: pricing, placing, status changes and who may make them.

The customer app sends its own deliveryCharges, taxationAmount and totals. They
are never trusted: everything is recalculated here with the same formulas the
app uses (apps/orders/README in docs/), so the app's preview and our total agree.
"""
from dataclasses import dataclass
from datetime import datetime, time
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from django.contrib.gis.db.models.functions import Area
from django.contrib.gis.geos import Point
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.catalog.models import Addon, Coupon, Food, Option, Restaurant, Variation
from apps.core.models import Configuration, DeliveryArea, Zone
from apps.core.utils import TWO, haversine_km  # noqa: F401  (haversine_km is re-exported to dispatch)
from apps.core.validators import is_id, parse_point

from . import events, voice
from .audit import ORDER_ERASED, scrub_audit_log
from .models import (
    ACTIVE_STATUSES,
    ChatMessage,
    ErrandPayer,
    Order,
    OrderChange,
    OrderItem,
    OrderKind,
    OrderSource,
    OrderStatus,
    Rating,
)

MAX_TIP = Decimal(1000)  # TJS
MAX_CHANGE = Decimal(5000)  # the largest price or extra that can be offered for a menu order, TJS
MIN_LEAD = timezone.timedelta(minutes=45)  # a scheduled order is placed at least this long ahead...
MAX_LEAD = timezone.timedelta(days=7)  # ...and at most this
RUN_MARGIN_MIN = 30  # a run is offered at least this long after the merchant's usual preparation time
DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]


class OrderError(Exception):
    pass


def q(v) -> Decimal:
    return Decimal(str(v)).quantize(TWO, rounding=ROUND_HALF_UP)


def area_for(p: Point):
    """The price area covering the point: lowest sort_order, then the smallest."""
    return (DeliveryArea.objects.filter(is_active=True, area__covers=p)
            .annotate(size=Area("area")).order_by("sort_order", "size", "pk").first())


def delivery_fee(restaurant: Restaurant, dest: Point, config: Configuration | None = None,
                 area: DeliveryArea | None = None, origin: Point | None = None) -> Decimal:
    """The area's fee; otherwise the customer app's calculateAmount(): flat, or rate x km; never below the rate.
    origin: where the courier starts, when it is not the merchant (errands)."""
    if area is not None:
        return area.fee
    config = config or Configuration.get()
    rate = config.delivery_rate
    if config.cost_type == Configuration.CostType.PER_KM:
        amount = q(Decimal(str(haversine_km(origin or restaurant.location, dest))) * rate)
        return amount if amount > 0 else rate
    return rate


def own_delivery_price(restaurant: Restaurant, dest: Point, config: Configuration, area=None) -> Decimal:
    """What the customer pays a merchant that delivers itself: its own fee, else the platform price with no free-delivery rule."""
    if restaurant.own_delivery_fee is not None:
        return restaurant.own_delivery_fee
    return delivery_fee(restaurant, dest, config, area)


def delivery_price(restaurant: Restaurant, dest: Point, goods: Decimal | None, config: Configuration, area=None):
    """(what the customer pays, the full price, the free-delivery threshold). goods: items after discount."""
    base = delivery_fee(restaurant, dest, config, area)
    threshold = area.free_delivery_from if area is not None and area.free_delivery_from is not None \
        else config.free_delivery_from
    threshold = threshold if threshold and threshold > 0 else None
    free = threshold is not None and goods is not None and goods >= threshold
    return (Decimal(0) if free else base), base, threshold


def delivery_quote(restaurant: Restaurant, dest: Point, items_total: Decimal | None = None) -> dict:
    """What delivering this merchant's food to dest costs: the same pricing place_order applies."""
    if zone_for(dest) is None:
        return {"available": False, "message": _("We do not deliver to this address yet"),
                "fee": None, "base_fee": None, "free_from": None, "area": None, "run_times": [], "next_runs": []}
    config = Configuration.get()
    area = area_for(dest)
    if restaurant.own_delivery:
        fee = own_delivery_price(restaurant, dest, config, area)
        return {"available": True, "message": None, "fee": fee, "base_fee": fee, "free_from": None,
                "area": area, "run_times": [], "next_runs": []}
    fee, base, threshold = delivery_price(restaurant, dest, items_total, config, area)
    return {"available": True, "message": None, "fee": fee, "base_fee": base, "free_from": threshold, "area": area,
            "run_times": list(area.run_times) if area else [], "next_runs": next_runs(area, restaurant) if area and area.run_times else []}


def errand_merchant(config: Configuration | None = None, lock=False) -> Restaurant | None:
    """The active service merchant that carries errands; None while the service is off."""
    rid = (config or Configuration.get()).errand_restaurant_id
    qs = Restaurant.objects.select_for_update() if lock else Restaurant.objects
    return qs.filter(pk=rid, is_active=True).first() if rid else None


def errand_fee(config: Configuration, kind: str, dest: Point, pickup: Point | None, area) -> Decimal:
    """Errands pay the usual area or distance price (from the pickup point when there is one); a purchase adds the surcharge.
    No free-delivery rule: there is no platform goods total to waive it against."""
    fee = delivery_fee(config.errand_restaurant, dest, config, area, origin=pickup)
    return fee + config.errand_fee if kind == OrderKind.SHOPPING else fee


def errand_quote(kind: str, dest: Point, pickup: Point | None = None) -> dict:
    """What an errand to dest costs, shaped like delivery_quote."""
    config = Configuration.get()
    off = {"available": False, "message": None, "fee": None, "base_fee": None, "free_from": None, "area": None,
           "run_times": [], "next_runs": []}
    merchant = errand_merchant(config)
    if merchant is None:
        return {**off, "message": _("The service is not available yet")}
    if kind not in (OrderKind.SHOPPING, OrderKind.PARCEL):
        return {**off, "message": _("Unknown errand type")}
    if zone_for(dest) is None or (pickup is not None and zone_for(pickup) is None):
        return {**off, "message": _("We do not deliver to this address yet")}
    if kind == OrderKind.PARCEL and pickup is None:
        return {**off, "message": _("Choose where to pick the parcel up on the map")}
    area = area_for(dest)
    fee = errand_fee(config, kind, dest, pickup, area)
    return {"available": True, "message": None, "fee": fee, "base_fee": fee, "free_from": None, "area": area,
            "run_times": list(area.run_times) if area else [],
            "next_runs": next_runs(area, merchant) if area and area.run_times else []}


def next_runs(area: DeliveryArea, restaurant: Restaurant, now=None, limit=4) -> list:
    """Upcoming runs of the area (today and tomorrow) the merchant can cook for: it must be open when cooking starts."""
    now = now or timezone.now()
    earliest = now + max(MIN_LEAD, timezone.timedelta(minutes=restaurant.delivery_time + RUN_MARGIN_MIN))
    today = timezone.localtime(now).date()
    runs = []
    for day in (today, today + timezone.timedelta(days=1)):
        for hhmm in area.run_times or []:
            hour, minute = map(int, hhmm.split(":"))
            at = timezone.make_aware(datetime.combine(day, time(hour, minute)))
            if at >= earliest and is_open(restaurant, at=at - timezone.timedelta(minutes=restaurant.delivery_time)):
                runs.append(at)
    return runs[:limit]


def _windows(restaurant: Restaurant, day: str):
    """(start, end) minutes of the day's opening windows; end < start means it runs past midnight."""
    for entry in restaurant.opening_times or []:
        if entry.get("day") != day:
            continue
        for t in entry.get("times", []):
            try:
                yield (int(t["startTime"][0]) * 60 + int(t["startTime"][1]),
                       int(t["endTime"][0]) * 60 + int(t["endTime"][1]))
            except (KeyError, IndexError, ValueError, TypeError):
                continue


def is_open(restaurant: Restaurant, at=None) -> bool:
    at = timezone.localtime(at or timezone.now())
    minutes = at.hour * 60 + at.minute
    if any(start <= minutes <= end if start <= end else minutes >= start
           for start, end in _windows(restaurant, DAYS[at.weekday()])):
        return True
    # yesterday's window that spills into today
    return any(end < start and minutes <= end for start, end in _windows(restaurant, DAYS[at.weekday() - 1]))


def zone_for(p: Point):
    return Zone.objects.filter(is_active=True, area__covers=p).first()


def _pick_run(area, restaurant, scheduled_for, now):
    """The nearest run when no time was asked for, otherwise the asked time must be one of the runs."""
    runs = next_runs(area, restaurant, now, limit=None)
    if scheduled_for is None:
        if not runs:
            raise OrderError(_("The merchant is closed now"))
        return runs[0]
    if scheduled_for.replace(second=0, microsecond=0) not in runs:
        times = ", ".join(timezone.localtime(r).strftime("%d.%m %H:%M") for r in runs[:4])
        raise OrderError(_("Delivery to this area runs at fixed times: %(times)s") % {"times": times or "-"})
    return scheduled_for.replace(second=0, microsecond=0)


@dataclass
class PricedLine:
    food: Food
    variation: Variation
    quantity: int
    addons: list  # snapshot dicts
    unit_price: Decimal
    special_instructions: str


MAX_CART_LINES = 100
MAX_ADDON_GROUPS = 20  # per line
MAX_ADDON_OPTIONS = 50  # per group


def _check_cart_size(order_input):
    """Every line and add-on costs queries, so an oversized cart is refused before the merchant row is locked."""
    if len(order_input or []) > MAX_CART_LINES:
        raise OrderError(_("A cart can have at most %(max)s lines") % {"max": MAX_CART_LINES})
    for raw in order_input or []:
        addons = (raw.get("addons") if isinstance(raw, dict) else None) or []
        repeated = len({str(a.get("_id")) for a in addons}) < len(addons)  # the app sends each group once
        if repeated or len(addons) > MAX_ADDON_GROUPS or any(len(a.get("options") or []) > MAX_ADDON_OPTIONS for a in addons):
            raise OrderError(_("Too many add-ons for one item"))


def price_lines(restaurant: Restaurant, order_input: list) -> list[PricedLine]:
    if not order_input:
        raise OrderError(_("The cart is empty"))
    lines = []
    for raw in order_input:
        if not isinstance(raw, dict):
            raise OrderError(_("Invalid cart item"))
        try:
            qty = int(raw.get("quantity") or 0)
        except (TypeError, ValueError):
            qty = 0
        if qty < 1 or qty > 99:
            raise OrderError(_("Invalid quantity"))
        food = Food.objects.filter(pk=raw.get("food"), category__restaurant=restaurant, is_active=True).first()
        if food is None:
            raise OrderError(_("An item in your cart is no longer available"))
        if food.is_out_of_stock:
            raise OrderError(_("%(item)s is out of stock") % {"item": food.title})
        variation = food.variations.filter(pk=raw.get("variation")).first()
        if variation is None or variation.is_out_of_stock:
            raise OrderError(_("%(item)s: this option is not available") % {"item": food.title})
        unit = variation.price
        snap_addons = []
        allowed_addons = set(variation.addons.values_list("pk", flat=True))
        for a in raw.get("addons") or []:
            addon = Addon.objects.filter(pk=a.get("_id"), restaurant=restaurant).first()
            if addon is None or addon.pk not in allowed_addons:
                raise OrderError(_("Invalid add-on for %(item)s") % {"item": food.title})
            opt_ids = [str(o) for o in a.get("options") or []]
            opts = list(Option.objects.filter(pk__in=opt_ids, addons=addon))
            if len(opts) != len(set(opt_ids)):
                raise OrderError(_("Invalid add-on option for %(item)s") % {"item": food.title})
            if not (addon.quantity_minimum <= len(opts) <= max(addon.quantity_maximum, addon.quantity_minimum)):
                raise OrderError(_("Choose between %(min)s and %(max)s options for %(addon)s") % {
                    "min": addon.quantity_minimum, "max": addon.quantity_maximum, "addon": addon.title})
            unit += sum((o.price for o in opts), Decimal(0))
            snap_addons.append({
                "_id": str(addon.pk), "title": addon.title, "description": addon.description,
                "quantityMinimum": addon.quantity_minimum, "quantityMaximum": addon.quantity_maximum,
                "options": [{"_id": str(o.pk), "title": o.title, "description": o.description,
                             "price": str(q(o.price))} for o in opts],
            })
        # Required add-on groups the customer skipped
        chosen = {int(a["_id"]) for a in snap_addons}
        for addon in variation.addons.filter(quantity_minimum__gt=0).exclude(pk__in=chosen):
            raise OrderError(_("Choose at least %(min)s options for %(addon)s") % {
                "min": addon.quantity_minimum, "addon": addon.title})
        lines.append(PricedLine(food, variation, qty, snap_addons, q(unit), str(raw.get("specialInstructions") or "")[:255]))
    return lines


def find_coupon(code, restaurant):
    if not code:
        return None
    c = Coupon.objects.filter(title__iexact=code.strip(), enabled=True).first()
    if c is None or (c.restaurant_id and c.restaurant_id != restaurant.pk):
        return None
    if c.valid_until and c.valid_until < timezone.now():
        return None
    return c


def next_order_id(restaurant: Restaurant) -> str:
    """Takes the next number from the merchant's counter; the caller holds the row lock (place_order)."""
    Restaurant.objects.filter(pk=restaurant.pk).update(order_seq=F("order_seq") + 1)
    n = Restaurant.objects.values_list("order_seq", flat=True).get(pk=restaurant.pk)
    return f"{restaurant.order_prefix}-{restaurant.pk}-{n:05d}"


def clean_recipient(user, recipient, keep_own=False) -> dict:
    """Order fields for a recipient other than the customer ({"name", "phone"}); empty when it is the customer
    (unless keep_own: a parcel always names who receives it)."""
    from apps.accounts.otp import OtpError, normalize_phone

    if not recipient:
        return {}
    try:
        phone = normalize_phone(recipient.get("phone") or "")
    except OtpError:
        raise OrderError(_("Invalid recipient phone number")) from None
    if phone == user.phone_str and not keep_own:
        return {}
    return {"recipient_name": str(recipient.get("name") or "").strip()[:120], "recipient_phone": phone}


def _existing(user, idempotency_key):
    return Order.objects.filter(user=user, idempotency_key=idempotency_key).first() if idempotency_key else None


def _clean_tip(tipping) -> Decimal:
    try:
        tip = max(q(tipping or 0), Decimal(0))
    except (InvalidOperation, ValueError):
        raise OrderError(_("Invalid tip amount")) from None
    if tip > MAX_TIP:
        raise OrderError(_("The tip cannot be more than %(max)s") % {"max": MAX_TIP})
    return tip


def _check_schedule(restaurant, area, scheduled_for, now, run):
    """The time to deliver at (None: as soon as possible). run: the area sends couriers at fixed times."""
    if run:
        scheduled_for = _pick_run(area, restaurant, scheduled_for, now)
    if scheduled_for is not None and not now + MIN_LEAD <= scheduled_for <= now + MAX_LEAD:
        raise OrderError(_("Choose a time at least 45 minutes ahead and within 7 days"))
    # a run is cooked delivery_time before it leaves, so the merchant must be open then, not on arrival
    open_at = scheduled_for - timezone.timedelta(minutes=restaurant.delivery_time) if run else scheduled_for
    if not restaurant.is_available or not is_open(restaurant, at=open_at):
        raise OrderError(_("The merchant is closed now") if scheduled_for is None else _("The merchant is closed at this time"))
    return scheduled_for


def _save_new(fields, user, idempotency_key):
    """(order, created); a lost idempotency race returns the order the winner made."""
    try:
        with transaction.atomic():  # savepoint: the outer transaction survives a lost race
            return Order.objects.create(**fields), True
    except IntegrityError:
        existing = _existing(user, idempotency_key)
        if existing is None:
            raise
        return existing, False


def order_totals(items_total, discount_percent, fee, tax_rate, tip) -> tuple:
    """(discount, tax, total). The fee depends on the discounted goods, so the discount is read first."""
    discount = q(items_total * discount_percent / 100) if discount_percent else Decimal(0)
    tax = q((items_total - discount + fee) * tax_rate / 100)
    return discount, tax, items_total - discount + fee + tax + tip


@transaction.atomic
def place_order(user, *, restaurant_id, order_input, payment_method, address, is_picked_up,
                tipping=0, coupon_code=None, instructions="", order_date=None, idempotency_key=None,
                recipient=None, source=OrderSource.APP, placed_by=None, scheduled_for=None) -> Order:
    existing = _existing(user, idempotency_key)
    if existing is not None:
        return existing
    _check_cart_size(order_input)
    tip = _clean_tip(tipping)
    recipient_fields = clean_recipient(user, recipient)
    config = Configuration.get()
    restaurant = (Restaurant.objects.select_for_update().filter(pk=restaurant_id, is_active=True).first()
                  if is_id(restaurant_id) else None)
    if restaurant is None:
        raise OrderError(_("This merchant is not available"))
    now = timezone.now()
    if (payment_method or "COD").upper() != "COD":
        raise OrderError(_("Only cash on delivery is available"))

    address = address or {}
    dest = parse_point(address.get("latitude"), address.get("longitude"), _("Choose a delivery address on the map"), OrderError)
    area = None
    if is_picked_up:
        zone = restaurant.zone
    else:
        zone = zone_for(dest)
        if zone is None:
            raise OrderError(_("We do not deliver to this address yet"))
        area = area_for(dest)
    own = restaurant.own_delivery and not is_picked_up  # the merchant's own couriers: no runs, no platform subsidy
    run = not own and area is not None and bool(area.run_times)
    scheduled_for = _check_schedule(restaurant, area, scheduled_for, now, run)

    lines = price_lines(restaurant, order_input)
    items_total = sum((ln.unit_price * ln.quantity for ln in lines), Decimal(0))
    if items_total < restaurant.minimum_order:
        raise OrderError(_("The minimum order is %(amount)s") % {"amount": restaurant.minimum_order})

    coupon = find_coupon(coupon_code, restaurant)
    percent = coupon.discount if coupon else 0
    discount = order_totals(items_total, percent, 0, 0, 0)[0]
    fee, subsidy = Decimal(0), Decimal(0)
    if own:
        fee = own_delivery_price(restaurant, dest, config, area)
    elif not is_picked_up:
        fee, base, _threshold = delivery_price(restaurant, dest, items_total - discount, config, area)
        subsidy = base - fee
    discount, tax, total = order_totals(items_total, percent, fee, restaurant.tax, tip)

    fields = dict(
        order_id=next_order_id(restaurant),
        user=user,
        restaurant=restaurant,
        zone=zone,
        delivery_address=str(address.get("deliveryAddress") or "")[:255],
        delivery_details=str(address.get("details") or "")[:255],
        delivery_label=str(address.get("label") or "")[:60],
        delivery_location=dest,
        delivery_voice_id=None if is_picked_up else voice.for_order(user, address),
        payment_method="COD",
        items_total=items_total,
        discount_amount=discount,
        delivery_charges=fee,
        delivery_subsidy=subsidy,
        own_delivery=own,
        delivery_area=area,
        tipping=tip,
        taxation_amount=tax,
        order_amount=total,
        commission_rate=restaurant.effective_commission,
        coupon=coupon,
        is_picked_up=bool(is_picked_up),
        instructions=(instructions or "")[:1000],
        order_date=order_date or timezone.now(),
        scheduled_for=scheduled_for,
        expected_time=scheduled_for or now + timezone.timedelta(minutes=restaurant.delivery_time),
        idempotency_key=idempotency_key or None,
        source=source,
        placed_by=placed_by,
        **recipient_fields,
    )
    order, created = _save_new(fields, user, idempotency_key)
    if not created:
        return order
    OrderItem.objects.bulk_create([
        OrderItem(
            order=order, food=ln.food, title=ln.food.title, description=ln.food.description,
            image=ln.food.image.url if ln.food.image else "", quantity=ln.quantity,
            variation={"_id": str(ln.variation.pk), "title": ln.variation.title,
                       "price": str(q(ln.variation.price)),
                       "discounted": str(q(ln.variation.discounted or 0))},
            addons=ln.addons, special_instructions=ln.special_instructions, unit_price=ln.unit_price,
        )
        for ln in lines
    ])
    events.order_changed(order, "new", actor=user, note="placed")
    return order


def _clean_pickup(kind, pickup):
    """(address, point or None) of where the courier starts. A parcel needs both, a purchase may name neither."""
    pickup = pickup or {}
    address = str(pickup.get("address") or "").strip()[:255]
    has_point = pickup.get("latitude") is not None or pickup.get("longitude") is not None
    if kind == OrderKind.PARCEL and not (address and has_point):
        raise OrderError(_("Say where to pick the parcel up and mark it on the map"))
    point = parse_point(pickup.get("latitude"), pickup.get("longitude"), _("Choose the pickup place on the map"),
                        OrderError) if has_point else None
    return address, point


@transaction.atomic
def place_errand(user, *, kind, details, address, pickup=None, budget=None, recipient=None, payer="",
                 tipping=0, instructions="", scheduled_for=None, idempotency_key=None,
                 source=OrderSource.APP, placed_by=None) -> Order:
    """A buy-and-deliver or parcel order. It is an ordinary order to the service merchant, with no menu items:
    the platform's money is the delivery price (+ tip); the purchase is the courier's own money (Order.purchase_amount)."""
    existing = _existing(user, idempotency_key)
    if existing is not None:
        return existing
    config = Configuration.get()
    merchant = errand_merchant(config, lock=True)
    if merchant is None:
        raise OrderError(_("The service is not available yet"))
    if kind not in (OrderKind.SHOPPING, OrderKind.PARCEL):
        raise OrderError(_("Unknown errand type"))
    details = str(details or "").strip()
    if not 3 <= len(details) <= 2000:
        raise OrderError(_("Describe what to buy or deliver (3 to 2000 characters)"))
    tip = _clean_tip(tipping)
    recipient_fields, paid_by = {}, ""
    if kind == OrderKind.SHOPPING:
        budget = q(budget) if budget is not None else None
        if budget is not None and not 0 < budget <= config.errand_max_purchase:
            raise OrderError(_("The purchase budget must be more than 0 and at most %(max)s") % {"max": config.errand_max_purchase})
        recipient_fields = clean_recipient(user, recipient)
    else:
        budget = None
        if not recipient or not recipient.get("phone"):
            raise OrderError(_("Say who receives the parcel"))
        recipient_fields = clean_recipient(user, recipient, keep_own=True)
        paid_by = str(payer or "").upper()
        if paid_by not in ErrandPayer.values:
            raise OrderError(_("Say who pays for the delivery: the sender or the recipient"))
    pickup_address, pickup_point = _clean_pickup(kind, pickup)

    address = address or {}
    dest = parse_point(address.get("latitude"), address.get("longitude"), _("Choose a delivery address on the map"), OrderError)
    zone = zone_for(dest)
    if zone is None or (pickup_point is not None and zone_for(pickup_point) is None):
        raise OrderError(_("We do not deliver to this address yet"))
    area = area_for(dest)
    now = timezone.now()
    scheduled_for = _check_schedule(merchant, area, scheduled_for, now, run=area is not None and bool(area.run_times))
    fee = errand_fee(config, kind, dest, pickup_point, area)

    fields = dict(
        order_id=next_order_id(merchant),
        user=user,
        restaurant=merchant,
        zone=zone,
        kind=kind,
        errand_details=details,
        errand_budget=budget,
        pickup_address=pickup_address,
        pickup_location=pickup_point,
        payer=paid_by,
        delivery_address=str(address.get("deliveryAddress") or "")[:255],
        delivery_details=str(address.get("details") or "")[:255],
        delivery_label=str(address.get("label") or "")[:60],
        delivery_location=dest,
        delivery_voice_id=voice.for_order(user, address),
        payment_method="COD",
        items_total=0,
        delivery_charges=fee,
        delivery_area=area,
        tipping=tip,
        order_amount=fee + tip,
        commission_rate=0,
        instructions=(instructions or "")[:1000],
        scheduled_for=scheduled_for,
        expected_time=scheduled_for or now + timezone.timedelta(minutes=merchant.delivery_time),
        idempotency_key=idempotency_key or None,
        source=source,
        placed_by=placed_by,
        **recipient_fields,
    )
    order, created = _save_new(fields, user, idempotency_key)
    if created:
        events.order_changed(order, "new", actor=user, note=f"placed {kind.lower()}")
    return order


# ---------- status changes ----------

def _locked(order_id) -> Order:
    order = (Order.objects.select_for_update(of=("self",)).select_related("restaurant", "rider", "user")
             .filter(pk=order_id).first() if is_id(order_id) else None)
    if order is None:
        raise OrderError(_("Order not found"))
    return order


def _guard(callable_, *args):
    from django_fsm import TransitionNotAllowed

    try:
        callable_(*args)
    except TransitionNotAllowed:
        raise OrderError(_("This order can no longer be changed this way")) from None


def _deliver(order):
    """Deliver and journal the money; the caller saves the order in the same transaction."""
    from apps.delivery.wallet import record_delivery

    if order.kind == OrderKind.SHOPPING and order.purchase_amount is None:
        raise OrderError(_("Enter the purchase amount first"))
    _guard(order.deliver)
    _drop_pending_change(order)
    record_delivery(order)


def _not_own_delivery(order):
    if order.own_delivery:
        raise OrderError(_("The merchant delivers this order"))


def _check_restaurant(order, restaurant, actor):
    """The merchant's own order, or any order for staff acting for the merchant (restaurant=None)."""
    if restaurant is None and actor is not None and actor.is_staff:
        return
    if restaurant is None or order.restaurant_id != restaurant.pk:
        raise OrderError(_("Order not found"))


@transaction.atomic
def merchant_accept(order_id, restaurant, actor, minutes=None) -> Order:
    order = _locked(order_id)
    _check_restaurant(order, restaurant, actor)
    default = order.restaurant.delivery_time
    try:
        minutes = int(minutes) if minutes not in (None, "") else default
    except ValueError:
        minutes = default
    _guard(order.accept, max(1, min(minutes, 240)))
    order.is_ringed = False
    order.save()
    events.order_changed(order, "update", actor=actor, note=f"accepted, {minutes} min")
    return order


@transaction.atomic
def merchant_ready(order_id, restaurant, actor) -> Order:
    """The merchant says the order can be collected. Repeating it changes and sends nothing."""
    order = _locked(order_id)
    _check_restaurant(order, restaurant, actor)
    if order.order_status not in (OrderStatus.ACCEPTED, OrderStatus.ASSIGNED):
        raise OrderError(_("This order can no longer be changed this way"))
    if order.ready_at is None:
        order.ready_at = timezone.now()
        order.reestimate_arrival(order.ready_at)
        order.save()
        events.order_changed(order, "update", actor=actor, note="ready", skip=("customer", "dispatch"))
        events.order_ready(order)
    return order


@transaction.atomic
def merchant_reject(order_id, restaurant, actor, reason) -> Order:
    order = _locked(order_id)
    _check_restaurant(order, restaurant, actor)
    if order.order_status == OrderStatus.PENDING:
        _guard(order.reject, reason)
    elif restaurant is not None and order.order_status != OrderStatus.ACCEPTED:
        raise OrderError(_("The courier is already on this order. Contact the office to cancel it"))
    else:
        _guard(order.cancel, reason)
    _drop_pending_change(order)
    order.is_ringed = False
    order.save()
    events.order_changed(order, "remove", actor=actor, note=f"rejected: {reason}")
    return order


@transaction.atomic
def merchant_handed_to_customer(order_id, restaurant, actor) -> Order:
    """Store app 'picked up': for pickup orders the customer collected it; done."""
    order = _locked(order_id)
    _check_restaurant(order, restaurant, actor)
    if order.is_picked_up:
        _deliver(order)
    elif order.own_delivery:
        _guard(order.pick)
    elif order.rider_id is None:
        raise OrderError(_("A delivery order needs a courier before it can be picked up"))
    else:
        _guard(order.pick)
    order.save()
    events.order_changed(order, "update", actor=actor, note="handed over at the counter")
    return order


@transaction.atomic
def merchant_delivered(order_id, restaurant, actor) -> Order:
    """The merchant's own courier handed the order over."""
    order = _locked(order_id)
    _check_restaurant(order, restaurant, actor)
    if not order.own_delivery or order.order_status != OrderStatus.PICKED:
        raise OrderError(_("This order can no longer be changed this way"))
    _deliver(order)
    order.save()
    events.order_changed(order, "remove", actor=actor, note="delivered by the merchant")
    return order


@transaction.atomic
def customer_cancel(order_id, user) -> Order:
    order = _locked(order_id)
    if order.user_id != user.pk:
        raise OrderError(_("Order not found"))
    held = order.order_status == OrderStatus.ACCEPTED and order.scheduled_for is not None and order.released_at is None
    if order.order_status != OrderStatus.PENDING and not held:
        raise OrderError(_("The merchant has already accepted this order. Contact support to cancel."))
    _guard(order.cancel, "cancelled by customer")
    _drop_pending_change(order)
    order.save()
    events.order_changed(order, "remove", actor=user, note="cancelled by customer")
    return order


@transaction.atomic
def deactivate_account(user):
    """Delete a customer's account (retention policy: docs/deploy.md).

    Orders not yet picked up are cancelled; one already on its way blocks the deletion until it is delivered.
    Order, courier and wallet rows stay for the books, with the person's details scrubbed, also in the change history.
    """
    from apps.accounts.models import Notification, OtpCode, User, VoiceNote
    from apps.catalog.models import Review
    from apps.support.models import SupportTicket

    if user.role != User.Role.CUSTOMER:  # staff, couriers and merchants are kept for the ledger: just blocked
        user.is_active = False
        user.notification_token = ""
        user.token_version += 1
        user.save(update_fields=["is_active", "notification_token", "token_version"])
        return user
    open_orders = list(Order.objects.select_for_update(of=("self",)).filter(user=user, order_status__in=ACTIVE_STATUSES))
    if any(o.order_status == OrderStatus.PICKED for o in open_orders):
        raise OrderError(_("You have an order on its way. Delete the account after it is delivered."))
    for order in open_orders:
        _guard(order.cancel, "account deleted by customer")
        _drop_pending_change(order)
        order.save()
        events.order_changed(order, "remove", actor=user, note="account deleted by customer")

    phone = user.phone
    if phone:
        OtpCode.objects.filter(phone=phone).delete()
    Order.objects.filter(user=user).update(**ORDER_ERASED)
    for order in Order.objects.filter(user=user).only("pk", "delivery_location"):
        p = order.delivery_location  # keep the area for reports (~1 km), drop the exact door
        Order.objects.filter(pk=order.pk).update(delivery_location=Point(round(p.x, 2), round(p.y, 2), srid=p.srid))
    ChatMessage.objects.filter(sender=user).update(message="", image="")
    Review.objects.filter(order__user=user).update(description="")
    Rating.objects.filter(author=user).update(comment="")
    SupportTicket.objects.filter(user=user).delete()
    Notification.objects.filter(user=user).delete()
    user.addresses.all().delete()
    VoiceNote.objects.filter(user=user).delete()
    user.favourites.clear()
    user.username = f"deleted-{user.pk}"  # frees the phone number for a new sign-up
    user.phone = None
    user.email = user.name = user.first_name = user.last_name = user.notification_token = ""
    user.phone_is_verified = user.email_is_verified = user.is_active = False
    user.token_version += 1
    user.set_unusable_password()
    user.save()
    scrub_audit_log(user)  # last: the saves above logged the old values
    return user


@transaction.atomic
def rider_take(order_id, rider, actor) -> Order:
    """A courier accepts an order offered to their zone. First to accept wins."""
    order = _locked(order_id)
    _not_own_delivery(order)
    if not rider.is_active:
        raise OrderError(_("Your account is not active"))
    if Configuration.get().dispatch_mode == Configuration.DispatchMode.RECOMMEND:
        raise OrderError(_("Orders are assigned by the office"))
    if order.rider_id and order.rider_id != rider.pk:
        raise OrderError(_("Another courier already took this order"))
    if order.is_picked_up:
        raise OrderError(_("This is a pickup order"))
    if order.zone_id != rider.zone_id:
        raise OrderError(_("This order is outside your zone"))
    if not rider.available:
        raise OrderError(_("Go online to take orders"))
    from apps.delivery.wallet import rider_cash_held, riders_over_cash_limit

    if rider.pk in riders_over_cash_limit():
        raise OrderError(_("Hand your cash over to the office: you hold %(amount)s") % {"amount": rider_cash_held(rider)})
    _guard(order.assign, rider)
    order.is_rider_ringed = False
    order.save()
    events.order_changed(order, "update", actor=actor, note=f"courier {rider.pk} took it")
    return order


@transaction.atomic
def staff_assign(order_id, rider, actor, note="", reassign=False) -> Order:
    """Office or auto-assign gives the order to a courier. Offline or busy ones are the caller's call.
    An already assigned order is taken over only on an explicit office `reassign`."""
    order = _locked(order_id)
    _not_own_delivery(order)
    if not rider.is_active:
        raise OrderError(_("This courier is not active"))
    previous = order.rider
    if order.order_status == OrderStatus.ASSIGNED:
        if not reassign:
            raise OrderError(_("Another courier already took this order"))
        order.rider = rider
        order.assigned_at = timezone.now()
    else:
        _guard(order.assign, rider)
    order.save()
    if previous and previous != rider:
        events.rider_unassigned(order, previous)
    events.order_changed(order, "update", actor=actor, note=note or f"assigned to courier {rider.pk} by staff")
    events.rider_assigned(order, rider)
    return order


@transaction.atomic
def rider_set_status(order_id, rider, actor, status) -> Order:
    order = _locked(order_id)
    if order.rider_id != rider.pk:
        raise OrderError(_("This order is not assigned to you"))
    status = (status or "").upper()
    if status == OrderStatus.PICKED:
        _guard(order.pick)
    elif status == OrderStatus.DELIVERED:
        _deliver(order)
    else:
        raise OrderError(_("Unknown status"))
    order.save()
    events.order_changed(order, "update" if status == OrderStatus.PICKED else "remove", actor=actor, note=status.lower())
    return order


@transaction.atomic
def rider_set_purchase(order_id, rider, actor, amount) -> Order:
    """The courier enters what they paid for a purchase; can be corrected until it is delivered."""
    order = _locked(order_id)
    if order.rider_id != rider.pk:
        raise OrderError(_("This order is not assigned to you"))
    if order.kind != OrderKind.SHOPPING or order.order_status not in (OrderStatus.ASSIGNED, OrderStatus.PICKED):
        raise OrderError(_("This order can no longer be changed this way"))
    limit = Configuration.get().errand_max_purchase
    try:
        amount = q(amount)
    except (InvalidOperation, ValueError):
        amount = Decimal(0)
    if not 0 < amount <= limit:
        raise OrderError(_("The purchase amount must be more than 0 and at most %(max)s") % {"max": limit})
    order.purchase_amount = amount
    order.save()
    events.order_changed(order, "update", actor=actor, note=f"purchase {amount}", skip=("customer", "dispatch"))
    events.purchase_made(order)
    return order


@transaction.atomic
def rider_mark(order_id, rider, actor, mark) -> Order:
    """Courier marks 'at the address' or 'customer does not answer' on an order they carry. Repeats do nothing."""
    order = _locked(order_id)
    if order.rider_id != rider.pk:
        raise OrderError(_("This order is not assigned to you"))
    mark = (mark or "").upper()
    if mark not in ("ARRIVED", "NO_ANSWER"):
        raise OrderError(_("Unknown status"))
    if order.order_status != OrderStatus.PICKED:
        raise OrderError(_("This order can no longer be changed this way"))
    field = "arrived_at" if mark == "ARRIVED" else "no_answer_at"
    if mark == "NO_ANSWER" and order.arrived_at is None:
        raise OrderError(_("Mark that you have arrived first"))
    if getattr(order, field) is None:
        setattr(order, field, timezone.now())
        order.save()
        events.order_changed(order, "update", actor=actor, note=mark.lower(), skip=("customer", "dispatch"))
        events.courier_marked(order, mark)
    return order


@transaction.atomic
def rider_release(order_id, rider, actor, reason) -> Order:
    """A courier gives back an order they have not picked up yet; it goes looking for another courier."""
    order = _locked(order_id)
    if order.rider_id != rider.pk:
        raise OrderError(_("This order is not assigned to you"))
    reason = (reason or "").strip()[:255]
    if not reason:
        raise OrderError(_("Give a reason"))
    if order.order_status == OrderStatus.PICKED:
        raise OrderError(_("The order is already picked up. Contact the office"))
    _guard(order.unassign)
    order.save()
    order.declined_riders.add(rider)
    events.rider_unassigned(order, rider)
    events.order_changed(order, "update", actor=actor, note=f"courier {rider.pk} released: {reason}", skip=("customer",))
    events.courier_released(order)
    return order


@transaction.atomic
def staff_cancel(order_id, actor, reason) -> Order:
    order = _locked(order_id)
    _guard(order.cancel, reason)
    _drop_pending_change(order)
    order.save()
    events.order_changed(order, "remove", actor=actor, note=f"cancelled by staff: {reason}")
    return order


# ---------- changes the customer confirms ----------

def _drop_pending_change(order):
    """A closed order leaves nothing to answer."""
    OrderChange.objects.filter(order=order, status=OrderChange.Status.PENDING).update(
        status=OrderChange.Status.CANCELLED, answered_at=timezone.now())


def _line_total(item: OrderItem) -> Decimal:
    return item.unit_price * item.quantity


def _not_paid_by_transfer(order):
    from .models import TransferPayment

    if TransferPayment.objects.filter(order=order).exclude(status=TransferPayment.Status.REJECTED).exists():
        raise OrderError(_("The order is already paid by transfer: its sum cannot change"))


def _goods_money(order, goods: Decimal) -> dict:
    """The order's money fields for a new goods total, by place_order's rules.

    Refused when the discount, delivery or tax the order was placed with can no longer be reproduced
    (coupon, tax rate or free-delivery threshold changed since): better no change than a wrong sum."""
    percent = order.coupon.discount if order.coupon_id else 0
    base = order.delivery_charges + order.delivery_subsidy
    platform = not (order.own_delivery or order.is_picked_up)
    config = Configuration.get() if platform else None

    def money(goods):
        discount = order_totals(goods, percent, 0, 0, 0)[0]
        fee = order.delivery_charges
        if platform:
            area = order.delivery_area
            threshold = area.free_delivery_from if area is not None and area.free_delivery_from is not None \
                else config.free_delivery_from
            fee = Decimal(0) if threshold and threshold > 0 and goods - discount >= threshold else base
        discount, tax, total = order_totals(goods, percent, fee, order.restaurant.tax, order.tipping)
        return {"items_total": goods, "discount_amount": discount, "delivery_charges": fee,
                "delivery_subsidy": base - fee if platform else order.delivery_subsidy,
                "taxation_amount": tax, "order_amount": total}

    if any(getattr(order, name) != value for name, value in money(order.items_total).items()):
        raise OrderError(_("The prices of this order can no longer be recalculated. Call the customer and the office"))
    return money(goods)


def change_money(order, change) -> dict:
    """Order fields as they would be after `change`; errands keep their money (the purchase is paid on top)."""
    if order.kind != OrderKind.FOOD:
        return {}
    goods = order.items_total + (change.amount or 0)
    if change.kind != OrderChange.Kind.EXTRA_COST:
        goods -= change.line_total
    return _goods_money(order, goods)


def change_total(order, change):
    """What the customer would pay in all after accepting; None when it cannot be known."""
    if order.kind != OrderKind.FOOD:
        purchase = order.purchase_amount
        if purchase is None:
            if order.errand_budget is None:
                return None
            purchase = order.errand_budget + change.amount
        return order.order_amount + purchase
    try:
        return change_money(order, change)["order_amount"]
    except OrderError:
        return None


def _check_change(order, change):
    """Whether this change may still be applied to the order; raises with a message for the person asking."""
    if not order.is_active:
        raise OrderError(_("This order can no longer be changed this way"))
    _not_paid_by_transfer(order)
    if order.kind == OrderKind.FOOD:
        change_money(order, change)
        return
    if order.kind != OrderKind.SHOPPING or change.kind != OrderChange.Kind.EXTRA_COST:
        raise OrderError(_("For this order only an extra cost of a purchase can be offered"))
    limit = Configuration.get().errand_max_purchase
    if (order.purchase_amount or order.errand_budget or 0) + change.amount > limit:
        raise OrderError(_("The purchase amount must be more than 0 and at most %(max)s") % {"max": limit})


@transaction.atomic
def propose_change(order_id, actor, *, kind, text="", amount=None, line_id=None,
                   rider=None, restaurant=None, office=False) -> OrderChange:
    """Offer the customer a replacement, a removal or an extra cost. The caller says who they act as:
    the order's courier (rider), its merchant (restaurant) or the office."""
    order = _locked(order_id)
    if office:
        role = OrderChange.Asker.OFFICE
    elif rider is not None:
        if order.rider_id != rider.pk:
            raise OrderError(_("This order is not assigned to you"))
        role = OrderChange.Asker.RIDER
    else:
        _check_restaurant(order, restaurant, actor)
        role = OrderChange.Asker.MERCHANT
    kind = str(kind or "").upper()
    if kind not in OrderChange.Kind.values:
        raise OrderError(_("Unknown kind of change"))
    text = str(text or "").strip()[:150]
    if kind != OrderChange.Kind.REMOVE and len(text) < 2:
        raise OrderError(_("Say what you offer"))
    if kind == OrderChange.Kind.REMOVE:
        amount = None
    else:
        try:
            amount = q(amount)
        except (InvalidOperation, ValueError):
            amount = Decimal(0)
        if not 0 < amount <= MAX_CHANGE:
            raise OrderError(_("The sum must be more than 0 and at most %(max)s") % {"max": MAX_CHANGE})
    line = None
    if order.kind == OrderKind.FOOD and kind != OrderChange.Kind.EXTRA_COST:
        line = order.items.filter(pk=line_id).first() if is_id(line_id) else None
        if line is None:
            raise OrderError(_("Choose the item of the order"))
        if kind == OrderChange.Kind.REMOVE and order.items.count() == 1:
            raise OrderError(_("This is the only item: cancel the order instead"))
    if OrderChange.objects.filter(order=order, status=OrderChange.Status.PENDING).exists():
        raise OrderError(_("The customer has not answered the previous offer yet"))
    change = OrderChange(order=order, kind=kind, line=line, text=text, amount=amount, asked_by=actor, asked_role=role,
                         line_title=f"{line.quantity} × {line.title}" if line else "",
                         line_total=_line_total(line) if line else None)
    _check_change(order, change)
    change.save()
    events.order_changed(order, "update", actor=actor, note=f"offered: {_change_note(change)}",
                         skip=("customer", "dispatch"))
    events.change_asked(order, change, change_total(order, change))
    return change


def _change_note(change) -> str:
    return " ".join(str(p) for p in (change.kind, change.line_title, change.line_total, "->", change.text, change.amount)
                    if p not in (None, ""))


def _locked_change(change_id):
    """(order, change) under the order's lock; every writer of a change takes it."""
    order_id = (OrderChange.objects.filter(pk=change_id).values_list("order_id", flat=True).first()
                if is_id(change_id) else None)
    if order_id is None:
        raise OrderError(_("Offer not found"))
    order = _locked(order_id)
    return order, OrderChange.objects.get(pk=change_id)


def _apply(order, change):
    for name, value in change_money(order, change).items():
        setattr(order, name, value)
    if order.kind != OrderKind.FOOD:
        if order.errand_budget is not None:
            order.errand_budget += change.amount
    else:
        if change.kind != OrderChange.Kind.EXTRA_COST:
            order.items.filter(pk=change.line_id).delete()
        if change.kind != OrderChange.Kind.REMOVE:
            # an _id of its own: the apps cache variations by it
            OrderItem.objects.create(
                order=order, title=change.text, quantity=1, unit_price=change.amount,
                variation={"_id": f"change-{change.pk}", "title": "", "price": str(change.amount), "discounted": "0.00"})
    order.save()


@transaction.atomic
def answer_change(change_id, user, accept: bool) -> Order:
    """The customer's answer. Repeating the same answer changes nothing."""
    order, change = _locked_change(change_id)
    if order.user_id != user.pk:
        raise OrderError(_("Offer not found"))
    status = OrderChange.Status.ACCEPTED if accept else OrderChange.Status.DECLINED
    if change.status == status:
        return order
    if change.status != OrderChange.Status.PENDING:
        raise OrderError(_("This offer is already closed"))
    before = order.order_amount
    if accept:
        if change.kind != OrderChange.Kind.EXTRA_COST and order.kind == OrderKind.FOOD and change.line_id is None:
            raise OrderError(_("This offer is already closed"))
        _check_change(order, change)
        _apply(order, change)
    elif not order.is_active:
        raise OrderError(_("This order can no longer be changed this way"))
    change.status, change.answered_at = status, timezone.now()
    change.save(update_fields=["status", "answered_at"])
    totals = f"; total {before} -> {order.order_amount}" if accept else ""
    events.order_changed(order, "update", actor=user, note=f"{status.lower()}: {_change_note(change)}{totals}",
                         skip=("customer", "dispatch"))
    events.change_answered(order, change)
    return order


@transaction.atomic
def cancel_change(change_id, actor, *, office=False) -> Order:
    """Whoever offered it (or the office) takes the offer back."""
    order, change = _locked_change(change_id)
    if not office and change.asked_by_id != actor.pk:
        raise OrderError(_("Offer not found"))
    if change.status == OrderChange.Status.CANCELLED:
        return order
    if change.status != OrderChange.Status.PENDING:
        raise OrderError(_("This offer is already closed"))
    change.status, change.answered_at = OrderChange.Status.CANCELLED, timezone.now()
    change.save(update_fields=["status", "answered_at"])
    events.order_changed(order, "update", actor=actor, note=f"withdrawn: {_change_note(change)}",
                         skip=("customer", "dispatch"))
    return order
