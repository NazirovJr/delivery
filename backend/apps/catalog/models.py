from django.conf import settings
from django.contrib.gis.db import models
from django.core.exceptions import ValidationError
from django.db.models import Avg, Count
from django.db.models.signals import m2m_changed
from django.dispatch import receiver
from django.utils.translation import gettext_lazy as _

from apps.core.validators import (
    non_negative,
    percent_validators,
    validate_details,
    validate_opening_times,
)

DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]


def default_opening_times():
    return [{"day": d, "times": [{"startTime": ["09", "00"], "endTime": ["22", "00"]}]} for d in DAYS]


class Restaurant(models.Model):
    """A merchant: restaurant or shop. Called 'restaurant' and 'store' in the Enatega apps."""

    name = models.CharField(_("name"), max_length=120)
    slug = models.SlugField(unique=True)
    order_prefix = models.CharField(_("order number prefix"), max_length=6, default="DS")
    image = models.ImageField(_("cover image"), upload_to="restaurants/", blank=True)
    logo = models.ImageField(_("logo"), upload_to="restaurants/logos/", blank=True)
    address = models.CharField(_("address"), max_length=255)
    location = models.PointField(_("location"), geography=True)
    zone = models.ForeignKey("core.Zone", on_delete=models.PROTECT, related_name="restaurants", verbose_name=_("zone"))
    phone = models.CharField(_("phone"), max_length=32, blank=True)
    shop_type = models.ForeignKey(
        "core.ShopType", null=True, blank=True, on_delete=models.SET_NULL, verbose_name=_("shop type")
    )
    cuisines = models.ManyToManyField("core.Cuisine", blank=True, verbose_name=_("cuisines"))
    tags = models.JSONField(default=list, blank=True)
    delivery_time = models.PositiveSmallIntegerField(_("typical delivery time, min"), default=30)
    minimum_order = models.DecimalField(
        _("minimum order, TJS"), max_digits=10, decimal_places=2, default=0, validators=non_negative
    )
    tax = models.DecimalField(_("tax, %"), max_digits=5, decimal_places=2, default=0, validators=percent_validators)
    commission_rate = models.DecimalField(
        _("platform commission, %"), max_digits=5, decimal_places=2, null=True, blank=True,
        validators=percent_validators, help_text=_("Empty = platform default."),
    )
    order_seq = models.PositiveIntegerField(_("last order number"), default=0, editable=False)
    opening_times = models.JSONField(_("opening hours"), default=default_opening_times)
    is_available = models.BooleanField(_("taking orders now"), default=True)
    is_active = models.BooleanField(_("approved and visible"), default=False)
    business_details = models.JSONField(_("bank details"), default=dict, blank=True)
    staff = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="restaurants", verbose_name=_("staff accounts")
    )
    owners = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="owned_restaurants", verbose_name=_("owners"),
        help_text=_("Staff accounts that see money and change prices, menu and staff."),
    )
    own_delivery = models.BooleanField(_("delivers with its own couriers"), default=False)
    own_delivery_fee = models.DecimalField(
        _("own delivery fee, TJS"), max_digits=10, decimal_places=2, null=True, blank=True,
        validators=non_negative, help_text=_("Empty = the platform's delivery price."),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        verbose_name=_("created by"),
    )
    notification_token = models.CharField(max_length=255, blank=True)
    enable_notification = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("merchant")
        verbose_name_plural = _("merchants")
        ordering = ["name"]

    def __str__(self):
        return self.name

    def clean(self):
        errors = {}
        for field, check in (("opening_times", validate_opening_times), ("business_details", validate_details)):
            try:
                check(getattr(self, field))
            except ValidationError as e:
                errors[field] = e
        if errors:
            raise ValidationError(errors)

    def is_owner(self, user):
        return self.owners.filter(pk=user.pk).exists()

    @property
    def office_run(self):
        """No staff account: nobody can accept its orders in the store app, the office does."""
        return not self.staff.exists()

    @property
    def effective_commission(self):
        if self.commission_rate is not None:
            return self.commission_rate
        from apps.core.models import Configuration

        return Configuration.get().default_commission_rate

    def review_stats(self):
        agg = self.reviews.filter(is_active=True).aggregate(avg=Avg("rating"), n=Count("id"))
        return float(agg["avg"] or 0), agg["n"]


class Category(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="categories")
    title = models.CharField(_("title"), max_length=100)
    image = models.ImageField(upload_to="categories/", blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = _("menu category")
        verbose_name_plural = _("menu categories")
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.title


class SubCategory(models.Model):
    parent = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="sub_categories")
    title = models.CharField(_("title"), max_length=100)

    class Meta:
        verbose_name = _("subcategory")
        verbose_name_plural = _("subcategories")

    def __str__(self):
        return self.title


