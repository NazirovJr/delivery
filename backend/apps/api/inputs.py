"""Typed parsers for the input "scalars" of schema.graphql.

The schema declares the apps' input objects as scalars (the contract must not change), so
nothing checks them. Each parser here is bound to its scalar in schema.py: it runs while the
request variables and literals are read, before any resolver, and returns a cleaned dict
that holds only known keys. Any problem is an InputError (a GraphQL error with a readable message).
"""
import math
import re
from decimal import Decimal, InvalidOperation

from django.utils.translation import gettext as _
from graphql import GraphQLError

from apps.core.validators import DAYS, HHMM, is_id, parse_point

MAX_PAGE = 10**6
LONG_TEXT = 5000


class InputError(GraphQLError):
    """Client input that cannot be used; the message is shown to the user as is."""

    def __init__(self, message):
        super().__init__(str(message), extensions={"code": "BAD_USER_INPUT"})


def obj(value, name):
    if not isinstance(value, dict):
        raise InputError(_("%(name)s must be an object") % {"name": name})
    return value


def items(value, name, max_len):
    if not isinstance(value, list):
        raise InputError(_("%(name)s must be a list") % {"name": name})
    if len(value) > max_len:
        raise InputError(_("%(name)s has too many entries (up to %(max)s)") % {"name": name, "max": max_len})
    return value


def pk(value, name="id"):
    """A database id from an int or a string of digits."""
    if not is_id(value):
        raise InputError(_("%(name)s is not a valid id") % {"name": name})
    return int(value)


def text(value, name, max_len, *, required=False, coerce=False, truncate=False):
    """A stripped string within max_len; None and "" count as absent (an error when required)."""
    if value is None:
        value = ""
    elif coerce and isinstance(value, int) and not isinstance(value, bool):
        value = str(value)
    if not isinstance(value, str):
        raise InputError(_("%(name)s must be text") % {"name": name})
    value = value.strip()
    if truncate:  # geocoder text the customer cannot shorten
        value = value[:max_len]
    if len(value) > max_len:
        raise InputError(_("%(name)s is too long (up to %(max)s characters)") % {"name": name, "max": max_len})
    if required and not value:
        raise InputError(_("%(name)s is required") % {"name": name})
    return value


def integer(value, name, lo, hi):
    if isinstance(value, str) and re.fullmatch(r"-?\d{1,18}", value.strip()):
        value = int(value)
    elif isinstance(value, float) and math.isfinite(value) and value == int(value):
        value = int(value)
    if isinstance(value, bool) or not isinstance(value, int) or not lo <= value <= hi:
        raise InputError(_("%(name)s must be a whole number from %(lo)s to %(hi)s")
                         % {"name": name, "lo": lo, "hi": hi})
    return value


def money(value, name, lo=0, hi=10**9):
    """A finite Decimal in [lo, hi] with two places, from a number or numeric text."""
    try:
        if isinstance(value, bool):
            raise TypeError
        d = Decimal(str(value))
        if not d.is_finite() or not lo <= d <= hi:
            raise ValueError
        return d.quantize(Decimal("0.01"))
    except (TypeError, ValueError, InvalidOperation):
        raise InputError(_("%(name)s must be an amount from %(lo)s to %(hi)s")
                         % {"name": name, "lo": lo, "hi": hi}) from None


def flag(value, name):
    if not isinstance(value, bool):
        raise InputError(_("%(name)s must be true or false") % {"name": name})
    return value


def coordinates(data, required=False):
    """(latitude, longitude) as floats from an input object, or None when both are absent."""
    lat, lng = data.get("latitude"), data.get("longitude")
    if lat is None and lng is None and not required:
        return None
    point = parse_point(lat, lng, _("Enter valid coordinates"), InputError)
    return point.y, point.x


def _pick(data, spec):
    """Cleaned values of the keys present in data (None counts as absent), by {key: parser}."""
    return {k: parse(data[k]) for k, parse in spec.items() if data.get(k) is not None}


def _need(out, *keys):
    for k in keys:
        if k not in out:
            raise InputError(_("%(name)s is required") % {"name": k})
    return out


def _t(name, max_len, **kw):
    return lambda v: text(v, name, max_len, **kw)


def _id(name):
    return lambda v: pk(v, name)


# ---------------- customer ----------------

def address_input(value):
    data = obj(value, "addressInput")
    out = _pick(data, {"_id": _id("_id"), "label": _t("label", 60, truncate=True),
                       "deliveryAddress": _t("deliveryAddress", 255, truncate=True),
                       "details": _t("details", 255, truncate=True), "voiceId": _t("voiceId", 20)})
    point = coordinates(data)
    if point:
        out["latitude"], out["longitude"] = point
    return out


def order_lines(value):
    """[OrderInput]: one cart line: food, variation, quantity, addons [{_id, options: [id]}]."""
    data = obj(value, "orderInput")
    out = _need(_pick(data, {"food": _id("food"), "variation": _id("variation"),
                             "quantity": lambda v: integer(v, "quantity", 1, 99),
                             "specialInstructions": _t("specialInstructions", 255)}),
                "food", "variation", "quantity")
    out["addons"] = [
        {"_id": pk(a.get("_id"), "addon"), "options": [pk(o, "option") for o in items(a.get("options") or [], "options", 50)]}
        for a in (obj(a, "addon") for a in items(data.get("addons") or [], "addons", 30))
    ]
    return out


def review_input(value):
    data = obj(value, "reviewInput")
    out = _pick(data, {"order": _id("order"), "rating": lambda v: integer(v, "rating", 1, 5),
                       "description": _t("description", 2000)})
    return _need(out, "order", "rating")


