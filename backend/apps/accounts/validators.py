import re

from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _

_PHONE_CHARS = re.compile(r"[\s(]*\+?[\d\s()\-]+")


def looks_like_phone(username: str) -> bool:
    return bool(_PHONE_CHARS.fullmatch(username)) and sum(c.isdigit() for c in username) >= 9


def validate_staff_login(username: str) -> None:
    """A customer's login is their phone number, so nobody else may take one as a login."""
    if looks_like_phone(username):
        raise ValidationError(_("A login cannot be a phone number. Choose another one."))
