"""Menu and merchant operations in apps.catalog.services."""
from decimal import Decimal

import pytest

from apps.catalog import services as catalog
from apps.catalog.models import Addon, Category, Food, Option, Restaurant


def _other_merchant(restaurant, zone, store_user):
    return Restaurant.objects.create(name="Other", slug="other", zone=zone, location=restaurant.location,
                                     created_by=store_user)


def test_price_and_text_parsing():
    assert catalog.price("12.346") == Decimal("12.35")
    for bad in (0, -1, "abc", None, 100001):
        with pytest.raises(catalog.CatalogError):
            catalog.price(bad)
    assert catalog.option_price(0) == Decimal("0.00")
    with pytest.raises(catalog.CatalogError):
        catalog.option_price(-1)
    assert catalog.text("  hello  ", "a name", 3) == "hel"
    with pytest.raises(catalog.CatalogError):
        catalog.text("  ", "a name")


def test_get_object_rejects_missing_and_non_numeric_ids(restaurant):
    assert catalog.get_object(Restaurant, restaurant.pk, "Merchant") == restaurant
    for pk in ("x", 999999):
        with pytest.raises(catalog.CatalogError):
            catalog.get_object(Restaurant, pk, "Merchant")


def test_set_translated_keeps_a_separate_tajik_text(restaurant):
    c = Category(restaurant=restaurant, title_ru="a", title_tg="a")
    catalog.set_translated(c, "title", "b")
    assert (c.title, c.title_ru, c.title_tg) == ("b", "b", "b")
    c.title_tg = "own"
    catalog.set_translated(c, "title", "c")
    assert (c.title_ru, c.title_tg) == ("c", "own")


def test_category_save_and_delete(restaurant, menu):
    c = catalog.save_category(restaurant, " Salads ")
    assert c.title == "Salads"
    assert catalog.save_category(restaurant, "Soups", c.pk).pk == c.pk
    with pytest.raises(catalog.CatalogError):
        catalog.delete_category(menu["food"].category_id)  # still has items
    catalog.delete_category(c.pk)
    assert not Category.objects.filter(pk=c.pk).exists()


def test_other_merchants_category_is_not_found(restaurant, menu, zone, store_user):
    other = _other_merchant(restaurant, zone, store_user)
    with pytest.raises(catalog.CatalogError):
        catalog.save_category(other, "x", menu["food"].category_id)


def test_add_food_makes_one_portion(restaurant, menu):
    f = catalog.add_food(restaurant, menu["food"].category_id, "Achichuk", 8, " fresh ")
    assert f.description == "fresh" and [float(v.price) for v in f.variations.all()] == [8.0]
    with pytest.raises(catalog.CatalogError):
        catalog.add_food(restaurant, 999999, "x", 1)


def test_food_flags_and_variation_price_are_scoped(restaurant, menu, zone, store_user):
    assert catalog.set_food_flag(restaurant, menu["food"].pk, "is_out_of_stock", True).is_out_of_stock
    assert catalog.set_variation_price(restaurant, menu["variation"].pk, "27.5").price == Decimal("27.50")
    other = _other_merchant(restaurant, zone, store_user)
    with pytest.raises(catalog.CatalogError):
        catalog.set_food_flag(other, menu["food"].pk, "is_active", False)
    with pytest.raises(catalog.CatalogError):
        catalog.set_variation_price(other, menu["variation"].pk, 5)


def test_save_food_replaces_variations_and_keeps_image_unless_given(restaurant, menu):
    food, var = menu["food"], menu["variation"]
    data = {"id": food.pk, "categoryId": food.category_id, "title": "Plov",
            "variations": [{"id": var.pk, "title": "Big", "price": 30, "addonIds": []},
                           {"title": "Small", "price": 20, "discounted": 18}]}
    f = catalog.save_food(restaurant, data)
    assert f.title == "Plov" and f.variations.count() == 2 and not f.variations.get(pk=var.pk).addons.exists()
    new = f.variations.get(title="Small")
    f = catalog.save_food(restaurant, {**data, "variations": [{"id": new.pk, "title": "Small", "price": 21}]},
                          image="office/x.jpg")
    assert [v.pk for v in f.variations.all()] == [new.pk] and f.image.name == "office/x.jpg"
    copy = catalog.save_food(restaurant, {**data, "id": None, "title": "Copy", "variations": [{"title": "S", "price": 1}]})
    assert copy.pk != food.pk
    with pytest.raises(catalog.CatalogError):
        catalog.save_food(restaurant, {**data, "variations": []})
    with pytest.raises(catalog.CatalogError):
        catalog.save_food(restaurant, {**data, "variations": [{"title": "S", "price": 1, "addonIds": [999999]}]})
    catalog.delete_food(f.pk)
    assert not Food.objects.filter(pk=f.pk).exists()


def test_save_addon_validates_and_drops_orphan_options(restaurant):
    data = {"title": "Sauces", "quantityMinimum": 0, "quantityMaximum": 2,
            "options": [{"title": "Hot", "price": 1}, {"title": "Mild", "price": 0}]}
    a = catalog.save_addon(restaurant, data)
    assert a.options.count() == 2
    keep = a.options.get(title="Hot")
    a = catalog.save_addon(restaurant, {**data, "id": a.pk, "options": [{"id": keep.pk, "title": "Hot", "price": 2}]})
    assert [o.pk for o in a.options.all()] == [keep.pk]
    assert Option.objects.filter(restaurant=restaurant, title="Mild").count() == 0
    for bad in ({"quantityMaximum": 0}, {"options": []}, {"quantityMinimum": None}):
        with pytest.raises(catalog.CatalogError):
            catalog.save_addon(restaurant, {**data, **bad})
    catalog.delete_addon(a.pk)
    assert not Addon.objects.filter(pk=a.pk).exists()
    assert not Option.objects.filter(pk=keep.pk).exists()


def test_save_merchant_creates_and_updates(db, zone, store_user, config):
    data = {"name": "Cafe Nur", "address": "Rudaki 1", "latitude": 39.4952, "longitude": 67.6093,
            "minimumOrder": 5, "deliveryTime": 30}
    pk = catalog.save_merchant(store_user, data, opening_times=[], logo="office/l.png")
    r = Restaurant.objects.get(pk=pk)
    assert r.slug == "cafe-nur" and r.zone == zone and r.created_by == store_user and r.logo.name == "office/l.png"
    assert catalog.save_merchant(store_user, {**data, "id": pk}) == pk
    r.refresh_from_db()
    assert r.logo.name == "office/l.png"  # UNSET keeps the picture
    assert Restaurant.objects.get(pk=catalog.save_merchant(store_user, {**data, "phone": " 1 "})).slug == "cafe-nur-2"
    for bad in ({"latitude": 99}, {"deliveryTime": 0}, {"minimumOrder": -1}, {"longitude": None}, {"zoneId": "x"}):
        with pytest.raises(catalog.CatalogError):
            catalog.save_merchant(store_user, {**data, **bad})
