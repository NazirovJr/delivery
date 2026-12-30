"""Voice note "how to find my house": flag, upload checks, who may listen, and deletion."""
import struct
from datetime import timedelta
from types import SimpleNamespace

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from apps.accounts.models import User, VoiceNote
from apps.api import serializers as S
from apps.api import voice as api_voice
from apps.api.auth import Ctx
from apps.catalog.models import Food
from apps.delivery.models import Rider
from apps.orders import services, voice
from apps.orders.models import Order

from .conftest import PANJAKENT, token_for

LNG, LAT = PANJAKENT


def box(kind, body):
    return struct.pack(">I4s", len(body) + 8, kind) + body


def m4a(seconds=5, handler=b"soun", brand=b"M4A ", padding=10):
    hdlr = box(b"hdlr", bytes(8) + handler + bytes(12))
    mvhd = box(b"mvhd", bytes(12) + struct.pack(">II", 1000, int(seconds * 1000)) + bytes(80))
    moov = box(b"moov", mvhd + box(b"trak", box(b"mdia", hdlr)))
    return box(b"ftyp", brand + bytes(4) + brand) + box(b"mdat", bytes(padding)) + moov


@pytest.fixture
def on(config):
    config.voice_landmark_enabled = True
    config.save()
    return config


def upload(client, user, data=None):
    headers = {"HTTP_AUTHORIZATION": f"Bearer {token_for(user)}"} if user else {}
    f = SimpleUploadedFile("note.m4a", m4a() if data is None else data, content_type="audio/mp4")
    return client.post("/voice/upload", {"file": f}, **headers)


SAVE = """mutation($a: AddressInput!) { %s(addressInput: $a) { addresses { _id voiceUrl } } }"""


def save_address(api, user, voice_id=None, address_id=None):
    data = {"deliveryAddress": "Home", "details": "", "latitude": str(LAT), "longitude": str(LNG)}
    if voice_id is not None:
        data["voiceId"] = voice_id
    if address_id:
        data["_id"] = address_id
    name = "editAddress" if address_id else "createAddress"
    return api(SAVE % name, {"a": data}, token=token_for(user))[name]["addresses"][0]


def place(user, restaurant, address_id):
    food = Food.objects.get(category__restaurant=restaurant)
    return services.place_order(
        user, restaurant_id=restaurant.pk, payment_method="COD", is_picked_up=False,
        order_input=[{"food": food.pk, "variation": food.variations.first().pk, "quantity": 3}],
        address={"_id": address_id, "latitude": LAT, "longitude": LNG, "deliveryAddress": "Home"})


def heard_by(order, user):
    """The `voiceUrl` of the order's address as this viewer would get it from any query."""
    field = S.order(Order.objects.get(pk=order.pk))["deliveryAddress"]["voiceUrl"]
    return field(SimpleNamespace(context=Ctx(user=user, claims={"office": user.is_staff},
                                        base_url="http://testserver/")))


def path(url):
    return url[url.index("/voice/"):]


@pytest.fixture
def recorded(client, api, on, customer):
    note = upload(client, customer).json()["voiceId"]
    return save_address(api, customer, note)


@pytest.fixture
def ordered(recorded, customer, restaurant):
    return place(customer, restaurant, recorded["_id"])


def test_flag_off_refuses_and_hides(client, api, config, customer, restaurant):
    assert upload(client, customer).status_code == 403
    assert not api("{ configuration { voiceLandmarkEnabled } }")["configuration"]["voiceLandmarkEnabled"]
    config.voice_landmark_enabled = True
    config.save()
    saved = save_address(api, customer, upload(client, customer).json()["voiceId"])
    url = saved["voiceUrl"]
    config.voice_landmark_enabled = False
    config.save()
    assert save_address(api, customer, address_id=saved["_id"])["voiceUrl"] is None
    assert client.get(path(url)).status_code == 404
    assert place(customer, restaurant, saved["_id"]).delivery_voice_id is None


def test_upload_accepts_only_a_short_small_audio_of_a_customer(client, on, customer, rider):
    assert upload(client, None).status_code == 403
    assert upload(client, rider.user).status_code == 403
    for wrong in (b"ID3 not an mp4", b"\x00\x00\x00\x18ftypM4A ", m4a(handler=b"vide"), m4a(brand=b"qt  ")):
        assert upload(client, customer, wrong).status_code == 415
    assert upload(client, customer, m4a(seconds=40)).status_code == 413
    assert upload(client, customer, m4a(padding=api_voice.MAX_BYTES)).status_code == 413
    assert not VoiceNote.objects.exists()


