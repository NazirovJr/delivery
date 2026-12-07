"""Image upload for the office app: POST /office/upload, multipart field `file`, staff bearer token."""
import uuid

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .auth import user_from_authorization

MAX_BYTES = 5 * 1024 * 1024


def _image_type(head):
    """File type by its first bytes, not by what the client says it is."""
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def _error(message, status):
    return JsonResponse({"error": message}, status=status)


@csrf_exempt
@require_POST
def office_upload(request):
    user, _claims = user_from_authorization(request.headers.get("Authorization"))
    if user is None or not user.is_staff or not user.has_perm("catalog.change_restaurant"):
        return _error("Forbidden", 403)
    f = request.FILES.get("file")
    if f is None:
        return _error("No file", 400)
    if f.size > MAX_BYTES:
        return _error("The image is larger than 5 MB", 413)
    data = f.read()
    ext = _image_type(data[:12])
    if ext is None:
        return _error("Only JPEG, PNG or WebP images", 415)
    name = default_storage.save(f"office/{uuid.uuid4().hex}.{ext}", ContentFile(data))
    url = default_storage.url(name)
    if not url.startswith("http"):
        base = settings.PUBLIC_BASE_URL.rstrip("/") or request.build_absolute_uri("/").rstrip("/")
        url = base + url
    return JsonResponse({"url": url})
