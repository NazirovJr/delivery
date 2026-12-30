"""Live updates over the websocket (subscriptions-transport-ws protocol, as the apps use).

Each source checks who is listening, then yields every pub/sub message on its
channel; the resolver reloads the current state from the database.
"""
from ariadne import SubscriptionType
from graphql import GraphQLError

from apps.api import inputs, pubsub
from apps.api import serializers as S
from apps.api.dbasync import db_async
from apps.api.resolvers.customer import may_chat
from apps.core.validators import is_id
from apps.delivery.models import OfficeMessage, Rider
from apps.orders.models import ChatMessage, Order, OrderStatus

subscription = SubscriptionType()

ORDER_RELATED = ("restaurant", "user", "rider__user", "zone")


def _user(info):
    user = info.context.user
    if user is None:
        raise GraphQLError("Unauthenticated", extensions={"code": "UNAUTHENTICATED"})
    return user


def _pk(value):
    """A clean id for a subscription argument; bad input ends the subscription with an error."""
    try:
        return inputs.pk(value)
    except inputs.InputError as e:
        raise GraphQLError(str(e), extensions={"code": "BAD_USER_INPUT"}) from e


@db_async
def _load_order(pk):
    o = Order.objects.select_related(*ORDER_RELATED).filter(pk=pk).first()
    return o


def _tree(selection_set, fragments):
    """Selected field names as a nested dict, with fragments merged in."""
    from graphql.language import FieldNode, FragmentSpreadNode, InlineFragmentNode

    out = {}
    for sel in selection_set.selections if selection_set else []:
        if isinstance(sel, FieldNode):
            sub = _tree(sel.selection_set, fragments) if sel.selection_set else None
            if sub is not None and isinstance(out.get(sel.name.value), dict):
                out[sel.name.value].update(sub)
            else:
                out[sel.name.value] = sub
        elif isinstance(sel, FragmentSpreadNode):
            out.update(_tree(fragments[sel.name.value].selection_set, fragments))
        elif isinstance(sel, InlineFragmentNode):
            out.update(_tree(sel.selection_set, fragments))
    return out


def _selected(info, key=None):
    tree = {}
    for node in info.field_nodes:
        tree.update(_tree(node.selection_set, info.fragments))
    return tree.get(key) or {} if key else tree


def _materialize(value, tree, info=None):
    """Evaluate the lazy parts of a serialized dict, but only the selected ones.

    Subscriptions resolve in the event loop where the ORM may not run, so all
    database work happens here, inside one sync_to_async call.
    """
    if callable(value):
        value = value(info)
    if isinstance(value, list):
        return [_materialize(v, tree, info) for v in value]
    if isinstance(value, dict) and tree:
        return {k: _materialize(value.get(k), sub, info) for k, sub in tree.items() if k != "__typename"}
    return value


@db_async
def _serialize(fn, obj, tree, info=None):
    return _materialize(fn(obj), tree, info)


@db_async
def _can_see_order(user, pk, office=False):
    o = Order.objects.filter(pk=pk).select_related("rider", "restaurant").first()
    if o is None:
        return False
    if o.user_id == user.pk or (office and user.has_perm("orders.view_order")):
        return True
    if o.rider_id and o.rider.is_active and o.rider.user_id == user.pk:
        return True
    rider = Rider.objects.filter(user=user).first()
    if rider and rider.is_active and o.zone_id == rider.zone_id and o.rider_id is None and o.order_status == OrderStatus.ACCEPTED and not o.is_held:
        return True
    return user.restaurants.filter(pk=o.restaurant_id).exists()


# ---- one order (all three apps) ----

@subscription.source("subscriptionOrder")
async def order_source(_, info, id):
    id = _pk(id)
    if not await _can_see_order(_user(info), id, info.context.is_office):
        raise GraphQLError("Order not found")
    async for msg in pubsub.subscribe(pubsub.ch_order(id)):
        yield msg


