"""Lighter images (compress_image, save signal, recompress_images) and the public menu page /m/<slug>/."""
import io
from io import StringIO

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import connection
from django.test.utils import CaptureQueriesContext
from PIL import Image

from apps.accounts.models import User
from apps.catalog.models import Category, Food, Variation
from apps.core.images import compress_image

from .conftest import token_for


def _img(fmt="JPEG", size=(8, 8), mode="RGB", color="red", noise=False, **kw):
    img = Image.new(mode, size, color)
    if noise:
        img.putdata([(i * 7 % 256, i * 13 % 256, i * 29 % 256) for i in range(size[0] * size[1])])
    buf = io.BytesIO()
    img.save(buf, fmt, **kw)
    return buf.getvalue()


# ---------- images ----------

def test_big_image_is_shrunk():
    data, ext = compress_image(_img(size=(3000, 2000)))
    out = Image.open(io.BytesIO(data))
    assert ext == "jpg" and out.size == (1280, 853) and out.format == "JPEG"


def test_exif_orientation_applied_and_metadata_dropped():
    exif = Image.Exif()
    exif[0x0112] = 6
    exif[0x010F] = "Maker"
    data, _ext = compress_image(_img(size=(40, 20), exif=exif.tobytes()))
    out = Image.open(io.BytesIO(data))
    assert out.size == (20, 40) and len(out.getexif()) == 0


def test_transparent_png_stays_png_and_opaque_png_becomes_jpeg():
    data, ext = compress_image(_img("PNG", mode="RGBA", color=(255, 0, 0, 0)))
    assert ext == "png" and Image.open(io.BytesIO(data)).mode == "RGBA"
    assert compress_image(_img("PNG"))[1] == "jpg"
    assert compress_image(_img("PNG"), keep_format=True)[1] == "png"


def test_not_an_image_is_rejected():
    with pytest.raises(ValueError):
        compress_image(b"<script>alert(1)</script>")
    with pytest.raises(ValueError):
        compress_image(_img("GIF"))


