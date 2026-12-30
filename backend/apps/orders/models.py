import math
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.gis.db import models
from django.core.validators import MaxValueValidator, MinValueValidator
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from django_fsm import FSMField, FSMModelMixin, transition

from apps.core.utils import haversine_km


class OrderStatus(models.TextChoices):
    # Values are the strings the Enatega apps compare against.
    PENDING = "PENDING", _("Placed, waiting for merchant")
    ACCEPTED = "ACCEPTED", _("Accepted by merchant")
    ASSIGNED = "ASSIGNED", _("Courier assigned")
    PICKED = "PICKED", _("Picked up")
    DELIVERED = "DELIVERED", _("Delivered")
    CANCELLED = "CANCELLED", _("Cancelled")
    CANCELLEDBYREST = "CANCELLEDBYREST", _("Rejected by merchant")


ACTIVE_STATUSES = [OrderStatus.PENDING, OrderStatus.ACCEPTED, OrderStatus.ASSIGNED, OrderStatus.PICKED]
RELEASE_MARGIN = timedelta(minutes=15)  # a scheduled order goes to couriers this long before the merchant's delivery time
RIDE_KMH = 20  # average courier speed in the city, for the arrival estimate
RIDE_BUFFER_MIN = 5  # handover at the store and at the door
HELD = models.Q(scheduled_for__isnull=False, released_at__isnull=True)  # scheduled orders not yet offered to couriers
CLOSED_STATUSES = [OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.CANCELLEDBYREST]


class PaymentMethod(models.TextChoices):
    COD = "COD", _("Cash on delivery")
    TRANSFER = "TRANSFER", _("Transfer")


class PaymentStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending")
    PAID = "PAID", _("Paid")


class OrderSource(models.TextChoices):
    APP = "APP", _("Customer app")
    OFFICE = "OFFICE", _("Office, by phone")


class OrderKind(models.TextChoices):
    FOOD = "FOOD", _("Food")
    SHOPPING = "SHOPPING", _("Buy and deliver")
    PARCEL = "PARCEL", _("Parcel")


class ErrandPayer(models.TextChoices):
    SENDER = "SENDER", _("Sender")
    RECIPIENT = "RECIPIENT", _("Recipient")


