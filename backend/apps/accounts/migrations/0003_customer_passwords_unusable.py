from django.contrib.auth.hashers import make_password
from django.db import migrations


def forward(apps, schema_editor):
    # Customers sign in only by SMS code; a stored password could have been set by
    # someone who registered another person's number.
    User = apps.get_model("accounts", "User")
    for user in User.objects.filter(role="customer").exclude(password__startswith="!"):
        user.password = make_password(None)
        user.save(update_fields=["password"])


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_initial")]

    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
