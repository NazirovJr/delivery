"""Grades between the people of an order (customer, courier, merchant staff) and their totals.

The customer's grade of the merchant is catalog.Review (reviewOrder); everything else is orders.Rating.
"""
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, OuterRef, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.translation import gettext as _

from . import events
from .models import Order, OrderStatus, Rating
from .services import OrderError

R, T = Rating.Role, Rating.Target
RATE_WINDOW = timezone.timedelta(days=14)
LOW_STARS = 2
# who may grade whom
DIRECTIONS = {R.CUSTOMER: (T.RIDER,), R.RIDER: (T.CUSTOMER, T.RESTAURANT), R.MERCHANT: (T.RIDER, T.CUSTOMER)}
TARGET_FIELD = {T.RESTAURANT: "restaurant", T.RIDER: "rider", T.CUSTOMER: "customer"}
WHO = {R.CUSTOMER: "Покупатель", R.RIDER: "Курьер", R.MERCHANT: "Заведение"}
WHOM = {T.RESTAURANT: "заведению", T.RIDER: "курьеру", T.CUSTOMER: "покупателю"}


class RatingError(OrderError):
    """A rule of grading was broken; the message is for the user."""


def role_in(order, user):
    """The user's part in the order: CUSTOMER, RIDER, MERCHANT, or None. Reads order.rider and restaurant.staff."""
    if user is None:
        return None
    if user.pk == order.user_id:
        return R.CUSTOMER
    if order.rider_id and order.rider.user_id == user.pk:
        return R.RIDER
    if any(s.pk == user.pk for s in order.restaurant.staff.all()):
        return R.MERCHANT
    return None


def _targets(order, role):
    """Whom the role may grade; the service merchant of an errand is nobody to grade."""
    return [t for t in DIRECTIONS[role] if not (t == T.RESTAURANT and order.is_errand)]


def can_rate(order, role, done=None):
    """Targets `role` may still grade on this order. `done` is the set of (role, target) already graded."""
    if role is None or order.order_status != OrderStatus.DELIVERED or _expired(order):
        return []
    done = {(r, t) for r, t in done} if done is not None else set(
        order.ratings.values_list("author_role", "target"))
    return [t.value for t in _targets(order, role)
            if (role, t) not in done and (t != T.RIDER or order.rider_id)]


def _expired(order):
    return order.delivered_at is None or timezone.now() - order.delivered_at > RATE_WINDOW


@transaction.atomic
def rate_order(order_id, actor, as_role, target, stars, comment=""):
    """Grade a participant of a delivered order once; a low grade is pushed to the office."""
    order = Order.objects.select_related("restaurant", "rider__user", "user").filter(pk=order_id).first()
    if order is None or as_role not in DIRECTIONS or not _is(order, actor, as_role):
        raise RatingError(_("Order not found"))
    if target not in TARGET_FIELD or target not in _targets(order, as_role):
        raise RatingError(_("You cannot rate this"))
    if order.order_status != OrderStatus.DELIVERED:
        raise RatingError(_("You can rate an order after it is delivered"))
    if _expired(order):
        raise RatingError(_("The time to rate this order has passed"))
    if isinstance(stars, bool) or not isinstance(stars, int) or not 1 <= stars <= 5:
        raise RatingError(_("The rating must be from 1 to 5"))
    if target == T.RIDER and not order.rider_id:
        raise RatingError(_("This order had no courier"))
    subject = {"restaurant": order.restaurant, "rider": order.rider, "customer": order.user}[TARGET_FIELD[target]]
    try:
        with transaction.atomic():
            Rating.objects.create(order=order, author=actor, author_role=as_role, target=target, stars=stars,
                                  comment=(comment or "").strip()[:500], **{TARGET_FIELD[target]: subject})
    except IntegrityError:
        raise RatingError(_("You have already rated this")) from None
    if stars <= LOW_STARS:
        transaction.on_commit(lambda: events._push_office(
            order, "Низкая оценка", f"{WHO[as_role]} поставил {stars} {WHOM[target]}: заказ {order.order_id}"), robust=True)
    return order


def _is(order, user, role):
    return {R.CUSTOMER: user.pk == order.user_id,
            R.RIDER: bool(order.rider_id) and order.rider.user_id == user.pk,
            R.MERCHANT: any(s.pk == user.pk for s in order.restaurant.staff.all())}[role]


# ---------- totals ----------

def annotate(qs, target, prefix, outer="pk"):
    """Add `<prefix>_avg` and `<prefix>_n` (active grades of the object `outer` points at), in one query."""
    key = TARGET_FIELD[target]
    rows = Rating.objects.filter(is_active=True, target=target, **{key: OuterRef(outer)}).order_by().values(key)
    return qs.annotate(**{
        f"{prefix}_avg": Subquery(rows.annotate(a=Avg("stars")).values("a")),
        f"{prefix}_n": Coalesce(Subquery(rows.annotate(c=Count("pk")).values("c")), 0),
    })


def summary(obj, target, prefix, pk):
    """{"average", "count"} for the object with this pk, from `annotate` columns on `obj` when it has them."""
    if hasattr(obj, f"{prefix}_n"):
        avg, n = obj.__dict__[f"{prefix}_avg"], obj.__dict__[f"{prefix}_n"]
    else:
        agg = Rating.objects.filter(is_active=True, target=target, **{TARGET_FIELD[target]: pk}).aggregate(
            avg=Avg("stars"), n=Count("pk"))
        avg, n = agg["avg"], agg["n"]
    return {"average": round(float(avg), 1) if n else None, "count": n}
