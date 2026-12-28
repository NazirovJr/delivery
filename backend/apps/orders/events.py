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
from django.utils.translation import gettext_lazy, override

from apps.api import pubsub

from .models import ErrandPayer, OrderEvent, OrderKind, OrderStatus

log = logging.getLogger(__name__)

# rendered in the customer's language when sent (translation.override)
CUSTOMER_MESSAGES = {
    OrderStatus.ACCEPTED: (gettext_lazy("Order accepted"),
                           gettext_lazy("%(restaurant)s is preparing your order %(order)s.")),
    OrderStatus.ASSIGNED: (gettext_lazy("Courier assigned"),
                           gettext_lazy("Courier %(rider)s will pick up your order %(order)s.")),
    OrderStatus.PICKED: (gettext_lazy("The courier is on the way"),
                         gettext_lazy("Order %(order)s is on the way. Have %(amount)s somoni in cash ready.")),
    OrderStatus.DELIVERED: (gettext_lazy("Order delivered"), gettext_lazy("Enjoy your meal! Rate order %(order)s.")),
    OrderStatus.CANCELLEDBYREST: (gettext_lazy("Order declined"),
                                  gettext_lazy("%(restaurant)s cannot take order %(order)s: %(reason)s")),
    OrderStatus.CANCELLED: (gettext_lazy("Order cancelled"), gettext_lazy("Order %(order)s has been cancelled.")),
}


# errands go to the service merchant that nobody cooks for: the office takes the request
ERRAND_MESSAGES = {
    OrderStatus.ACCEPTED: (gettext_lazy("Request accepted"),
                           gettext_lazy("Request %(order)s is accepted, we are looking for a courier.")),
}


# the merchant's own couriers carry these orders: nobody is "assigned"
OWN_DELIVERY_MESSAGES = {
    OrderStatus.PICKED: (
        gettext_lazy("Order on the way"),
        gettext_lazy("%(restaurant)s is bringing your order %(order)s. Have %(amount)s somoni in cash ready."),
    ),
}


# somebody else opens the door and pays
RECIPIENT_MESSAGES = {
    OrderStatus.PICKED: (gettext_lazy("The courier is on the way"),
                         gettext_lazy("Order %(order)s is on the way to the recipient.")),
}


def _transfer_note(order):
    """What to say instead of asking for the whole sum once a transfer is marked; None: ask for order.cash_due."""
    if not order.paid_by_transfer:
        return None
    if order.kind == OrderKind.SHOPPING:
        if order.purchase_amount is None:
            return _("Delivery is paid by transfer. Pay for the purchases in cash.")
        if order.cash_due:
            return _("Delivery is paid by transfer. Pay %(amount)s somoni in cash for the purchases.") % {
                "amount": order.cash_due}
    return None if order.cash_due else _("It is paid by transfer, no cash needed.")


def order_changed(order, origin, actor=None, note="", skip=()):
    """`skip` leaves out parts of the fan-out: "customer" (status push) and "dispatch" (courier search)."""
    OrderEvent.objects.create(order=order, status=order.order_status, actor=actor, note=note[:255])
    transaction.on_commit(lambda: _after_commit(order, origin, tuple(skip)), robust=True)


def rider_unassigned(order, rider):
    transaction.on_commit(
        lambda: pubsub.publish(pubsub.ch_rider_assign(rider.pk), {"order": order.pk, "origin": "remove"}),
        robust=True,
    )


def _after_commit(order, origin, skip=()):
    try:
        _publish_realtime(order, origin)
    except Exception:
        log.exception("realtime publish failed for order %s", order.pk)
    try:
        from .tasks import fan_out_order_event

        fan_out_order_event.delay(order.pk, origin, list(skip))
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


def _fan_out(order_pk, origin, skip=()):
    """Push, SMS, notification and dispatch for an order change (Celery task body)."""
    from . import dispatch
    from .models import Order

    order = Order.objects.select_related("restaurant", "rider__user", "user").get(pk=order_pk)
    msg = {"order": order.pk, "origin": origin}

    if origin == "new":
        if order.office_accepts:
            _push_office(order, "Новый заказ без аккаунта магазина", f"{order.restaurant.name}: {order.order_id}")
            if order.scheduled_for is None:  # a scheduled one starts ringing after the warning before its time
                from .tasks import schedule_office_reminder

                schedule_office_reminder(order.pk)
        else:
            _push_restaurant_new_order(order)
            from .tasks import schedule_merchant_sms_fallback

            schedule_merchant_sms_fallback(order.pk)
            from .tasks import schedule_unaccepted_alert

            schedule_unaccepted_alert(order.pk)
    if "customer" not in skip:
        _push_customer(order)
    if order.order_status == OrderStatus.ACCEPTED and order.recipient_phone:
        _sms_recipient(order)

    # last, so the customer hears "accepted" before "courier assigned" when AUTO assigns at once
    if "dispatch" in skip:
        return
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


