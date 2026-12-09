from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _


class SupportTicket(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", _("Open")
        IN_PROGRESS = "inProgress", _("In progress")
        CLOSED = "closed", _("Closed")

    class AuthorRole(models.TextChoices):
        CUSTOMER = "CUSTOMER", _("Customer")
        RIDER = "RIDER", _("Courier")
        MERCHANT = "MERCHANT", _("Merchant")

    class About(models.TextChoices):
        RESTAURANT = "RESTAURANT", _("Merchant")
        RIDER = "RIDER", _("Courier")
        CUSTOMER = "CUSTOMER", _("Customer")
        PLATFORM = "PLATFORM", _("Platform")

    class Complaint(models.TextChoices):
        """Codes of `category` for complaints; older tickets keep a free-form category."""
        RUDE = "RUDE", _("Rudeness")
        LATE = "LATE", _("Lateness")
        ITEMS = "ITEMS", _("Wrong or incomplete order")
        MONEY = "MONEY", _("Money or change")
        NO_SHOW = "NO_SHOW", _("Did not show up or answer")
        UNSAFE = "UNSAFE", _("Unsafe behaviour")
        OTHER = "OTHER", _("Other")

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tickets")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=60, blank=True)
    # A complaint is a ticket with `about` set; `user` is its author
    author_role = models.CharField(max_length=10, choices=AuthorRole.choices, default=AuthorRole.CUSTOMER)
    restaurant = models.ForeignKey("catalog.Restaurant", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    about = models.CharField(max_length=10, choices=About.choices, blank=True)
    about_restaurant = models.ForeignKey("catalog.Restaurant", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    about_rider = models.ForeignKey("delivery.Rider", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    about_customer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    resolution = models.TextField(blank=True)
    handled_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    closed_at = models.DateTimeField(null=True, blank=True)
    order = models.ForeignKey("orders.Order", null=True, blank=True, on_delete=models.SET_NULL)
    other_details = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("support ticket")
        verbose_name_plural = _("support tickets")
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title


class TicketMessage(models.Model):
    class SenderType(models.TextChoices):
        USER = "user", _("Customer")
        ADMIN = "admin", _("Support")

    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    sender_type = models.CharField(max_length=8, choices=SenderType.choices)
    content = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.ticket_id}/{self.sender_type}"
