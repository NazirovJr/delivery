"""Dastras additions to the merchant app: menu editing and staff logins.

Not part of Enatega's API. A merchant staff account can change only its own
merchant's menu and staff. Changes are kept in the admin's audit log.
"""
from django.contrib.auth.password_validation import validate_password
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.accounts.validators import validate_staff_login
from apps.api import inputs
from apps.api import serializers as S
from apps.catalog import services as catalog

from .common import UserError, ctx, guarded
from .config import mutation, query


def _mine(info, perms=("catalog.change_restaurant",), owner=False):
    return ctx(info).require_restaurant(perms=perms, owner=owner)


def _staff(user, me, owner):
    return {"_id": str(user.pk), "username": user.username, "name": user.name, "isMe": user.pk == me.pk,
            "role": "OWNER" if owner else "STAFF"}


@query.field("storeMenu")
@guarded
def resolve_store_menu(obj, info):
    return [S.menu_category(c) for c in catalog.menu(_mine(info))]


@mutation.field("storeSetFoodStock")
@guarded
def resolve_set_stock(obj, info, foodId, outOfStock):
    return S.food(catalog.set_food_flag(_mine(info), foodId, "is_out_of_stock", outOfStock))


@mutation.field("storeSetFoodVisible")
@guarded
def resolve_set_visible(obj, info, foodId, visible):
    return S.food(catalog.set_food_flag(_mine(info, owner=True), foodId, "is_active", visible))


@mutation.field("storeSetVariationPrice")
@guarded
def resolve_set_price(obj, info, variationId, price):
    return S.variation(catalog.set_variation_price(_mine(info, owner=True), variationId, price))


@mutation.field("storeAddCategory")
@guarded
def resolve_add_category(obj, info, title):
    return S.menu_category(catalog.save_category(_mine(info, owner=True), title))


@mutation.field("storeAddFood")
@guarded
def resolve_add_food(obj, info, categoryId, title, price, description=None):
    return S.food(catalog.add_food(_mine(info, owner=True), categoryId, title, price, description))


@query.field("storeStaff")
@guarded
def resolve_store_staff(obj, info):
    r, me = _mine(info, owner=True), ctx(info).user
    owners = set(r.owners.values_list("pk", flat=True))
    return [_staff(u, me, u.pk in owners) for u in r.staff.filter(is_active=True).order_by("username")]


@mutation.field("storeAddStaff")
@guarded
def resolve_add_staff(obj, info, username, password, name=None, role=None):
    r = _mine(info, ("catalog.change_restaurant", "accounts.add_user"), owner=True)
    role = (role or "STAFF").upper()
    if role not in ("OWNER", "STAFF"):
        raise UserError(_("Unknown role"))
    username = catalog.text(username, _("a login"), 150).lower()
    validate_staff_login(username)
    if User.objects.filter(username__iexact=username).exists():
        raise UserError(_("This login is taken. Choose another one."))
    user = User(username=username, name=(name or "").strip()[:150], role=User.Role.STORE)
    validate_password(password or "", user)
    user.set_password(password)
    user.save()
    r.staff.add(user)
    if role == "OWNER":
        r.owners.add(user)
    return _staff(user, ctx(info).user, role == "OWNER")


@mutation.field("storeRemoveStaff")
@guarded
def resolve_remove_staff(obj, info, id):
    r, me = _mine(info, owner=True), ctx(info).user
    user = r.staff.filter(pk=inputs.pk(id)).first()
    if user is None:
        raise UserError(_("Staff member not found"))
    if user.pk == me.pk:
        raise UserError(_("You cannot remove your own login"))
    if r.is_owner(user) and r.owners.count() == 1:
        raise UserError(_("You cannot remove the last owner"))
    r.staff.remove(user)
    if user.role == User.Role.STORE and not user.restaurants.exists():
        user.is_active = False  # no merchant left: the login stops working
        user.save(update_fields=["is_active"])
    return True
