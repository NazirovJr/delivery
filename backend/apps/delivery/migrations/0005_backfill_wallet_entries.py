from django.db import migrations

BATCH = 2000


def _flush(Entry, rows):
    if rows:
        Entry.objects.bulk_create(rows, ignore_conflicts=True)  # re-running adds nothing
        rows.clear()


def backfill(apps, schema_editor):
    """Journal the history with today's formulas (the current courier share %), so wallets read the same."""
    from apps.delivery.wallet import rider_earning, store_earning

    Order, Refund = apps.get_model("orders", "Order"), apps.get_model("orders", "Refund")
    Withdraw, HandIn, Entry = (apps.get_model("delivery", n) for n in ("WithdrawRequest", "CashHandIn", "WalletEntry"))
    Config = apps.get_model("core", "Configuration")
    config = Config.objects.first() or Config()
    rows = []

    def add(kind, amount, at, **fk):
        rows.append(Entry(kind=kind, amount=amount, created_at=at, **fk))
        if len(rows) >= BATCH:
            _flush(Entry, rows)

    for o in Order.objects.filter(order_status="DELIVERED").iterator(chunk_size=BATCH):
        at = o.delivered_at or o.updated_at
        if o.rider_id:
            add("EARNING", rider_earning(o, config), at, order_id=o.pk, rider_id=o.rider_id)
            if o.payment_method == "COD":
                add("CASH_COLLECTED", o.order_amount, at, order_id=o.pk, rider_id=o.rider_id)
        add("EARNING", store_earning(o), at, order_id=o.pk, restaurant_id=o.restaurant_id)

    refunds = Refund.objects.filter(charged_to="merchant", order__order_status="DELIVERED")
    for pk, order_id, amount, at, restaurant_id in refunds.values_list(
            "pk", "order_id", "amount", "created_at", "order__restaurant_id").iterator(chunk_size=BATCH):
        add("REFUND", -amount, at, refund_id=pk, order_id=order_id, restaurant_id=restaurant_id)

    for w in Withdraw.objects.filter(status="TRANSFERRED").iterator(chunk_size=BATCH):
        add("PAYOUT", -w.request_amount, w.updated_at, withdraw_id=w.pk, rider_id=w.rider_id,
            restaurant_id=w.restaurant_id)

    for h in HandIn.objects.iterator(chunk_size=BATCH):
        add("CASH_HANDIN", -h.amount, h.created_at, handin_id=h.pk, rider_id=h.rider_id)

    _flush(Entry, rows)


def unbackfill(apps, schema_editor):
    apps.get_model("delivery", "WalletEntry").objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [("delivery", "0004_wallet_entry"), ("core", "0001_initial")]

    operations = [migrations.RunPython(backfill, unbackfill)]
