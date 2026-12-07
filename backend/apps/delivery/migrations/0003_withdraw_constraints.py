from django.db import migrations, models


def clean_existing(apps, schema_editor):
    """Make existing rows satisfy the new constraints without touching valid payouts."""
    W = apps.get_model("delivery", "WithdrawRequest")
    W.objects.filter(rider__isnull=False, restaurant__isnull=False).update(restaurant=None)
    W.objects.filter(rider__isnull=True, restaurant__isnull=True).delete()  # belongs to nobody
    W.objects.filter(request_amount__lte=0).delete()  # nothing to pay out
    open_ = W.objects.filter(status="REQUESTED")
    for field in ("rider", "restaurant"):
        seen = set()
        rows = open_.filter(**{f"{field}__isnull": False}).order_by("-created_at", "-id").values_list("id", field)
        for pk, owner in rows:
            if owner in seen:  # keep only the newest open request per owner
                W.objects.filter(pk=pk).update(status="CANCELLED")
            seen.add(owner)


class Migration(migrations.Migration):

    dependencies = [("delivery", "0002_office")]

    operations = [
        migrations.RunPython(clean_existing, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="withdrawrequest",
            constraint=models.UniqueConstraint(
                condition=models.Q(("status", "REQUESTED")), fields=("rider",), name="withdraw_one_open_per_rider"),
        ),
        migrations.AddConstraint(
            model_name="withdrawrequest",
            constraint=models.UniqueConstraint(
                condition=models.Q(("status", "REQUESTED")), fields=("restaurant",),
                name="withdraw_one_open_per_restaurant"),
        ),
        migrations.AddConstraint(
            model_name="withdrawrequest",
            constraint=models.CheckConstraint(
                condition=models.Q(models.Q(("restaurant__isnull", True), ("rider__isnull", False)),
                                   models.Q(("restaurant__isnull", False), ("rider__isnull", True)), _connector="OR"),
                name="withdraw_exactly_one_owner"),
        ),
        migrations.AddConstraint(
            model_name="withdrawrequest",
            constraint=models.CheckConstraint(
                condition=models.Q(("request_amount__gt", 0)), name="withdraw_amount_positive"),
        ),
    ]
