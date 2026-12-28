"""Timed jobs (Celery; run inline when no broker is configured).

A countdown task lives only in Redis and is lost if Redis restarts, so `sweep_reminders_task` (celery beat, every
minute) re-queues whatever is overdue. Each reminder claims its work on the order row first, so the countdown and the
sweep never send twice.
"""
import logging
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Exists, F, OuterRef, Q
from django.utils import timezone

log = logging.getLogger(__name__)


@shared_task(autoretry_for=(Exception,), retry_backoff=60, max_retries=3)
def purge_voice_notes_task():
    """Beat, daily: delete voice notes about a house that are no longer needed."""
    from . import voice

    return voice.purge()

# Transient failures (database, broker, provider) are retried with backoff. acks_late and the time limits are global
# (settings.CELERY_TASK_*), so a worker killed mid-task hands the task back to the queue.
RETRY = dict(
    autoretry_for=(Exception,), dont_autoretry_for=(ObjectDoesNotExist,),
    retry_backoff=10, retry_backoff_max=300, retry_jitter=True, max_retries=5,
)
SWEEP_BATCH = 200
UNACCEPTED_SCHEDULED_WARNING = timedelta(minutes=30)  # the office hears this long before a scheduled order must go out
CLAIM_SLACK = timedelta(seconds=5)  # a countdown task may fire a moment before its interval is up


@shared_task(**RETRY)
def fan_out_order_event(order_pk, origin, skip=()):
    """Push, SMS, notification and dispatch after an order change; queued on commit by events.order_changed."""
    from . import events

    events._fan_out(order_pk, origin, skip)


@shared_task(**RETRY)
def courier_marked_task(order_pk, mark):
    """Push and SMS after "at the address" / "no answer"; queued on commit by events.courier_marked."""
    from . import events

    events._courier_marked(order_pk, mark)


@shared_task(**RETRY)
def merchant_sms_fallback_task(order_pk):
    """If the merchant has not reacted to a new order, text them (the loud ring may be off)."""
    from apps.accounts.sms import get_sender

    from .models import Order, OrderStatus

    order = Order.objects.select_related("restaurant").filter(pk=order_pk).first()
    if order is None or order.order_status != OrderStatus.PENDING or not order.restaurant.phone:
        return "skipped"
    if order.office_accepts:  # the office handles it, nobody to text
        return "skipped"
    claimed = Order.objects.filter(pk=order.pk, merchant_sms_sent_at__isnull=True).update(merchant_sms_sent_at=timezone.now())
    if not claimed:
        return "skipped"
    try:
        get_sender().send(order.restaurant.phone, f"Dastras: new order {order.order_id}. Open the app.", f"ord{order.pk}")
    except Exception:
        Order.objects.filter(pk=order.pk).update(merchant_sms_sent_at=None)  # let the retry (or the sweep) send it
        raise
    return "sent"


def schedule_merchant_sms_fallback(order_pk):
    from apps.core.models import Configuration

    if settings.CELERY_TASK_ALWAYS_EAGER:
        return  # no broker in dev/tests: do not SMS immediately
    minutes = Configuration.get().merchant_sms_fallback_minutes
    if minutes:
        merchant_sms_fallback_task.apply_async((order_pk,), countdown=minutes * 60)


@shared_task(**RETRY)
def unaccepted_alert_task(order_pk):
    """A merchant has not accepted a new order for a while: the office should call them."""
    from apps.core.models import Configuration

    from .events import _push_office
    from .models import Order, OrderStatus

    order = Order.objects.select_related("restaurant").filter(pk=order_pk).first()
    if order is None or order.order_status != OrderStatus.PENDING or order.unaccepted_alert_at or order.office_accepts:
        return "skipped"
    minutes = Configuration.get().unaccepted_alert_minutes
    now = timezone.now()
    if not minutes or now < order.created_at + timedelta(minutes=minutes) - CLAIM_SLACK:
        return "skipped"
    if not Order.objects.filter(pk=order.pk, unaccepted_alert_at__isnull=True).update(unaccepted_alert_at=now):
        return "skipped"
    _push_office(order, "Заведение не принимает заказ",
                 f"{order.restaurant.name}, тел. {order.restaurant.phone}: {order.order_id}. Позвоните в заведение")
    return "sent"


