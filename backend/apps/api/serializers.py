"""Turn models into the dict shapes the Enatega apps expect.

Field names match apps/api/schema.graphql. Expensive nested parts are given as
callables; graphql-core only calls them when the query selects that field.
"""
from django.conf import settings
from django.db.models import Avg, Count, OuterRef, Prefetch, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.core.utils import haversine_km
from apps.orders import ratings, transfers
from apps.orders.models import ACTIVE_STATUSES, OrderChange, OrderStatus, Rating
from apps.orders.reasons import reason_code
from apps.orders.services import change_total

from . import compat, voice


def money(v):
    return float(v) if v is not None else None


def iso(dt):
    return dt.isoformat() if dt else None


def epoch_ms(dt):
    return str(int(dt.timestamp() * 1000)) if dt else None


def media(f):
    if not f:
        return ""
    url = f.url
    base = getattr(settings, "PUBLIC_BASE_URL", "")
    return url if url.startswith("http") or not base else base.rstrip("/") + url


def share_url(r):
    base = settings.PUBLIC_BASE_URL.rstrip("/")
    return f"{base}/m/{r.slug}/" if base else None


def point(p):
    if p is None:
        return None
    return {"coordinates": [p.x, p.y]}  # GeoJSON: [lng, lat]


def latlng(p):
    return {"latitude": p.y, "longitude": p.x} if p is not None else None


# ---------- catalog ----------

def zone(z):
    if z is None:
        return None
    return {
        "_id": str(z.pk),
        "title": z.title,
        "description": z.description,
        "tax": money(z.tax),
        "isActive": z.is_active,
        "location": {"coordinates": [list(map(list, ring.coords)) for ring in z.area]},
    }


def option(o):
    return {"_id": str(o.pk), "title": o.title, "description": o.description, "price": money(o.price)}


def addon(a):
    return {
        "_id": str(a.pk),
        "title": a.title,
        "description": a.description,
        "quantityMinimum": a.quantity_minimum,
        "quantityMaximum": a.quantity_maximum,
        "options": [str(o.pk) for o in a.options.all()],
    }


def variation(v):
    return {
        "_id": str(v.pk),
        "title": v.title,
        "price": money(v.price),
        "discounted": money(v.discounted) if v.discounted is not None else 0,
        "addons": [str(a.pk) for a in v.addons.all()],
        "isOutOfStock": v.is_out_of_stock,
    }


def food(f):
    return {
        "_id": str(f.pk),
        "title": f.title,
        "description": f.description,
        "image": media(f.image),
        "subCategory": str(f.sub_category_id) if f.sub_category_id else None,
        "isActive": f.is_active,
        "isOutOfStock": f.is_out_of_stock,
        "createdAt": iso(f.created_at),
        "variations": lambda *_a, **_k: [variation(v) for v in f.variations.all()],
    }


def _active_foods(c):
    """Active foods: from restaurant_qs(menu=True) when prefetched, else one query."""
    foods = getattr(c, "active_foods", None)
    return foods if foods is not None else c.foods.filter(is_active=True)


def category(c):
    return {
        "_id": str(c.pk),
        "title": c.title,
        "foods": lambda *_a, **_k: [food(f) for f in _active_foods(c)],
    }


def menu_category(c):
    """A category with all its foods, hidden ones included (for merchant apps)."""
    return {**category(c), "foods": [food(f) for f in c.foods.all()]}


def review(r, with_order=True):
    d = {
        "_id": str(r.pk),
        "rating": r.rating,
        "description": r.description,
        "isActive": r.is_active,
        "createdAt": epoch_ms(r.created_at),
        "updatedAt": epoch_ms(r.updated_at),
        "restaurant": lambda *_a, **_k: {"_id": str(r.restaurant_id), "name": r.restaurant.name},
    }
    if with_order:
        d["order"] = lambda *_a, **_k: {
            "_id": str(r.order_id),
            "user": {"_id": str(r.order.user_id), "name": r.order.user.name},  # reviews are public: the name only
        }
    return d


def review_data(restaurant):
    def build(*_a, **_k):
        reviews = list(restaurant.reviews.filter(is_active=True).select_related("order__user")[:50])
        avg, n = _stats(restaurant)
        return {"total": n, "ratings": round(avg, 1), "reviews": [review(r) for r in reviews]}

    return build


