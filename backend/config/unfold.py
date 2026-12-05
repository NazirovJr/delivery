"""django-unfold settings for the back office."""
from django.utils.translation import gettext_lazy as _

UNFOLD = {
    "SITE_TITLE": "Dastras",
    "SITE_HEADER": "Dastras",
    "SITE_SYMBOL": "local_shipping",
    "SHOW_LANGUAGES": True,
    "SIDEBAR": {"show_search": True, "show_all_applications": True},
    "ENVIRONMENT": None,
    "LOGIN": {},
    "STYLES": [],
    "SCRIPTS": [],
    "COLORS": {},
    "DASHBOARD_CALLBACK": "apps.core.dashboard.dashboard_callback",
    "EXTENSIONS": {"modeltranslation": {"flags": {"ru": "RU", "tg": "TJ"}}},
}
_ = _