class Order(FSMModelMixin, models.Model):
    """One customer order from one merchant. Money in TJS with 2 decimals."""

    order_id = models.CharField(_("order number"), max_length=20, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders")
    restaurant = models.ForeignKey("catalog.Restaurant", on_delete=models.PROTECT, related_name="orders")
    zone = models.ForeignKey("core.Zone", on_delete=models.PROTECT, related_name="orders")
    rider = models.ForeignKey(
        "delivery.Rider", null=True, blank=True, on_delete=models.PROTECT, related_name="orders"
    )
    # Address snapshot (the customer may edit or delete the saved address later)
    delivery_address = models.CharField(max_length=255)
    delivery_details = models.CharField(max_length=255, blank=True)
    delivery_label = models.CharField(max_length=60, blank=True)
    delivery_location = models.PointField(geography=True)
    # The note of the saved address at the time of ordering (a new recording is a new row)
    delivery_voice = models.ForeignKey("accounts.VoiceNote", null=True, blank=True, on_delete=models.SET_NULL,
                                       related_name="orders")

    # Someone else receives the order (a relative abroad orders for parents); blank when the customer does
    recipient_name = models.CharField(max_length=120, blank=True)
    recipient_phone = models.CharField(max_length=20, blank=True)
    source = models.CharField(max_length=10, choices=OrderSource.choices, default=OrderSource.APP)
    placed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        verbose_name=_("placed by"), help_text=_("The office employee who took the order by phone."),
    )

    # Errands (buy-and-deliver, parcel): a list or description instead of menu items, and a pickup point
    kind = models.CharField(max_length=10, choices=OrderKind.choices, default=OrderKind.FOOD)
    errand_details = models.TextField(blank=True)
    pickup_address = models.CharField(max_length=255, blank=True)
    pickup_location = models.PointField(geography=True, null=True, blank=True)
    errand_budget = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)  # the customer's estimate
    purchase_amount = models.DecimalField(_("purchase amount"), max_digits=12, decimal_places=2, null=True, blank=True,
                                          help_text=_("What the courier paid for the purchase from their own money."))
    payer = models.CharField(max_length=10, choices=ErrandPayer.choices, blank=True)

    payment_method = models.CharField(max_length=10, choices=PaymentMethod.choices, default=PaymentMethod.COD)
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    items_total = models.DecimalField(max_digits=12, decimal_places=2)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    delivery_charges = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    # Delivery the platform paid for the customer (free delivery); the courier still earns on charges + subsidy
    delivery_subsidy = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    own_delivery = models.BooleanField(_("delivered by the merchant"), default=False)
    delivery_area = models.ForeignKey("core.DeliveryArea", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    tipping = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    taxation_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    order_amount = models.DecimalField(_("total to collect"), max_digits=12, decimal_places=2)
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    commission_rate = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, validators=[MinValueValidator(0), MaxValueValidator(100)]
    )
    coupon = models.ForeignKey("catalog.Coupon", null=True, blank=True, on_delete=models.SET_NULL)

    order_status = FSMField(default=OrderStatus.PENDING, choices=OrderStatus.choices, protected=True)
    is_picked_up = models.BooleanField(_("customer collects"), default=False)
    instructions = models.TextField(blank=True)
    reason = models.CharField(_("cancel reason"), max_length=255, blank=True)

    order_date = models.DateTimeField(default=timezone.now)
    expected_time = models.DateTimeField(null=True, blank=True)
    preparation_time = models.DateTimeField(null=True, blank=True)
    completion_time = models.DateTimeField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    assigned_at = models.DateTimeField(null=True, blank=True)
    picked_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    ready_at = models.DateTimeField(null=True, blank=True)
    scheduled_for = models.DateTimeField(_("deliver at"), null=True, blank=True, db_index=True)
    # When a scheduled order went to the couriers; empty for it until then, and always for ordinary orders
    released_at = models.DateTimeField(null=True, blank=True, editable=False)
    arrived_at = models.DateTimeField(null=True, blank=True)
    no_answer_at = models.DateTimeField(null=True, blank=True)
    # Couriers who gave this order back: not offered it again, but may still take it by hand
    declined_riders = models.ManyToManyField("delivery.Rider", blank=True, related_name="declined_orders")
    # Client-generated per checkout attempt, so a double tap or retry returns the same order
    idempotency_key = models.CharField(max_length=64, null=True, blank=True)
    # Bookkeeping for the timed reminders (apps.orders.tasks), so a repeated or recovered task never double-sends
    merchant_sms_sent_at = models.DateTimeField(null=True, blank=True, editable=False)
    recipient_sms_sent_at = models.DateTimeField(null=True, blank=True, editable=False)
    unassigned_alerts = models.PositiveSmallIntegerField(default=0, editable=False)
    unassigned_alert_at = models.DateTimeField(null=True, blank=True, editable=False)
    unaccepted_alert_at = models.DateTimeField(null=True, blank=True, editable=False)
    office_reminders = models.PositiveSmallIntegerField(default=0, editable=False)  # repeats sent while the office has not accepted
    office_reminded_at = models.DateTimeField(null=True, blank=True, editable=False)
    scheduled_alert_at = models.DateTimeField(null=True, blank=True, editable=False)
    is_ringed = models.BooleanField(default=True)
    is_rider_ringed = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("order")
        verbose_name_plural = _("orders")
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["order_status", "zone"]),
            models.Index(fields=["rider", "order_status"], name="order_rider_status_idx"),
            models.Index(fields=["restaurant", "order_status", "-created_at"], name="order_rest_status_created_idx"),
            models.Index(fields=["user", "-created_at"], name="order_user_created_idx"),
            models.Index(fields=["delivered_at"], name="order_delivered_at_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "idempotency_key"],
                condition=models.Q(idempotency_key__isnull=False),
                name="order_user_idempotency_key_uniq",
            ),
        ]

    def __str__(self):
        return self.order_id

    @property
    def amount_to_collect(self):
        """What the courier takes from the customer: the delivery plus what they paid out for the purchase."""
        return self.order_amount + (self.purchase_amount or 0)

    @property
    def paid_by_transfer(self):
        """A transfer to the company is marked and not rejected."""
        try:
            return self.transfer.status != TransferPayment.Status.REJECTED
        except TransferPayment.DoesNotExist:
            return False

    @property
    def cash_due(self):
        """Cash the customer still has to hand over: a transfer covers its recorded sum, never a purchase made later."""
        if self.paid_by_transfer:
            return max(self.amount_to_collect - self.transfer.amount, Decimal(0))
        return Decimal(0) if self.payment_status == PaymentStatus.PAID else self.amount_to_collect

    @property
    def is_errand(self):
        return self.kind != OrderKind.FOOD

    @property
    def office_accepts(self):
        """No store app will accept it: an errand, or a merchant without staff."""
        return self.is_errand or self.restaurant.office_run

    @property
    def is_active(self):
        return self.order_status in ACTIVE_STATUSES

    @property
    def release_at(self):
        """When a scheduled order goes to the couriers: the merchant's delivery time and a margin before the due time."""
        if self.scheduled_for is None:
            return None
        return self.scheduled_for - timedelta(minutes=self.restaurant.delivery_time) - RELEASE_MARGIN

    @property
    def is_held(self):
        """A scheduled order that is not yet offered to couriers."""
        return self.scheduled_for is not None and self.released_at is None and self.release_at > timezone.now()

    @property
    def ride_time(self):
        """Store-to-customer ride: straight-line distance at city speed plus a fixed handover buffer."""
        if self.is_picked_up:
            return timedelta(0)  # the customer collects: no ride
        if self.delivery_location is None or self.restaurant.location is None:
            return timedelta(minutes=RIDE_BUFFER_MIN)
        km = haversine_km(self.restaurant.location, self.delivery_location)
        return timedelta(minutes=RIDE_BUFFER_MIN + math.ceil(km / RIDE_KMH * 60))

    def reestimate_arrival(self, start):
        """The courier leaves at `start` (ready or pickup): arrival is then start plus the ride. A scheduled order keeps its due time."""
        if self.scheduled_for is None:
            self.completion_time = start + self.ride_time

    # --- state machine (django-fsm-2). Callers save() and log the event. ---
    @transition(order_status, source=OrderStatus.PENDING, target=OrderStatus.ACCEPTED)
    def accept(self, minutes):
        now = timezone.now()
        self.accepted_at = now
        if self.scheduled_for is not None:
            self.preparation_time = max(now, self.scheduled_for - timezone.timedelta(minutes=self.restaurant.delivery_time))
            self.completion_time = self.scheduled_for
            if self.release_at <= now:
                self.released_at = now  # accepted late: dispatched like an ordinary order
        else:
            self.preparation_time = now + timezone.timedelta(minutes=minutes)
            self.completion_time = self.preparation_time + self.ride_time
        self.expected_time = self.completion_time

    @transition(order_status, source=[OrderStatus.ACCEPTED], target=OrderStatus.ASSIGNED)
    def assign(self, rider):
        self.rider = rider
        self.assigned_at = timezone.now()

    @transition(order_status, source=OrderStatus.ASSIGNED, target=OrderStatus.ACCEPTED)
    def unassign(self):
        self.rider = None
        self.assigned_at = None

    @transition(
        order_status,
        source=[OrderStatus.ACCEPTED, OrderStatus.ASSIGNED],
        target=OrderStatus.PICKED,
        conditions=[lambda o: o.is_picked_up or o.own_delivery or o.rider_id is not None],  # delivery needs a courier
    )
    def pick(self):
        self.picked_at = timezone.now()
        self.reestimate_arrival(self.picked_at)

    @transition(order_status, source=[OrderStatus.PICKED, OrderStatus.ACCEPTED], target=OrderStatus.DELIVERED)
    def deliver(self):
        self.delivered_at = timezone.now()
        self.completion_time = self.delivered_at
        self.paid_amount = self.order_amount
        self.payment_status = PaymentStatus.PAID

    @transition(order_status, source=OrderStatus.PENDING, target=OrderStatus.CANCELLEDBYREST)
    def reject(self, reason):
        self.reason = reason
        self.cancelled_at = timezone.now()

    @transition(
        order_status,
        source=[OrderStatus.PENDING, OrderStatus.ACCEPTED, OrderStatus.ASSIGNED, OrderStatus.PICKED],
        target=OrderStatus.CANCELLED,
    )
    def cancel(self, reason=""):
        self.reason = reason
        self.cancelled_at = timezone.now()


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    food = models.ForeignKey("catalog.Food", null=True, on_delete=models.SET_NULL)
    title = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    image = models.CharField(max_length=255, blank=True)
    quantity = models.PositiveSmallIntegerField()
    # Snapshots at order time: {"_id", "title", "price", "discounted"}; money as Decimal strings ("0.10"),
    # rows from before may hold floats: readers accept both.
    variation = models.JSONField()
    # [{"_id", "title", "description", "quantityMinimum", "quantityMaximum",
    #   "options": [{"_id", "title", "description", "price"}]}]; price as above
    addons = models.JSONField(default=list)
    special_instructions = models.CharField(max_length=255, blank=True)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]


