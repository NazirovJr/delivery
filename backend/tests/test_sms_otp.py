"""SMS senders (against fake HTTP servers) and the code rules."""
import httpx
import pytest

from apps.accounts import otp
from apps.accounts.sms import BudgetSmsSender, FailoverSender, OsonSmsSender, SmsError


def oson(handler):
    client = httpx.Client(transport=httpx.MockTransport(handler), headers={"Authorization": "Bearer T"})
    return OsonSmsSender(login="dastras", token="T", sender="Dastras", base_url="https://api.osonsms.com", client=client)


def test_osonsms_request_matches_v2_docs():
    seen = {}

    def handler(request):
        seen["url"], seen["auth"] = request.url, request.headers["authorization"]
        return httpx.Response(201, json={"status": "ok", "txn_id": "otp1", "msg_id": "777"})

    assert oson(handler).send("+992900000001", "Dastras: 1234 - your code", "otp1") == "777"
    q = seen["url"].params
    assert seen["url"].path == "/sendsms_v1.php" and seen["auth"] == "Bearer T"
    assert q["phone_number"] == "992900000001" and q["from"] == "Dastras" and q["login"] == "dastras"
    assert q["txn_id"] == "otp1" and q["is_confidential"] == "true"


def test_osonsms_error_raises():
    def handler(request):
        return httpx.Response(402, json={"error": {"code": 119, "msg": "balance"}})

    with pytest.raises(SmsError):
        oson(handler).send("+992900000001", "x", "t")


def test_failover_uses_budgetsms_when_osonsms_fails():
    bad = oson(lambda r: httpx.Response(500, json={"error": {"code": 109}}))
    good = BudgetSmsSender(username="u", userid="1", handle="h", sender="Dastras",
                           client=httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(200, text="OK 555"))))
    f = FailoverSender([bad, good])
    assert f.send("+992900000001", "x", "t") == "555" and f.last_used == "budgetsms"


def test_code_rules(db, settings):
    settings.OTP_MAX_SENDS_PER_WINDOW = 2
    from apps.accounts.sms import ConsoleSender

    otp.send_code("900000002")  # local format is accepted, region TJ
    code = ConsoleSender.sent[-1][1].split()[1]
    with pytest.raises(otp.OtpError):
        otp.verify_code("+992900000002", "000000" if code != "000000" else "111111")
    assert otp.verify_code("+992900000002", code) == "+992900000002"
    with pytest.raises(otp.OtpError):  # single use
        otp.verify_code("+992900000002", code)
    otp.send_code("+992900000002")
    with pytest.raises(otp.OtpError):  # rate limit
        otp.send_code("+992900000002")


def test_test_numbers_skip_sms(db, settings):
    settings.OTP_TEST_NUMBERS = {"+992900000099": "111111"}
    otp.send_code("+992900000099")
    assert otp.verify_code("+992900000099", "111111")