def schedule_unaccepted_alert(order_pk):
    from apps.core.models import Configuration

    if settings.CELERY_TASK_ALWAYS_EAGER:
        return  # no broker in dev/tests
    minutes = Configuration.get().unaccepted_alert_minutes
    if minutes:
        unaccepted_alert_task.apply_async((order_pk,), countdown=minutes * 60)


@shared_task(**RETRY)
def office_reminder_task(order_pk):
    """The office itself has to accept this order and has not: ring it again, by push and SMS."""
    from apps.accounts.sms import get_sender
    from apps.core.models import Configuration

    from .events import _push_office
    from .models import Order, OrderKind, OrderStatus

    order = Order.objects.select_related("restaurant").filter(pk=order_pk).first()
    if order is None or order.order_status != OrderStatus.PENDING or not order.office_accepts:
        return "skipped"
    config = Configuration.get()
    now = timezone.now()
    # a scheduled order counts from the "not accepted" warning, not from the checkout
    last = order.office_reminded_at or (order.scheduled_alert_at if order.scheduled_for else order.created_at)
    minutes = config.unaccepted_alert_minutes
    if (not minutes or last is None or order.office_reminders >= settings.OFFICE_REMINDER_MAX
            or now < last + timedelta(minutes=minutes) - CLAIM_SLACK):
        return "skipped"
    # compare-and-swap on the counter: the countdown and the sweep cannot both pass
    if not Order.objects.filter(pk=order.pk, order_status=OrderStatus.PENDING, office_reminders=order.office_reminders).update(
            office_reminders=F("office_reminders") + 1, office_reminded_at=now):
        return "skipped"
    number = order.office_reminders + 1
    if number < settings.OFFICE_REMINDER_MAX:
        schedule_office_reminder(order.pk)
    name = {OrderKind.SHOPPING: "Купим и привезём", OrderKind.PARCEL: "Посылка"}.get(order.kind, order.restaurant.name)
    due = f", к {timezone.localtime(order.scheduled_for):%H:%M}" if order.scheduled_for else ""
    _push_office(order, "Заказ всё ещё не принят", f"{name}: {order.order_id}{due}. Примите или отклоните")
    phone = config.dispatcher_phone or config.office_phone
    if not phone:
        return "reminded"
    kind = {OrderKind.SHOPPING: "shopping", OrderKind.PARCEL: "parcel"}.get(order.kind, "store")
    due = f" Due {timezone.localtime(order.scheduled_for):%H:%M}." if order.scheduled_for else ""
    try:
        # the provider wants a new transaction id for every message
        get_sender().send(phone, f"Dastras: {kind} order {order.order_id} is not accepted.{due}", f"off{order.pk}-{number}")
    except Exception as e:  # no task retry, it would ring the push again; the next repeat tries the SMS
        log.error("office reminder sms failed for %s: %s", order.order_id, e)
        return "failed"
    return "sent"


def schedule_office_reminder(order_pk):
    from apps.core.models import Configuration

    if settings.CELERY_TASK_ALWAYS_EAGER:
        return  # no broker in dev/tests
    minutes = Configuration.get().unaccepted_alert_minutes
    if minutes:
        office_reminder_task.apply_async((order_pk,), countdown=minutes * 60)


