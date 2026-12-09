"""Image upload for the office app: POST /office/upload, multipart field `file`, staff bearer token."""
import io
import uuid

from django.conf import settings
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from PIL import Image, ImageOps

from .auth import user_from_authorization

UPLOAD_PREFIX = "office/"
MAX_BYTES = 5 * 1024 * 1024
MAX_SIDE = 6000  # pixels per side
MAX_PIXELS = 24_000_000
RATE_LIMIT = 30  # uploads per user per window
RATE_WINDOW = 10 * 60  # seconds
SAVE_FORMAT = {"jpg": "JPEG", "png": "PNG", "webp": "WEBP"}


def _image_type(head):
    """File type by its first bytes, not by what the client says it is."""
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def _clean(data, ext):
    """Decode the image, drop EXIF and other metadata, apply the orientation; None if it is not a real image."""
    try:
        with Image.open(io.BytesIO(data)) as probe:
            w, h = probe.size
            if w > MAX_SIDE or h > MAX_SIDE or w * h > MAX_PIXELS:
                return None
            probe.verify()
        with Image.open(io.BytesIO(data)) as img:
            if img.format != SAVE_FORMAT[ext]:
                return None
            img = ImageOps.exif_transpose(img)
            if ext == "jpg" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            out = io.BytesIO()
            img.save(out, SAVE_FORMAT[ext], **({"quality": 90} if ext != "png" else {}))
            return out.getvalue()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        return None


def _throttled(user):
    key = f"office-upload:{user.pk}"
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
def office_upload(request):
    user, claims = user_from_authorization(request.headers.get("Authorization"))
    if user is None or not user.is_staff or not claims.get("office") or not user.has_perm("catalog.change_restaurant"):
        return _error("Forbidden", 403)
    if _throttled(user):
        return _error("Too many uploads, try again later", 429)
    f = request.FILES.get("file")
    if f is None:
        return _error("No file", 400)
    if f.size > MAX_BYTES:
        return _error("The image is larger than 5 MB", 413)
    data = f.read()
    ext = _image_type(data[:12])
    if ext is None:
        return _error("Only JPEG, PNG or WebP images", 415)
    data = _clean(data, ext)
    if data is None:
        return _error("The file is not a valid image", 415)
    name = default_storage.save(f"{UPLOAD_PREFIX}{uuid.uuid4().hex}.{ext}", ContentFile(data))
    url = default_storage.url(name)
    if not url.startswith("http"):
        base = settings.PUBLIC_BASE_URL.rstrip("/") or request.build_absolute_uri("/").rstrip("/")
        url = base + url
    return JsonResponse({"url": url})