def order_ready(order):
    """The merchant says it is ready: the assigned courier (or the customer, for pickup) is told."""
    from apps.accounts.push import NEW_ORDER, notify_user, send_push

    def send():
        if order.is_picked_up:
            with override(order.user.message_language):
                title = _("Order is ready")
                body = _("You can collect order %(order)s at %(restaurant)s.") % {
                    "order": order.order_id, "restaurant": order.restaurant.name}
            notify_user(order.user, title, body,
                        {"type": "order", "orderId": str(order.pk), "status": order.order_status})
        elif order.rider_id:
            send_push(order.rider.user.notification_token, "Заказ готов",
                      f"{order.restaurant.name}: {order.order_id} можно забирать",
                      {"type": "order_ready", "orderId": str(order.pk)}, NEW_ORDER)

    transaction.on_commit(send, robust=True)


def courier_marked(order, mark):
    """Courier at the door / nobody answering: tell the customer and the recipient (and the office if nobody answers)."""
    def queue():
        from .tasks import courier_marked_task

        try:
            courier_marked_task.delay(order.pk, mark)
        except Exception:  # broker down: the mark stays, the courier must not retry it
            log.exception("could not queue the courier mark for order %s", order.pk)

    transaction.on_commit(queue, robust=True)


def _courier_marked(order_pk, mark):
    from apps.accounts.push import notify_user

    from .models import Order

    order = Order.objects.select_related("restaurant", "rider__user", "user").get(pk=order_pk)
    if order.order_status != OrderStatus.PICKED:  # already handed over
        return
    names = {"order": order.order_id, "rider": order.rider.user.name if order.rider_id else "", "amount": order.cash_due}
    other, sms, recipient_sms = _other_recipient(order), "", ""
    # the office push stays outside: it keeps its own language
    with override(order.user.message_language):
        names["payment"] = note = _transfer_note(order)
        if mark == "ARRIVED":
            title = _("The courier is here")
            if other:
                body = _("Courier %(rider)s has arrived to the recipient. Order %(order)s.") % names
                pays = _("Dastras: the courier is here with order %(order)s. %(payment)s") if note else \
                    _("Dastras: the courier is here with order %(order)s. Pay %(amount)s somoni in cash.")
                recipient_sms = (pays if _recipient_pays(order) else
                                 _("Dastras: the courier is here with order %(order)s. You have nothing to pay.")) % names
            else:
                body = (_("Courier %(rider)s is at your address. Order %(order)s. %(payment)s") if note else
                        _("Courier %(rider)s is at your address. Order %(order)s, to pay %(amount)s somoni.")) % names
        else:
            sms = _("Dastras: the courier is at your address and cannot reach you. Please answer the call.")
            if other:
                recipient_sms = sms
                title = _("The courier cannot reach the recipient")
                body = _("The courier is waiting with order %(order)s. Please call the recipient.") % names
                sms = f"Dastras: {body}"
            else:
                title = _("The courier cannot reach you")
                body = _("The courier is waiting for you with order %(order)s. Please get in touch.") % names
    notify_user(order.user, title, body, {"type": "order", "orderId": str(order.pk), "status": order.order_status})
    if recipient_sms:
        _send_sms(order, order.recipient_phone, recipient_sms, f"rc{mark[0].lower()}{order.pk}")
    if sms:
        _send_sms(order, order.user.phone, sms, f"noa{order.pk}")
        _push_office(order, "Клиент не отвечает", f"{order.restaurant.name}: {order.order_id}")


def _other_recipient(order):
    """Somebody else opens the door; they have no account, only a phone."""
    return bool(order.recipient_phone) and order.recipient_phone != str(order.user.phone or "")