def _stats(r):
    """(average, count) of active reviews: annotations from restaurant_qs, else a query."""
    if hasattr(r, "review_n"):
        return float(r.review_avg or 0), r.review_n
    return r.review_stats()


def _commission(r):
    """Own rate, else the default (annotated by restaurant_qs; a query otherwise)."""
    if r.commission_rate is not None:
        return r.commission_rate
    default = getattr(r, "default_commission", None)
    return default if default is not None else r.effective_commission


def _prefetched(obj, name):
    return name in getattr(obj, "_prefetched_objects_cache", {})


def opening_times(r):
    return r.opening_times or []


def _gated(allowed, get):
    """Lazy field that resolves to `get()` only when `allowed(info)`, else null: private data is never computed for others."""
    return lambda info, **_k: get() if allowed(info) else None


def _viewer(info):
    return getattr(getattr(info, "context", None), "user", None)


def _office(info, perm=None):
    """Signed in through the office app (and holding `perm`); `is_staff` alone is not enough."""
    context = getattr(info, "context", None)
    return context is not None and context.office_may(perm)


def _voice_url(note_id, allowed, order=None):
    """A signed link to the voice note, only for a viewer who may hear it; null while the feature is off."""
    if note_id is None:
        return None

    def get(info, **_k):
        u = _viewer(info)
        if u is None or not allowed(info) or not voice.enabled():
            return None
        return voice.signed_url(note_id, u, order, info.context.base_url, office=_office(info))

    return get


def _sees_restaurant(r):
    """The merchant's own staff, or office staff who manage merchants."""
    def allowed(info):
        u = _viewer(info)
        if u is None:
            return False
        return _office(info, "catalog.change_restaurant") or any(s.pk == u.pk for s in r.staff.all())

    return allowed


def _owns_restaurant(r):
    """Owners of the merchant (money, bank details), or office staff who manage merchants."""
    def allowed(info):
        u = _viewer(info)
        if u is None:
            return False
        return _office(info, "catalog.change_restaurant") or any(o.pk == u.pk for o in r.owners.all())

    return allowed


def staff_role(r, user, office=False):
    return "OWNER" if office or r.is_owner(user) else "STAFF"


def _sees_rider(rd):
    """The courier themself, or office staff who manage couriers."""
    def allowed(info):
        u = _viewer(info)
        return u is not None and (rd.user_id == u.pk or _office(info, "delivery.view_rider"))

    return allowed


TRACKED_STATUSES = (OrderStatus.ASSIGNED, OrderStatus.PICKED)


def may_track_rider(user, rd, office, order=None):
    """Who gets the courier's position: the courier, the office (`office`: may view couriers), or the customer
    while the courier carries their order. With `order` in hand only that order counts, and no query is made."""
    if office or (rd.is_active and rd.user_id == user.pk):
        return True
    if order is None:
        return rd.orders.filter(user=user, order_status__in=TRACKED_STATUSES).exists()
    return order.user_id == user.pk and order.rider_id == rd.pk and order.order_status in TRACKED_STATUSES


def _sees_position(rd, order=None):
    def allowed(info):
        u = _viewer(info)
        return u is not None and may_track_rider(u, rd, _office(info, "delivery.view_rider"), order)

    return allowed


