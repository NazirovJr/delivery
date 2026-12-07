from django.conf import settings
from django.contrib.gis.db import models
from django.utils.translation import gettext_lazy as _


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

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="rider")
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
