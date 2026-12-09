"""Shape checks for JSON fields and shared number validators (no schema library)."""
import math
import re

from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.utils.translation import gettext_lazy as _

DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
HHMM = re.compile(r"(\d{2}:\d{2})?")
RUN_TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d")

percent_validators = [MinValueValidator(0), MaxValueValidator(100)]
non_negative = [MinValueValidator(0)]


def _time_ok(t):
    """["09", "00"]: hours 0-23, minutes 0-59."""
    if not isinstance(t, (list, tuple)) or len(t) != 2:
        return False
    try:
        return 0 <= int(t[0]) <= 23 and 0 <= int(t[1]) <= 59
    except (TypeError, ValueError):
        return False


def validate_run_times(value):
    """["09:00", "15:30"]: sorted, no duplicates."""
    bad = ValidationError(_("Run times must be a sorted list of unique times like 09:00."))
    if not isinstance(value, list) or not all(isinstance(t, str) and RUN_TIME.fullmatch(t) for t in value):
        raise bad
    if value != sorted(set(value)):
        raise bad


def validate_opening_times(value):
    """[{"day": "MON", "times": [{"startTime": ["09", "00"], "endTime": ["22", "00"]}]}]"""
    bad = ValidationError(_("Opening hours must be a list of days with start and end times (hours and minutes)."))
    if not isinstance(value, list):
        raise bad
    for entry in value:
        if not isinstance(entry, dict) or entry.get("day") not in DAYS or not isinstance(entry.get("times"), list):
            raise bad
        for t in entry["times"]:
            if not isinstance(t, dict) or not _time_ok(t.get("startTime")) or not _time_ok(t.get("endTime")):
                raise bad


def validate_work_schedule(value):
    """[{"day": "MON", "enabled": true, "slots": [{"startTime": "09:00", "endTime": "22:00"}]}]"""
    bad = ValidationError(_("The work schedule must be a list of days with slots like 09:00-22:00."))
    if not isinstance(value, list):
        raise bad
    for d in value:
        if not isinstance(d, dict) or d.get("day") not in DAYS or not isinstance(d.get("enabled"), bool) \
                or not isinstance(d.get("slots"), list):
            raise bad
        for s in d["slots"]:
            if not isinstance(s, dict) or not all(
                    isinstance(s.get(k), str) and HHMM.fullmatch(s[k]) for k in ("startTime", "endTime")):
                raise bad


def validate_details(value):
    """Bank, licence and vehicle details: a flat object with text values."""
    if not isinstance(value, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in value.items()):
        raise ValidationError(_("The details must be a set of text fields."))


MAX_ID = 2**63 - 1


def is_id(value):
    """Can this client value be a database id (digits only, within bigint)?"""
    if isinstance(value, int) and not isinstance(value, bool):
        return 1 <= value <= MAX_ID
    return isinstance(value, str) and value.isascii() and value.isdigit() and len(value) < 20 and 1 <= int(value) <= MAX_ID


def parse_point(latitude, longitude, message=None, exc=ValidationError):
    """A WGS84 Point from client coordinates: numbers (or numeric text), finite, within the globe."""
    try:
        if isinstance(latitude, bool) or isinstance(longitude, bool):
            raise TypeError
        lat, lng = float(latitude), float(longitude)
        if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
            raise ValueError
    except (TypeError, ValueError, OverflowError):
        raise exc(message or _("Enter valid coordinates")) from None
    return Point(lng, lat, srid=4326)
