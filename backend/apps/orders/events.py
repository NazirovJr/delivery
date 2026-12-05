"""Side effects of an order change: audit row, realtime messages, push.

Runs after the database transaction commits, so subscribers never see an
order that was rolled back.
"""
import logging

from django.db import transaction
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
    transaction.on_commit(lambda: _fan_out(order.pk, origin))


def rider_unassigned(order, rider):
    transaction.on_commit(
        lambda: pubsub.publish(pubsub.ch_rider_assign(rider.pk), {"order": order.pk, "origin": "remove"})
    )


def _fan_out(order_pk, origin):
    from .models import Order

    order = Order.objects.select_related("restaurant", "rider__user", "user").get(pk=order_pk)
    msg = {"order": order.pk, "origin": origin}
    pubsub.publish(pubsub.ch_order(order.pk), msg)
    pubsub.publish(pubsub.ch_user_orders(order.user_id), msg)
    pubsub.publish(pubsub.ch_restaurant_orders(order.restaurant_id), msg)
    if order.rider_id:
        pubsub.publish(pubsub.ch_rider_assign(order.rider_id), {**msg, "origin": "new" if order.order_status == OrderStatus.ASSIGNED and origin == "update" else origin})
    if order.order_status == OrderStatus.ACCEPTED and not order.is_picked_up and not order.rider_id:
        pubsub.publish(pubsub.ch_zone_orders(order.zone_id), {**msg, "origin": "new"})
        _push_zone_riders(order)
        from .tasks import unassigned_alert

        unassigned_alert.schedule(order.pk)
    elif order.order_status in (OrderStatus.ASSIGNED, OrderStatus.CANCELLED):
        # tell other couriers in the zone it is gone
        pubsub.publish(pubsub.ch_zone_orders(order.zone_id), {**msg, "origin": "update"})

    if origin == "new":
        _push_restaurant_new_order(order)
        from .tasks import merchant_sms_fallback

        merchant_sms_fallback.schedule(order.pk)
    _push_customer(order)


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
    from apps.accounts.push import send_push

    r = order.restaurant
    with override("ru"):
        title = _("New order")
    if r.enable_notification and r.notification_token:
        send_push(r.notification_token, title, f"{order.order_id}: {order.order_amount} TJS",
                  {"type": "new_order", "orderId": str(order.pk)})
    for staff in r.staff.exclude(notification_token=""):
        send_push(staff.notification_token, title, f"{order.order_id}: {order.order_amount} TJS",
                  {"type": "new_order", "orderId": str(order.pk)})


def _push_zone_riders(order, reminder=False):
    from apps.accounts.push import send_push
    from apps.delivery.models import Rider

    title = "Заказ ждёт курьера" if reminder else "Новый заказ"
    riders = Rider.objects.filter(zone_id=order.zone_id, available=True, is_active=True).select_related("user")
    for rd in riders:
        send_push(rd.user.notification_token, title, f"{order.restaurant.name}: {order.order_id}",
                  {"type": "zone_order", "orderId": str(order.pk)})
