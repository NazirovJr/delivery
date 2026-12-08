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

from django.db.models import Q, Sum
from django.utils import timezone

from apps.core.models import Configuration
from apps.orders.models import PaymentMethod

TWO = Decimal("0.01")


def rider_earning(order, config=None):
    config = config or Configuration.get()
    share = (order.delivery_charges * config.rider_share_of_delivery_fee / 100).quantize(TWO)
    return share + order.tipping


def store_earning(order):
    base = order.items_total - order.discount_amount
    commission = (base * order.commission_rate / 100).quantize(TWO)
    return base + order.taxation_amount - commission


def _entry(lookup, **fields):
    """Write one journal row; a retry of the same event finds the row and adds nothing."""
    from .models import WalletEntry

    WalletEntry.objects.get_or_create(**lookup, defaults=fields)


def record_delivery(order, config=None):
    """On DELIVERED: courier and merchant earnings, plus the cash the courier took."""
    from .models import WalletEntry as E

    at = order.delivered_at or timezone.now()
    if order.rider_id:
        config = config or Configuration.get()
        _entry({"kind": E.Kind.EARNING, "order": order, "rider_id": order.rider_id},
               amount=rider_earning(order, config), created_at=at)
        if order.payment_method == PaymentMethod.COD:
            _entry({"kind": E.Kind.CASH_COLLECTED, "order": order},
                   rider_id=order.rider_id, amount=order.order_amount, created_at=at)
    _entry({"kind": E.Kind.EARNING, "order": order, "restaurant_id": order.restaurant_id},
           amount=store_earning(order), created_at=at)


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


def restaurant_wallet(restaurant):
    return _money(*_sums(restaurant))


def cash_held_by_rider():
    """{rider id: cash held} for every courier with cash movements, in one query."""
    from .models import WalletEntry as E

    rows = (E.objects.filter(rider__isnull=False, kind__in=[E.Kind.CASH_COLLECTED, E.Kind.CASH_HANDIN])
            .order_by().values("rider").annotate(held=Sum("amount")))
    return {r["rider"]: r["held"] for r in rows}
