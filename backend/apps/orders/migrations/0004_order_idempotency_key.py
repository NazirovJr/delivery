from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orders", "0003_refund_amount_positive"),
    ]

    operations = [
        migrations.AddField(
            model_name="order",
            name="idempotency_key",
            field=models.CharField(blank=True, max_length=64, null=True),
        ),
        migrations.AddConstraint(
            model_name="order",
            constraint=models.UniqueConstraint(
                condition=models.Q(("idempotency_key__isnull", False)),
                fields=("user", "idempotency_key"),
                name="order_user_idempotency_key_uniq",
            ),
        ),
    ]
