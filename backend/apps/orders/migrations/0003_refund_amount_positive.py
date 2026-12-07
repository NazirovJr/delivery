from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orders", "0002_refund"),
    ]

    operations = [
        migrations.AddConstraint(
            model_name="refund",
            constraint=models.CheckConstraint(condition=models.Q(("amount__gt", 0)), name="refund_amount_positive"),
        ),
    ]
