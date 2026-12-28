"""Ready-made office roles (permission groups), created after every migrate.

Give a staff member a role in Users: tick "staff status" and pick the group.
Superusers see everything. Groups are only added to: permissions the office
added by hand are kept.
"""
from django.contrib.auth.models import Group, Permission

V, C, A, D = "view", "change", "add", "delete"

ROLES = {
    # orders and couriers during the shift
    "Диспетчер": {
        "orders.order": [V, C, A], "orders.orderevent": [V], "orders.chatmessage": [V], "orders.orderchange": [V, A],
        "delivery.rider": [V, C], "delivery.officemessage": [V, A], "catalog.restaurant": [V, C], "accounts.user": [V],
        "support.supportticket": [V, C], "support.ticketmessage": [V, A], "orders.rating": [V],
    },
    # money: cash from couriers, payouts, refunds, the money report
    "Бухгалтер": {
        "orders.order": [V], "orders.refund": [V, A], "delivery.cashhandin": [V, A],
        "delivery.withdrawrequest": [V, C], "delivery.rider": [V], "catalog.restaurant": [V],
        "core.configuration": [V],
    },
    # customer complaints and reviews
    "Поддержка": {
        "support.supportticket": [V, C], "support.ticketmessage": [V, A, C], "orders.order": [V],
        "orders.chatmessage": [V], "orders.orderchange": [V], "orders.refund": [V, A], "catalog.review": [V, C], "accounts.user": [V, C],
        "orders.rating": [V, C],
    },
    # merchants, menus, promotions, home screen
    "Контент-менеджер": {
        **{f"catalog.{m}": [V, A, C, D] for m in
           ("restaurant", "category", "subcategory", "food", "variation", "addon", "option", "coupon")},
        **{f"core.{m}": [V, A, C, D] for m in ("banner", "section", "cuisine", "shoptype")},
        "catalog.review": [V, C],
    },
}

REPORT_PERMISSION = "delivery.view_cashhandin"  # who may open the money report


def ensure_roles(**_kwargs):
    for name, models in ROLES.items():
        group, _ = Group.objects.get_or_create(name=name)
        for model, actions in models.items():
            app, model_name = model.split(".")
            perms = Permission.objects.filter(content_type__app_label=app,
                                              codename__in=[f"{a}_{model_name}" for a in actions])
            group.permissions.add(*perms)
