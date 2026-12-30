"""How many visits to the customer app reach each step on the way to an order. Daily sums only: who it was is not known."""
from django.db.models import F
from django.utils import timezone

from .models import FunnelDay

STEPS = ("opened", "merchant", "added", "cart", "sign_in", "checkout", "ordered")


def count_step(step):
    """The app sends each step once per visit. Unknown steps (a newer app) are ignored."""
    if step not in STEPS:
        return False
    day, _ = FunnelDay.objects.get_or_create(day=timezone.localdate())
    FunnelDay.objects.filter(pk=day.pk).update(**{step: F(step) + 1})
    return True
