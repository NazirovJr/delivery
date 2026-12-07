"""Dastras additions to the merchant app: menu editing and staff logins.

Not part of Enatega's API. A merchant staff account can change only its own
merchant's menu and staff. Changes are kept in the admin's audit log.
"""
from decimal import Decimal, InvalidOperation

from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils.translation import gettext as _

from apps.accounts.models import User
from apps.api import serializers as S
from apps.catalog.models import Category, Food, Variation

from .common import UserError, ctx, guarded
from .config import mutation, query


def _mine(info, perms=("catalog.change_restaurant",)):
    return ctx(info).require_restaurant(perms=perms)


def _price(value):
    try:
        p = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise UserError(_("Enter a price")) from None
    if p <= 0 or p > 100000:
        raise UserError(_("Enter a price above 0"))
    return p


def _text(value, what, max_len=100):
    value = (value or "").strip()
    if not value:
        raise UserError(_("Enter %(what)s") % {"what": what})
    return value[:max_len]


def _menu(r):
    return [{**S.category(c), "foods": [S.food(f) for f in c.foods.all()]}  # hidden items too
            for c in Category.objects.filter(restaurant=r).prefetch_related("foods__variations__addons")]


def _staff(user, me):
    return {"_id": str(user.pk), "username": user.username, "name": user.name, "isMe": user.pk == me.pk}


@query.field("storeMenu")
@guarded
def resolve_store_menu(obj, info):
    return _menu(_mine(info))


@mutation.field("storeSetFoodStock")
@guarded
def resolve_set_stock(obj, info, foodId, outOfStock):
    f = Food.objects.filter(pk=foodId, category__restaurant=_mine(info)).first()
    if f is None:
        raise UserError(_("Item not found"))
    f.is_out_of_stock = bool(outOfStock)
    f.save(update_fields=["is_out_of_stock"])
    return S.food(f)


@mutation.field("storeSetFoodVisible")
@guarded
def resolve_set_visible(obj, info, foodId, visible):
    f = Food.objects.filter(pk=foodId, category__restaurant=_mine(info)).first()
    if f is None:
        raise UserError(_("Item not found"))
    f.is_active = bool(visible)
    f.save(update_fields=["is_active"])
    return S.food(f)


@mutation.field("storeSetVariationPrice")
@guarded
def resolve_set_price(obj, info, variationId, price):
    v = Variation.objects.filter(pk=variationId, food__category__restaurant=_mine(info)).first()
    if v is None:
        raise UserError(_("Item not found"))
    v.price = _price(price)
    v.save(update_fields=["price"])
    return S.variation(v)


@mutation.field("storeAddCategory")
@guarded
def resolve_add_category(obj, info, title):
    r = _mine(info)
    title = _text(title, _("a name"))
    c = Category.objects.create(restaurant=r, title=title, title_ru=title, title_tg=title,
                                sort_order=Category.objects.filter(restaurant=r).count())
    return {**S.category(c), "foods": []}


@mutation.field("storeAddFood")
@guarded
def resolve_add_food(obj, info, categoryId, title, price, description=None):
    r = _mine(info)
    c = Category.objects.filter(pk=categoryId, restaurant=r).first()
    if c is None:
        raise UserError(_("Category not found"))
    title, p = _text(title, _("a name")), _price(price)
    description = (description or "").strip()[:500]
    with transaction.atomic():
        f = Food.objects.create(category=c, title=title, title_ru=title, title_tg=title, description=description,
                                description_ru=description, description_tg=description,
                                sort_order=c.foods.count())
        Variation.objects.create(food=f, title=_("Portion"), price=p)
    return S.food(f)


@query.field("storeStaff")
@guarded
def resolve_store_staff(obj, info):
    r, me = _mine(info), ctx(info).user
    return [_staff(u, me) for u in r.staff.filter(is_active=True).order_by("username")]


@mutation.field("storeAddStaff")
@guarded
def resolve_add_staff(obj, info, username, password, name=None):
    r = _mine(info, ("catalog.change_restaurant", "accounts.add_user"))
    username = _text(username, _("a login"), 150).lower()
    if User.objects.filter(username__iexact=username).exists():
        raise UserError(_("This login is taken. Choose another one."))
    user = User(username=username, name=(name or "").strip()[:150], role=User.Role.STORE)
    validate_password(password or "", user)
    user.set_password(password)
    user.save()
    r.staff.add(user)
    return _staff(user, ctx(info).user)


@mutation.field("storeRemoveStaff")
@guarded
def resolve_remove_staff(obj, info, id):
    r, me = _mine(info), ctx(info).user
    user = r.staff.filter(pk=id).first()
    if user is None:
        raise UserError(_("Staff member not found"))
    if user.pk == me.pk:
        raise UserError(_("You cannot remove your own login"))
    r.staff.remove(user)
    if user.role == User.Role.STORE and not user.restaurants.exists():
        user.is_active = False  # no merchant left: the login stops working
        user.save(update_fields=["is_active"])
    return True
