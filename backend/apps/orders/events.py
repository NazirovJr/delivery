"""Side effects of an order change: audit row, realtime messages, push.

Runs after the database transaction commits, so subscribers never see an
order that was rolled back. Realtime messages go out right away; push, SMS,
notifications and courier dispatch run in a Celery task. Nothing here may
raise into the request: the order is already committed.
"""
import logging

from django.db import transaction
from django.db.models import Q
from django.utils.translation import gettext as _
from django.utils.translation import override

from apps.api import pubsub

from .models import OrderEvent, OrderStatus

log = logging.getLogger(__name__)

CUSTOMER_MESSAGES = {
    OrderStatus.ACCEPTED: ("Заказ принят", "{restaurant} готовит ваш заказ {order}."),
    OrderStatus.ASSIGNED: ("Курьер назначен", "Курьер {rider} заберёт ваш заказ {order}."),
    OrderStatus.PICKED: ("Курьер в пути", "Заказ {order} в пути. Подготовьте {amount} сомони наличными."),
    OrderStatus.DELIVERED: ("Заказ доставлен", "Приятного аппетита! Оцените заказ {order}."),
    OrderStatus.CANCELLEDBYREST: ("Заказ отклонён", "{restaurant} не может принять заказ {order}: {reason}"),
    OrderStatus.CANCELLED: ("Заказ отменён", "Заказ {order} отменён."),
}


def order_changed(order, origin, actor=None, note=""):
    OrderEvent.objects.create(order=order, status=order.order_status, actor=actor, note=note[:255])
    transaction.on_commit(lambda: _after_commit(order, origin), robust=True)


def rider_unassigned(order, rider):
    transaction.on_commit(
        lambda: pubsub.publish(pubsub.ch_rider_assign(rider.pk), {"order": order.pk, "origin": "remove"}),
        robust=True,
    )


def _after_commit(order, origin):
    try:
        _publish_realtime(order, origin)
    except Exception:
        log.exception("realtime publish failed for order %s", order.pk)
    try:
        from .tasks import fan_out_order_event

        fan_out_order_event.delay(order.pk, origin)
    except Exception:  # broker down: the order stays committed, the client must not retry it
        log.exception("could not queue fan-out for order %s", order.pk)


def _publish_realtime(order, origin):
    msg = {"order": order.pk, "origin": origin}
    pubsub.publish(pubsub.ch_order(order.pk), msg)
    pubsub.publish(pubsub.ch_user_orders(order.user_id), msg)
    pubsub.publish(pubsub.ch_restaurant_orders(order.restaurant_id), msg)
    if order.rider_id:
        pubsub.publish(pubsub.ch_rider_assign(order.rider_id), {**msg, "origin": "new" if order.order_status == OrderStatus.ASSIGNED and origin == "update" else origin})
    pubsub.publish(pubsub.ch_office_orders(), msg)


def _fan_out(order_pk, origin):
    """Push, SMS, notification and dispatch for an order change (Celery task body)."""
    from . import dispatch
    from .models import Order

    order = Order.objects.select_related("restaurant", "rider__user", "user").get(pk=order_pk)
    msg = {"order": order.pk, "origin": origin}

    if origin == "new":
        if order.restaurant.office_run:
            _push_office(order, "Новый заказ без аккаунта магазина", f"{order.restaurant.name}: {order.order_id}")
        else:
            _push_restaurant_new_order(order)
            from .tasks import schedule_merchant_sms_fallback

            schedule_merchant_sms_fallback(order.pk)
    _push_customer(order)

    # last, so the customer hears "accepted" before "courier assigned" when AUTO assigns at once
    if dispatch.needs_courier(order):
        _dispatch(order, msg)
    elif order.order_status in (OrderStatus.ASSIGNED, OrderStatus.CANCELLED):
        # tell other couriers in the zone it is gone
        pubsub.publish(pubsub.ch_zone_orders(order.zone_id), {**msg, "origin": "update"})


def _dispatch(order, msg):
    """An accepted delivery order has no courier: act on the dispatch mode."""
    from apps.core.models import Configuration

    from . import dispatch
    from .tasks import schedule_unassigned_alert

    mode = Configuration.get().dispatch_mode
    if mode == Configuration.DispatchMode.AUTO and dispatch.auto_assign(order):
        return
    if mode == Configuration.DispatchMode.RECOMMEND:
        _push_office(order, "Заказ ждёт курьера", f"{order.restaurant.name}: {order.order_id}")
    else:
        pubsub.publish(pubsub.ch_zone_orders(order.zone_id), {**msg, "origin": "new"})
        _push_zone_riders(order)
        if mode == Configuration.DispatchMode.AUTO:
            _push_office(order, "Нет свободного курьера", f"{order.restaurant.name}: {order.order_id}")
    schedule_unassigned_alert(order.pk)


def rider_assigned(order, rider):
    """The office gave this courier an order: tell them."""
    from apps.accounts.push import NEW_ORDER, send_push

    transaction.on_commit(lambda: send_push(
        rider.user.notification_token, "Вам назначен заказ", f"{order.restaurant.name}: {order.order_id}",
        {"type": "assigned_order", "orderId": str(order.pk)}, NEW_ORDER), robust=True)


def _push_customer(order):
    from apps.accounts.push import notify_user

    texts = CUSTOMER_MESSAGES.get(order.order_status)
    if not texts:
        return
    title, body = texts
    rider_name = order.rider.user.name if order.rider_id else ""
    body = body.format(
        restaurant=order.restaurant.name, order=order.order_id, rider=rider_name,
        amount=order.order_amount, reason=order.reason,
    )
    notify_user(order.user, title, body, {"type": "order", "orderId": str(order.pk), "status": order.order_status})


def _push_restaurant_new_order(order):
    from apps.accounts.push import NEW_ORDER, send_pushes

    r = order.restaurant
    with override("ru"):
        title = _("New order")
    tokens = list(r.staff.exclude(notification_token="").values_list("notification_token", flat=True))
    if r.enable_notification and r.notification_token:
        tokens.insert(0, r.notification_token)
    data = {"type": "new_order", "orderId": str(order.pk)}
    send_pushes([(t, title, f"{order.order_id}: {order.order_amount} TJS", data, NEW_ORDER) for t in tokens])


def _push_office(order, title, body):
    """Push to office staff who may assign orders."""
    from apps.accounts.push import send_pushes

    data = {"type": "office_order", "orderId": str(order.pk)}
    send_pushes([(token, title, body, data) for token in _office_tokens("orders", "change_order")])


def _office_tokens(app_label, codename):
    """Tokens of active staff holding the permission (directly, via a group, or as superuser): one query."""
    from apps.accounts.models import User

    has = Q(user_permissions__codename=codename, user_permissions__content_type__app_label=app_label) | Q(
        groups__permissions__codename=codename, groups__permissions__content_type__app_label=app_label)
    return list(User.objects.filter(is_staff=True, is_active=True).exclude(notification_token="")
                .filter(Q(is_superuser=True) | has).values_list("notification_token", flat=True).distinct())


def _push_zone_riders(order, reminder=False):
    from apps.accounts.push import NEW_ORDER, send_pushes
    from apps.delivery.models import Rider

    title = "Заказ ждёт курьера" if reminder else "Новый заказ"
    data = {"type": "zone_order", "orderId": str(order.pk)}
    tokens = Rider.objects.filter(zone_id=order.zone_id, available=True, is_active=True).values_list("user__notification_token", flat=True)
    send_pushes([(t, title, f"{order.restaurant.name}: {order.order_id}", data, NEW_ORDER) for t in tokens])