class OrderEvent(models.Model):
    """Every status change: who, when, from where. Audit trail and push source."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    status = models.CharField(max_length=20)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class ChatMessage(models.Model):
    """Customer-courier chat about one order."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="chat")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    message = models.TextField(blank=True)
    image = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["order", "created_at"], name="chat_order_created_idx")]


class Refund(models.Model):
    """Money the office gave back to a customer after delivery (complaint, missing item).

    Cash only: the office pays the customer in cash or by transfer and records it
    here. 'Charged to merchant' lowers what the merchant is owed; 'platform' is
    the platform's own cost. Shown in the money report and the merchant wallet.
    """

    class ChargedTo(models.TextChoices):
        MERCHANT = "merchant", _("Merchant")
        PLATFORM = "platform", _("Platform")

    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="refunds", verbose_name=_("order"))
    amount = models.DecimalField(_("amount, TJS"), max_digits=12, decimal_places=2)
    reason = models.CharField(_("reason"), max_length=255)
    charged_to = models.CharField(_("who pays"), max_length=10, choices=ChargedTo.choices, default=ChargedTo.MERCHANT)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   verbose_name=_("recorded by"))
    created_at = models.DateTimeField(_("date"), auto_now_add=True)

    class Meta:
        verbose_name = _("refund")
        verbose_name_plural = _("refunds")
        ordering = ["-created_at"]
        constraints = [models.CheckConstraint(condition=models.Q(amount__gt=0), name="refund_amount_positive")]

    def __str__(self):
        return f"{self.order} −{self.amount}"

    def clean(self):
        # Inside the admin's transaction the order lock is held until the refund is saved.
        if self.order_id:
            self._validate_against_order()

    def _validate_against_order(self):
        """Under a lock on the order: delivered, and refunds so far + this one <= what the customer paid (order_amount)."""
        from django.core.exceptions import ValidationError
        from django.db.models import Sum

        order = Order.objects.select_for_update().get(pk=self.order_id)
        if order.order_status != OrderStatus.DELIVERED:
            raise ValidationError(_("Only a delivered order can be refunded. Cancel an order that is not delivered."))
        if self.amount is None:
            return
        done = Refund.objects.filter(order=order).exclude(pk=self.pk).aggregate(s=Sum("amount"))["s"] or 0
        if self.amount <= 0 or done + self.amount > order.order_amount:
            raise ValidationError(_("The refund must be more than 0 and not more than the order total."))

    def save(self, *args, **kwargs):
        from django.db import transaction

        from apps.delivery.wallet import record_refund

        if self._state.adding:
            with transaction.atomic():
                self._validate_against_order()
                super().save(*args, **kwargs)
                record_refund(self)
            return
        return super().save(*args, **kwargs)