@subscription.field("subscriptionOrder")
async def order_resolve(msg, info, id):
    o = await _load_order(msg["order"])
    return await _serialize(S.order, o, _selected(info), info) if o else None


@subscription.source("subscriptionOrderTracking")
async def tracking_source(_, info, id):
    id = _pk(id)
    if not await _can_see_order(_user(info), id, info.context.is_office):
        raise GraphQLError("Order not found")
    async for msg in pubsub.subscribe(pubsub.ch_order(id)):
        yield msg


@subscription.field("subscriptionOrderTracking")
async def tracking_resolve(msg, info, id):
    o = await _load_order(msg["order"])
    return await _serialize(S.tracking, o, _selected(info), info) if o else None


# ---- customer: all my orders ----

@subscription.source("orderStatusChanged")
async def status_source(_, info, userId):
    user = _user(info)
    if str(user.pk) != str(userId):
        raise GraphQLError("Forbidden")
    async for msg in pubsub.subscribe(pubsub.ch_user_orders(user.pk)):
        yield msg


@subscription.field("orderStatusChanged")
async def status_resolve(msg, info, userId):
    o = await _load_order(msg["order"])
    return {"userId": userId, "origin": msg.get("origin"), "order": await _serialize(S.order, o, _selected(info, "order"), info) if o else None}


@db_async
def _can_track_rider(user, rider_pk, office=False):
    rider = Rider.objects.filter(pk=rider_pk).first() if is_id(rider_pk) else None
    return rider is not None and S.may_track_rider(user, rider, office and user.has_perm("delivery.view_rider"))


@subscription.source("subscriptionRiderLocation")
async def rider_location_source(_, info, riderId):
    riderId = _pk(riderId)
    user = _user(info)
    if not await _can_track_rider(user, riderId, info.context.is_office):
        raise GraphQLError("Rider not found")
    async for msg in pubsub.subscribe(pubsub.ch_rider_location(riderId)):
        # the order may be delivered or the courier changed since the subscription started
        if not await _can_track_rider(user, riderId, info.context.is_office):
            return
        yield msg


@db_async
def _rider_position(pk):
    rd = Rider.objects.filter(pk=pk).first()
    return {"_id": str(pk), "location": S.point(rd.location) if rd else None}


@subscription.field("subscriptionRiderLocation")
async def rider_location_resolve(msg, info, riderId):
    return await _rider_position(msg["rider"])


# ---- chat ----

@db_async
def _can_chat(user, pk, office=False):
    o = Order.objects.select_related("rider").filter(pk=pk).first()
    return o is not None and may_chat(o, user, office)


@subscription.source("subscriptionNewMessage")
async def chat_source(_, info, order):
    order = _pk(order)
    user = _user(info)
    if not await _can_chat(user, order, info.context.is_office):
        raise GraphQLError("Order not found")
    async for msg in pubsub.subscribe(pubsub.ch_chat(order)):
        # the courier may have been taken off the order since the subscription started
        if not await _can_chat(user, order, info.context.is_office):
            return
        yield msg


@db_async
def _chat(pk):
    m = ChatMessage.objects.select_related("sender__rider").filter(pk=pk).first()
    return S.chat_message(m) if m else None


@subscription.field("subscriptionNewMessage")
async def chat_resolve(msg, info, order):
    return await _chat(msg["message"])


# ---- store: new and changed orders ----

@db_async
def _owns_restaurant(user, rid, office=False):
    return (office and user.has_perm("orders.view_order")) or user.restaurants.filter(pk=rid).exists()


@subscription.source("subscribePlaceOrder")
async def place_order_source(_, info, restaurant):
    restaurant = _pk(restaurant)
    if not await _owns_restaurant(_user(info), restaurant, info.context.is_office):
        raise GraphQLError("Forbidden")
    async for msg in pubsub.subscribe(pubsub.ch_restaurant_orders(restaurant)):
        yield msg