def chat_message_input(value):
    return _pick(obj(value, "message"), {"message": _t("message", 2000)})


def user_input(value):
    return _pick(obj(value, "userInput"), {"name": _t("name", 150), "phone": _t("phone", 32),
                                           "email": _t("email", 254), "password": _t("password", 128)})


def update_user(value):
    return _pick(obj(value, "updateUserInput"), {"name": _t("name", 150), "phone": _t("phone", 32),
                                                 "phoneIsVerified": lambda v: flag(v, "phoneIsVerified")})


def support_ticket(value):
    return _pick(obj(value, "ticketInput"), {
        "title": _t("title", 200), "description": _t("description", LONG_TEXT), "category": _t("category", 60),
        "otherDetails": _t("otherDetails", LONG_TEXT), "orderId": _t("orderId", 64, coerce=True)})


def ticket_message(value):
    out = _pick(obj(value, "messageInput"), {"ticket": _id("ticket"), "content": _t("content", LONG_TEXT)})
    return _need(out, "ticket")


def _page_value(value, name):
    """Paging numbers are clamped by the resolvers, so odd numbers pass; only non-scalars are refused."""
    if isinstance(value, (dict, list)):
        raise InputError(_("%(name)s must be a number") % {"name": name})
    try:
        return max(min(int(value), MAX_PAGE), 0)
    except (TypeError, ValueError, OverflowError):
        return None


def _page_args(data):
    return _pick(data, {"page": lambda v: _page_value(v, "page"), "limit": lambda v: _page_value(v, "limit")})


def ticket_list(value):
    data = obj(value, "input")
    return {"filters": _page_args(obj(data.get("filters") or {}, "filters"))} if data.get("filters") else {}


def ticket_messages(value):
    data = obj(value, "input")
    return _need({**_pick(data, {"ticket": _id("ticket")}), **_page_args(data)}, "ticket")


# ---------------- courier and merchant ----------------

def rider_input(value):
    return _pick(obj(value, "riderInput"), {"name": _t("name", 150), "password": _t("password", 128),
                                            "oldPassword": _t("oldPassword", 128), "vehicleType": _t("vehicleType", 30)})


def _details(keys):
    def parse(value):
        return _pick(obj(value, "details"), {k: _t(k, 255, coerce=True) for k in keys})

    return parse


business_details = _details(["bankName", "accountName", "accountCode", "accountNumber"])
license_details = _details(["number", "expiryDate", "image"])
vehicle_details = _details(["number", "image"])


def _day(value):
    day = text(value, "day", 10).upper()[:3]
    if day not in DAYS:
        raise InputError(_("Unknown day"))
    return day


def _hhmm(value):
    try:
        h, m = items(value, "time", 2)
        h, m = integer(h, "time", 0, 23), integer(m, "time", 0, 59)
    except (InputError, ValueError):
        raise InputError(_("Invalid time")) from None
    return [f"{h:02d}", f"{m:02d}"]


def timings(value):
    """TimingsInput: {day, times: [{startTime: [HH, MM], endTime: [HH, MM]}]}."""
    data = obj(value, "openingTimes")
    times = [obj(t, "times") for t in items(data.get("times") or [], "times", 10)]
    return {"day": _day(data.get("day")),
            "times": [{"startTime": _hhmm(t.get("startTime")), "endTime": _hhmm(t.get("endTime"))} for t in times]}


def opening_times(value):
    """The openingTimes list of the merchant apps and the office, cleaned."""
    return [timings(e) for e in items(value or [], "openingTimes", 14)]


def day_schedule(value):
    """DayScheduleInput: {day, enabled, slots: [{startTime: "HH:MM", endTime: "HH:MM"}]}."""
    data = obj(value, "workSchedule")

    def slot(s):
        s = obj(s, "slots")
        out = {}
        for k in ("startTime", "endTime"):
            v = text(s.get(k), k, 5)
            if not HHMM.fullmatch(v):
                raise InputError(_("Invalid time"))
            out[k] = v
        return out

    return {"day": _day(data.get("day")), "enabled": bool(data.get("enabled")),
            "slots": [slot(s) for s in items(data.get("slots") or [], "slots", 10)]}


def _scalar_map(name, max_keys=20, max_len=255):
    """A flat object of text and numbers (filters and the like, that no resolver reads yet)."""
    def parse(value):
        data = obj(value, name)
        if len(data) > max_keys:
            raise InputError(_("%(name)s has too many fields") % {"name": name})
        return {k: (v if isinstance(v, (int, float, bool)) and (not isinstance(v, float) or math.isfinite(v))
                    else text(v, k, max_len)) for k, v in data.items() if isinstance(k, str) and v is not None}

    return parse


def enum_text(value):
    return text(value, "value", 32)


pagination = _scalar_map("pagination")
date_filter = _scalar_map("dateFilter")
schedule_data = _scalar_map("scheduleData")

PARSERS = {
    "AddressInput": address_input, "OrderInput": order_lines, "ScheduleData": schedule_data,
    "ReviewInput": review_input, "ChatMessageInput": chat_message_input, "MessageInput": ticket_message,
    "SupportTicketInput": support_ticket, "SingleUserSupportTicketsInput": ticket_list,
    "TicketMessagesInput": ticket_messages, "UserInput": user_input, "UpdateUser": update_user,
    "RiderInput": rider_input, "BussinessDetailsInput": business_details, "LicenseDetailsInput": license_details,
    "VehicleDetailsInput": vehicle_details, "TimingsInput": timings, "DayScheduleInput": day_schedule,
    "PaginationInput": pagination, "DateFilter": date_filter, "UserTypeEnum": enum_text,
    "OrderTypeEnum": enum_text, "PaymentMethodEnum": enum_text,
}
