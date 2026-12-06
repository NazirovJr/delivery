from django.contrib.auth.hashers import make_password
from django.db import migrations


def forward(apps, schema_editor):
    """Customers sign in only by SMS code; a stored password could have been set by
    someone who registered another person's number. Irreversible: the old hashes are gone.
    """
    User = apps.get_model("accounts", "User")
    User.objects.filter(role="customer").exclude(password__startswith="!").update(password=make_password(None))


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_initial")]

    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
