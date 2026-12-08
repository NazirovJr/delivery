"""Shape checks for JSON fields and shared number validators (no schema library)."""
import re

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.utils.translation import gettext_lazy as _

DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
HHMM = re.compile(r"(\d{2}:\d{2})?")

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
