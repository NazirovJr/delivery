from django.contrib.auth.models import AbstractUser, UserManager
from django.contrib.gis.db import models
from django.db import transaction
from django.db.models import Value
from django.db.models.functions import Cast, Concat
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from phonenumber_field.modelfields import PhoneNumberField

APP_LANGUAGES = ("ru", "tg", "en")


class DastrasUserManager(UserManager):
    def create_customer(self, phone, name=""):
        # someone who has since changed their number still holds this one as a login: free it
        self.filter(username=str(phone), role=User.Role.CUSTOMER, is_staff=False).exclude(phone=phone).update(
            username=Concat(Value("customer-"), Cast("pk", models.CharField())))
        user = self.model(username=str(phone), phone=phone, name=name, role=User.Role.CUSTOMER)
        user.set_unusable_password()
        user.save()
        return user


class User(AbstractUser):
    """Every person who signs in: customers, couriers, merchant staff and our own staff.

    Customers sign in with phone + SMS code (no password). Couriers and merchant
    staff use the username/password the Enatega rider and store apps ask for;
    our staff create those accounts in the admin.
    """

    class Role(models.TextChoices):
        CUSTOMER = "customer", _("Customer")
        RIDER = "rider", _("Courier")
        STORE = "store", _("Merchant staff")
        STAFF = "staff", _("Platform staff")

    role = models.CharField(_("role"), max_length=16, choices=Role.choices, default=Role.CUSTOMER)
    name = models.CharField(_("name"), max_length=150, blank=True)
    phone = PhoneNumberField(_("phone"), unique=True, null=True, blank=True)
    phone_is_verified = models.BooleanField(_("phone verified"), default=False)
    email_is_verified = models.BooleanField(_("email verified"), default=False)
    notification_token = models.CharField(_("push token"), max_length=255, blank=True)
    is_order_notification = models.BooleanField(_("order notifications"), default=True)
    is_offer_notification = models.BooleanField(_("offer notifications"), default=True)
    language = models.CharField(_("language"), max_length=2, blank=True, default="", db_default="")
    favourites = models.ManyToManyField(
        "catalog.Restaurant", blank=True, related_name="favourited_by", verbose_name=_("favourites")
    )
    updated_at = models.DateTimeField(auto_now=True)
    token_version = models.PositiveIntegerField(
        _("token version"), default=0, help_text=_("Raised to sign the user out everywhere: older tokens stop working.")
    )

    objects = DastrasUserManager()

    class Meta:
        verbose_name = _("user")
        verbose_name_plural = _("users")

    def __str__(self):
        return self.name or str(self.phone or self.username)

    @property
    def message_language(self):
        """For pushes and SMS; old apps and accounts that never told us get Russian."""
        return self.language or "ru"

    def remember_language(self, code):
        if code in APP_LANGUAGES and code != self.language:
            self.language = code
            self.save(update_fields=["language"])

    def set_push_token(self, token):
        """Save this account's push token; a device's token belongs to one account, so others lose it."""
        self.notification_token = token or ""
        with transaction.atomic():
            if self.notification_token:
                User.objects.filter(notification_token=self.notification_token).exclude(pk=self.pk).update(notification_token="")
            self.save(update_fields=["notification_token"])

    @property
    def phone_str(self):
        return str(self.phone) if self.phone else ""


class RefreshToken(models.Model):
    """One refresh token of a session (`family`). Only a hash is stored; each use rotates it.

    A token that was already rotated and shows up again means a copy leaked, so its whole family is revoked.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="refresh_tokens")
    family = models.UUIDField(db_index=True)
    token_hash = models.CharField(max_length=64, unique=True)
    token_version = models.PositiveIntegerField(help_text=_("The user's token version when issued."))
    claims = models.JSONField(default=dict, blank=True, help_text=_("Extra access-token claims to carry over (office, rid)."))
    created_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = _("refresh token")
        verbose_name_plural = _("refresh tokens")


class VoiceNote(models.Model):
    """A short recording "how to find my house". In the database, not under MEDIA_ROOT: /media is public."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="voice_notes")
    audio = models.BinaryField()
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        verbose_name = _("voice note")
        verbose_name_plural = _("voice notes")


class Address(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="addresses")
    label = models.CharField(_("label"), max_length=60, blank=True)
    delivery_address = models.CharField(_("address"), max_length=255)
    details = models.CharField(
        _("landmark / details"), max_length=255, blank=True,
        help_text=_("Free text such as 'next to school no. 5'; streets in Panjakent are often unnamed."),
    )
    voice = models.ForeignKey(VoiceNote, null=True, blank=True, on_delete=models.SET_NULL, related_name="addresses")
    location = models.PointField(_("pin"), geography=True)
    selected = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("address")
        verbose_name_plural = _("addresses")
        ordering = ["-selected", "-created_at"]

    def __str__(self):
        return f"{self.label}: {self.delivery_address}"


class OtpCode(models.Model):
    """One SMS code. Only a hash of the code is stored."""

    phone = PhoneNumberField(db_index=True)
    code_hash = models.CharField(max_length=128)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(null=True, blank=True)
    provider = models.CharField(max_length=20, blank=True)
    provider_message_id = models.CharField(max_length=64, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    verified_by = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text=_("The signed-in user who proved this number with the code."),
    )

    class Meta:
        verbose_name = _("SMS code")
        verbose_name_plural = _("SMS codes")
        ordering = ["-created_at"]


class Notification(models.Model):
    """Log of push messages sent to a user (shown in the app's notification list)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    data = models.JSONField(default=dict, blank=True)
    delivered = models.BooleanField(default=False)
    error = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("notification")
        verbose_name_plural = _("notifications")
        ordering = ["-created_at"]
