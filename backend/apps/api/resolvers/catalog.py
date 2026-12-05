from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Avg, Count, Q, Sum

from apps.api import serializers as S
from apps.catalog.models import Category, Food, Restaurant, SubCategory
from apps.core.models import Cuisine, Section
from apps.orders.models import OrderItem, OrderStatus

from .common import ctx, guarded
from .config import cuisine, query

# Without a zone covering the customer's pin we still show merchants this close.
FALLBACK_RADIUS_KM = 15


def _here(latitude, longitude):
    if latitude is None or longitude is None:
        return None
    try:
        return Point(float(longitude), float(latitude), srid=4326)
    except (TypeError, ValueError):
        return None


def nearby_qs(latitude=None, longitude=None, shop_type=None):
    qs = Restaurant.objects.filter(is_active=True).select_related("shop_type", "zone").prefetch_related("cuisines")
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
def resolve_nearby(obj, info, latitude=None, longitude=None, shopType=None, page=None, limit=None):
    qs, here = nearby_qs(latitude, longitude, shopType)
    restaurants = list(qs)
    if limit:
        start = max((page or 1) - 1, 0) * limit
        restaurants = restaurants[start: start + limit]
    return {
        **_sections([r.pk for r in restaurants]),
        "restaurants": [S.restaurant(r, here) for r in restaurants],
    }


@query.field("nearByRestaurantsCuisines")
def resolve_nearby_cuisines(obj, info, latitude, longitude, shopType=None):
    qs, _here_ = nearby_qs(latitude, longitude, shopType)
    cuisines = Cuisine.objects.filter(restaurant__in=qs, is_active=True).distinct().select_related("shop_type")
    return [cuisine(c) for c in cuisines]


@query.field("topRatedVendors")
@query.field("topRatedVendorsPreview")
def resolve_top_rated(obj, info, latitude, longitude):
    qs, here = nearby_qs(latitude, longitude)
    ids = [r.pk for r in qs]
    ranked = (
        Restaurant.objects.filter(pk__in=ids)
        .annotate(avg=Avg("reviews__rating", filter=Q(reviews__is_active=True)))
        .order_by("-avg")
        .select_related("shop_type")
    )
    return [S.restaurant(r, here) for r in ranked[:20] if r.avg]


@query.field("mostOrderedRestaurants")
@query.field("mostOrderedRestaurantsPreview")
def resolve_most_ordered(obj, info, latitude, longitude, shopType=None, page=None, limit=None):
    qs, here = nearby_qs(latitude, longitude, shopType)
    ids = [r.pk for r in qs]
    ranked = (
        Restaurant.objects.filter(pk__in=ids)
        .annotate(n=Count("orders", filter=Q(orders__order_status=OrderStatus.DELIVERED)))
        .order_by("-n")
        .select_related("shop_type")
    )
    limit = limit or 20
    start = max((page or 1) - 1, 0) * limit
    return [S.restaurant(r, here) for r in ranked[start: start + limit]]


@query.field("recentOrderRestaurants")
@query.field("recentOrderRestaurantsPreview")
def resolve_recent(obj, info, latitude, longitude):
    user = ctx(info).user
    if user is None:
        return []
    here = _here(latitude, longitude)
    seen, out = set(), []
    for o in user.orders.select_related("restaurant__shop_type").order_by("-created_at")[:30]:
        if o.restaurant_id in seen or not o.restaurant.is_active:
            continue
        seen.add(o.restaurant_id)
        out.append(S.restaurant(o.restaurant, here))
    return out[:10]


@query.field("restaurant")
@guarded
def resolve_restaurant(obj, info, id=None, slug=None):
    qs = Restaurant.objects.select_related("shop_type", "zone")
    user = ctx(info).user
    if id is None and slug is None and user is not None:
        # store app: its own restaurant
        return S.restaurant(ctx(info).require_restaurant())
    r = qs.filter(pk=id).first() if id and str(id).isdigit() else qs.filter(slug=slug or id).first()
    if r is None:
        return None
    if not r.is_active and not (user and (user.is_staff or r.staff.filter(pk=user.pk).exists())):
        return None
    return S.restaurant(r)


@query.field("userFavourite")
def resolve_favourites(obj, info, latitude=None, longitude=None):
    user = ctx(info).require_user()
    here = _here(latitude, longitude)
    return [S.restaurant(r, here) for r in user.favourites.filter(is_active=True)]


@query.field("fetchCategoryDetailsByStoreIdForMobile")
def resolve_category_details(obj, info, storeId):
    out = []
    for c in Category.objects.filter(restaurant_id=storeId).prefetch_related("foods"):
        foods = [str(f.pk) for f in c.foods.all() if f.is_active]
        if foods:
            out.append({"id": str(c.pk), "category_name": c.title, "url": S.media(c.image), "food_id": foods})
    return out


def _popular_counts(restaurant_id, n=10):
    return (
        OrderItem.objects.filter(order__restaurant_id=restaurant_id, order__order_status=OrderStatus.DELIVERED,
                                 food__isnull=False)
        .values("food_id").annotate(count=Sum("quantity")).order_by("-count")[:n]
    )


@query.field("popularItems")
def resolve_popular_items(obj, info, restaurantId):
    return [{"id": str(row["food_id"]), "count": row["count"]} for row in _popular_counts(restaurantId)]


@query.field("popularFoodItems")
def resolve_popular_food(obj, info, restaurantId):
    ids = [row["food_id"] for row in _popular_counts(restaurantId)]
    foods = list(Food.objects.filter(Q(pk__in=ids) | Q(is_popular=True), category__restaurant_id=restaurantId,
                                     is_active=True))
    foods.sort(key=lambda f: ids.index(f.pk) if f.pk in ids else len(ids))
    return [S.food(f) for f in foods[:10]]


@query.field("relatedItems")
def resolve_related(obj, info, itemId, restaurantId):
    f = Food.objects.filter(pk=itemId, category__restaurant_id=restaurantId).first()
    if f is None:
        return []
    return [str(pk) for pk in f.category.foods.filter(is_active=True).exclude(pk=f.pk).values_list("pk", flat=True)[:6]]


def sub_category(s):
    return {"_id": str(s.pk), "title": s.title, "parentCategoryId": str(s.parent_id)}


@query.field("subCategories")
def resolve_sub_categories(*_):
    return [sub_category(s) for s in SubCategory.objects.all()]


@query.field("subCategoriesByParentId")
def resolve_sub_categories_by_parent(obj, info, parentCategoryId):
    return [sub_category(s) for s in SubCategory.objects.filter(parent_id=parentCategoryId)]


@query.field("reviewsByRestaurant")
def resolve_reviews(obj, info, restaurant):
    r = Restaurant.objects.filter(pk=restaurant).first()
    if r is None:
        return {"total": 0, "ratings": 0, "reviews": []}
    return S.review_data(r)()