def _recipient_pays(order):
    # a transfer may cover the delivery while the purchase, not yet entered, is still paid in cash
    unpriced = order.kind == OrderKind.SHOPPING and order.purchase_amount is None
    return order.payer != ErrandPayer.SENDER and (order.cash_due > 0 or (unpriced and order.paid_by_transfer))


def courier_search_long(order):
    """Nobody has taken the order for the office's alert time: the customer hears it from us, once."""
    from apps.accounts.push import notify_user

    try:
        _publish_realtime(order, "update")
        with override(order.user.message_language):
            title = _("Still looking for a courier")
            body = _("All couriers are busy now. We keep looking and will write when one takes order %(order)s.") % {
                "order": order.order_id}
        notify_user(order.user, title, body,
                    {"type": "order", "orderId": str(order.pk), "status": order.order_status})
    except Exception:
        log.exception("could not tell the customer of %s about the courier search", order.order_id)


def transfer_marked(order, rider):
    """A courier marked an order as paid by transfer: the office has to check it."""
    transaction.on_commit(lambda: _push_office(order, "Перевод на проверку", f"{order.order_id}: {order.order_amount} "
                                               f"сомони, курьер {rider.user.name}"), robust=True)


def transfer_rejected(order):
    """The customer was told no cash was needed: say that the courier takes it after all."""
    from apps.accounts.push import notify_user

    with override(order.user.message_language):
        title = _("Transfer not confirmed")
        body = _("Order %(order)s: please pay the courier %(amount)s somoni in cash.") % {
            "order": order.order_id, "amount": order.amount_to_collect}
    transaction.on_commit(lambda: notify_user(
        order.user, title, body,
        {"type": "order", "orderId": str(order.pk), "status": order.order_status}), robust=True)


def cash_accepted(rider, amount, left):
    from apps.accounts.push import notify_user

    transaction.on_commit(lambda: notify_user(rider.user, "Офис принял наличные",
                                              f"{amount} сомони. Осталось сдать {left}", {"type": "cash"}), robust=True)


def _send_sms(order, phone, text, ref):
    from apps.accounts.sms import get_sender

    if not phone:
        return
    try:
        get_sender().send(phone, text, ref)
    except Exception:
        log.exception("sms %s about %s failed", ref, order.order_id)


def _sms_recipient(order):
    """One SMS to the person who receives the order, when the merchant accepts it."""
    from django.utils import timezone

    from apps.accounts.sms import get_sender

    from .models import Order

    if not Order.objects.filter(pk=order.pk, recipient_sms_sent_at__isnull=True).update(recipient_sms_sent_at=timezone.now()):
        return
    # the recipient has no account: the person who ordered knows what they read
    with override(order.user.message_language):
        note = _transfer_note(order)
        if not _recipient_pays(order):
            text = _("Dastras: order %(order)s from %(restaurant)s is coming to you. "
                     "You have nothing to pay. The courier will call.")
        elif note:
            text = _("Dastras: order %(order)s from %(restaurant)s was placed for you. %(payment)s The courier will call.")
        else:
            text = _("Dastras: order %(order)s from %(restaurant)s was placed for you. "
                     "Pay the courier %(amount)s somoni. The courier will call.")
        text %= {"order": order.order_id, "restaurant": order.restaurant.name, "amount": order.cash_due,
                 "payment": note}
    try:
        get_sender().send(order.recipient_phone, text, f"rcp{order.pk}")
    except Exception:
        log.exception("sms to the recipient of %s failed", order.order_id)
        Order.objects.filter(pk=order.pk).update(recipient_sms_sent_at=None)


def courier_released(order):
    """A courier gave the order back: the office is told."""
    transaction.on_commit(
        lambda: _push_office(order, "Курьер отказался от заказа", f"{order.restaurant.name}: {order.order_id}"),
        robust=True,
    )


def _push_customer(order):
    from apps.accounts.push import notify_user

    texts = ((order.is_errand and ERRAND_MESSAGES.get(order.order_status))
             or (_other_recipient(order) and RECIPIENT_MESSAGES.get(order.order_status))
             or (order.own_delivery and OWN_DELIVERY_MESSAGES.get(order.order_status))
             or CUSTOMER_MESSAGES.get(order.order_status))
    if not texts:
        return
    rider_name = order.rider.user.name if order.rider_id else ""
    with override(order.user.message_language):
        title, body = (str(t) for t in texts)
        note = (_transfer_note(order)
                if order.order_status == OrderStatus.PICKED and not _other_recipient(order) else None)
        if note:
            body = _("Order %(order)s is on the way. %(payment)s")
        body %= {"restaurant": order.restaurant.name, "order": order.order_id, "rider": rider_name,
                 "amount": order.cash_due, "reason": order.reason, "payment": note}
    notify_user(order.user, title, body, {"type": "order", "orderId": str(order.pk), "status": order.order_status})


