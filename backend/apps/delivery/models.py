from django.conf import settings
from django.contrib.gis.db import models
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.core.validators import validate_details, validate_work_schedule


def default_work_schedule():
    return [
        {"day": d, "enabled": True, "slots": [{"startTime": "09:00", "endTime": "22:00"}]}
        for d in ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
    ]


class Rider(models.Model):
    """Courier profile. Sign-in data (username, password, phone) lives on the User."""

    class Vehicle(models.TextChoices):
        BIKE = "BIKE", _("Bicycle")
        MOTORBIKE = "MOTORBIKE", _("Motorbike")
        CAR = "CAR", _("Car")
        FOOT = "FOOT", _("On foot")

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="rider")
    zone = models.ForeignKey("core.Zone", on_delete=models.PROTECT, related_name="riders", verbose_name=_("zone"))
    image = models.ImageField(upload_to="riders/", blank=True)
    vehicle_type = models.CharField(_("vehicle"), max_length=12, choices=Vehicle.choices, default=Vehicle.MOTORBIKE)
    available = models.BooleanField(_("online"), default=False)
    is_active = models.BooleanField(_("approved"), default=True)
    location = models.PointField(geography=True, null=True, blank=True)
    location_accuracy = models.FloatField(null=True, blank=True)
    location_heading = models.FloatField(null=True, blank=True)
    location_speed = models.FloatField(null=True, blank=True)
    location_updated_at = models.DateTimeField(null=True, blank=True)
    time_zone = models.CharField(max_length=40, default="Asia/Dushanbe")
    work_schedule = models.JSONField(default=default_work_schedule)
    license_details = models.JSONField(default=dict, blank=True)
    vehicle_details = models.JSONField(default=dict, blank=True)
    business_details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("courier")
        verbose_name_plural = _("couriers")

    def __str__(self):
        return self.user.name or self.user.username

    def clean(self):
        errors = {}
        for field, check in (("work_schedule", validate_work_schedule), ("license_details", validate_details),
                             ("vehicle_details", validate_details), ("business_details", validate_details)):
            try:
                check(getattr(self, field))
            except ValidationError as e:
                errors[field] = e
        if errors:
            raise ValidationError(errors)


class WithdrawRequest(models.Model):
    """A courier or merchant asks to be paid out what the platform owes them."""

    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", _("Requested")
        TRANSFERRED = "TRANSFERRED", _("Paid out")
        CANCELLED = "CANCELLED", _("Cancelled")

    rider = models.ForeignKey(Rider, null=True, blank=True, on_delete=models.CASCADE, related_name="withdrawals")
    restaurant = models.ForeignKey(
        "catalog.Restaurant", null=True, blank=True, on_delete=models.CASCADE, related_name="withdrawals"
    )
    request_amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.REQUESTED)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("payout request")
        verbose_name_plural = _("payout requests")
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["rider"], condition=models.Q(status="REQUESTED"), name="withdraw_one_open_per_rider"),
            models.UniqueConstraint(
                fields=["restaurant"], condition=models.Q(status="REQUESTED"), name="withdraw_one_open_per_restaurant"),
            models.CheckConstraint(
                condition=models.Q(rider__isnull=False, restaurant__isnull=True)
                | models.Q(rider__isnull=True, restaurant__isnull=False),
                name="withdraw_exactly_one_owner"),
            models.CheckConstraint(condition=models.Q(request_amount__gt=0), name="withdraw_amount_positive"),
        ]

    def save(self, *args, **kwargs):
        from .wallet import record_payout

        with transaction.atomic():
            super().save(*args, **kwargs)
            if self.status == self.Status.TRANSFERRED:
                record_payout(self)


class CashHandIn(models.Model):
    """Cash a courier handed in to the office. Collected minus handed in = cash the courier still holds."""

    rider = models.ForeignKey(Rider, on_delete=models.PROTECT, related_name="cash_handins")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("cash hand-in")
        verbose_name_plural = _("cash hand-ins")
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        from .wallet import record_handin

        with transaction.atomic():
            super().save(*args, **kwargs)
            record_handin(self)


class WalletEntry(models.Model):
    """Append-only money journal of one courier or merchant: wallets are sums of these rows (see wallet.py).

    Amounts are signed. Each source event writes at most one row (partial unique constraints), so retries are safe.
    """

    class Kind(models.TextChoices):
        EARNING = "EARNING", _("Earning")  # delivered order: courier fee share + tip, merchant's share
        REFUND = "REFUND", _("Refund")  # charged to the merchant, negative
        PAYOUT = "PAYOUT", _("Payout")  # transferred withdrawal, negative
        CASH_COLLECTED = "CASH_COLLECTED", _("Cash collected")  # courier took the order amount
        CASH_HANDIN = "CASH_HANDIN", _("Cash handed in")  # negative

    rider = models.ForeignKey(Rider, null=True, blank=True, on_delete=models.PROTECT, related_name="wallet_entries")
    restaurant = models.ForeignKey(
        "catalog.Restaurant", null=True, blank=True, on_delete=models.PROTECT, related_name="wallet_entries")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    order = models.ForeignKey("orders.Order", null=True, blank=True, on_delete=models.PROTECT, related_name="wallet_entries")
    refund = models.ForeignKey("orders.Refund", null=True, blank=True, on_delete=models.PROTECT, related_name="wallet_entries")
    withdraw = models.ForeignKey(WithdrawRequest, null=True, blank=True, on_delete=models.PROTECT, related_name="wallet_entries")
    handin = models.ForeignKey(CashHandIn, null=True, blank=True, on_delete=models.PROTECT, related_name="wallet_entries")
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        verbose_name = _("wallet entry")
        verbose_name_plural = _("wallet entries")
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["rider", "kind"]),
            models.Index(fields=["restaurant", "kind"]),
            models.Index(fields=["created_at"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(rider__isnull=False, restaurant__isnull=True)
                | models.Q(rider__isnull=True, restaurant__isnull=False),
                name="walletentry_exactly_one_owner"),
            models.UniqueConstraint(
                fields=["order", "rider"], condition=models.Q(kind="EARNING", rider__isnull=False),
                name="walletentry_earning_per_order_rider"),
            models.UniqueConstraint(
                fields=["order", "restaurant"], condition=models.Q(kind="EARNING", restaurant__isnull=False),
                name="walletentry_earning_per_order_restaurant"),
            models.UniqueConstraint(
                fields=["refund"], condition=models.Q(kind="REFUND"), name="walletentry_one_per_refund"),
            models.UniqueConstraint(
                fields=["withdraw"], condition=models.Q(kind="PAYOUT"), name="walletentry_one_per_payout"),
            models.UniqueConstraint(
                fields=["handin"], condition=models.Q(kind="CASH_HANDIN"), name="walletentry_one_per_handin"),
            models.UniqueConstraint(
                fields=["order"], condition=models.Q(kind="CASH_COLLECTED"), name="walletentry_one_cash_per_order"),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("Wallet entries are append-only")
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.kind} {self.amount}"


class OfficeMessage(models.Model):
    """One permanent chat thread per courier with the office (not per order)."""

    rider = models.ForeignKey(Rider, on_delete=models.CASCADE, related_name="office_messages", verbose_name=_("courier"))
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    from_office = models.BooleanField(_("from the office"), default=False)
    message = models.TextField(_("message"))
    read_at = models.DateTimeField(_("read"), null=True, blank=True)  # read by the other side
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("office message")
        verbose_name_plural = _("office messages")
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["rider", "created_at"])]

    def __str__(self):
        return f"{self.rider}: {self.message[:40]}"
