from django.conf import settings
from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.measure import D
from django.db.models import Count, Exists, F, OuterRef, Q, Sum
from django.db.models.functions import Coalesce

from apps.api import inputs
from apps.api import serializers as S
from apps.catalog import search
from apps.catalog.models import Category, Food, Restaurant, SubCategory, Variation
from apps.core.models import Configuration, Cuisine, Section
from apps.core.validators import is_id, parse_point
from apps.orders.models import OrderItem, OrderKind, OrderStatus

from .common import ctx, guarded, paginate
from .config import cuisine, query

# Without a zone covering the customer's pin we still show merchants this close.
FALLBACK_RADIUS_KM = 15
SEARCH_LIMIT = 30
SEARCH_TEXT_MAX = 80


def _here(latitude, longitude):
    if latitude is None or longitude is None:
        return None
    return parse_point(latitude, longitude)


def nearby_qs(latitude=None, longitude=None, shop_type=None):
    qs = S.restaurant_qs(Restaurant.objects.filter(is_active=True).exclude(  # the errands merchant is not a shop
        pk__in=Configuration.objects.filter(errand_restaurant__isnull=False).values("errand_restaurant")))
    here = _here(latitude, longitude)
    if here is not None:
        qs = qs.filter(Q(zone__area__covers=here) | Q(location__dwithin=(here, D(km=FALLBACK_RADIUS_KM))))
        qs = qs.annotate(dist=Distance("location", here)).order_by("-is_available", "dist")
    if shop_type:
        qs = qs.filter(shop_type__slug=shop_type)
    return qs.distinct(), here


def _sections(restaurant_ids):
    ids = set(restaurant_ids)
    out = {"offers": [], "sections": []}
    for s in Section.objects.filter(is_active=True).prefetch_related("restaurants"):
        members = [str(r.pk) for r in s.restaurants.all() if r.pk in ids]
        if not members:
            continue
        item = {"_id": str(s.pk), "name": s.name, "tag": s.tag, "restaurants": members}
        out["offers" if s.kind == Section.Kind.OFFER else "sections"].append(item)
    return out


@query.field("nearByRestaurants")
@query.field("nearByRestaurantsPreview")
@guarded
def resolve_nearby(obj, info, latitude=None, longitude=None, shopType=None, page=None, limit=None):
    qs, here = nearby_qs(latitude, longitude, shopType)
    restaurants = list(qs)
    if limit:
        restaurants = paginate(restaurants, page, limit)
    return {
        **_sections([r.pk for r in restaurants]),
        "restaurants": [S.restaurant(r, here) for r in restaurants],
    }


@query.field("nearByRestaurantsCuisines")
@guarded
def resolve_nearby_cuisines(obj, info, latitude, longitude, shopType=None):
    qs, _here_ = nearby_qs(latitude, longitude, shopType)
    cuisines = Cuisine.objects.filter(restaurant__in=qs, is_active=True).distinct().select_related("shop_type")
    return [cuisine(c) for c in cuisines]


def _names(obj, field):
    return [getattr(obj, f) for f in (field, f"{field}_ru", f"{field}_tg")]


def _search_merchants(restaurants, words):
    """Merchants matching by name, then by cuisine or tag."""
    by_name, by_kind = [], []
    for r in restaurants:
        if search.matches(words, *_names(r, "name")):
            by_name.append(r)
        elif search.matches(words, *(n for c in r.cuisines.all() for n in _names(c, "name")), *map(str, r.tags or [])):
            by_kind.append(r)
    return by_name + by_kind


def _search_foods(restaurants, words, size):
    """(food, restaurant, sold_out) by dish name; sold out ones last, then in the listing order."""
    rank = {r.pk: i for i, r in enumerate(restaurants)}
    in_stock = Exists(Variation.objects.filter(food=OuterRef("pk"), is_out_of_stock=False))
    # A city menu is a few thousand names: matching them here needs no extra column or database extension.
    rows = Food.objects.filter(
        Exists(Variation.objects.filter(food=OuterRef("pk"))), is_active=True, category__restaurant_id__in=rank
    ).values_list("pk", "category__restaurant_id", "is_out_of_stock", in_stock, "title", "title_ru", "title_tg")
    hits = {
        pk: (out or not stock, rank[rid], pk)
        for pk, rid, out, stock, *titles in rows
        if search.matches(words, *titles)
    }
    ids = sorted(hits, key=hits.get)[:size]
    foods = Food.objects.select_related("category").prefetch_related("variations__addons").in_bulk(ids)
    return [(foods[pk], restaurants[hits[pk][1]], hits[pk][0]) for pk in ids]


@query.field("searchCatalog")
@guarded
def resolve_search(obj, info, text, latitude=None, longitude=None, limit=None):
    words = search.normalise(text[:SEARCH_TEXT_MAX]).split()
    if len("".join(words)) < 2:
        return {"restaurants": [], "foods": []}
    size = min(max(limit or SEARCH_LIMIT, 1), settings.MAX_PAGE_SIZE)
    qs, here = nearby_qs(latitude, longitude)
    restaurants = list(qs)
    shapes = {}

    def shape(r):
        if r.pk not in shapes:
            shapes[r.pk] = S.restaurant(r, here)
        return shapes[r.pk]

    return {
        "restaurants": [shape(r) for r in _search_merchants(restaurants, words)[:size]],
        "foods": [
            {"food": {**S.food(f), "isOutOfStock": sold_out}, "restaurant": shape(r)}
            for f, r, sold_out in _search_foods(restaurants, words, size)
        ],
    }