def restaurant(r, here=None):
    """Full merchant shape. `here` is a Point for distanceWithCurrentLocation (km).
    Token, bank details and wallet are private: see _sees_restaurant."""
    from apps.delivery.wallet import restaurant_wallet

    def stats(key):
        def get(*_a, **_k):
            avg, n = _stats(r)
            return {"avg": round(avg, 1), "n": n}[key]

        return get

    own = _sees_restaurant(r)
    owns = _owns_restaurant(r)

    memo = {}

    def wallet(key):
        def get():
            if not memo:
                memo.update(restaurant_wallet(r))
            return float(memo[key])

        return _gated(owns, get)

    distance = None
    if here is not None:
        distance = round(haversine_km(here, r.location), 2)
    bd = r.business_details or {}
    return {
        "_id": str(r.pk),
        # lazy: queried only when selected; prefetched staff / created_by make it free
        "officeRun": lambda *_a, **_k: len(r.staff.all()) == 0,
        "createdByName": _gated(_office, lambda: (r.created_by.name or r.created_by.username) if r.created_by_id else None),
        **compat.RESTAURANT,
        "orderPrefix": r.order_prefix,
        "name": r.name,
        "slug": r.slug,
        "shareUrl": share_url(r),
        "image": media(r.image),
        "logo": media(r.logo),
        "address": r.address,
        "location": point(r.location),
        "phone": r.phone,
        "username": r.slug,
        "unique_restaurant_id": str(r.pk),
        "deliveryTime": r.delivery_time,
        "minimumOrder": money(r.minimum_order),
        "tax": money(r.tax),
        "commissionRate": _gated(owns, lambda: money(_commission(r))),
        "shopType": r.shop_type.slug if r.shop_type_id else None,
        "cuisines": [c.name for c in r.cuisines.all()],
        "tags": r.tags or [],
        "isAvailable": r.is_available,
        "isActive": r.is_active,
        "ownDelivery": r.own_delivery,
        "rating": stats("avg"),
        "reviewAverage": stats("avg"),
        "reviewCount": stats("n"),
        "reviewData": review_data(r),
        "categories": lambda *_a, **_k: [category(c) for c in r.categories.all()],
        "options": lambda *_a, **_k: [option(o) for o in r.options.all()],
        "addons": lambda *_a, **_k: [addon(a) for a in (r.addons.all() if _prefetched(r, "addons") else r.addons.prefetch_related("options"))],
        "zone": lambda *_a, **_k: zone(r.zone),
        "openingTimes": opening_times(r),
        "distanceWithCurrentLocation": distance,
        "enableNotification": r.enable_notification,
        "notificationToken": _gated(own, lambda: r.notification_token),
        "bussinessDetails": _gated(owns, lambda: {
            "bankName": bd.get("bankName", ""),
            "accountName": bd.get("accountName", ""),
            "accountCode": bd.get("accountCode", ""),
            "accountNumber": bd.get("accountNumber", ""),
        }),
        "hasBusinessDetails": _gated(owns, lambda: bool(bd.get("accountNumber"))),
        "totalWalletAmount": wallet("total"),
        "withdrawnWalletAmount": wallet("withdrawn"),
        "currentWalletAmount": wallet("current"),
    }


def restaurant_qs(qs=None, menu=False):
    """Restaurants with everything restaurant() reads: related rows, staff, cuisines, review stats.
    menu=True also prefetches categories with active foods, options and addons (one restaurant)."""
    from apps.catalog.models import Category, Food, Restaurant, Review
    from apps.core.models import Configuration

    reviews = Review.objects.filter(restaurant=OuterRef("pk"), is_active=True).order_by().values("restaurant")
    qs = (Restaurant.objects.all() if qs is None else qs).select_related("shop_type", "zone", "created_by")
    qs = qs.prefetch_related("staff", "owners", "cuisines").annotate(
        review_avg=Subquery(reviews.annotate(a=Avg("rating")).values("a")),
        review_n=Coalesce(Subquery(reviews.annotate(c=Count("pk")).values("c")), 0),
        default_commission=Subquery(Configuration.objects.filter(pk=1).values("default_commission_rate")),
    )
    if menu:
        foods = Food.objects.filter(is_active=True).prefetch_related("variations__addons")
        qs = qs.prefetch_related(
            "options", "addons__options",
            Prefetch("categories", queryset=Category.objects.prefetch_related(Prefetch("foods", foods, to_attr="active_foods"))),
        )
    return qs


def orders_qs(qs):
    """Orders with everything order() reads, so a list costs a constant number of queries."""
    qs = ratings.annotate(ratings.annotate(qs, Rating.Target.RIDER, "rider_rating", "rider_id"),
                          Rating.Target.CUSTOMER, "customer_rating", "user_id")
    return qs.select_related("user", "zone", "delivery_area", "rider__user", "rider__zone", "review__restaurant",
                             "transfer").prefetch_related(
        "items", "ratings", Prefetch("restaurant", queryset=restaurant_qs()),
        Prefetch("changes", queryset=OrderChange.objects.filter(status=OrderChange.Status.PENDING),
                 to_attr="pending_changes"))


# ---------- users ----------