class Rating(models.Model):
    """One participant's grade of another on a delivered order (the customer's grade of the merchant is catalog.Review)."""

    class Role(models.TextChoices):
        CUSTOMER = "CUSTOMER", _("Customer")
        RIDER = "RIDER", _("Courier")
        MERCHANT = "MERCHANT", _("Merchant")

    class Target(models.TextChoices):
        RESTAURANT = "RESTAURANT", _("Merchant")
        RIDER = "RIDER", _("Courier")
        CUSTOMER = "CUSTOMER", _("Customer")

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="ratings")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    author_role = models.CharField(max_length=10, choices=Role.choices)
    target = models.CharField(max_length=10, choices=Target.choices)
    # exactly one of these is set, as `target` says
    restaurant = models.ForeignKey("catalog.Restaurant", null=True, blank=True, on_delete=models.CASCADE, related_name="courier_ratings")
    rider = models.ForeignKey("delivery.Rider", null=True, blank=True, on_delete=models.CASCADE, related_name="ratings")
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="ratings_received")
    stars = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    comment = models.CharField(max_length=500, blank=True)
    is_active = models.BooleanField(_("shown"), default=True, help_text=_("Untick to hide the rating from the totals."))
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("rating")
        verbose_name_plural = _("ratings")
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(fields=["order", "author_role", "target"], name="rating_once_per_direction"),
        ]
        indexes = [
            models.Index(fields=["rider", "is_active"], name="rating_rider_idx"),
            models.Index(fields=["customer", "is_active"], name="rating_customer_idx"),
            models.Index(fields=["restaurant", "is_active"], name="rating_restaurant_idx"),
        ]

    def __str__(self):
        return f"{self.order_id} {self.author_role}->{self.target}: {self.stars}"


