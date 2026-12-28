"""Phone sign-in codes: send, rate-limit, verify."""
import hashlib
import hmac
import secrets

import phonenumbers
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _
from django.utils.translation import override

from .models import OtpCode, User
from .sms import get_sender


class OtpError(Exception):
    """`reason` reaches the app as `extensions.reason`, so it does not have to read the text."""

    def __init__(self, message, reason=None):
        super().__init__(message)
        self.reason = reason


def normalize_phone(raw: str) -> str:
    """Return E.164 (+992XXXXXXXXX) or raise OtpError."""
    try:
        num = phonenumbers.parse(str(raw).strip(), settings.PHONENUMBER_DEFAULT_REGION)
    except phonenumbers.NumberParseException:
        raise OtpError(_("Invalid phone number")) from None
    if not phonenumbers.is_valid_number(num):
        raise OtpError(_("Invalid phone number"))
    return phonenumbers.format_number(num, phonenumbers.PhoneNumberFormat.E164)


def _hash(phone: str, code: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), f"{phone}:{code}".encode(), hashlib.sha256).hexdigest()


def send_code(raw_phone: str, ip: str | None = None, language: str = "") -> OtpCode:
    phone = normalize_phone(raw_phone)
    now = timezone.now()
    # Test numbers (store review, smoke test) send no SMS, so they are not rate limited.
    fixed = settings.OTP_TEST_NUMBERS.get(phone)
    real = OtpCode.objects.filter(created_at__gte=now - settings.OTP_SEND_WINDOW).exclude(provider="test-number")
    if not fixed and real.filter(phone=phone).count() >= settings.OTP_MAX_SENDS_PER_WINDOW:
        raise OtpError(_("Too many codes requested. Try again in a few minutes."), "OTP_TOO_MANY_SENDS")
    if not fixed and ip and real.filter(ip_address=ip).count() >= settings.OTP_MAX_SENDS_PER_WINDOW * 5:
        raise OtpError(_("Too many codes requested. Try again in a few minutes."), "OTP_TOO_MANY_SENDS")

    code = fixed or "".join(secrets.choice("0123456789") for _ in range(settings.OTP_LENGTH))
    otp = OtpCode.objects.create(
        phone=phone, code_hash=_hash(phone, code), expires_at=now + settings.OTP_TTL, ip_address=ip
    )
    if fixed:
        otp.provider = "test-number"
        otp.save(update_fields=["provider"])
        return otp
    sender = get_sender()
    language = language or User.objects.filter(phone=phone).values_list("language", flat=True).first() or "ru"
    # Code first, and short: Cyrillic fits only 70 characters in one SMS segment.
    with override(language):
        text = _("%(code)s - your Dastras code") % {"code": code}
    if settings.SMS_ANDROID_APP_HASH:  # lets Android hand the SMS to the app
        text += f"\n{settings.SMS_ANDROID_APP_HASH}"
    msg_id = sender.send(phone, text, txn_id=f"otp{otp.pk}")
    otp.provider = getattr(sender, "last_used", None) or sender.name
    otp.provider_message_id = msg_id
    otp.save(update_fields=["provider", "provider_message_id"])
    return otp


def verify_code(raw_phone: str, code: str, user=None) -> str:
    """Return the normalized phone if the code is right; raise OtpError otherwise.

    `user` is the signed-in account that proves the number, if any.
    """
    phone = normalize_phone(raw_phone)
    wrong = False
    with transaction.atomic():
        otp = (
            OtpCode.objects.select_for_update()
            .filter(phone=phone, used_at__isnull=True, expires_at__gt=timezone.now())
            .order_by("-created_at")
            .first()
        )
        if otp is None:
            raise OtpError(_("The code has expired. Request a new one."), "OTP_EXPIRED")
        if otp.attempts >= settings.OTP_MAX_ATTEMPTS:
            raise OtpError(_("Too many wrong attempts. Request a new code."), "OTP_TOO_MANY_ATTEMPTS")
        if not hmac.compare_digest(otp.code_hash, _hash(phone, str(code).strip())):
            otp.attempts += 1
            otp.save(update_fields=["attempts"])
            wrong = True  # raise after commit, or the increment is rolled back
        else:
            otp.used_at = timezone.now()
            otp.verified_by = user
            otp.save(update_fields=["used_at", "verified_by"])
    if wrong:
        raise OtpError(_("Wrong code"), "OTP_WRONG")
    return phone
