import pytest
from django.contrib.gis.geos import Point

from apps.catalog.models import Category, Food, Restaurant, Variation
from apps.catalog.search import matches, normalise

pytestmark = pytest.mark.django_db

SEARCH = """query($text: String!, $lat: Float, $lng: Float, $limit: Int) {
  searchCatalog(text: $text, latitude: $lat, longitude: $lng, limit: $limit) {
    restaurants { _id name }
    foods { food { title isOutOfStock variations { price } } restaurant { name isAvailable } }
  }
}"""


def find(api, text, **variables):
    return api(SEARCH, {"text": text, "lat": 39.4952, "lng": 67.6093, **variables})["searchCatalog"]


def titles(result):
    return [hit["food"]["title"] for hit in result["foods"]]


def add_food(restaurant, title, **fields):
    category = Category.objects.filter(restaurant=restaurant).first()
    food = Food.objects.create(category=category, title=title, **fields)
    Variation.objects.create(food=food, title="1", price=10)
    return food


@pytest.mark.parametrize(
    "typed, name",
    [("чургот", "Ҷурғот"), ("джургот", "Ҷурғот"), ("  ОШИ   туйи ", "Оши тӯйӣ"), ("шурбо", "ШӮРБО"), ("мед", "Мёд"),
     ("мед", "Ме\u0308д"), ("кавоб", "Қавоб"), ("халво", "Ҳалво")],
)
def test_normalise(typed, name):
    assert matches(normalise(typed).split(), name)


def test_words_in_any_order_and_all_required():
    assert matches(["самарканди", "плов"], "Плов самаркандӣ")
    assert not matches(["плов", "манту"], "Плов самаркандӣ")


def test_dishes_and_merchants_by_name(api, restaurant):
    add_food(restaurant, "Плов чайханский")
    found = find(api, "  ПЛОВ ")
    assert titles(found) == ["Плов чайханский"]
    assert found["foods"][0]["restaurant"]["name"] == restaurant.name
    assert found["foods"][0]["food"]["variations"] == [{"price": 10}]
    assert [r["name"] for r in find(api, "markazi")["restaurants"]] == [restaurant.name]
    assert find(api, "п") == {"restaurants": [], "foods": []}


def test_tajik_title_is_searched_too(api, restaurant):
    food = add_food(restaurant, "Простокваша")
    Food.objects.filter(pk=food.pk).update(title_tg="Ҷурғот")
    assert len(find(api, "чургот")["foods"]) == 1


def test_sold_out_is_marked_and_last_and_hidden_dishes_are_not_found(api, restaurant):
    add_food(restaurant, "Плов 1", is_out_of_stock=True)
    add_food(restaurant, "Плов 2").variations.update(is_out_of_stock=True)
    add_food(restaurant, "Плов 3")
    add_food(restaurant, "Плов 4", is_active=False)
    hits = [(h["food"]["title"], h["food"]["isOutOfStock"]) for h in find(api, "плов")["foods"]]
    assert hits == [("Плов 3", False), ("Плов 1", True), ("Плов 2", True)]
    assert titles(find(api, "плов", limit=1)) == ["Плов 3"]


def test_inactive_merchant_is_not_found_and_closed_one_is_marked(api, restaurant):
    add_food(restaurant, "Плов")
    Restaurant.objects.filter(pk=restaurant.pk).update(is_available=False)
    assert find(api, "плов")["foods"][0]["restaurant"]["isAvailable"] is False
    Restaurant.objects.filter(pk=restaurant.pk).update(is_active=False)
    assert find(api, "плов") == {"restaurants": [], "foods": []}
    assert find(api, "markazi")["restaurants"] == []


def test_outside_the_delivery_zone_nothing_is_found(api, restaurant):
    add_food(restaurant, "Плов")
    assert find(api, "плов", lat=40.28, lng=69.62) == {"restaurants": [], "foods": []}
    # zone does not cover the pin, but the merchant is close: same as the listing
    restaurant.location = Point(67.70, 39.4952, srid=4326)
    restaurant.save()
    assert len(find(api, "плов", lat=39.4952, lng=67.70)["foods"]) == 1