class TransferPayment(models.Model):
    """Payment of an order by wallet transfer to the company: marked by the courier or the office, checked by the office."""

    class Status(models.TextChoices):
        PENDING = "PENDING", _("To check")
        CONFIRMED = "CONFIRMED", _("Confirmed")
        REJECTED = "REJECTED", _("Rejected")

    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="transfer", verbose_name=_("order"))
    amount = models.DecimalField(_("amount, TJS"), max_digits=12, decimal_places=2)
    status = models.CharField(_("status"), max_length=10, choices=Status.choices, default=Status.PENDING)
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    rider = models.ForeignKey("delivery.Rider", null=True, blank=True, on_delete=models.SET_NULL, related_name="transfers",
                              verbose_name=_("courier"))
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    note = models.CharField(_("note"), max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("transfer payment")
        verbose_name_plural = _("transfer payments")
        ordering = ["-created_at", "-pk"]

    def __str__(self):
        return f"{self.order_id} {self.amount} {self.status}"


class OrderChange(models.Model):
    """A replacement, removal or extra cost offered to the customer, who accepts or declines it in the app."""

    class Kind(models.TextChoices):
        REPLACE = "REPLACE", _("Replacement")
        REMOVE = "REMOVE", _("Removal")
        EXTRA_COST = "EXTRA_COST", _("Extra cost")

    class Status(models.TextChoices):
        PENDING = "PENDING", _("Waiting for the customer")
        ACCEPTED = "ACCEPTED", _("Accepted by the customer")
        DECLINED = "DECLINED", _("Declined by the customer")
        CANCELLED = "CANCELLED", _("Withdrawn")

    class Asker(models.TextChoices):
        RIDER = "RIDER", _("Courier")
        MERCHANT = "MERCHANT", _("Merchant")
        OFFICE = "OFFICE", _("Office")

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="changes", verbose_name=_("order"))
    kind = models.CharField(_("change"), max_length=10, choices=Kind.choices)
    line = models.ForeignKey(OrderItem, null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
                             verbose_name=_("item"))
    # what the line was: it is deleted when the change is accepted
    line_title = models.CharField(max_length=170, blank=True)
    line_total = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    text = models.CharField(_("what is offered"), max_length=150, blank=True)
    # REPLACE: the price of the whole new line; EXTRA_COST: the sum added; REMOVE: empty
    amount = models.DecimalField(_("price or extra, TJS"), max_digits=12, decimal_places=2, null=True, blank=True)
    status = models.CharField(_("status"), max_length=10, choices=Status.choices, default=Status.PENDING)
    asked_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name="+", verbose_name=_("offered by"))
    asked_role = models.CharField(max_length=10, choices=Asker.choices)
    created_at = models.DateTimeField(_("date"), auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = _("change to confirm")
        verbose_name_plural = _("changes to confirm")
        ordering = ["created_at", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["order"], condition=models.Q(status="PENDING"),
                                    name="orderchange_one_pending"),
        ]

    def __str__(self):
        return f"{self.kind} {self.text or self.line_title}"
