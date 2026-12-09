"""SMS senders for one-time codes.

OsonSMS is the primary provider (Tajik, API protocol v2.0.2, see
docs/sms-integration.md); BudgetSMS is the international fallback. Neither has
been called from here yet: the request formats follow their public docs and
must be tested by the owner with real accounts.
"""
import logging

import httpx
from django.conf import settings

log = logging.getLogger(__name__)


class SmsError(Exception):
    def __init__(self, provider, status, detail):
        super().__init__(f"{provider}: HTTP {status}: {detail}")
        self.provider, self.status, self.detail = provider, status, detail


class ConsoleSender:
    """Development: print the message instead of sending it."""

    name = "console"
    sent = []  # kept for tests

    def send(self, phone: str, text: str, txn_id: str) -> str:
        log.warning("SMS to %s: %s", phone, text)
        ConsoleSender.sent.append((phone, text))
        return f"console-{txn_id}"


class OsonSmsSender:
    """GET {base}/sendsms_v1.php with Bearer token; 201 + status=ok on success."""

    name = "osonsms"

    def __init__(self, login=None, token=None, sender=None, base_url=None, client=None):
        self.login = login or settings.OSONSMS_LOGIN
        self.sender = sender or settings.SMS_SENDER
        self.base_url = (base_url or settings.OSONSMS_BASE_URL).rstrip("/")
        self.client = client or httpx.Client(
            timeout=20, headers={"Authorization": f"Bearer {token or settings.OSONSMS_TOKEN}"}
        )

    def send(self, phone: str, text: str, txn_id: str) -> str:
        r = self.client.get(
            f"{self.base_url}/sendsms_v1.php",
            params={
                "from": self.sender,
                "phone_number": phone.lstrip("+"),
                "msg": text,
                "login": self.login,
                "txn_id": txn_id,
                "is_confidential": "true",
            },
        )
        try:
            data = r.json()
        except ValueError:
            raise SmsError(self.name, r.status_code, r.text[:200]) from None
        if r.status_code != 201 or data.get("status") != "ok":
            raise SmsError(self.name, r.status_code, data.get("error"))
        return str(data.get("msg_id", ""))


class BudgetSmsSender:
    """GET https://api.budgetsms.net/sendsms/ ; body 'OK <id>' on success."""

    name = "budgetsms"

    def __init__(self, username=None, userid=None, handle=None, sender=None, client=None):
        self.auth = {
            "username": username or settings.BUDGETSMS_USERNAME,
            "userid": userid or settings.BUDGETSMS_USERID,
            "handle": handle or settings.BUDGETSMS_HANDLE,
        }
        self.sender = sender or settings.SMS_SENDER
        self.client = client or httpx.Client(timeout=20)

    def send(self, phone: str, text: str, txn_id: str) -> str:
        r = self.client.get(
            "https://api.budgetsms.net/sendsms/",
            params={**self.auth, "from": self.sender, "to": phone.lstrip("+"), "msg": text},
        )
        body = r.text.strip()
        if not body.startswith("OK"):
            raise SmsError(self.name, r.status_code, body[:200])
        parts = body.split()
        return parts[1] if len(parts) > 1 else ""


class FailoverSender:
    """Try each sender in turn; raise the last error if all fail."""

    def __init__(self, senders):
        self.senders = senders
        self.name = "+".join(s.name for s in senders)
        self.last_used = None

    def send(self, phone: str, text: str, txn_id: str) -> str:
        error = None
        for s in self.senders:
            try:
                msg_id = s.send(phone, text, txn_id)
                self.last_used = s.name
                return msg_id
            except (SmsError, httpx.HTTPError) as e:
                log.error("SMS via %s failed: %s", s.name, e)
                error = e
        raise error


def get_sender():
    backend = settings.SMS_BACKEND
    if backend == "osonsms":
        return OsonSmsSender()
    if backend == "budgetsms":
        return BudgetSmsSender()
    if backend == "failover":
        return FailoverSender([OsonSmsSender(), BudgetSmsSender()])
    return ConsoleSender()
