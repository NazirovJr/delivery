import re

from django.db import migrations
from django.db.models import Count

SUFFIX = re.compile(r"-(\d+)$")


def init_order_seq(apps, schema_editor):
    """Counter starts at the highest number already issued: the largest order_id suffix, or the order count."""
    Restaurant = apps.get_model("catalog", "Restaurant")
    Order = apps.get_model("orders", "Order")
    top = {}
    for rid, order_id in Order.objects.values_list("restaurant_id", "order_id").iterator():
        m = SUFFIX.search(order_id)
        if m:
            top[rid] = max(top.get(rid, 0), int(m.group(1)))
    counts = dict(Order.objects.values_list("restaurant_id").annotate(n=Count("pk")))
    for r in Restaurant.objects.all():
        seq = max(top.get(r.pk, 0), counts.get(r.pk, 0))
        if seq != r.order_seq:
            Restaurant.objects.filter(pk=r.pk).update(order_seq=seq)


class Migration(migrations.Migration):

    dependencies = [
        ("catalog", "0004_order_seq_validators"),
        ("orders", "0006_payment_status_protect"),
    ]

    operations = [migrations.RunPython(init_order_seq, migrations.RunPython.noop)]
