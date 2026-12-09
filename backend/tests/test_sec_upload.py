"""Image upload hardening: real decoding, metadata stripping, rate limit, and which files may become public images."""
import io

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.accounts.models import User
from apps.api import upload

from .conftest import PANJAKENT, token_for
from .test_office import SAVE_MERCHANT

LNG, LAT = PANJAKENT


@pytest.fixture
def staff(db):
    return User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss")


def _image(fmt="JPEG", size=(4, 2), exif=None):
    buf = io.BytesIO()
    kwargs = {"exif": exif} if exif else {}
    Image.new("RGB", size, "red").save(buf, fmt, **kwargs)
    return buf.getvalue()


def _post(client, user, data, name="a.jpg"):
    return client.post("/office/upload", {"file": SimpleUploadedFile(name, data, content_type="image/jpeg")},
                       HTTP_AUTHORIZATION=f"Bearer {token_for(user)}")


def test_jpeg_magic_without_an_image_is_rejected(client, staff, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    r = _post(client, staff, b"\xff\xd8\xff\xe0<script>alert(1)</script>")
    assert r.status_code == 415
    assert not (tmp_path / "office").exists()


def test_exif_is_stripped_and_orientation_applied(client, staff, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"
    exif[0x0112] = 6  # rotate 90 degrees clockwise to display
    exif.get_ifd(0x8825)[1] = "N"  # GPS block
    src = _image(size=(4, 2), exif=exif.tobytes())
    assert len(Image.open(io.BytesIO(src)).getexif()) > 0
    r = _post(client, staff, src)
    assert r.status_code == 200
    saved = next((tmp_path / "office").iterdir())
    with Image.open(saved) as img:
        assert len(img.getexif()) == 0
        assert img.size == (2, 4)


def test_oversized_dimensions_are_rejected(client, staff, settings, tmp_path, monkeypatch):
    settings.MEDIA_ROOT = str(tmp_path)
    monkeypatch.setattr(upload, "MAX_SIDE", 3)
    assert _post(client, staff, _image(size=(4, 2))).status_code == 415


def test_upload_is_rate_limited_per_user(client, staff, settings, tmp_path, monkeypatch):
    settings.MEDIA_ROOT = str(tmp_path)
    cache.clear()
    monkeypatch.setattr(upload, "RATE_LIMIT", 2)
    codes = [_post(client, staff, _image()).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_normal_upload_still_works(client, staff, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    cache.clear()
    for fmt, name in (("JPEG", "a.jpg"), ("PNG", "a.png"), ("WEBP", "a.webp")):
        r = _post(client, staff, _image(fmt), name)
        assert r.status_code == 200, fmt
        assert "/media/office/" in r.json()["url"]


def test_private_files_cannot_become_merchant_or_food_images(api, staff, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    (tmp_path / "riders").mkdir()
    (tmp_path / "riders" / "licence.jpg").write_bytes(_image())
    url = "http://testserver" + settings.MEDIA_URL + "riders/licence.jpg"
    err = api(SAVE_MERCHANT, {"i": {"name": "Pic", "address": "x", "latitude": LAT, "longitude": LNG, "image": url}},
              token=token_for(staff), expect_errors=True)
    assert err["errors"][0]["extensions"]["code"] == "BAD_USER_INPUT"