@subscription.field("subscribePlaceOrder")
async def place_order_resolve(msg, info, restaurant):
    o = await _load_order(msg["order"])
    return {"userId": str(o.user_id) if o else None, "origin": msg.get("origin"),
            "order": await _serialize(S.order, o, _selected(info, "order"), info) if o else None}


# ---- rider: my assignments and my zone ----

@db_async
def _rider_of(user):
    return Rider.objects.filter(user=user).first()


@subscription.source("subscriptionAssignRider")
async def assign_source(_, info, riderId):
    rider = await _rider_of(_user(info))
    if rider is None or str(rider.pk) != str(riderId):
        raise GraphQLError("Forbidden")
    async for msg in pubsub.subscribe(pubsub.ch_rider_assign(rider.pk)):
        yield msg


@subscription.field("subscriptionAssignRider")
async def assign_resolve(msg, info, riderId):
    o = await _load_order(msg["order"])
    return {"origin": msg.get("origin"), "order": await _serialize(S.order, o, _selected(info, "order"), info) if o else None}


@subscription.source("subscriptionZoneOrders")
async def zone_source(_, info, zoneId):
    rider = await _rider_of(_user(info))
    if rider is None or not rider.is_active or str(rider.zone_id) != str(zoneId):
        raise GraphQLError("Forbidden")
    async for msg in pubsub.subscribe(pubsub.ch_zone_orders(zoneId)):
        yield msg


@subscription.field("subscriptionZoneOrders")
async def zone_resolve(msg, info, zoneId):
    o = await _load_order(msg["order"])
    if o and o.rider_id is None and o.order_status != OrderStatus.ACCEPTED:
        o = None  # not yet (or no longer) offered to the zone
    return {"zoneId": zoneId, "origin": msg.get("origin"), "order": await _serialize(S.order, o, _selected(info, "order"), info) if o else None}


# ---- office: every order change, courier chats ----

@db_async
def _staff_may(user, perm, office=False):
    return office and user.has_perm(perm)


async def _office_only(info, perm):
    user = _user(info)
    if not await _staff_may(user, perm, info.context.is_office):
        raise GraphQLError("Forbidden", extensions={"code": "FORBIDDEN"})
    return user


@subscription.source("subscriptionOfficeOrders")
async def office_orders_source(_, info):
    await _office_only(info, "orders.change_order")
    async for msg in pubsub.subscribe(pubsub.ch_office_orders()):
        yield msg


@subscription.field("subscriptionOfficeOrders")
async def office_orders_resolve(msg, info):
    o = await _load_order(msg["order"])
    if o is None:
        return None
    return {"origin": msg.get("origin"), "order": await _serialize(S.order, o, _selected(info, "order"), info)}


@db_async
def _may_read_chat(user, rider_id, office=False):
    if office:
        return user.has_perm("delivery.view_rider")
    rider = Rider.objects.filter(user=user).first()
    return rider is not None and str(rider.pk) == str(rider_id)


@subscription.source("subscriptionOfficeChat")
async def office_chat_source(_, info, riderId):
    if not await _may_read_chat(_user(info), riderId, info.context.is_office):
        raise GraphQLError("Forbidden", extensions={"code": "FORBIDDEN"})
    async for msg in pubsub.subscribe(pubsub.ch_office_chat(riderId)):
        yield msg


@db_async
def _office_message(pk):
    m = OfficeMessage.objects.select_related("sender").filter(pk=pk).first()
    return S.office_message(m) if m else None


@subscription.field("subscriptionOfficeChat")
async def office_chat_resolve(msg, info, riderId):
    return await _office_message(msg["message"])


@subscription.source("subscriptionOfficeInbox")
async def office_inbox_source(_, info):
    await _office_only(info, "delivery.view_rider")
    async for msg in pubsub.subscribe(pubsub.ch_office_inbox()):
        yield msg


@subscription.field("subscriptionOfficeInbox")
async def office_inbox_resolve(msg, info):
    return await _office_message(msg["message"])
