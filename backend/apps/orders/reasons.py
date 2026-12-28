"""Why an order was cancelled, as a code each client shows in its own language.

The apps send `reason` as text in the language of whoever tapped, so the fixed texts are recognised here.
`reason` itself stays as it is for installed apps.
"""
from .models import OrderStatus

_TEXTS = {
    # services.customer_cancel and deactivate_account
    "CANCELLED_BY_CUSTOMER": ("cancelled by customer", "account deleted by customer"),
    # store app "Decline reason: …" (apps/store/languages), office app presets (apps/admin/languages)
    "NO_PRODUCTS": (
        "Required products are unavailable", "Нет нужных продуктов", "Маҳсулоти лозимӣ нест",
        "Out of stock", "Нет в наличии", "Дар анбор нест",
    ),
    "TOO_BUSY": ("Too many orders right now", "Слишком много заказов", "Фармоишҳо хеле зиёданд"),
    "CLOSING": ("We are closing", "Закрываемся", "Мо мебандем"),
    "CLOSED": ("Merchant is closed", "Заведение закрыто", "Муассиса баста аст"),
    "CUSTOMER_REQUEST": ("Customer's request", "Просьба клиента", "Хоҳиши муштарӣ"),
    # no reason was given: "other" in the store app, the fixed texts of the admin site actions
    "OTHER": ("Other reason", "Другое", "Дигар", "cancelled by operator", "Заведение не может принять заказ"),
}
_CODES = {text.casefold(): code for code, texts in _TEXTS.items() for text in texts}


def reason_code(order) -> str | None:
    """None for an order that is not cancelled and for a free text."""
    if order.order_status not in (OrderStatus.CANCELLED, OrderStatus.CANCELLEDBYREST):
        return None
    return _CODES.get(order.reason.strip().casefold())
