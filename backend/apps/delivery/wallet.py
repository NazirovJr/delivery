"""What the platform owes couriers and merchants, and cash couriers hold.

Cash on delivery (v1): the courier collects the full order amount from the
customer. Out of each delivered order:
  - courier earns: delivery fee x courier share % + tip
  - merchant earns: items - discount + tax - commission
  - platform keeps: commission + the rest of the delivery fee
Refunds after delivery (orders.Refund) come off the merchant's share when
charged to the merchant, otherwise off the platform's.
Couriers hand cash in at the office (CashHandIn); payouts to couriers and
merchants are WithdrawRequests marked TRANSFERRED by staff.

Every one of these events is written once to the WalletEntry journal, in the
same transaction (record_* below); wallets are sums over it. The courier share
% is frozen when the order is delivered: a later config change does not
rewrite past earnings.
"""
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.translation import gettext as _

from apps.core.models import Configuration
from apps.core.utils import TWO
from apps.orders.models import PaymentMethod


def rider_earning(order, config=None):
    config = config or Configuration.get()
    share = ((order.delivery_charges + order.delivery_subsidy) * config.rider_share_of_delivery_fee / 100).quantize(TWO)
    return share + order.tipping


def store_commission(order):
    return ((order.items_total - order.discount_amount) * order.commission_rate / 100).quantize(TWO)


def store_earning(order):
    """Own-delivery orders: the merchant took the cash, so it owes the platform the commission (negative)."""
    if order.own_delivery:
        return -store_commission(order)
    return order.items_total - order.discount_amount + order.taxation_amount - store_commission(order)


def _entry(lookup, **fields):
    """Write one journal row; a retry of the same event finds the row and adds nothing."""
    from .models import WalletEntry

    WalletEntry.objects.get_or_create(**lookup, defaults=fields)


def record_delivery(order, config=None):
    """On DELIVERED: courier and merchant earnings, plus the cash the courier took."""
    from .models import WalletEntry as E

    at = order.delivered_at or timezone.now()
    if order.rider_id and not order.own_delivery:
        config = config or Configuration.get()
        _entry({"kind": E.Kind.EARNING, "order": order, "rider_id": order.rider_id},
               amount=rider_earning(order, config), created_at=at)
        if order.payment_method == PaymentMethod.COD:
            _entry({"kind": E.Kind.CASH_COLLECTED, "order": order},
                   rider_id=order.rider_id, amount=order.order_amount, created_at=at)
    if not order.is_errand:  # the service merchant earns nothing; a purchase never passes through the till
        _entry({"kind": E.Kind.EARNING, "order": order, "restaurant_id": order.restaurant_id},
               amount=store_earning(order), created_at=at)


def record_cash_collected(order, at=None):
    """The courier took the order's amount in cash (a transfer that the office rejected after delivery)."""
    from .models import WalletEntry as E

    _entry({"kind": E.Kind.CASH_COLLECTED, "order": order},
           rider_id=order.rider_id, amount=order.order_amount, created_at=at or timezone.now())


def record_refund(refund):
    from apps.orders.models import Refund

    from .models import WalletEntry as E

    if refund.charged_to == Refund.ChargedTo.MERCHANT:
        _entry({"kind": E.Kind.REFUND, "refund": refund}, order_id=refund.order_id,
               restaurant_id=refund.order.restaurant_id, amount=-refund.amount,
               created_at=refund.created_at or timezone.now())


def record_payout(withdraw):
    from .models import WalletEntry as E

    _entry({"kind": E.Kind.PAYOUT, "withdraw": withdraw}, rider_id=withdraw.rider_id,
           restaurant_id=withdraw.restaurant_id, amount=-withdraw.request_amount)


def record_handin(handin):
    from .models import WalletEntry as E

    _entry({"kind": E.Kind.CASH_HANDIN, "handin": handin}, rider_id=handin.rider_id, amount=-handin.amount,
           created_at=handin.created_at or timezone.now())


def _sums(owner):
    """Journal totals of one courier or merchant by kind, in one query; the open payout request in a second."""
    from .models import WalletEntry, WithdrawRequest

    field = "rider" if hasattr(owner, "cash_handins") else "restaurant"
    kinds = WalletEntry.Kind.values
    sums = WalletEntry.objects.filter(**{field: owner}).aggregate(**{k: Sum("amount", filter=Q(kind=k)) for k in kinds})
    sums = {k: v or Decimal(0) for k, v in sums.items()}
    pending = WithdrawRequest.objects.filter(
        **{field: owner}, status=WithdrawRequest.Status.REQUESTED).aggregate(s=Sum("request_amount"))["s"]
    return sums, pending or Decimal(0)


