from django.db import migrations

# The code only ever wrote PENDING and PAID; any other spelling maps onto those two.


def normalise(apps, schema_editor):
    Order = apps.get_model("orders", "Order")
    stray = Order.objects.exclude(payment_status__in=["PENDING", "PAID"]).values_list("payment_status", flat=True)
    for value in set(stray):
        new = "PAID" if value.strip().upper() == "PAID" else "PENDING"
        Order.objects.filter(payment_status=value).update(payment_status=new)


class Migration(migrations.Migration):

    dependencies = [("orders", "0006_payment_status_protect")]

    operations = [migrations.RunPython(normalise, migrations.RunPython.noop)]
