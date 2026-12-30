from django.contrib.gis.db import models
from django.utils.translation import gettext_lazy as _

from .validators import non_negative, percent_validators, validate_run_times


class Configuration(models.Model):
    """Platform-wide settings (one row). Edited in the admin."""

    class CostType(models.TextChoices):
        FIXED = "fixed", _("Flat fee")
        PER_KM = "perKM", _("Per kilometre")

    class DispatchMode(models.TextChoices):
        SELF = "SELF", _("Couriers take orders themselves")
        RECOMMEND = "RECOMMEND", _("System recommends, the office assigns")
        AUTO = "AUTO", _("System assigns by itself")

    currency = models.CharField(max_length=8, default="TJS")
    currency_symbol = models.CharField(max_length=8, default="смн")
    cost_type = models.CharField(
        _("delivery fee type"), max_length=8, choices=CostType.choices, default=CostType.FIXED,
        help_text=_("Same formula the customer app uses: flat fee, or rate x straight-line km."),
    )
    delivery_rate = models.DecimalField(_("delivery fee / rate per km"), max_digits=10, decimal_places=2, default=10,
                                        validators=non_negative)
    free_delivery_from = models.DecimalField(
        _("free delivery from"), max_digits=10, decimal_places=2, null=True, blank=True, validators=non_negative,
        help_text=_("Items total (after discount) from which delivery is free for the customer. Empty or 0: off."),
    )
    rider_share_of_delivery_fee = models.DecimalField(
        _("courier share of delivery fee, %"), max_digits=5, decimal_places=2, default=100,
        validators=percent_validators,
    )
    default_commission_rate = models.DecimalField(
        _("default merchant commission, %"), max_digits=5, decimal_places=2, default=10,
        validators=percent_validators,
    )
    terms_and_conditions = models.URLField(blank=True)
    privacy_policy = models.URLField(blank=True)
    skip_mobile_verification = models.BooleanField(default=False)
    voice_landmark_enabled = models.BooleanField(
        _("voice note about the house"), default=False,
        help_text=_("Customers may record how to find their house; the courier of the order plays it."),
    )
    skip_email_verification = models.BooleanField(default=True)
    support_phone = models.CharField(max_length=32, blank=True)
    customer_app_version_android = models.CharField(max_length=16, blank=True)
    customer_app_version_ios = models.CharField(max_length=16, blank=True)
    rider_app_version = models.CharField(max_length=16, blank=True)
    restaurant_app_version = models.CharField(max_length=16, blank=True)
    merchant_sms_fallback_minutes = models.PositiveSmallIntegerField(
        _("SMS the merchant if a new order is not accepted after (minutes)"), default=2
    )
    unassigned_alert_minutes = models.PositiveSmallIntegerField(
        _("Alert the office if no courier takes an accepted order after (minutes)"), default=5,
        help_text=_("0 turns the alert off. Couriers in the zone are reminded at the same time."),
    )
    unaccepted_alert_minutes = models.PositiveSmallIntegerField(
        _("Alert the office if a merchant does not accept a new order after (minutes)"), default=5,
        help_text=_("0 turns the alert off. For orders only the office can accept (merchants without staff, errands) "
                    "it is the time between repeated reminders."),
    )
    dispatcher_phone = models.CharField(
        _("Office phone for alerts (SMS)"), max_length=32, blank=True,
        help_text=_("For example +992 92 000 0000. Empty: no SMS, the order still shows as late in the admin."),
    )
    dispatch_mode = models.CharField(
        _("who assigns couriers"), max_length=10, choices=DispatchMode.choices, default=DispatchMode.SELF
    )
    office_phone = models.CharField(
        _("Office phone for couriers"), max_length=32, blank=True,
        help_text=_("Shown to couriers and customers for calls. Empty: the alert phone above is used."),
    )
    office_hours = models.CharField(
        _("Office working hours"), max_length=64, blank=True,
        help_text=_("Shown to customers under the call button, for example 09:00–23:00."),
    )
    max_rider_load = models.PositiveSmallIntegerField(
        _("Orders a courier can carry at once"), default=2,
        help_text=_("Automatic assignment skips couriers with this many orders or more."),
    )
    transfer_enabled = models.BooleanField(_("accept payment by transfer"), default=False)
    transfer_qr = models.ImageField(_("company QR code"), upload_to="config/", blank=True)
    transfer_account = models.CharField(_("wallet / phone number"), max_length=64, blank=True)
    transfer_recipient = models.CharField(_("recipient name"), max_length=120, blank=True)
    transfer_note = models.CharField(
        _("hint for the customer"), max_length=255, blank=True,
        help_text=_("For example: Dushanbe City, Alif - by the single QR."),
    )
    rider_cash_limit = models.DecimalField(
        _("courier cash limit"), max_digits=10, decimal_places=2, null=True, blank=True, validators=non_negative,
        help_text=_("A courier holding this much cash or more cannot take new orders until they hand it in. Empty: off."),
    )
    errand_restaurant = models.ForeignKey(
        "catalog.Restaurant", null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        verbose_name=_("errands merchant"),
        help_text=_("The service merchant (no staff accounts) that carries buy-and-deliver and parcel orders. Empty: errands are off."),
    )
    errand_fee = models.DecimalField(
        _("errand surcharge"), max_digits=10, decimal_places=2, default=0, validators=non_negative,
        help_text=_("Added to the delivery price of a buy-and-deliver order."),
    )
    errand_max_purchase = models.DecimalField(
        _("errand purchase limit"), max_digits=10, decimal_places=2, default=500, validators=non_negative,
        help_text=_("The most a courier pays from their own pocket for one purchase."),
    )

    class Meta:
        verbose_name = _("platform settings")
        verbose_name_plural = _("platform settings")

    def __str__(self):
        return str(_("Platform settings"))

    @classmethod
    def get(cls):
        obj, _created = cls.objects.get_or_create(pk=1)
        return obj


