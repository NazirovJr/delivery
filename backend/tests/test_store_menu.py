"""Merchant app additions: menu editing and staff logins."""
from apps.accounts.models import User
from apps.catalog.models import Food, Variation

from .conftest import token_for

MENU = "query { storeMenu { _id title foods { _id title isActive isOutOfStock variations { _id price } } } }"


def test_merchant_edits_own_menu(api, restaurant, menu, store_user, zone):
    from apps.catalog.models import Restaurant

    tok = token_for(store_user, rid=restaurant.pk)
    cats = api(MENU, token=tok)["storeMenu"]
    assert cats[0]["foods"][0]["title"] == "Osh plov"

    food, var = menu["food"], menu["variation"]
    api("mutation($f: ID!) { storeSetFoodStock(foodId: $f, outOfStock: true) { isOutOfStock } }", {"f": food.pk}, token=tok)
    api("mutation($v: ID!) { storeSetVariationPrice(variationId: $v, price: 27.5) { price } }", {"v": var.pk}, token=tok)
    api("mutation($f: ID!) { storeSetFoodVisible(foodId: $f, visible: false) { isActive } }", {"f": food.pk}, token=tok)
    food.refresh_from_db()
    var.refresh_from_db()
    assert food.is_out_of_stock and not food.is_active and var.price == 27.5

    cat = api('mutation { storeAddCategory(title: "Салаты") { _id } }', token=tok)["storeAddCategory"]
    added = api('mutation($c: ID!) { storeAddFood(categoryId: $c, title: "Ачичук", price: 8) { _id variations { price } } }',
                {"c": cat["_id"]}, token=tok)["storeAddFood"]
    assert added["variations"][0]["price"] == 8
    assert len(api(MENU, token=tok)["storeMenu"]) == 2      # hidden items still listed for the merchant

    bad = api("mutation($v: ID!) { storeSetVariationPrice(variationId: $v, price: -1) { price } }", {"v": var.pk},
              token=tok, expect_errors=True)
    assert bad["errors"]

    # another merchant's staff cannot touch this menu
    other = Restaurant.objects.create(name="Other", slug="other", address="x", location=restaurant.location, zone=zone)
    stranger = User.objects.create_user("other-store", password="secret-pass-2", role=User.Role.STORE)
    other.staff.add(stranger)
    t2 = token_for(stranger, rid=other.pk)
    res = api("mutation($v: ID!) { storeSetVariationPrice(variationId: $v, price: 1) { price } }", {"v": var.pk},
              token=t2, expect_errors=True)
    assert res["errors"] and Variation.objects.get(pk=var.pk).price == 27.5
    assert Food.objects.filter(category__restaurant=restaurant).count() == 2


def test_merchant_manages_staff_logins(api, restaurant, store_user):
    from django.contrib.auth import authenticate

    tok = token_for(store_user, rid=restaurant.pk)
    q = "query { storeStaff { _id username isMe } }"
    assert api(q, token=tok)["storeStaff"] == [{"_id": str(store_user.pk), "username": store_user.username,
                                                        "isMe": True}]
    add = 'mutation($p: String!) { storeAddStaff(username: "Cashier1", password: $p, name: "Dilshod") { _id username } }'
    short = api(add, {"p": "123"}, token=tok, expect_errors=True)
    assert short["errors"]                                              # password too short
    new = api(add, {"p": "kassa-2026"}, token=tok)["storeAddStaff"]
    assert new["username"] == "cashier1" and authenticate(username="cashier1", password="kassa-2026")
    assert api(add, {"p": "kassa-2026"}, token=tok, expect_errors=True)["errors"]   # login taken

    me = api("mutation($i: ID!) { storeRemoveStaff(id: $i) }", {"i": store_user.pk}, token=tok, expect_errors=True)
    assert me["errors"]                                                 # cannot remove yourself
    assert api("mutation($i: ID!) { storeRemoveStaff(id: $i) }", {"i": new["_id"]}, token=tok)["storeRemoveStaff"]
    assert not User.objects.get(username="cashier1").is_active
