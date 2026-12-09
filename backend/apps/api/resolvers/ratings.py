"""Grades and complaints between customers, couriers and merchants (all three apps and the office)."""
from django.conf import settings
from django.utils.translation import gettext as _

from apps.api import serializers as S
from apps.core.validators import is_id
from apps.orders import ratings
from apps.orders.models import Order, Rating
from apps.support import services as complaints
from apps.support.models import SupportTicket

from .common import UserError, ctx, guarded, paginate
from .config import mutation, query

REVIEWS_SHOWN = 30
VIEW_PERM = "orders.view_order"
HANDLE_PERM = "support.change_supportticket"


def _order(order_id):
    o = Order.objects.select_related("restaurant", "rider__user").filter(pk=order_id).first() if is_id(order_id) else None
    if o is None:
        raise UserError(_("Order not found"))
    return o


@mutation.field("rateOrder")
@guarded
def resolve_rate_order(obj, info, orderId, target, stars, comment=None):
    user = ctx(info).require_user()
    role = ratings.role_in(_order(orderId), user)
    if role is None:
        raise UserError(_("Order not found"))
    ratings.rate_order(orderId, user, role, target, stars, comment or "")
    o = S.orders_qs(Order.objects.filter(pk=orderId)).first()
    return {"orderId": o.order_id, **S.order_ratings(o)}


@mutation.field("fileComplaint")
@guarded
def resolve_file_complaint(obj, info, orderId, about, category, text):
    user = ctx(info).require_user()
    if not is_id(orderId):
        raise UserError(_("Order not found"))
    return S.complaint(complaints.file_complaint(user, orderId, about, category, text))


@query.field("myComplaints")
@guarded
def resolve_my_complaints(obj, info, limit=None, offset=None):
    user = ctx(info).require_user()
    qs = SupportTicket.objects.filter(user=user).exclude(about="").select_related("order").order_by("-created_at", "-pk")
    return [S.complaint(t) for t in paginate(qs, limit=limit, offset=offset, default=20)]


def _grades(**filters):
    return Rating.objects.filter(is_active=True, **filters).order_by("-created_at", "-pk")[:REVIEWS_SHOWN]


@query.field("riderMyRating")
@guarded
def resolve_rider_my_rating(obj, info):
    rd = ctx(info).require_rider()
    return S.my_rating(ratings.summary(rd, Rating.Target.RIDER, "rating", rd.pk), _grades(target=Rating.Target.RIDER, rider=rd))


@query.field("storeCourierReviews")
@guarded
def resolve_store_courier_reviews(obj, info):
    r = ctx(info).require_restaurant()
    return S.my_rating(ratings.summary(r, Rating.Target.RESTAURANT, "rating", r.pk),
                       _grades(target=Rating.Target.RESTAURANT, restaurant=r))


# ---------------- office ----------------

@query.field("officeRatings")
@guarded
def resolve_office_ratings(obj, info, target=None, riderId=None, restaurantId=None, customerId=None,
                           maxStars=None, limit=None, offset=None):
    ctx(info).require_office(VIEW_PERM)
    qs = Rating.objects.select_related("author", "order", "rider__user", "restaurant", "customer")
    if target:
        if target not in Rating.Target.values:
            raise UserError(_("Unknown rating target"))
        qs = qs.filter(target=target)
    for field, value in (("rider", riderId), ("restaurant", restaurantId), ("customer", customerId)):
        if value:
            qs = qs.filter(**{f"{field}_id": value if is_id(value) else 0})
    if maxStars:
        qs = qs.filter(stars__lte=maxStars)
    rows = paginate(qs, limit=limit, offset=offset, default=settings.OFFICE_LIST_CAP, maximum=settings.OFFICE_LIST_CAP)
    return [S.office_rating(g) for g in rows]


@mutation.field("officeHideRating")
@guarded
def resolve_office_hide_rating(obj, info, id, hidden):
    ctx(info).require_office(HANDLE_PERM)
    g = Rating.objects.select_related("author", "order", "rider__user", "restaurant", "customer").filter(pk=id).first() if is_id(id) else None
    if g is None:
        raise UserError(_("Rating not found"))
    g.is_active = not hidden
    g.save(update_fields=["is_active"])
    return S.office_rating(g)


def _office_complaints():
    return SupportTicket.objects.exclude(about="").select_related(
        "user", "order", "about_restaurant", "about_rider__user", "about_customer", "handled_by")


@query.field("officeComplaints")
@guarded
def resolve_office_complaints(obj, info, status=None, limit=None, offset=None):
    ctx(info).require_office(VIEW_PERM)
    qs = _office_complaints()
    if status:
        qs = qs.filter(status=status)
    rows = paginate(qs.order_by("-created_at", "-pk"), limit=limit, offset=offset,
                    default=settings.OFFICE_LIST_CAP, maximum=settings.OFFICE_LIST_CAP)
    return [S.complaint(t, office=True) for t in rows]


@mutation.field("officeResolveComplaint")
@guarded
def resolve_office_resolve_complaint(obj, info, id, resolution):
    user = ctx(info).require_office(HANDLE_PERM)
    t = complaints.resolve_complaint(id if is_id(id) else 0, resolution, user)
    return S.complaint(_office_complaints().get(pk=t.pk), office=True)