def address(a):
    return {
        "_id": str(a.pk),
        "label": a.label,
        "deliveryAddress": a.delivery_address,
        "details": a.details,
        "voiceUrl": _voice_url(a.voice_id, lambda info: (u := _viewer(info)).pk == a.user_id
                               or (_office(info) and voice.is_office(u))),
        "location": point(a.location),
        "selected": a.selected,
    }


def user(u):
    if u is None:
        return None
    return {
        "_id": str(u.pk),
        "name": u.name,
        "phone": u.phone_str,
        "phoneIsVerified": u.phone_is_verified,
        "email": u.email,
        "emailIsVerified": u.email_is_verified,
        "notificationToken": u.notification_token,
        "isActive": u.is_active,
        "isOrderNotification": u.is_order_notification,
        "isOfferNotification": u.is_offer_notification,
        "addresses": lambda *_a, **_k: [address(a) for a in u.addresses.all()],
        "favourite": lambda *_a, **_k: [str(pk) for pk in u.favourites.values_list("pk", flat=True)],
        "userType": u.role,
        **compat.USER,
    }


_USER_PRIVATE = ("phoneIsVerified", "email", "emailIsVerified", "notificationToken", "isActive",
                 "isOrderNotification", "isOfferNotification", "addresses", "favourite")


def _order_callers(o):
    """Who may see the phone of the order's people: the customer, the office, the order's courier and its merchant's staff."""
    def allowed(info):
        v = _viewer(info)
        return v is not None and (
            v.pk == o.user_id or _office(info) or (o.rider_id is not None and o.rider.user_id == v.pk)
            or any(s.pk == v.pk for s in o.restaurant.staff.all()))

    return allowed


def _order_customer(o):
    """The order's customer for everyone but themself: _id and name; phone only for those who must call."""
    d = user(o.user)
    viewer = lambda info: (v := _viewer(info)) is not None and v.pk == o.user_id  # noqa: E731
    callers = _order_callers(o)

    for k in (*_USER_PRIVATE, "phone"):
        v = d[k]
        d[k] = _gated(callers if k == "phone" else viewer, lambda v=v: v() if callable(v) else v)
    return d


# ---------- couriers ----------

def rider(rd, order=None):
    """`order`: the order this courier is shown in; it decides who gets the position."""
    if rd is None:
        return None
    from apps.delivery.wallet import rider_wallet

    u = rd.user
    own = _sees_rider(rd)
    bd, ld, vd = rd.business_details or {}, rd.license_details or {}, rd.vehicle_details or {}
    memo = {}

    def wallet(key):
        def get():
            if not memo:
                memo.update(rider_wallet(rd))
            return float(memo[key])

        return _gated(own, get)

    return {
        "_id": str(rd.pk),
        "name": u.name,
        "username": _gated(own, lambda: u.username),
        "email": _gated(own, lambda: u.email),
        "phone": u.phone_str,
        "image": media(rd.image),
        "location": _gated(_sees_position(rd, order), lambda: point(rd.location)),
        "zone": lambda *_a, **_k: zone(rd.zone),
        "available": rd.available,
        "assigned": lambda *_a, **_k: rd.orders.filter(order_status__in=ACTIVE_STATUSES).exists(),
        "isActive": rd.is_active,
        "vehicleType": rd.vehicle_type,
        "accountNumber": _gated(own, lambda: bd.get("accountNumber", "")),
        "currentWalletAmount": wallet("current"),
        "totalWalletAmount": wallet("total"),
        "withdrawnWalletAmount": wallet("withdrawn"),
        "bussinessDetails": _gated(own, lambda: {k: bd.get(k, "") for k in ("bankName", "accountName", "accountCode", "accountNumber")}),
        "licenseDetails": _gated(own, lambda: {k: ld.get(k, "") for k in ("number", "expiryDate", "image")}),
        "vehicleDetails": _gated(own, lambda: {k: vd.get(k, "") for k in ("number", "image")}),
        "timeZone": _gated(own, lambda: rd.time_zone),
        "workSchedule": _gated(own, lambda: rd.work_schedule or []),
        "createdAt": iso(rd.created_at),
        "updatedAt": iso(rd.updated_at),
    }


# ---------- orders ----------

def _snap_money(d, *keys):
    """Snapshot prices are Decimal strings (older rows: floats); the API returns Float."""
    return {**d, **{k: float(d[k]) for k in keys if d.get(k) is not None}}


