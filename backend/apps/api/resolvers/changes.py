"""Changes the customer confirms: offered by the courier, the merchant or the office (orders.OrderChange)."""
from apps.api import serializers as S
from apps.orders import services

from .common import ctx, guarded
from .config import mutation


@mutation.field("proposeOrderChange")
@guarded
def resolve_propose_change(obj, info, orderId, kind, text=None, amount=None, lineId=None):
    context = ctx(info)
    user = context.require_user()
    who = {}
    if context.is_office:
        context.require_office("orders.change_order")
        who["office"] = True
    elif getattr(user, "rider", None) is not None:
        who["rider"] = context.require_rider()
    else:
        who["restaurant"] = context.require_restaurant()
    change = services.propose_change(orderId, user, kind=kind, text=text, amount=amount, line_id=lineId, **who)
    return S.order(change.order)


@mutation.field("answerOrderChange")
@guarded
def resolve_answer_change(obj, info, id, accept):
    return S.order(services.answer_change(id, ctx(info).require_user(), accept))


@mutation.field("cancelOrderChange")
@guarded
def resolve_cancel_change(obj, info, id):
    context = ctx(info)
    user = context.require_user()
    office = context.is_office and user.has_perm("orders.change_order")
    return S.order(services.cancel_change(id, user, office=office))
