from django.core.management.base import BaseCommand
from django.db.models import Q

from apps.accounts.models import User
from apps.accounts.validators import looks_like_phone


class Command(BaseCommand):
    help = "List courier, merchant and staff accounts whose login looks like a phone number. Changes nothing."

    def handle(self, *args, **options):
        users = User.objects.filter(~Q(role=User.Role.CUSTOMER) | Q(is_staff=True)).order_by("pk")
        found = [u for u in users.iterator() if looks_like_phone(u.username)]
        for u in found:
            self.stdout.write(f"{u.pk}\t{u.role}\t{'active' if u.is_active else 'blocked'}\t{u.username}")
        self.stdout.write(f"{len(found)} account(s)")
