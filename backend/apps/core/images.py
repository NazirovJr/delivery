"""Lighter pictures for slow mobile networks: shrink, re-encode, drop metadata."""
import io
import os

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

MAX_SIDE = 1280
JPEG_QUALITY = 80
HEAVY_BYTES = 300 * 1024  # recompress_images touches only files above this size or MAX_SIDE
_EXT = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}

# model -> image fields compressed on the first save of a new file
COMPRESSED_FIELDS = {
    "catalog.Food": ("image",),
    "catalog.Restaurant": ("image", "logo"),
    "catalog.Category": ("image",),
    "core.ShopType": ("image",),
    "core.Cuisine": ("image",),
    "core.Banner": ("file",),
}


def _has_alpha(img):
    return img.mode in ("RGBA", "LA", "PA") or "transparency" in img.info


def compress_image(data, keep_format=False):
    """(bytes, extension) of the lightened image; ValueError if `data` is not a JPEG, PNG or WebP picture.

    A PNG with transparency stays PNG, one without becomes JPEG unless keep_format is set."""
    try:
        with Image.open(io.BytesIO(data)) as src:
            fmt = src.format
            if fmt not in _EXT:
                raise ValueError("unsupported image format")
            img = ImageOps.exif_transpose(src)
            alpha = _has_alpha(img)
            img.load()
        if img.mode not in ("RGB", "RGBA", "L", "LA"):
            img = img.convert("RGBA" if alpha else "RGB")
        img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
        if fmt == "PNG" and not alpha and not keep_format:
            fmt = "JPEG"
        out = io.BytesIO()
        if fmt == "PNG":
            img.save(out, "PNG", optimize=True)
        elif fmt == "WEBP":
            img.save(out, "WEBP", quality=JPEG_QUALITY)
        else:
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            img.save(out, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
        return out.getvalue(), _EXT[fmt]
    except (OSError, SyntaxError, Image.DecompressionBombError) as e:
        raise ValueError("not a valid image") from e


def compress_new_upload(sender, instance, **kwargs):
    """pre_save: shrink files just assigned to the model's image fields; saved files are left alone."""
    for name in COMPRESSED_FIELDS[sender._meta.label]:
        f = getattr(instance, name)
        if not f or f._committed:
            continue
        try:
            f.file.seek(0)
            data, ext = compress_image(f.file.read())
        except (ValueError, OSError):
            continue  # not a picture (a banner may be anything): store as uploaded
        f.name = f"{os.path.splitext(f.name)[0]}.{ext}"
        f.file = ContentFile(data, name=f.name)
