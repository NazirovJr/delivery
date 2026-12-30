"""Voice notes "how to find my house": POST /voice/upload (a customer) and GET /voice/<signed token> to listen.

A note is private: no public address. The link is signed for one viewer, expires, and the right
to listen is checked again on every request.
"""
import re
import struct

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from apps.accounts.models import User, VoiceNote
from apps.orders.models import ACTIVE_STATUSES, Order
from apps.orders.voice import enabled

from .auth import user_from_authorization

SALT = "voice-note"
MAX_BYTES = 500 * 1024
MAX_SECONDS = 30
RATE_LIMIT = 20  # uploads per user per window
RATE_WINDOW = 10 * 60  # seconds
BRANDS = {b"M4A ", b"mp42", b"mp41", b"isom", b"iso2"}


def is_office(user):
    return user.is_staff and (user.has_perm("orders.view_order") or user.has_perm("orders.change_order"))


def may_hear_order(user, order, office=False):
    """The order's customer, the office, or its courier while the order is running.
    `office`: the viewer signed in through the office app."""
    if user.pk == order.user_id or (office and is_office(user)):
        return True
    return (order.order_status in ACTIVE_STATUSES and order.rider_id is not None and order.rider.is_active
            and order.rider.user_id == user.pk)


def signed_url(note_id, user, order_id, base_url, office=False):
    """`office` is recorded in the link: a download carries no session to tell."""
    token = signing.dumps([note_id, user.pk, order_id, office], salt=SALT)
    return (settings.PUBLIC_BASE_URL or base_url).rstrip("/") + f"/voice/{token}"


def _boxes(data):
    """(type, payload) of the MP4 boxes in `data`; ValueError when the sizes do not add up."""
    at = 0
    while at < len(data):
        if at + 8 > len(data):
            raise ValueError("cut box")
        size, kind = struct.unpack_from(">I4s", data, at)
        head = 8
        if size == 1:
            size, head = struct.unpack_from(">Q", data, at + 8)[0], 16
        elif size == 0:
            size = len(data) - at
        if size < head or at + size > len(data):
            raise ValueError("bad box size")
        yield kind, data[at + head:at + size]
        at += size


def _child(data, kind):
    return next((body for k, body in _boxes(data) if k == kind), None)


def audio_seconds(data):
    """Length of an audio-only MP4 (.m4a, what the app records); None for anything else."""
    try:
        boxes = dict(_boxes(data))
        if data[4:8] != b"ftyp" or data[8:12] not in BRANDS or b"mdat" not in boxes:
            return None
        moov = boxes[b"moov"]
        handlers = [_child(_child(body, b"mdia"), b"hdlr")[8:12] for k, body in _boxes(moov) if k == b"trak"]
        if not handlers or any(h != b"soun" for h in handlers):
            return None
        mvhd = _child(moov, b"mvhd")
        scale, length = struct.unpack_from(">IQ", mvhd, 20) if mvhd[0] == 1 else struct.unpack_from(">II", mvhd, 12)
        return length / scale if length else None
    except (ValueError, KeyError, TypeError, IndexError, struct.error, ZeroDivisionError):
        return None


def _throttled(user):
    key = f"voice-upload:{user.pk}"
    if cache.add(key, 1, RATE_WINDOW):
        return False
    try:
        return cache.incr(key) > RATE_LIMIT
    except ValueError:  # expired between add and incr
        return False


def _error(message, status):
    return JsonResponse({"error": message}, status=status)


@csrf_exempt
@require_POST
def voice_upload(request):
    user, _claims = user_from_authorization(request.headers.get("Authorization"))
    if user is None or user.role != User.Role.CUSTOMER or not enabled():
        return _error("Forbidden", 403)
    if _throttled(user):
        return _error("Too many uploads, try again later", 429)
    f = request.FILES.get("file")
    if f is None:
        return _error("No file", 400)
    if f.size > MAX_BYTES:
        return _error("The recording is too large", 413)
    data = f.read()
    seconds = audio_seconds(data)
    if seconds is None:
        return _error("Only M4A audio recordings", 415)
    if seconds > MAX_SECONDS + 1:  # recorders stop a fraction late
        return _error("The recording is longer than 30 seconds", 413)
    return JsonResponse({"voiceId": str(VoiceNote.objects.create(user=user, audio=data).pk)})


def _listener_allowed(user, note, order_id, office):
    if user.pk == note.user_id or (office and is_office(user)):
        return True
    order = Order.objects.select_related("rider").filter(pk=order_id, delivery_voice=note).first() if order_id else None
    return order is not None and may_hear_order(user, order, office)


def audio_response(request, data):
    """The recording, with byte ranges: the iOS player asks for them."""
    total, start, end, status = len(data), 0, len(data) - 1, 200
    wanted = re.fullmatch(r"bytes=(\d*)-(\d*)", request.headers.get("Range", ""))
    if wanted and any(wanted.groups()):
        first, last = wanted.groups()
        start = int(first) if first else max(total - int(last), 0)
        end = min(int(last), end) if first and last else end
        if start > end:
            return HttpResponse(status=416, headers={"Content-Range": f"bytes */{total}"})
        status = 206
    response = HttpResponse(data[start:end + 1], content_type="audio/mp4", status=status)
    response["Accept-Ranges"] = "bytes"
    response["Cache-Control"] = "private, no-store"
    if status == 206:
        response["Content-Range"] = f"bytes {start}-{end}/{total}"
    return response


@require_GET
def voice_listen(request, token):
    try:
        note_id, user_id, order_id, office = signing.loads(token, salt=SALT, max_age=settings.VOICE_URL_TTL)
    except (signing.BadSignature, ValueError):  # also an expired link, or one of the older shape
        return _error("Forbidden", 403)
    user = User.objects.filter(pk=user_id, is_active=True).first()
    note = VoiceNote.objects.filter(pk=note_id).first()
    if note is None or not enabled():
        return _error("Not found", 404)
    if user is None or not _listener_allowed(user, note, order_id, office):
        return _error("Forbidden", 403)
    return audio_response(request, bytes(note.audio))
