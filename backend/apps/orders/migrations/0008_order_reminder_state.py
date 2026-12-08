from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [("orders", "0007_normalise_payment_status")]

    operations = [
        migrations.AddField("order", "merchant_sms_sent_at", models.DateTimeField(blank=True, editable=False, null=True)),
        migrations.AddField("order", "unassigned_alerts", models.PositiveSmallIntegerField(default=0, editable=False)),
        migrations.AddField("order", "unassigned_alert_at", models.DateTimeField(blank=True, editable=False, null=True)),
    ]