def order_item(i):
    v = _snap_money(dict(i.variation or {}), "price", "discounted")
    v.setdefault("id", v.get("_id"))
    addons = []
    for a in i.addons or []:
        a = dict(a)
        a.setdefault("id", a.get("_id"))
        a["options"] = [{**_snap_money(o, "price"), "id": o.get("_id")} for o in a.get("options", [])]
        addons.append(a)
    return {
        "_id": str(i.pk),
        "id": str(i.pk),
        "title": i.title,
        "food": str(i.food_id) if i.food_id else None,
        "description": i.description,
        "image": i.image,
        "quantity": i.quantity,
        "variation": v,
        "addons": addons,
        "specialInstructions": i.special_instructions,
        "isActive": True,
        "createdAt": iso(i.created_at),
        "updatedAt": iso(i.updated_at),
    }


def order_state(o):
    """Coarse phase used by the rider app's newer screens."""
    return {
        "PENDING": "PENDING", "ACCEPTED": "PREPARING", "ASSIGNED": "PREPARING",
        "PICKED": "ON_THE_WAY", "DELIVERED": "DELIVERED",
    }.get(o.order_status, "CANCELLED")


def eta(o):
    """ETA from timestamps and straight-line distance (no routing server in v1)."""
    now = timezone.now()
    origin = latlng(o.restaurant.location)
    dest = latlng(o.delivery_location)
    phase = {"PENDING": "WAITING_FOR_ACCEPTANCE", "ACCEPTED": "PREPARING", "ASSIGNED": "PREPARING",
             "PICKED": "IN_TRANSIT", "DELIVERED": "DELIVERED"}.get(o.order_status, "CANCELLED")
    arrival = o.completion_time or o.expected_time
    rider_last = o.rider.location_updated_at if o.rider_id and o.rider else None
    return {
        "phase": phase,
        "source": "estimate",
        "readyAt": iso(o.preparation_time),
        "baseArrivalAt": iso(o.expected_time),
        "estimatedArrivalAt": iso(arrival),
        "windowStartAt": iso(arrival - timezone.timedelta(minutes=5)) if arrival else None,
        "windowEndAt": iso(arrival + timezone.timedelta(minutes=10)) if arrival else None,
        "durationSeconds": max(int((arrival - now).total_seconds()), 0) if arrival else None,
        "distanceMeters": round(haversine_km(o.restaurant.location, o.delivery_location) * 1000),
        "encodedPolyline": None,
        "origin": origin,
        "destination": dest,
        "calculatedAt": iso(now),
        "lastLocationAt": iso(rider_last),
        "version": 1,
    }


def order_ratings(o):
    """Grade fields of an order. The customer sees the courier's total, never their own; the courier and merchant see the customer's."""
    role = lambda info: ratings.role_in(o, _viewer(info))  # noqa: E731
    seen = lambda info: _office(info) or role(info) is not None  # noqa: E731
    sees_customer = lambda info: _office(info) or role(info) in (Rating.Role.RIDER, Rating.Role.MERCHANT)  # noqa: E731

    def mine(info, **_k):
        r = role(info)
        return [{"target": g.target, "stars": g.stars, "comment": g.comment}
                for g in o.ratings.all() if r is not None and g.author_role == r]

    def can_rate(info, **_k):
        return ratings.can_rate(o, role(info), [(g.author_role, g.target) for g in o.ratings.all()])

    return {
        "myRatings": mine,
        "canRate": can_rate,
        "riderRating": _gated(lambda info: o.rider_id and seen(info),
                              lambda: ratings.summary(o, Rating.Target.RIDER, "rider_rating", o.rider_id)),
        "customerRating": _gated(sees_customer,
                                 lambda: ratings.summary(o, Rating.Target.CUSTOMER, "customer_rating", o.user_id)),
    }


def pending_change(o):
    rows = getattr(o, "pending_changes", None)
    if rows is None:
        rows = list(o.changes.filter(status=OrderChange.Status.PENDING))
    if not rows or not o.is_active:
        return None
    c = rows[0]
    return {
        "_id": str(c.pk), "kind": c.kind, "text": c.text, "lineId": str(c.line_id) if c.line_id else None,
        "lineTitle": c.line_title or None, "lineAmount": money(c.line_total), "amount": money(c.amount),
        "newTotal": lambda *_a, **_k: money(change_total(o, c)), "askedBy": c.asked_role, "createdAt": iso(c.created_at),
    }


