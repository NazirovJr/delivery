"""Menu and merchant operations shared by the office and merchant apps.

Callers check permissions and pass plain data; errors are CatalogError with a message
meant for the user. Images arrive as a storage name ("" removes the picture, UNSET keeps it).
"""
from decimal import Decimal, InvalidOperation

from django.contrib.gis.geos import Point
from django.db import transaction
from django.db.models import Count
from django.utils.text import slugify
from django.utils.translation import gettext as _

from apps.core.models import ShopType, Zone
from apps.orders.services import zone_for

from .models import Addon, Category, Food, Option, Restaurant, Variation

UNSET = object()


class CatalogError(Exception):
    """A message to show the user as is."""


# ---------------- parsing ----------------

def price(value):
    try:
        p = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise CatalogError(_("Enter a price")) from None
    if p <= 0 or p > 100000:
        raise CatalogError(_("Enter a price above 0"))
    return p


def option_price(value):
    """Like price(), but free options are allowed."""
    try:
        p = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise CatalogError(_("Enter a price")) from None
    if p < 0 or p > 100000:
        raise CatalogError(_("Enter a price"))
    return p


def text(value, what, max_len=100):
    value = (value or "").strip()
    if not value:
        raise CatalogError(_("Enter %(what)s") % {"what": what})
    return value[:max_len]


def decimal(value):
    return Decimal(str(value)).quantize(Decimal("0.01"))


def get_object(model, pk, what, **filters):
    """A row of a model (or queryset) by id, or a "not found" error."""
    qs = model if hasattr(model, "filter") else model.objects
    obj = qs.filter(pk=pk, **filters).first() if str(pk).isdigit() else None
    if obj is None:
        raise CatalogError(_("%(what)s not found") % {"what": what})
    return obj


def set_translated(obj, field, value):
    """Set a translated text: Russian and base always, Tajik only if nobody translated it separately."""
    old_ru, old_tg = getattr(obj, f"{field}_ru"), getattr(obj, f"{field}_tg")
    setattr(obj, field, value)
    setattr(obj, f"{field}_ru", value)
    setattr(obj, f"{field}_tg", value if not old_tg or old_tg == old_ru else old_tg)


# ---------------- menu ----------------

def menu(restaurant):
    """Every category with all its foods, hidden ones included."""
    return Category.objects.filter(restaurant=restaurant).prefetch_related("foods__variations__addons")


def save_category(restaurant, title, category_id=None):
    if category_id:
        c = get_object(Category, category_id, _("Category"), restaurant=restaurant)
    else:
        c = Category(restaurant=restaurant, sort_order=restaurant.categories.count())
    set_translated(c, "title", text(title, _("a name")))
    c.save()
    return c


def delete_category(category_id):
    c = get_object(Category, category_id, _("Category"))
    if c.foods.exists():
        raise CatalogError(_("Delete the items first"))
    c.delete()


def add_food(restaurant, category_id, title, food_price, description=None):
    """A quick item for the merchant app: one «Portion» price."""
    c = Category.objects.filter(pk=category_id, restaurant=restaurant).first()
    if c is None:
        raise CatalogError(_("Category not found"))
    title, p = text(title, _("a name")), price(food_price)
    with transaction.atomic():
        f = Food(category=c, sort_order=c.foods.count())
        set_translated(f, "title", title)
        set_translated(f, "description", (description or "").strip()[:500])
        f.save()
        Variation.objects.create(food=f, title=_("Portion"), price=p)
    return f


def set_food_flag(restaurant, food_id, field, value):
    """Flip is_out_of_stock or is_active on one of the merchant's items."""
    f = Food.objects.filter(pk=food_id, category__restaurant=restaurant).first()
    if f is None:
        raise CatalogError(_("Item not found"))
    setattr(f, field, bool(value))
    f.save(update_fields=[field])
    return f


def set_variation_price(restaurant, variation_id, new_price):
    v = Variation.objects.filter(pk=variation_id, food__category__restaurant=restaurant).first()
    if v is None:
        raise CatalogError(_("Item not found"))
    v.price = price(new_price)
    v.save(update_fields=["price"])
    return v


def _addons_of(restaurant, ids):
    ids = {int(i) for i in ids or [] if str(i).isdigit()}
    addons = list(Addon.objects.filter(pk__in=ids, restaurant=restaurant))
    if len(addons) != len(ids):
        raise CatalogError(_("Add-on group not found"))
    return addons


@transaction.atomic
def save_food(restaurant, data, image=UNSET):
    """Create or update an item and replace its price options from the GraphQL input."""
    cat = get_object(Category, data["categoryId"], _("Category"), restaurant=restaurant)
    if data.get("id"):
        f = get_object(Food, data["id"], _("Item"), category__restaurant=restaurant)
    else:
        f = Food(sort_order=cat.foods.count())
    variations = data.get("variations") or []
    if not variations:
        raise CatalogError(_("Add at least one price"))
    f.category = cat
    set_translated(f, "title", text(data.get("title"), _("a name"), 150))
    set_translated(f, "description", (data.get("description") or "").strip()[:500])
    if image is not UNSET:
        f.image = image
    for key, attr in (("isActive", "is_active"), ("isOutOfStock", "is_out_of_stock")):
        if data.get(key) is not None:
            setattr(f, attr, bool(data[key]))
    f.save()
    kept = []
    for raw in variations:
        v = get_object(Variation, raw["id"], _("Price option"), food=f) if raw.get("id") else Variation(food=f)
        set_translated(v, "title", text(raw.get("title"), _("a name")))
        v.price = price(raw.get("price"))
        v.discounted = price(raw["discounted"]) if raw.get("discounted") else None
        if raw.get("isOutOfStock") is not None:
            v.is_out_of_stock = bool(raw["isOutOfStock"])
        v.save()
        if raw.get("addonIds") is not None:
            v.addons.set(_addons_of(restaurant, raw["addonIds"]))
        kept.append(v.pk)
    f.variations.exclude(pk__in=kept).delete()
    return Food.objects.get(pk=f.pk)


