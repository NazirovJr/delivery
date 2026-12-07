from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orders", "0004_order_idempotency_key"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="order",
            index=models.Index(fields=["rider", "order_status"], name="order_rider_status_idx"),
        ),
        migrations.AddIndex(
            model_name="order",
            index=models.Index(fields=["restaurant", "order_status", "-created_at"], name="order_rest_status_created_idx"),
        ),
        migrations.AddIndex(
            model_name="order",
            index=models.Index(fields=["user", "-created_at"], name="order_user_created_idx"),
        ),
        migrations.AddIndex(
            model_name="order",
            index=models.Index(fields=["delivered_at"], name="order_delivered_at_idx"),
        ),
        migrations.AddIndex(
            model_name="chatmessage",
            index=models.Index(fields=["order", "created_at"], name="chat_order_created_idx"),
        ),
    ]