class Zone(models.Model):
    title = models.CharField(_("title"), max_length=100)
    description = models.CharField(_("description"), max_length=255, blank=True)
    area = models.PolygonField(_("area"), geography=True)
    tax = models.DecimalField(_("tax, %"), max_digits=5, decimal_places=2, default=0, validators=percent_validators)
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        verbose_name = _("delivery zone")
        verbose_name_plural = _("delivery zones")

    def __str__(self):
        return self.title


class DeliveryArea(models.Model):
    """A price area (a village, a district) over the dispatch zones: its own delivery fee, free-delivery threshold and runs."""

    title = models.CharField(_("title"), max_length=100)
    area = models.PolygonField(_("area"), geography=True)
    fee = models.DecimalField(_("delivery fee"), max_digits=10, decimal_places=2, validators=non_negative)
    free_delivery_from = models.DecimalField(
        _("free delivery from"), max_digits=10, decimal_places=2, null=True, blank=True, validators=non_negative,
        help_text=_("Items total from which delivery here is free. Empty: the platform setting applies."),
    )
    run_times = models.JSONField(
        _("run times"), default=list, blank=True, validators=[validate_run_times],
        help_text=_('Delivery here only at these times, for example ["09:00", "15:30"]. Empty: any time.'),
    )
    is_active = models.BooleanField(_("active"), default=True)
    sort_order = models.PositiveSmallIntegerField(_("sort order"), default=0)

    class Meta:
        verbose_name = _("delivery area")
        verbose_name_plural = _("delivery areas")
        ordering = ["sort_order", "title"]

    def __str__(self):
        return self.title


class ShopType(models.Model):
    name = models.CharField(_("name"), max_length=60)
    slug = models.SlugField(unique=True)
    image = models.ImageField(upload_to="shop-types/", blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = _("shop type")
        verbose_name_plural = _("shop types")
        ordering = ["sort_order", "name"]

    def __str__(self):
        return self.name


class Cuisine(models.Model):
    name = models.CharField(_("name"), max_length=60, unique=True)
    description = models.CharField(_("description"), max_length=255, blank=True)
    image = models.ImageField(upload_to="cuisines/", blank=True)
    shop_type = models.ForeignKey(ShopType, null=True, blank=True, on_delete=models.SET_NULL)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = _("cuisine")
        verbose_name_plural = _("cuisines")
        ordering = ["name"]

    def __str__(self):
        return self.name


class Banner(models.Model):
    title = models.CharField(_("title"), max_length=120)
    description = models.CharField(_("description"), max_length=255, blank=True)
    action = models.CharField(max_length=60, blank=True, help_text=_("e.g. 'Navigate Specific Restaurant'"))
    screen = models.CharField(max_length=60, blank=True)
    file = models.FileField(upload_to="banners/")
    parameters = models.CharField(max_length=255, blank=True, help_text=_("e.g. a restaurant id"))
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = _("banner")
        verbose_name_plural = _("banners")
        ordering = ["sort_order"]

    def __str__(self):
        return self.title


class Tipping(models.Model):
    tip_variations = models.JSONField(default=list, help_text=_("Suggested tips in TJS, e.g. [0, 5, 10, 15]"))
    enabled = models.BooleanField(default=False)

    class Meta:
        verbose_name = _("tip options")
        verbose_name_plural = _("tip options")

    @classmethod
    def get(cls):
        obj, _created = cls.objects.get_or_create(pk=1, defaults={"tip_variations": [0, 5, 10, 15]})
        return obj


class Section(models.Model):
    """Home-screen rows: 'offers' (with a tag) and named sections listing restaurants."""

    class Kind(models.TextChoices):
        OFFER = "offer", _("Offer")
        SECTION = "section", _("Section")

    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.SECTION)
    name = models.CharField(_("name"), max_length=100)
    tag = models.CharField(max_length=40, blank=True)
    restaurants = models.ManyToManyField("catalog.Restaurant", blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = _("home section")
        verbose_name_plural = _("home sections")

    def __str__(self):
        return self.name


class LegalPage(models.Model):
    """Terms of use and privacy policy, shown by the apps at /terms and /privacy."""

    class Kind(models.TextChoices):
        TERMS = "terms", _("Terms of use")
        PRIVACY = "privacy", _("Privacy policy")

    slug = models.CharField(max_length=20, choices=Kind.choices, unique=True)
    title = models.CharField(max_length=200)
    body = models.TextField(help_text=_("Plain text. A blank line starts a new paragraph."))
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("legal page")
        verbose_name_plural = _("legal pages")

    def __str__(self):
        return self.title


class FunnelDay(models.Model):
    """Visits to the customer app per day and step (apps/core/funnel.py). No users, devices or addresses."""

    day = models.DateField(_("day"), unique=True)
    opened = models.PositiveIntegerField(_("opened the app"), default=0)
    merchant = models.PositiveIntegerField(_("opened a merchant"), default=0)
    added = models.PositiveIntegerField(_("added to the cart"), default=0)
    cart = models.PositiveIntegerField(_("opened the cart"), default=0)
    sign_in = models.PositiveIntegerField(_("saw the sign-in"), default=0)
    checkout = models.PositiveIntegerField(_("opened the checkout"), default=0)
    ordered = models.PositiveIntegerField(_("ordered"), default=0)

    class Meta:
        verbose_name = _("steps to an order")
        verbose_name_plural = _("steps to an order")
        ordering = ["-day"]

    def __str__(self):
        return str(self.day)