@shared_task(**RETRY)
def unassigned_alert_task(order_pk):
    """An accepted order still has no courier: remind the zone's couriers and text the office."""
    from apps.accounts.sms import get_sender
    from apps.core.models import Configuration

    from . import dispatch
    from .events import _push_office, _push_zone_riders, courier_search_long
    from .models import Order, OrderStatus

    order = Order.objects.select_related("restaurant", "user").filter(pk=order_pk).first()
    if order is None or order.order_status != OrderStatus.ACCEPTED or order.rider_id or order.is_picked_up or order.is_held:
        return "skipped"
    config = Configuration.get()
    now = timezone.now()
    last = order.unassigned_alert_at or order.released_at or order.accepted_at or order.created_at
    if order.unassigned_alerts >= settings.UNASSIGNED_ALERT_MAX or now < last + timedelta(minutes=config.unassigned_alert_minutes) - CLAIM_SLACK:
        return "skipped"
    # compare-and-swap on the counter: the countdown and the sweep cannot both pass
    if not Order.objects.filter(pk=order.pk, unassigned_alerts=order.unassigned_alerts).update(
            unassigned_alerts=F("unassigned_alerts") + 1, unassigned_alert_at=now):
        return "skipped"
    if order.unassigned_alerts + 1 < settings.UNASSIGNED_ALERT_MAX:
        schedule_unassigned_alert(order.pk)
    mode = config.dispatch_mode
    if mode == Configuration.DispatchMode.AUTO and dispatch.auto_assign(order):
        return "assigned"
    if order.unassigned_alerts == 0:
        courier_search_long(order)
    if mode == Configuration.DispatchMode.RECOMMEND:  # couriers are not offered the order, only the office is told
        _push_office(order, "Заказ всё ещё без курьера", f"{order.restaurant.name}: {order.order_id}")
    else:
        _push_zone_riders(order, reminder=True)
    phone = config.dispatcher_phone
    if not phone:
        return "reminded"
    minutes = int((timezone.now() - (order.released_at or order.accepted_at or order.created_at)).total_seconds() // 60)
    text = f"Dastras: order {order.order_id} ({order.restaurant.name}) has no courier for {minutes} min."
    try:
        get_sender().send(phone, text, f"una{order.pk}")
    except Exception as e:  # the next repeat tries again
        log.error("office alert failed for %s: %s", order.order_id, e)
        return "failed"
    return "sent"


def schedule_unassigned_alert(order_pk):
    from apps.core.models import Configuration

    if settings.CELERY_TASK_ALWAYS_EAGER:
        return  # no broker in dev/tests
    minutes = Configuration.get().unassigned_alert_minutes
    if minutes:
        unassigned_alert_task.apply_async((order_pk,), countdown=minutes * 60)


@shared_task(**RETRY)
def sweep_reminders_task():
    """Beat, every minute: queue the reminders whose countdown task is overdue (lost with Redis, or never queued)."""
    from apps.catalog.models import Restaurant
    from apps.core.models import Configuration

    from .models import HELD, Order, OrderKind, OrderStatus

    config = Configuration.get()
    now = timezone.now()
    queued = 0
    if config.merchant_sms_fallback_minutes:
        due = now - timedelta(minutes=config.merchant_sms_fallback_minutes)
        has_staff = Exists(Restaurant.staff.through.objects.filter(restaurant_id=OuterRef("restaurant_id")))  # not office-run
        pending = Order.objects.filter(
            has_staff, kind=OrderKind.FOOD, order_status=OrderStatus.PENDING, merchant_sms_sent_at__isnull=True, created_at__lte=due,
            created_at__gte=now - timedelta(days=1),
        ).values_list("pk", flat=True)[:SWEEP_BATCH]
        for pk in pending:
            merchant_sms_fallback_task.delay(pk)
            queued += 1
    if config.unaccepted_alert_minutes:
        due = now - timedelta(minutes=config.unaccepted_alert_minutes) + CLAIM_SLACK
        has_staff = Exists(Restaurant.staff.through.objects.filter(restaurant_id=OuterRef("restaurant_id")))
        unaccepted = Order.objects.filter(
            has_staff, kind=OrderKind.FOOD, order_status=OrderStatus.PENDING, unaccepted_alert_at__isnull=True, created_at__lte=due,
            created_at__gte=now - timedelta(days=1),
        ).values_list("pk", flat=True)[:SWEEP_BATCH]
        for pk in unaccepted:
            unaccepted_alert_task.delay(pk)
            queued += 1
        day_ago = now - timedelta(days=1)
        has_staff = Exists(Restaurant.staff.through.objects.filter(restaurant_id=OuterRef("restaurant_id")))
        office = Order.objects.filter(
            ~has_staff | ~Q(kind=OrderKind.FOOD), order_status=OrderStatus.PENDING,
            office_reminders__lt=settings.OFFICE_REMINDER_MAX,
        ).filter(
            Q(office_reminded_at__lte=due)
            | Q(office_reminded_at__isnull=True, scheduled_for__isnull=True, created_at__lte=due)
            | Q(office_reminded_at__isnull=True, scheduled_for__isnull=False, scheduled_alert_at__lte=due)
        ).filter(
            Q(scheduled_for__isnull=True, created_at__gte=day_ago) | Q(scheduled_alert_at__gte=day_ago)
        ).values_list("pk", flat=True)[:SWEEP_BATCH]
        for pk in office:
            office_reminder_task.delay(pk)
            queued += 1
    if config.unassigned_alert_minutes:
        due = now - timedelta(minutes=config.unassigned_alert_minutes) + CLAIM_SLACK
        waiting = Order.objects.filter(
            order_status=OrderStatus.ACCEPTED, rider__isnull=True, is_picked_up=False, own_delivery=False,
            unassigned_alerts__lt=settings.UNASSIGNED_ALERT_MAX,
        ).exclude(HELD).filter(
            Q(unassigned_alert_at__lte=due)
            | Q(unassigned_alert_at__isnull=True, released_at__lte=due)
            | Q(unassigned_alert_at__isnull=True, released_at__isnull=True, accepted_at__lte=due)
        ).values_list("pk", flat=True)[:SWEEP_BATCH]
        for pk in waiting:
            unassigned_alert_task.delay(pk)
            queued += 1
    return queued + release_scheduled_orders()


def release_scheduled_orders():
    """Hand accepted scheduled orders whose time has come to the couriers, and warn the office about unaccepted ones."""
    from django.db.models import DateTimeField, DurationField, ExpressionWrapper

    from . import events
    from .models import RELEASE_MARGIN, Order, OrderStatus

    now = timezone.now()
    release_at = ExpressionWrapper(
        F("scheduled_for") - ExpressionWrapper(F("restaurant__delivery_time") * timedelta(minutes=1), output_field=DurationField())
        - RELEASE_MARGIN, output_field=DateTimeField())
    scheduled = Order.objects.filter(scheduled_for__gt=now - timedelta(days=1)).annotate(due_at=release_at)
    done = 0
    for order in scheduled.filter(order_status=OrderStatus.ACCEPTED, released_at__isnull=True, due_at__lte=now
                                  ).select_related("restaurant")[:SWEEP_BATCH]:
        if not Order.objects.filter(pk=order.pk, order_status=OrderStatus.ACCEPTED, released_at__isnull=True).update(released_at=now):
            continue
        order.released_at = now
        try:
            events.push_restaurant_prepare(order)
        except Exception:
            log.exception("prepare push failed for %s", order.order_id)
        events.order_changed(order, "update", note="released to couriers", skip=("customer",))
        done += 1
    unaccepted = scheduled.filter(order_status=OrderStatus.PENDING, scheduled_alert_at__isnull=True,
                                  due_at__lte=now + UNACCEPTED_SCHEDULED_WARNING).select_related("restaurant")
    for order in unaccepted[:SWEEP_BATCH]:
        if Order.objects.filter(pk=order.pk, scheduled_alert_at__isnull=True).update(scheduled_alert_at=now):
            from .events import _push_office

            _push_office(order, "Заказ ко времени не принят",
                         f"{order.restaurant.name}: {order.order_id}, к {timezone.localtime(order.scheduled_for):%H:%M}")
            if order.office_accepts:
                schedule_office_reminder(order.pk)
            done += 1
    return done
