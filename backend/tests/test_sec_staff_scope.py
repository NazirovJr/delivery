"""Office staff acting through the store API: need an explicit restaurant id and the right permission."""
import pytest
from django.contrib.auth.models import Permission

from apps.accounts.models import User

from .conftest import token_for

BANK = """mutation($id: String!) { updateRestaurantBussinessDetails(id: $id,
  bussinessDetails: {bankName: "X", accountName: "Y", accountCode: "1", accountNumber: "2"}) { success } }"""
WITHDRAW = "mutation($u: String) { createWithdrawRequest(requestAmount: 1, userId: $u) { _id } }"
STAFF = 'mutation { storeAddStaff(username: "newbie", password: "Zx-9143-pass") { _id } }'
AVAIL = "mutation($id: String!) { toggleStoreAvailability(restaurantId: $id) { _id } }"


def staff_with(*perms):
    u = User.objects.create_user(f"office-{User.objects.count()}", password="secret-pass-3", is_staff=True)
    for p in perms:
        app, code = p.split(".")
        u.user_permissions.add(Permission.objects.get(content_type__app_label=app, codename=code))
    return token_for(u)


def codes(body):
    return [e["extensions"]["code"] for e in body["errors"]]


@pytest.mark.parametrize("query,var", [(BANK, "id"), (AVAIL, "id"), (WITHDRAW, "u")])
def test_staff_without_permission_forbidden(api, restaurant, query, var):
    res = api(query, {var: str(restaurant.pk)}, token=staff_with(), expect_errors=True)
    assert codes(res) == ["FORBIDDEN"]
    restaurant.refresh_from_db()
    assert not restaurant.business_details


def test_staff_with_permission_and_id_works(api, restaurant):
    tok = staff_with("catalog.change_restaurant")
    assert api(AVAIL, {"id": str(restaurant.pk)}, token=tok)["toggleStoreAvailability"]
    # money actions need the payout permission on top of merchant edit
    assert codes(api(BANK, {"id": str(restaurant.pk)}, token=tok, expect_errors=True)) == ["FORBIDDEN"]
    tok = staff_with("catalog.change_restaurant", "delivery.add_withdrawrequest")
    assert api(BANK, {"id": str(restaurant.pk)}, token=tok)["updateRestaurantBussinessDetails"]["success"]
    restaurant.refresh_from_db()
    assert restaurant.business_details["bankName"] == "X"


def test_staff_without_id_refused(api, restaurant):
    tok = staff_with("catalog.change_restaurant", "accounts.add_user", "delivery.add_withdrawrequest")
    assert codes(api(STAFF, token=tok, expect_errors=True)) == ["FORBIDDEN"]
    assert codes(api("query { storeMenu { _id } }", token=tok, expect_errors=True)) == ["FORBIDDEN"]
    assert codes(api(WITHDRAW, token=tok, expect_errors=True)) == ["FORBIDDEN"]
    assert not User.objects.filter(username="newbie").exists()


def test_store_user_unaffected(api, restaurant, store_user):
    tok = token_for(store_user, rid=restaurant.pk)
    assert api(STAFF, token=tok)["storeAddStaff"]
    assert api(BANK, {"id": str(restaurant.pk)}, token=tok)["updateRestaurantBussinessDetails"]["success"]
    assert api(AVAIL, {"id": str(restaurant.pk)}, token=tok)
    assert api("query { storeMenu { _id } }", token=tok)["storeMenu"]