def order(o):
    from apps.catalog.models import Review

    def get_review(*_a, **_k):
        try:
            r = o.review
        except Review.DoesNotExist:
            return None
        return review(r, with_order=False)

    callers = _order_callers(o)
    return {
        **order_ratings(o),
        "_id": str(o.pk),
        "id": str(o.pk),
        "orderId": o.order_id,
        "restaurant": lambda *_a, **_k: restaurant(o.restaurant),
        "deliveryAddress": {
            "_id": str(o.pk),
            "id": str(o.pk),
            "location": point(o.delivery_location),
            "deliveryAddress": o.delivery_address,
            "details": o.delivery_details,
            "voiceUrl": _voice_url(o.delivery_voice_id,
                                   lambda info: voice.may_hear_order(_viewer(info), o, _office(info)), order=o.pk),
            "label": o.delivery_label,
        },
        "items": lambda *_a, **_k: [order_item(i) for i in o.items.all()],
        "user": lambda *_a, **_k: _order_customer(o),
        "rider": lambda *_a, **_k: rider(o.rider, o) if o.rider_id else None,
        "review": get_review,
        "zone": lambda *_a, **_k: zone(o.zone),
        "paymentMethod": o.payment_method,
        "transferStatus": lambda *_a, **_k: transfers.status_of(o),
        "paymentStatus": o.payment_status,
        "paidAmount": money(o.paid_amount),
        "orderAmount": money(o.order_amount),
        "deliveryCharges": money(o.delivery_charges),
        "deliverySubsidy": money(o.delivery_subsidy),
        "ownDelivery": o.own_delivery,
        "deliveryAreaTitle": o.delivery_area.title if o.delivery_area_id else None,
        "kind": o.kind,
        "errandDetails": o.errand_details,
        "pickupAddress": o.pickup_address,
        "pickupLocation": point(o.pickup_location),
        "errandBudget": money(o.errand_budget),
        "purchaseAmount": money(o.purchase_amount),
        "payer": o.payer or None,
        "amountToCollect": money(o.amount_to_collect),
        "cashDue": lambda *_a, **_k: money(o.cash_due),
        "tipping": money(o.tipping),
        "taxationAmount": money(o.taxation_amount),
        "discountAmount": money(o.discount_amount),
        "orderStatus": o.order_status,
        "orderState": order_state(o),
        "status": o.order_status not in ("CANCELLED", "CANCELLEDBYREST"),
        "isActive": o.is_active,
        "reason": o.reason,
        "reasonCode": reason_code(o),
        "courierSearchLong": o.order_status == "ACCEPTED" and not o.rider_id and o.unassigned_alerts > 0,
        "isPickedUp": o.is_picked_up,
        "deliveryType": "PICKUP" if o.is_picked_up else "DELIVERY",
        "instructions": o.instructions,
        "recipientName": _gated(callers, lambda: o.recipient_name or None),
        "recipientPhone": _gated(callers, lambda: o.recipient_phone or None),
        "source": o.source,
        "orderDate": iso(o.order_date),
        "expectedTime": iso(o.expected_time),
        "preparationTime": iso(o.preparation_time),
        "completionTime": iso(o.completion_time),
        "createdAt": iso(o.created_at),
        "updatedAt": iso(o.updated_at),
        "acceptedAt": iso(o.accepted_at),
        "assignedAt": iso(o.assigned_at),
        "pickedAt": iso(o.picked_at),
        "readyAt": iso(o.ready_at),
        "arrivedAt": iso(o.arrived_at),
        "noAnswerAt": iso(o.no_answer_at),
        "deliveredAt": iso(o.delivered_at),
        "cancelledAt": iso(o.cancelled_at),
        "scheduledAt": iso(o.scheduled_for),
        "scheduledFor": iso(o.scheduled_for),
        "releasedAt": iso(o.released_at),
        "isRinged": o.is_ringed,
        "isRiderRinged": o.is_rider_ringed,
        "eta": lambda *_a, **_k: eta(o),
        "pendingChange": _gated(callers, lambda: pending_change(o)),
    }


