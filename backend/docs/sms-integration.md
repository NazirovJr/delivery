# SMS OTP integration guide (Tajikistan)

5 Dec 2026. Scope: which SMS providers have a usable public API, and how to call them from our Python backend. No provider was contacted. Labels: **[Official]** = provider's own docs, **[Community]** = open-source client code/docs, **[Guess]** = my judgement.

## Which providers have an API

| Provider | Public API docs? | Auth | Send | Delivery status | Verdict |
|---|---|---|---|---|---|
| **OsonSMS** (local) | Yes, PDF, protocol v2.0.2 (08.02.2026) [Official](https://osonsms.com/docs/sms-api-documentation.pdf) | `Authorization: Bearer <token>` + `login`; server IP must be whitelisted | GET `api.osonsms.com/sendsms_v1.php` | GET `query_sms.php` | **Primary.** Best documented local option. |
| **Aliftech SMS** (local, Alif) | No public docs found. Only a community driver. [Community](https://github.com/sq-dev/sms-gateway/blob/HEAD/docs/en/providers/aliftech.md) | `X-Api-Key` header | base `https://sms2.aliftech.net` (fallback `https://smsgate.tj`); exact path not documented publicly | Yes | Backup option; need Alif's own docs to implement. |
| **Payom** (local) | No public docs found. Community driver only. [Community](https://github.com/sq-dev/sms-gateway/blob/HEAD/docs/en/providers/payom.md) | Bearer JWT | base `https://gateway.payom.tj`, fields `telephone`, `text`, `senderName`, `type="SMS"`; path not documented publicly | **No** status API | Weakest; skip for OTP. |
| **BudgetSMS** (international) | Yes, public HTTP API [Official](https://www.budgetsms.net/sms-http-api/send-sms/) | `username`, `userid`, `handle` query params | GET `api.budgetsms.net/sendsms/` | Yes (separate endpoint, see docs) | **Fallback.** From €0.17/part, no sender registration, has a free `/testsms/` endpoint. |
| Twilio, Infobip, D7, Messaggio | Yes, public APIs | API keys | | | Also possible fallbacks, but $0.21 to $0.45 per SMS. |

There is also an MIT PHP package, [sqdev/sms-gateway](https://packagist.org/packages/sqdev/sms-gateway), with drivers for osonsms, aliftech and payom. Since our backend is Python it can't be used directly, but its docs are the best public reference for Aliftech and Payom.

## OsonSMS details [Official, from the PDF]

General: HTTPS only, JSON responses, UTF-8, 20 s timeout. Token and login are issued when the account is connected. Your server's IP must be whitelisted (error 114 otherwise). On timeout you may resend with the **same** `txn_id`; the server rejects duplicates (409/108), which prevents double sends.

**Send**: `GET https://api.osonsms.com/sendsms_v1.php`
- Params: `from` (sender name), `phone_number` (`992XXXXXXXXX`), `msg`, `login`, `txn_id` (your unique id), optional `channel=telegram` (deliver via their Telegram bot), optional `is_confidential=true` (text not stored in their cabinet; use this for OTP).
- Success: **HTTP 201**, `status=ok`, `txn_id`, `msg_id`, `smsc_msg_parts`, `timestamp`.
- Errors (`{"error":{"code","msg","timestamp"}}`): 422/100 missing param, 401/105 bad account, 422/106 bad authorization, 422/107 bad sender, 402/119 balance exhausted, 409/108 duplicate txn_id, 500/109, 501/112, 599/113 upstream errors, 401/114 IP not whitelisted.

**Status**: `GET https://api.osonsms.com/query_sms.php` with `login`, `txn_id`, `msg_id`. Statuses: ENROUTE, ACCEPTED, DELIVERED, EXPIRED, DELETED, UNDELIVERABLE, REJECTED, UNKNOWN.

**Balance**: `GET https://api.osonsms.com/check_balance.php` with `login` → `balance`.

Notes:
- The older community package [riotj/osonsms-gateway](https://packagist.org/packages/riotj/osonsms-gateway) (last release 2023) uses a `hash` config instead of a Bearer token, so it targets an older auth scheme. Follow the v2.0.2 PDF.
- `channel=telegram` is interesting: if it is cheaper, it is a ready-made Telegram OTP path. Price not public. [Guess]

## How to build it in our backend [Guess: proposed design]

1. One `SmsSender` interface: `send(phone, text, idempotency_key) -> message_id`, `status(message_id)`. Implementations: `OsonSmsSender` (primary), `BudgetSmsSender` (fallback).
2. OTP flow: generate a 4-6 digit code, store only its hash in Redis with a 3-5 min TTL, max 5 attempts, max ~3 sends per number per 10 min and a per-IP limit. Use our OTP row id as `txn_id`.
3. Failover: if OsonSMS returns 5xx/599/402, or the status is UNDELIVERABLE/REJECTED/EXPIRED after ~30 s, resend via BudgetSMS. Alert on 402/119 (balance) and 401/114 (IP whitelist).
4. Keep the text within one segment, code first: `4821 - your Dastras code` (translated; Cyrillic allows 70 chars). `SMS_ANDROID_APP_HASH` adds the Android app hash as the last line.
5. Configure via env: `OSONSMS_LOGIN`, `OSONSMS_TOKEN`, `OSONSMS_SENDER`, `BUDGETSMS_USERNAME`, `BUDGETSMS_USERID`, `BUDGETSMS_HANDLE`.

Minimal Python sketch (httpx):

```python
import httpx

class OsonSmsSender:
    BASE = "https://api.osonsms.com"

    def __init__(self, login: str, token: str, sender: str):
        self.login, self.sender = login, sender
        self.client = httpx.Client(timeout=20, headers={"Authorization": f"Bearer {token}"})

    def send(self, phone: str, text: str, txn_id: str) -> str:
        r = self.client.get(f"{self.BASE}/sendsms_v1.php", params={
            "from": self.sender, "phone_number": phone.lstrip("+"), "msg": text,
            "login": self.login, "txn_id": txn_id, "is_confidential": "true",
        })
        data = r.json()
        if r.status_code != 201 or data.get("status") != "ok":
            raise SmsError(r.status_code, data.get("error"))
        return data["msg_id"]

    def status(self, txn_id: str, msg_id: str) -> str:
        r = self.client.get(f"{self.BASE}/query_sms.php",
                            params={"login": self.login, "txn_id": txn_id, "msg_id": msg_id})
        return r.json()["status"]


class BudgetSmsSender:
    def __init__(self, username: str, userid: str, handle: str, sender: str):
        self.auth = {"username": username, "userid": userid, "handle": handle}
        self.sender = sender
        self.client = httpx.Client(timeout=20)

    def send(self, phone: str, text: str, txn_id: str) -> str:
        r = self.client.get("https://api.budgetsms.net/sendsms/", params={
            **self.auth, "from": self.sender, "to": phone.lstrip("+"), "msg": text})
        body = r.text.strip()           # "OK <message id>" on success, per BudgetSMS docs
        if not body.startswith("OK"):
            raise SmsError(r.status_code, body)
        return body.split()[1]
```

This code is untested; it follows the documented request format only.

## What you'll need to check yourself
- OsonSMS: sign up at [cab.osonsms.com](https://cab.osonsms.com/signup) as Dastras, get login + token, register sender name "Dastras", whitelist the server IP, ask the per-SMS price and whether `channel=telegram` is cheaper.
- Aliftech/Payom: ask for official API docs only if OsonSMS proves unreliable.
- BudgetSMS: test with `/testsms/` (no charge) and send a few real codes to Tcell, MegaFon, ZET-Mobile and Babilon numbers.