def _money(sums, pending):
    total = sums["EARNING"] + sums["REFUND"]
    return {"total": total, "withdrawn": -sums["PAYOUT"], "current": total + sums["PAYOUT"] - pending}


def rider_wallet(rider):
    sums, pending = _sums(rider)
    return {**_money(sums, pending), "cash_collected": sums["CASH_COLLECTED"],
            "cash_held": sums["CASH_COLLECTED"] + sums["CASH_HANDIN"]}


def cash_lock(current, held, amount):
    """Cash on hand when it, not the balance, stops a courier from taking `amount` out; else None."""
    return held if held > 0 and amount > current - held else None


def restaurant_wallet(restaurant):
    return _money(*_sums(restaurant))


def cash_held_by_rider(rider_id=None):
    """{rider id: cash held} for every courier with cash movements (or one), in one query."""
    from .models import WalletEntry as E

    rows = E.objects.filter(rider__isnull=False, kind__in=[E.Kind.CASH_COLLECTED, E.Kind.CASH_HANDIN])
    if rider_id is not None:
        rows = rows.filter(rider_id=rider_id)
    rows = rows.order_by().values("rider").annotate(held=Sum("amount"))
    return {r["rider"]: r["held"] for r in rows}


def rider_cash_held(rider):
    return cash_held_by_rider(rider.pk).get(rider.pk, Decimal(0))


def riders_over_cash_limit(config=None):
    """Ids of couriers whose cash on hand has reached Configuration.rider_cash_limit (empty when it is off)."""
    limit = (config or Configuration.get()).rider_cash_limit
    if not limit:
        return set()
    return {rid for rid, held in cash_held_by_rider().items() if held >= limit}


def rider_cash(rider):
    """What a courier's cash screen shows: cash on hand, today's takings, transfers waiting for the office, recent rows."""
    from apps.orders.models import Order, OrderStatus, TransferPayment

    from .models import CashHandIn
    from .models import WalletEntry as E

    today = timezone.localdate()
    collected_today = E.objects.filter(rider=rider, kind=E.Kind.CASH_COLLECTED, created_at__date=today).aggregate(
        s=Sum("amount"))["s"]
    pending = TransferPayment.objects.filter(rider=rider, status=TransferPayment.Status.PENDING).aggregate(
        s=Sum("amount"))["s"]
    return {
        "cash_held": rider_cash_held(rider),
        "cash_collected_today": collected_today or Decimal(0),
        "pending_transfers": pending or Decimal(0),
        "cash_limit": Configuration.get().rider_cash_limit,
        "hand_ins": list(CashHandIn.objects.filter(rider=rider).select_related("received_by")[:20]),
        "recent_orders": list(Order.objects.filter(rider=rider, order_status=OrderStatus.DELIVERED)
                              .select_related("transfer").order_by("-delivered_at", "-pk")[:20]),
    }


def total_earned(**owner):
    """Sum of EARNING rows of one courier or merchant: total_earned(restaurant=r)."""
    from .models import WalletEntry as E

    return E.objects.filter(kind=E.Kind.EARNING, **owner).aggregate(s=Sum("amount"))["s"] or Decimal(0)


def _day(value):
    try:
        return parse_date(value[:10]) if value else None
    except ValueError:
        raise ValidationError(_("Enter dates as YYYY-MM-DD")) from None


def earning_days(owner, start_date, end_date, offset, size):
    """(day count, {iso day: [EARNING rows]}) of one courier or merchant, newest day first.

    Dates are 'YYYY-MM-DD...' strings; counts and pages the days in SQL."""
    from .models import WalletEntry as E

    entries = E.objects.filter(kind=E.Kind.EARNING, **owner)
    start, end = _day(start_date), _day(end_date)
    if start:
        entries = entries.filter(order__delivered_at__date__gte=start)
    if end:
        entries = entries.filter(order__delivered_at__date__lte=end)
    entries = entries.annotate(day=TruncDate(Coalesce("order__delivered_at", "order__updated_at")))
    days = entries.order_by().values("day").annotate(n=Count("id")).order_by("-day")
    page_days = [d["day"] for d in days[offset: offset + size]]
    out = {d.isoformat(): [] for d in page_days}
    rows = entries.filter(day__in=page_days).select_related("order").order_by("-day", "-order__delivered_at", "-id")
    for e in rows:
        out[e.day.isoformat()].append(e)
    return days.count(), out
