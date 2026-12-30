from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import User
from apps.orders.audit import ORDER_ERASED, scrub_audit_log
from apps.orders.models import Order


class Command(BaseCommand):
    help = "Remove personal data of already deleted customers from the change history and their orders (dry run unless --apply)."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="write the changes; irreversible")

    def handle(self, *args, apply=False, **options):
        deleted = User.objects.filter(role=User.Role.CUSTOMER, is_active=False, username__startswith="deleted-")
        accounts = affected = entries = orders = 0
        for user in deleted.order_by("pk").iterator():
            with transaction.atomic():
                left = Order.objects.filter(user=user).exclude(**ORDER_ERASED)
                orders += left.update(**ORDER_ERASED) if apply else left.count()
                found = scrub_audit_log(user, apply=apply)
            accounts += 1
            affected += bool(found)
            entries += found
        verb = "scrubbed" if apply else "to scrub (dry run, nothing written)"
        self.stdout.write(f"Deleted customer accounts: {accounts}, with data in the log: {affected}, entries {verb}: {entries}, orders: {orders}")