@query.field("topRatedVendors")
@query.field("topRatedVendorsPreview")
@guarded
def resolve_top_rated(obj, info, latitude, longitude):
    qs, here = nearby_qs(latitude, longitude)
    ids = [r.pk for r in qs]
    ranked = (
        S.restaurant_qs(Restaurant.objects.filter(pk__in=ids))
        .annotate(avg=Coalesce(F("review_avg"), 0.0))
        .order_by("-avg")
    )
    return [S.restaurant(r, here) for r in ranked[:20] if r.avg]


@query.field("mostOrderedRestaurants")
@query.field("mostOrderedRestaurantsPreview")
@guarded
def resolve_most_ordered(obj, info, latitude, longitude, shopType=None, page=None, limit=None):
    qs, here = nearby_qs(latitude, longitude, shopType)
    ids = [r.pk for r in qs]
    ranked = (
        S.restaurant_qs(Restaurant.objects.filter(pk__in=ids))
        .annotate(n=Count("orders", filter=Q(orders__order_status=OrderStatus.DELIVERED)))
        .order_by("-n")
    )
    return [S.restaurant(r, here) for r in paginate(ranked, page, limit, default=20)]


@query.field("recentOrderRestaurants")
@query.field("recentOrderRestaurantsPreview")
@guarded
def resolve_recent(obj, info, latitude, longitude):
    user = ctx(info).user
    if user is None:
        return []
    here = _here(latitude, longitude)
    seen, out = set(), []
    for o in user.orders.filter(kind=OrderKind.FOOD).select_related("restaurant__shop_type").order_by("-created_at")[:30]:
        if o.restaurant_id in seen or not o.restaurant.is_active:
            continue
        seen.add(o.restaurant_id)
        out.append(S.restaurant(o.restaurant, here))
    return out[:10]


@query.field("restaurant")
@guarded
def resolve_restaurant(obj, info, id=None, slug=None):
    qs = S.restaurant_qs(menu=True)
    user = ctx(info).user
    if id is None and slug is None and user is not None:
        # store app: its own restaurant
        r = ctx(info).require_restaurant()
        return {**S.restaurant(r), "role": S.staff_role(r, user, ctx(info).is_office)}
    r = qs.filter(pk=id).first() if is_id(id) else qs.filter(slug=slug or id).first()
    if r is None:
        return None
    if not r.is_active and not (user and (ctx(info).is_office or r.staff.filter(pk=user.pk).exists())):
        return None
    return S.restaurant(r)


@query.field("userFavourite")
@guarded
def resolve_favourites(obj, info, latitude=None, longitude=None):
    user = ctx(info).require_user()
    here = _here(latitude, longitude)
    return [S.restaurant(r, here) for r in S.restaurant_qs(user.favourites.filter(is_active=True))]


@query.field("fetchCategoryDetailsByStoreIdForMobile")
@guarded
def resolve_category_details(obj, info, storeId):
    out = []
    for c in Category.objects.filter(restaurant_id=inputs.pk(storeId)).prefetch_related("foods"):
        foods = [str(f.pk) for f in c.foods.all() if f.is_active]
        if foods:
            out.append({"id": str(c.pk), "category_name": c.title, "url": S.media(c.image), "food_id": foods})
    return out


def _popular_counts(restaurant_id, n=10):
    return (
        OrderItem.objects.filter(order__restaurant_id=inputs.pk(restaurant_id), order__order_status=OrderStatus.DELIVERED,
                                 food__isnull=False)
        .values("food_id").annotate(count=Sum("quantity")).order_by("-count")[:n]
    )


@query.field("popularItems")
@guarded
def resolve_popular_items(obj, info, restaurantId):
    return [{"id": str(row["food_id"]), "count": row["count"]} for row in _popular_counts(restaurantId)]


@query.field("popularFoodItems")
@guarded
def resolve_popular_food(obj, info, restaurantId):
    ids = [row["food_id"] for row in _popular_counts(restaurantId)]
    foods = list(Food.objects.filter(Q(pk__in=ids) | Q(is_popular=True), category__restaurant_id=inputs.pk(restaurantId),
                                     is_active=True))
    foods.sort(key=lambda f: ids.index(f.pk) if f.pk in ids else len(ids))
    return [S.food(f) for f in foods[:10]]


@query.field("relatedItems")
@guarded
def resolve_related(obj, info, itemId, restaurantId):
    f = Food.objects.filter(pk=inputs.pk(itemId), category__restaurant_id=inputs.pk(restaurantId)).first()
    if f is None:
        return []
    return [str(pk) for pk in f.category.foods.filter(is_active=True).exclude(pk=f.pk).values_list("pk", flat=True)[:6]]


def sub_category(s):
    return {"_id": str(s.pk), "title": s.title, "parentCategoryId": str(s.parent_id)}


@query.field("subCategories")
def resolve_sub_categories(*_):
    return [sub_category(s) for s in SubCategory.objects.all()]


@query.field("subCategoriesByParentId")
@guarded
def resolve_sub_categories_by_parent(obj, info, parentCategoryId):
    return [sub_category(s) for s in SubCategory.objects.filter(parent_id=inputs.pk(parentCategoryId))]


@query.field("reviewsByRestaurant")
@guarded
def resolve_reviews(obj, info, restaurant):
    r = Restaurant.objects.filter(pk=inputs.pk(restaurant)).first()
    if r is None:
        return {"total": 0, "ratings": 0, "reviews": []}
    return S.review_data(r)()