def tracking(o):
    rd = o.rider if o.rider_id else None
    loc = None
    if rd and rd.location is not None:
        loc = _gated(_sees_position(rd, o), lambda: {
            "latitude": rd.location.y, "longitude": rd.location.x,
            "accuracy": rd.location_accuracy, "heading": rd.location_heading,
            "speed": rd.location_speed, "recordedAt": iso(rd.location_updated_at),
        })
    return {"orderId": str(o.pk), "status": o.order_status, "riderLocation": loc, "eta": lambda *_a, **_k: eta(o)}


def chat_message(m):
    # The courier app knows itself by its Rider id, everyone else by the user id.
    rider = getattr(m.sender, "rider", None)
    return {
        "id": str(m.pk),
        "message": m.message,
        "image": m.image,
        "user": {"id": str(rider.pk if rider else m.sender_id), "name": m.sender.name or m.sender.username},
        "createdAt": iso(m.created_at),
    }


# ---------- money ----------

def withdraw_request(w):
    if w is None:
        return None
    return {"_id": str(w.pk), "requestAmount": money(w.request_amount), "status": w.status, "createdAt": iso(w.created_at)}


# ---------- support ----------

def ticket(t):
    return {
        "_id": str(t.pk),
        "title": t.title,
        "description": t.description,
        "status": t.status,
        "category": t.category,
        "orderId": t.order.order_id if t.order_id else None,
        "otherDetails": t.other_details,
        "user": lambda *_a, **_k: user(t.user),
        "userType": "customer",
        "createdAt": iso(t.created_at),
        "updatedAt": iso(t.updated_at),
    }


def _party(role, name=None, pk=None, phone=None):
    return {"role": role, "id": str(pk) if pk else None, "name": name, "phone": phone}


def complaint(t, office=False):
    """A complaint; names and phones of the people only for the office."""
    d = {
        "_id": str(t.pk), "id": str(t.pk),
        "orderId": t.order.order_id if t.order_id else None,
        "authorRole": t.author_role, "about": t.about, "category": t.category, "text": t.description,
        "status": t.status, "resolution": t.resolution,
        "createdAt": iso(t.created_at), "closedAt": iso(t.closed_at),
    }
    if office:
        a = t.user
        target = ({"RESTAURANT": lambda: _party("RESTAURANT", t.about_restaurant.name, t.about_restaurant_id, t.about_restaurant.phone),
                   "RIDER": lambda: _party("RIDER", t.about_rider.user.name, t.about_rider_id, t.about_rider.user.phone_str),
                   "CUSTOMER": lambda: _party("CUSTOMER", t.about_customer.name, t.about_customer_id, t.about_customer.phone_str),
                   }.get(t.about) or (lambda: _party("PLATFORM")))
        d.update(author=_party(t.author_role, a.name or a.username, a.pk, a.phone_str), target=target(),
                 handledBy=(t.handled_by.name or t.handled_by.username) if t.handled_by_id else None,
                 orderPk=str(t.order_id) if t.order_id else None)
    return d


def rating_review(g):
    return {"stars": g.stars, "comment": g.comment, "authorRole": g.author_role, "createdAt": iso(g.created_at)}


def my_rating(summary, grades):
    return {**summary, "reviews": [rating_review(g) for g in grades]}


def office_rating(g):
    """A grade with its author and subject, for the office."""
    a = g.author
    subject = {"RESTAURANT": lambda: _party("RESTAURANT", g.restaurant.name, g.restaurant_id, g.restaurant.phone),
               "RIDER": lambda: _party("RIDER", g.rider.user.name, g.rider_id, g.rider.user.phone_str),
               "CUSTOMER": lambda: _party("CUSTOMER", g.customer.name, g.customer_id, g.customer.phone_str)}[g.target]
    return {**rating_review(g), "_id": str(g.pk), "target": g.target, "isActive": g.is_active,
            "orderPk": str(g.order_id), "orderId": g.order.order_id,
            "author": _party(g.author_role, a.name or a.username, a.pk, a.phone_str), "subject": subject()}


def ticket_message(m):
    return {
        "_id": str(m.pk),
        "content": m.content,
        "senderType": m.sender_type,
        "isRead": m.is_read,
        "ticket": str(m.ticket_id),
        "createdAt": iso(m.created_at),
        "updatedAt": iso(m.updated_at),
    }