class Option(models.Model):
    """One choice inside an add-on group, e.g. 'Extra cheese +5'."""

    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="options")
    title = models.CharField(_("title"), max_length=100)
    description = models.CharField(_("description"), max_length=255, blank=True)
    price = models.DecimalField(_("price"), max_digits=10, decimal_places=2, default=0, validators=non_negative)

    class Meta:
        verbose_name = _("add-on option")
        verbose_name_plural = _("add-on options")

    def __str__(self):
        return f"{self.title} (+{self.price})"


class Addon(models.Model):
    """A group of options with min/max picks, e.g. 'Sauces (choose up to 2)'."""

    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="addons")
    title = models.CharField(_("title"), max_length=100)
    description = models.CharField(_("description"), max_length=255, blank=True)
    quantity_minimum = models.PositiveSmallIntegerField(default=0)
    quantity_maximum = models.PositiveSmallIntegerField(default=1)
    options = models.ManyToManyField(Option, related_name="addons")

    class Meta:
        verbose_name = _("add-on group")
        verbose_name_plural = _("add-on groups")

    def __str__(self):
        return self.title


class Food(models.Model):
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="foods")
    sub_category = models.ForeignKey(SubCategory, null=True, blank=True, on_delete=models.SET_NULL)
    title = models.CharField(_("title"), max_length=150)
    description = models.TextField(_("description"), blank=True)
    image = models.ImageField(_("image"), upload_to="foods/", blank=True)
    is_active = models.BooleanField(_("on the menu"), default=True)
    is_out_of_stock = models.BooleanField(_("out of stock"), default=False)
    is_popular = models.BooleanField(_("popular"), default=False)
    sort_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("menu item")
        verbose_name_plural = _("menu items")
        ordering = ["sort_order", "id"]

    def __str__(self):
        return self.title

    @property
    def restaurant(self):
        return self.category.restaurant


class Variation(models.Model):
    """A size/price option of a menu item. Every item has at least one."""

    food = models.ForeignKey(Food, on_delete=models.CASCADE, related_name="variations")
    title = models.CharField(_("title"), max_length=100, default="")
    price = models.DecimalField(_("price"), max_digits=10, decimal_places=2, validators=non_negative)
    discounted = models.DecimalField(
        _("price before discount"), max_digits=10, decimal_places=2, null=True, blank=True, validators=non_negative,
        help_text=_("Optional crossed-out price shown in the app."),
    )
    addons = models.ManyToManyField(Addon, blank=True, related_name="variations")
    is_out_of_stock = models.BooleanField(default=False)

    class Meta:
        verbose_name = _("price option")
        verbose_name_plural = _("price options")
        ordering = ["id"]

    def __str__(self):
        return f"{self.food}: {self.title} {self.price}"


class Coupon(models.Model):
    title = models.CharField(_("code"), max_length=40, unique=True)
    discount = models.DecimalField(_("discount, %"), max_digits=5, decimal_places=2, validators=percent_validators)
    enabled = models.BooleanField(default=True)
    restaurant = models.ForeignKey(
        Restaurant, null=True, blank=True, on_delete=models.CASCADE, related_name="coupons",
        help_text=_("Empty = valid at every merchant."),
    )
    valid_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = _("coupon")
        verbose_name_plural = _("coupons")

    def __str__(self):
        return self.title


class Review(models.Model):
    order = models.OneToOneField("orders.Order", on_delete=models.CASCADE, related_name="review")
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="reviews")
    rating = models.PositiveSmallIntegerField()
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("review")
        verbose_name_plural = _("reviews")
        ordering = ["-created_at"]


@receiver(m2m_changed, sender=Restaurant.staff.through)
def _staff_left(sender, instance, action, pk_set, reverse, **kwargs):
    """Someone taken off the staff stops being an owner."""
    if action not in ("post_remove", "post_clear"):
        return
    rows = Restaurant.owners.through.objects
    if reverse:  # user.restaurants.remove(...)
        rows = rows.filter(user_id=instance.pk, **({"restaurant_id__in": pk_set} if pk_set else {}))
    else:
        rows = rows.filter(restaurant_id=instance.pk, **({"user_id__in": pk_set} if pk_set else {}))
    rows.delete()


@receiver(m2m_changed, sender=Restaurant.staff.through)
def _first_staff_owns(sender, instance, action, pk_set, reverse, **kwargs):
    """A merchant without an owner makes whoever joins its staff first the owner."""
    if action != "post_add":
        return
    pairs = [(pk, instance.pk) for pk in pk_set] if reverse else [(instance.pk, u) for u in sorted(pk_set)]
    for restaurant_id, user_id in pairs:
        through = Restaurant.owners.through.objects
        if not through.filter(restaurant_id=restaurant_id).exists():
            through.create(restaurant_id=restaurant_id, user_id=user_id)


@receiver(m2m_changed, sender=Restaurant.owners.through)
def _owner_must_be_staff(sender, instance, action, pk_set, reverse, **kwargs):
    if action != "pre_add" or reverse:
        return
    if instance.staff.filter(pk__in=pk_set).count() != len(pk_set):
        raise ValidationError(_("An owner must be on the staff."))
