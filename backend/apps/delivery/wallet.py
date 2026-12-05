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
"""
from decimal import Decimal

from django.db.models import Sum

from apps.core.models import Configuration
from apps.orders.models import Order, OrderStatus

TWO = Decimal("0.01")


def rider_earning(order, config=None):
    config = config or Configuration.get()
    share = (order.delivery_charges * config.rider_share_of_delivery_fee / 100).quantize(TWO)
    return share + order.tipping


def store_earning(order):
    base = order.items_total - order.discount_amount
    commission = (base * order.commission_rate / 100).quantize(TWO)
    return base + order.taxation_amount - commission


def _withdrawals(qs):
    from .models import WithdrawRequest

    done = qs.filter(status=WithdrawRequest.Status.TRANSFERRED).aggregate(s=Sum("request_amount"))["s"] or 0
    pending = qs.filter(status=WithdrawRequest.Status.REQUESTED).aggregate(s=Sum("request_amount"))["s"] or 0
    return Decimal(done), Decimal(pending)


def rider_wallet(rider):
    config = Configuration.get()
    delivered = Order.objects.filter(rider=rider, order_status=OrderStatus.DELIVERED)
    total = sum((rider_earning(o, config) for o in delivered), Decimal(0))
    withdrawn, pending = _withdrawals(rider.withdrawals.all())
    collected = delivered.aggregate(s=Sum("order_amount"))["s"] or Decimal(0)
    handed_in = rider.cash_handins.aggregate(s=Sum("amount"))["s"] or Decimal(0)
    return {
        "total": float(total),
        "withdrawn": float(withdrawn),
        "current": float(total - withdrawn - pending),
        "cash_collected": float(collected),
        "cash_held": float(collected - handed_in),
    }


def merchant_refunds(orders):
    """Refunds charged to the merchant on these orders."""
    from apps.orders.models import Refund

    return Refund.objects.filter(order__in=orders, charged_to=Refund.ChargedTo.MERCHANT).aggregate(
        s=Sum("amount"))["s"] or Decimal(0)


def restaurant_wallet(restaurant):
    delivered = Order.objects.filter(restaurant=restaurant, order_status=OrderStatus.DELIVERED)
    total = sum((store_earning(o) for o in delivered), Decimal(0)) - merchant_refunds(delivered)
    withdrawn, pending = _withdrawals(restaurant.withdrawals.all())
    return {"total": float(total), "withdrawn": float(withdrawn), "current": float(total - withdrawn - pending)}
