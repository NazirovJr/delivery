"""Timed jobs (Celery; run inline when no broker is configured)."""
import logging

from celery import shared_task
from django.conf import settings
from django.utils import timezone

log = logging.getLogger(__name__)


@shared_task
def fan_out_order_event(order_pk, origin):
    """Push, SMS, notification and dispatch after an order change; queued on commit by events.order_changed."""
    from . import events

    events._fan_out(order_pk, origin)


@shared_task
def merchant_sms_fallback_task(order_pk):
    """If the merchant has not reacted to a new order, text them (the loud ring may be off)."""
    from apps.accounts.sms import get_sender

    from .models import Order, OrderStatus

    order = Order.objects.select_related("restaurant").filter(pk=order_pk).first()
    if order is None or order.order_status != OrderStatus.PENDING or not order.restaurant.phone:
        return "skipped"
    if order.restaurant.office_run:  # the office handles it, nobody to text
        return "skipped"
    try:
        get_sender().send(order.restaurant.phone, f"Dastras: new order {order.order_id}. Open the app.", f"ord{order.pk}")
    except Exception as e:  # never let a provider error crash the worker loop
        log.error("merchant SMS fallback failed for %s: %s", order.order_id, e)
        return "failed"
    return "sent"


class _Scheduler:
    def schedule(self, order_pk):
        from apps.core.models import Configuration

        if settings.CELERY_TASK_ALWAYS_EAGER:
            return  # no broker in dev/tests: do not SMS immediately
        minutes = Configuration.get().merchant_sms_fallback_minutes
        if minutes:
            merchant_sms_fallback_task.apply_async((order_pk,), countdown=minutes * 60)


merchant_sms_fallback = _Scheduler()


@shared_task
def unassigned_alert_task(order_pk):
    """An accepted order still has no courier: remind the zone's couriers and text the office."""
    from apps.accounts.sms import get_sender
    from apps.core.models import Configuration

    from . import dispatch
    from .events import _push_office, _push_zone_riders
    from .models import Order, OrderStatus

    order = Order.objects.select_related("restaurant").filter(pk=order_pk).first()
    if order is None or order.order_status != OrderStatus.ACCEPTED or order.rider_id or order.is_picked_up:
        return "skipped"
    config = Configuration.get()
    mode = config.dispatch_mode
    if mode == Configuration.DispatchMode.AUTO and dispatch.auto_assign(order):
        return "assigned"
    if mode == Configuration.DispatchMode.RECOMMEND:  # couriers are not offered the order, only the office is told
        _push_office(order, "Заказ всё ещё без курьера", f"{order.restaurant.name}: {order.order_id}")
    else:
        _push_zone_riders(order, reminder=True)
    phone = config.dispatcher_phone
    if not phone:
        return "reminded"
    minutes = int((timezone.now() - (order.accepted_at or order.created_at)).total_seconds() // 60)
    text = f"Dastras: order {order.order_id} ({order.restaurant.name}) has no courier for {minutes} min."
    try:
        get_sender().send(phone, text, f"una{order.pk}")
    except Exception as e:
        log.error("office alert failed for %s: %s", order.order_id, e)
        return "failed"
    return "sent"


class _UnassignedAlert:
    def schedule(self, order_pk):
        from apps.core.models import Configuration

        if settings.CELERY_TASK_ALWAYS_EAGER:
            return  # no broker in dev/tests
        minutes = Configuration.get().unassigned_alert_minutes
        if minutes:
            unassigned_alert_task.apply_async((order_pk,), countdown=minutes * 60)


unassigned_alert = _UnassignedAlert()