# ---------- office (admin app) ----------

def office_message(m):
    return {
        "_id": str(m.pk),
        "riderId": str(m.rider_id),
        "message": m.message,
        "fromOffice": m.from_office,
        "senderName": m.sender.name or m.sender.username,
        "isRead": m.read_at is not None,
        "createdAt": iso(m.created_at),
    }


def transfer_payment(t):
    return {
        "_id": str(t.pk), "order": order(t.order), "amount": money(t.amount), "status": t.status,
        "riderName": (t.rider.user.name or t.rider.user.username) if t.rider_id else None,
        "note": t.note, "createdAt": iso(t.created_at),
    }


def cash_handin(h):
    return {"_id": str(h.pk), "amount": money(h.amount), "note": h.note, "createdAt": iso(h.created_at),
            "receivedByName": h.received_by.name or h.received_by.username}


def rider_cash(c):
    return {
        "cashHeld": money(c["cash_held"]), "cashCollectedToday": money(c["cash_collected_today"]),
        "pendingTransfers": money(c["pending_transfers"]), "cashLimit": money(c["cash_limit"]),
        "handIns": [cash_handin(h) for h in c["hand_ins"]], "recentOrders": [order(o) for o in c["recent_orders"]],
    }


def office_rider(rd, active_orders=None, unread=None, last=None, cash_held=None):
    """A courier as the office sees them. Counts come from annotations when the caller has them."""
    from apps.delivery.wallet import rider_cash_held

    u = rd.user
    if active_orders is None:
        active_orders = rd.orders.filter(order_status__in=["ASSIGNED", "PICKED"]).count()
    if unread is None:
        unread = rd.office_messages.filter(from_office=False, read_at__isnull=True).count()
    if last is None:
        last = rd.office_messages.select_related("sender").order_by("-created_at", "-id").first()
    return {
        "_id": str(rd.pk),
        "name": u.name or u.username,
        "phone": u.phone_str,
        "vehicleType": rd.vehicle_type,
        "zone": lambda *_a, **_k: zone(rd.zone),
        "available": rd.available,
        "isActive": rd.is_active,
        "location": _gated(lambda info: _office(info, "delivery.view_rider"), lambda: latlng(rd.location)),
        "locationUpdatedAt": iso(rd.location_updated_at),
        "activeOrders": active_orders,
        "unread": unread,
        "lastMessage": office_message(last) if last else None,
        "rating": ratings.summary(rd, Rating.Target.RIDER, "rating", rd.pk),
        "cashHeld": money(cash_held) if cash_held is not None else (lambda *_a, **_k: money(rider_cash_held(rd))),
    }


def office_merchant(r):
    staff_n = getattr(r, "staff_n", None)
    if staff_n is None:
        staff_n = r.staff.count()
    return {
        "_id": str(r.pk),
        "name": r.name,
        "shareUrl": share_url(r),
        "shopType": {"_id": str(r.shop_type_id), "name": r.shop_type.name, "slug": r.shop_type.slug,
                     "image": media(r.shop_type.image)} if r.shop_type_id else None,
        "address": r.address,
        "location": latlng(r.location),
        "phone": r.phone,
        "zone": lambda *_a, **_k: zone(r.zone),
        "image": media(r.image),
        "logo": media(r.logo),
        "deliveryTime": r.delivery_time,
        "minimumOrder": money(r.minimum_order),
        "isActive": r.is_active,
        "isAvailable": r.is_available,
        "ownDelivery": r.own_delivery,
        "ownDeliveryFee": money(r.own_delivery_fee),
        "openingTimes": opening_times(r),
        "officeRun": staff_n == 0,
        "createdByName": (r.created_by.name or r.created_by.username) if r.created_by_id else None,
        "staffCount": staff_n,
        "courierRating": ratings.summary(r, Rating.Target.RESTAURANT, "rating", r.pk),
        "createdAt": iso(r.created_at),
    }


def dispatch_settings(c):
    return {"mode": c.dispatch_mode, "officePhone": c.office_phone or None, "maxRiderLoad": c.max_rider_load,
            "unassignedAlertMinutes": c.unassigned_alert_minutes}