def delete_food(food_id):
    get_object(Food, food_id, _("Item")).delete()


@transaction.atomic
def save_addon(restaurant, data):
    """Create or update an add-on group and replace its options from the GraphQL input."""
    if data.get("id"):
        a = get_object(Addon, data["id"], _("Add-on group"), restaurant=restaurant)
    else:
        a = Addon(restaurant=restaurant)
    lo, hi = data.get("quantityMinimum"), data.get("quantityMaximum")
    if lo is None or hi is None or lo < 0 or hi < max(lo, 1):
        raise CatalogError(_("The most picks must be at least 1 and not less than the fewest"))
    options = data.get("options") or []
    if not options:
        raise CatalogError(_("Add at least one option"))
    set_translated(a, "title", text(data.get("title"), _("a name")))
    set_translated(a, "description", (data.get("description") or "").strip()[:255])
    a.quantity_minimum, a.quantity_maximum = lo, hi
    a.save()
    kept = []
    for raw in options:
        if raw.get("id"):
            o = get_object(Option, raw["id"], _("Option"), restaurant=restaurant, addons=a)
        else:
            o = Option(restaurant=restaurant)
        set_translated(o, "title", text(raw.get("title"), _("a name")))
        set_translated(o, "description", (raw.get("description") or "").strip()[:255])
        o.price = option_price(raw.get("price"))
        o.save()
        kept.append(o)
    dropped = list(a.options.exclude(pk__in=[o.pk for o in kept]))
    a.options.set(kept)
    _drop_orphans(dropped)
    return Addon.objects.get(pk=a.pk)


@transaction.atomic
def delete_addon(addon_id):
    a = get_object(Addon, addon_id, _("Add-on group"))
    options = list(a.options.all())
    a.delete()
    _drop_orphans(options)


def _drop_orphans(options):
    for o in options:
        if not o.addons.exists():  # shared options stay with the other groups
            o.delete()


# ---------------- merchants ----------------

def merchants():
    return Restaurant.objects.select_related("shop_type", "created_by", "zone").annotate(staff_n=Count("staff"))


def _point(data):
    try:
        lat, lng = float(data["latitude"]), float(data["longitude"])
    except (KeyError, TypeError, ValueError):
        raise CatalogError(_("Choose the location on the map")) from None
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise CatalogError(_("Choose the location on the map"))
    return Point(lng, lat, srid=4326)


def _unique_slug(name, exclude_pk=None):
    base = slugify(name)[:40] or "shop"
    slug, n = base, 1
    while Restaurant.objects.filter(slug=slug).exclude(pk=exclude_pk).exists():
        n += 1
        slug = f"{base}-{n}"
    return slug


@transaction.atomic
def save_merchant(user, data, opening_times=UNSET, image=UNSET, logo=UNSET):
    """Create (no data["id"]) or update a merchant from the GraphQL input; returns its id."""
    r = get_object(Restaurant, data["id"], _("Merchant")) if data.get("id") else None
    new = r is None
    if new:
        r = Restaurant(created_by=user, is_active=True)
    name, address = text(data.get("name"), _("a name"), 120), text(data.get("address"), _("an address"), 255)
    point = _point(data)
    if data.get("zoneId"):
        zone = get_object(Zone, data["zoneId"], _("Zone"))
    else:
        zone = zone_for(point)
        if zone is None:
            raise CatalogError(_("No delivery zone covers this point"))
    set_translated(r, "name", name)
    set_translated(r, "address", address)
    r.location, r.zone = point, zone
    if "phone" in data:
        r.phone = (data["phone"] or "").strip()[:32]
    if "shopTypeId" in data:
        r.shop_type = get_object(ShopType, data["shopTypeId"], _("Shop type")) if data["shopTypeId"] else None
    if data.get("deliveryTime") is not None:
        if not 1 <= data["deliveryTime"] <= 600:
            raise CatalogError(_("Enter the delivery time in minutes"))
        r.delivery_time = data["deliveryTime"]
    if data.get("minimumOrder") is not None:
        if data["minimumOrder"] < 0:
            raise CatalogError(_("The minimum order cannot be negative"))
        r.minimum_order = decimal(data["minimumOrder"])
    for key, attr in (("isActive", "is_active"), ("isAvailable", "is_available")):
        if data.get(key) is not None:
            setattr(r, attr, bool(data[key]))
    if opening_times is not UNSET:
        r.opening_times = opening_times
    if image is not UNSET:
        r.image = image
    if logo is not UNSET:
        r.logo = logo
    if new:
        r.slug = _unique_slug(name)
    r.save()
    return r.pk