def test_upload_is_rate_limited(client, on, customer, monkeypatch):
    monkeypatch.setattr(api_voice, "RATE_LIMIT", 1)
    assert upload(client, customer).status_code == 200
    assert upload(client, customer).status_code == 429


def test_owner_listens_with_byte_ranges_and_no_one_elses_note_is_attached(client, api, recorded, customer):
    r = client.get(path(recorded["voiceUrl"]))
    assert (r.status_code, r["Content-Type"], r.content) == (200, "audio/mp4", m4a())
    part = client.get(path(recorded["voiceUrl"]), HTTP_RANGE="bytes=4-7")
    assert (part.status_code, part.content) == (206, b"ftyp")
    stranger = User.objects.create(username="+992900000031", phone="+992900000031", role=User.Role.CUSTOMER)
    body = api(SAVE % "createAddress", {"a": {"deliveryAddress": "x", "latitude": str(LAT), "longitude": str(LNG),
                                             "voiceId": str(VoiceNote.objects.get().pk)}},
               token=token_for(stranger), expect_errors=True)
    assert body["errors"]


def test_the_link_is_signed_and_expires(client, recorded, settings):
    url = path(recorded["voiceUrl"])
    assert client.get(url + "x").status_code == 403
    settings.VOICE_URL_TTL = timedelta(seconds=-1)
    assert client.get(url).status_code == 403


def test_only_the_courier_of_the_running_order_hears_it(client, api, ordered, rider, customer, zone, restaurant):
    other = Rider.objects.create(zone=zone, available=True, user=User.objects.create(
        username="rider2", role=User.Role.RIDER, phone="+992900000021"))
    store = restaurant.staff.get()
    services.merchant_accept(ordered.pk, restaurant, store, 10)
    services.staff_assign(ordered.pk, rider, None)
    url = heard_by(ordered, rider.user)
    mine = api("{ riderOrders { deliveryAddress { voiceUrl } } }", token=token_for(rider.user))["riderOrders"]
    assert mine[0]["deliveryAddress"]["voiceUrl"]
    assert client.get(path(url)).status_code == 200
    assert heard_by(ordered, other.user) is None
    assert heard_by(ordered, store) is None
    office = User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF)
    assert client.get(path(heard_by(ordered, office))).status_code == 200

    services.rider_set_status(ordered.pk, rider, rider.user, "PICKED")
    services.rider_set_status(ordered.pk, rider, rider.user, "DELIVERED")
    assert heard_by(ordered, rider.user) is None
    assert client.get(path(url)).status_code == 403  # a link issued earlier dies with the order
    assert heard_by(ordered, customer)


def test_a_new_recording_does_not_change_a_running_order(client, api, ordered, customer):
    old = ordered.delivery_voice_id
    new = upload(client, customer).json()["voiceId"]
    save_address(api, customer, new, address_id=str(customer.addresses.get().pk))
    assert Order.objects.get(pk=ordered.pk).delivery_voice_id == old
    assert VoiceNote.objects.count() == 2


def test_removing_or_deleting_the_address_deletes_the_note(client, api, recorded, customer):
    assert save_address(api, customer, "", address_id=recorded["_id"])["voiceUrl"] is None
    assert not VoiceNote.objects.exists()
    saved = save_address(api, customer, upload(client, customer).json()["voiceId"], address_id=recorded["_id"])
    api("mutation($id: ID!) { deleteAddress(id: $id) { _id } }", {"id": saved["_id"]}, token=token_for(customer))
    assert not VoiceNote.objects.exists()


def test_account_deletion_deletes_the_note(ordered, customer):
    services.deactivate_account(customer)
    assert not VoiceNote.objects.exists()


def test_purge_after_the_order_ended_and_of_orphans(client, ordered, customer):
    unsaved = upload(client, customer).json()["voiceId"]
    customer.addresses.all().delete()  # the running order still needs its note
    now = timezone.now()
    voice.purge(now + timedelta(days=2))
    assert [n.pk for n in VoiceNote.objects.all()] == [ordered.delivery_voice_id]
    assert int(unsaved) != ordered.delivery_voice_id
    services.customer_cancel(ordered.pk, customer)
    voice.purge(now + timedelta(days=29))
    assert VoiceNote.objects.exists()
    voice.purge(now + timedelta(days=32))
    assert not VoiceNote.objects.exists()


def test_the_admin_order_page_plays_it(client, ordered):
    client.force_login(User.objects.create_superuser("boss", password="boss-pass-1", role=User.Role.STAFF))
    page = client.get(f"/admin/orders/order/{ordered.pk}/change/").content.decode()
    url = f"/admin/orders/order/{ordered.pk}/voice/"
    assert f'src="{url}"' in page
    assert client.get(url).content == m4a()
    client.logout()
    assert client.get(url).status_code == 302