def purchase_made(order):
    """The courier entered the purchase amount: the customer sees what to pay."""
    from apps.accounts.push import notify_user

    with override(order.user.message_language):
        title = _("Purchase made")
        note = _transfer_note(order)
        body = (_("Order %(order)s. %(payment)s") if note else
                _("Order %(order)s: purchases %(purchase)s + delivery %(delivery)s = %(total)s somoni in cash.")) % {
            "order": order.order_id, "purchase": order.purchase_amount, "delivery": order.order_amount,
            "total": order.cash_due, "payment": note}
    transaction.on_commit(lambda: notify_user(
        order.user, title, body,
        {"type": "order", "orderId": str(order.pk), "status": order.order_status}), robust=True)


def change_asked(order, change, total):
    """Ask the customer about a replacement or an extra cost."""
    from apps.accounts.push import notify_user

    def send():
        with override(order.user.message_language):
            title = {"REPLACE": _("The merchant offers a replacement"), "REMOVE": _("An item is not available"),
                     "EXTRA_COST": _("Extra cost: your answer is needed")}[change.kind]
            values = {"order": order.order_id, "line": change.line_title, "text": change.text, "amount": change.amount}
            if change.kind == "REPLACE" and change.line_title:
                body = _("Order %(order)s: instead of %(line)s: %(text)s, %(amount)s somoni.") % values
            elif change.kind == "REMOVE":
                body = _("Order %(order)s: remove %(line)s.") % values
            else:
                body = _("Order %(order)s: %(text)s, extra %(amount)s somoni.") % values
            if total is not None:
                body += " " + _("To pay in all: %(total)s somoni.") % {"total": total}
            body += " " + _("Open the order and answer.")
        notify_user(order.user, title, body, {"type": "order", "orderId": str(order.pk), "status": order.order_status})

    transaction.on_commit(send, robust=True)


def change_answered(order, change):
    """Tell whoever offered the change what the customer said."""
    from apps.accounts.push import send_push, send_pushes

    def send():
        language = change.asked_by.message_language if change.asked_by else "ru"
        with override(language):
            title = _("The customer agreed") if change.status == "ACCEPTED" else _("The customer declined")
        body = f"{order.order_id}: {change.text or change.line_title}"
        data = {"type": "order_change", "orderId": str(order.pk)}
        if change.asked_role == "RIDER":
            if order.rider_id:
                send_push(order.rider.user.notification_token, title, body, data)
        elif change.asked_role == "MERCHANT":
            send_pushes([(t, title, body, data) for t in _restaurant_tokens(order.restaurant)])
        else:
            _push_office(order, title, body)

    transaction.on_commit(send, robust=True)


def _restaurant_tokens(restaurant):
    tokens = list(restaurant.staff.exclude(notification_token="").values_list("notification_token", flat=True))
    if restaurant.enable_notification and restaurant.notification_token:
        tokens.insert(0, restaurant.notification_token)
    return tokens


def _push_restaurant_new_order(order):
    from apps.accounts.push import NEW_ORDER, send_pushes

    with override("ru"):
        title = _("New order")
    data = {"type": "new_order", "orderId": str(order.pk)}
    send_pushes([(t, title, f"{order.order_id}: {order.order_amount} TJS", data, NEW_ORDER)
                 for t in _restaurant_tokens(order.restaurant)])


def push_restaurant_prepare(order):
    """A scheduled order is due soon: the merchant should start cooking."""
    from django.utils import timezone

    from apps.accounts.push import NEW_ORDER, send_pushes

    with override("ru"):
        title = _("Time to prepare order %(order)s for %(time)s") % {
            "order": order.order_id, "time": timezone.localtime(order.scheduled_for).strftime("%H:%M")}
    data = {"type": "new_order", "orderId": str(order.pk)}
    send_pushes([(t, title, f"{order.order_id}: {order.order_amount} TJS", data, NEW_ORDER)
                 for t in _restaurant_tokens(order.restaurant)])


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
