"""OTP brute force and enumeration throttles."""
from datetime import timedelta

import pytest
from django.utils import timezone, translation

from apps.accounts import otp
from apps.accounts.models import OtpCode
from apps.accounts.otp import OtpError

PHONE = "+992900000123"
VERIFY = "mutation($o:String!,$p:String){verifyOtp(otp:$o,phone:$p){result}}"


def make_code(code="123456", phone=PHONE):
    return OtpCode.objects.create(
        phone=phone, code_hash=otp._hash(phone, code), expires_at=timezone.now() + timedelta(minutes=5)
    )


def test_wrong_attempts_persist_and_lock_the_code(db, settings):
    translation.activate("en")
    settings.OTP_MAX_ATTEMPTS = 5
    make_code()
    for _ in range(6):
        with pytest.raises(OtpError):
            otp.verify_code(PHONE, "000000")
    assert OtpCode.objects.get(phone=PHONE).attempts == 5
    with pytest.raises(OtpError, match="Too many wrong attempts"):
        otp.verify_code(PHONE, "123456")


def test_right_code_still_works_after_a_miss(db):
    make_code()
    with pytest.raises(OtpError):
        otp.verify_code(PHONE, "000000")
    assert otp.verify_code(PHONE, "123456") == PHONE


def test_verify_otp_throttled_per_phone(api, db):
    make_code()
    for _ in range(10):
        api(VERIFY, {"o": "000000", "p": PHONE}, expect_errors=True)
    body = api(VERIFY, {"o": "123456", "p": PHONE}, expect_errors=True)
    assert "15" in body["errors"][0]["message"]


def test_verify_otp_throttled_per_ip(api, db):
    for i in range(30):
        api(VERIFY, {"o": "000000", "p": f"+9929000{i:05d}"}, expect_errors=True, ip="10.0.0.9")
    body = api(VERIFY, {"o": "000000", "p": "+992900099999"}, expect_errors=True, ip="10.0.0.9")
    assert "15" in body["errors"][0]["message"]
    other = api(VERIFY, {"o": "000000", "p": "+992900099999"}, expect_errors=True, ip="10.0.0.10")
    assert "15" not in other["errors"][0]["message"]


def test_exist_checks_throttled_per_ip(api, db):
    q = 'mutation{phoneExist(phone:"+992900000555")}'
    e = 'mutation{emailExist(email:"a@b.tj")}'
    for _ in range(15):
        api(q, ip="10.0.0.5")
        api(e, ip="10.0.0.5")
    assert "15" in api(q, expect_errors=True, ip="10.0.0.5")["errors"][0]["message"]
    assert "15" in api(e, expect_errors=True, ip="10.0.0.5")["errors"][0]["message"]
    assert api(q, ip="10.0.0.6") == {"phoneExist": False}


def test_successful_sign_in_still_works(api, db):
    make_code()
    assert api(VERIFY, {"o": "123456", "p": PHONE})["verifyOtp"]["result"] is True


def test_verify_errors_carry_a_reason(api, db, settings):
    settings.OTP_MAX_ATTEMPTS = 1

    def reason(code):
        body = api(VERIFY, {"o": code, "p": PHONE}, expect_errors=True)
        assert body["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
        return body["errors"][0]["extensions"]["reason"]

    assert reason("123456") == "OTP_EXPIRED"
    make_code()
    assert reason("000000") == "OTP_WRONG"
    assert reason("123456") == "OTP_TOO_MANY_ATTEMPTS"
    for _ in range(10):
        api(VERIFY, {"o": "123456", "p": PHONE}, expect_errors=True)
    assert reason("123456") == "RATE_LIMITED"