def test_new_upload_is_compressed_on_save_and_saved_file_is_left_alone(restaurant, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    restaurant.image = SimpleUploadedFile("cover.png", _img("PNG", size=(2000, 1000)), content_type="image/png")
    restaurant.save()
    restaurant.refresh_from_db()
    assert restaurant.image.name.endswith(".jpg")
    path = tmp_path / restaurant.image.name
    assert max(Image.open(path).size) == 1280
    before = path.stat().st_mtime_ns, path.stat().st_size
    restaurant.name = "Renamed"
    restaurant.save()
    assert (path.stat().st_mtime_ns, path.stat().st_size) == before


def test_banner_that_is_not_a_picture_is_stored_as_is(db, settings, tmp_path):
    from apps.core.models import Banner

    settings.MEDIA_ROOT = str(tmp_path)
    b = Banner.objects.create(title="v", file=SimpleUploadedFile("clip.mp4", b"\x00\x00\x00 ftypmp42"))
    assert (tmp_path / b.file.name).read_bytes() == b"\x00\x00\x00 ftypmp42"


def test_recompress_images_is_idempotent_and_keeps_names(restaurant, menu, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    big = _img(size=(2600, 1800), noise=True, quality=95)
    (tmp_path / "foods").mkdir(exist_ok=True)
    (tmp_path / "foods" / "big.jpg").write_bytes(big)
    small = _img(size=(100, 100))
    (tmp_path / "foods" / "small.jpg").write_bytes(small)
    food = menu["food"]
    food.image = "foods/big.jpg"
    food.save()
    Food.objects.create(category=food.category, title="Small", image="foods/small.jpg")

    out = StringIO()
    call_command("recompress_images", "--dry-run", stdout=out)
    assert "foods/big.jpg" in out.getvalue() and "foods/small.jpg" not in out.getvalue()
    assert (tmp_path / "foods" / "big.jpg").read_bytes() == big

    call_command("recompress_images", stdout=StringIO())
    path = tmp_path / "foods" / "big.jpg"
    assert path.stat().st_size < len(big) and max(Image.open(path).size) == 1280
    assert (tmp_path / "foods" / "small.jpg").read_bytes() == small
    food.refresh_from_db()
    assert food.image.name == "foods/big.jpg"

    after = path.read_bytes()
    out = StringIO()
    call_command("recompress_images", stdout=out)
    assert path.read_bytes() == after and out.getvalue().startswith("shrunk 0 files")


# ---------- menu page ----------

@pytest.fixture(autouse=True)
def _fresh_cache():
    cache.clear()


def test_menu_page_renders_active_merchant(client, restaurant, menu, config, settings):
    settings.PUBLIC_BASE_URL = ""
    settings.CUSTOMER_APP_URL = "https://play.example/dastras"
    config.office_phone = "+992 92 000 0000"
    config.save()
    Variation.objects.create(food=menu["food"], title="Big", price=40)
    Food.objects.create(category=menu["food"].category, title="Secret dish", is_active=False)
    Food.objects.create(category=menu["food"].category, title="Gone dish", is_out_of_stock=True)

    r = client.get(f"/m/{restaurant.slug}/")
    html = r.content.decode()
    assert r.status_code == 200
    assert "Oshkhona Markazi" in html and "Osh plov" in html and "Secret dish" not in html
    assert "от 25" in html and "смн" in html
    assert "закончилось" in html
    assert f'href="dastras://restaurant/{restaurant.pk}"' in html
    assert 'href="https://play.example/dastras"' in html and 'href="tel:+992920000000"' in html
    assert 'property="og:title"' in html and 'property="og:url" content="http://testserver/m/oshkhona-markazi/"' in html
    assert "Открыто" in html


def test_menu_page_buttons_and_og_image(client, restaurant, settings):
    restaurant.image = SimpleUploadedFile("c.jpg", _img(), content_type="image/jpeg")
    restaurant.save()
    html = client.get(f"/m/{restaurant.slug}/").content.decode()
    assert "Скачать" not in html and "tel:" not in html
    assert 'property="og:image" content="http://testserver/media/restaurants/' in html
    assert 'loading="lazy"' in html


def test_menu_page_language_switch(client, restaurant):
    assert "Вақти корӣ" in client.get(f"/m/{restaurant.slug}/?lang=tg").content.decode()
    assert "Opening hours" in client.get(f"/m/{restaurant.slug}/?lang=en").content.decode()


def test_menu_page_404_and_id_redirect(client, restaurant):
    assert client.get("/m/nope/").status_code == 404
    assert client.get("/m/99999/").status_code == 404
    r = client.get(f"/m/{restaurant.pk}/?lang=tg")
    assert r.status_code == 301 and r["Location"] == f"/m/{restaurant.slug}/?lang=tg"
    restaurant.is_active = False
    restaurant.save()
    cache.clear()
    assert client.get(f"/m/{restaurant.slug}/").status_code == 404
    assert client.get(f"/m/{restaurant.pk}/").status_code == 404


def test_menu_page_query_count_is_fixed(client, restaurant, menu):
    def queries():
        cache.clear()
        with CaptureQueriesContext(connection) as ctx:
            assert client.get(f"/m/{restaurant.slug}/").status_code == 200
        return len(ctx.captured_queries)

    small = queries()
    for i in range(6):
        cat = Category.objects.create(restaurant=restaurant, title=f"C{i}")
        for j in range(3):
            f = Food.objects.create(category=cat, title=f"F{i}{j}")
            Variation.objects.create(food=f, title="a", price=1)
            Variation.objects.create(food=f, title="b", price=2)
    assert queries() == small and small <= 6


def test_share_url_in_graphql(api, restaurant, store_user, settings):
    settings.PUBLIC_BASE_URL = "https://api.example.tj/"
    tok = token_for(store_user, rid=restaurant.pk)
    got = api("{ restaurant(slug:\"%s\") { shareUrl } }" % restaurant.slug, token=tok)["restaurant"]
    assert got["shareUrl"] == "https://api.example.tj/m/oshkhona-markazi/"
    staff = User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF, name="Boss")
    office = api("{ officeMerchant(id:%s) { shareUrl } }" % restaurant.pk, token=token_for(staff))["officeMerchant"]
    assert office["shareUrl"] == "https://api.example.tj/m/oshkhona-markazi/"
    settings.PUBLIC_BASE_URL = ""
    assert api("{ officeMerchant(id:%s) { shareUrl } }" % restaurant.pk, token=token_for(staff))["officeMerchant"]["shareUrl"] is None
