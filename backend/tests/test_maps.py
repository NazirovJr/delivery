from unittest import mock

import pytest
import requests
from django.core.cache import cache

LL = {"latitude": "39.4950", "longitude": "67.6093"}


def get(client, path, **params):
    return client.get(f"/maps/{path}", params)


@pytest.fixture
def client(api):
    return api.client


@pytest.fixture
def key(settings):
    settings.GOOGLE_MAPS_SERVER_API_KEY = "secret-key"


def fake_google(body):
    r = mock.Mock()
    r.json.return_value = body
    r.raise_for_status.return_value = None
    return mock.patch("apps.core.maps.requests.get", return_value=r)


def test_reverse_in_zone(client, zone):
    r = get(client, "reverse-geocode", **LL, language="ru")
    assert r.status_code == 200
    assert r.json() == {"data": {"status": "OK", "formattedAddress": "Panjakent, 39.4950, 67.6093",
                                 "city": "Panjakent"}}


def test_reverse_outside_zone(client, zone):
    r = get(client, "reverse-geocode", latitude="10", longitude="10")
    assert r.json() == {"data": {"status": "ZERO_RESULTS"}}


@pytest.mark.parametrize("params", [
    {"latitude": "abc", "longitude": "1"}, {"latitude": "91", "longitude": "1"},
    {"latitude": "1", "longitude": "181"}, {"latitude": "nan", "longitude": "1"}, {"longitude": "1"},
])
def test_reverse_validation(client, params):
    r = get(client, "reverse-geocode", **params)
    assert r.status_code == 400
    assert r.json()["error"]["message"]


def test_autocomplete_without_key(client):
    r = get(client, "autocomplete", input="Panj", language="en", types="geocode")
    assert r.json() == {"data": {"status": "ZERO_RESULTS", "predictions": []}}


def test_autocomplete_validation(client):
    assert get(client, "autocomplete").status_code == 400
    assert get(client, "autocomplete", input="x" * 201).status_code == 400
    assert get(client, "autocomplete", input="a", types="bogus").status_code == 400


def test_place_details_without_key(client):
    r = get(client, "place-details", placeId="abc")
    assert r.status_code == 404
    assert r.json()["error"]["message"]
    assert get(client, "place-details").status_code == 400


def test_post_not_allowed(client):
    assert client.post("/maps/autocomplete").status_code == 405


def test_rate_limit(client):
    cache.clear()
    with mock.patch("apps.core.maps.RATE_LIMIT", 2):
        codes = [get(client, "autocomplete", input="a").status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_reverse_with_key_cached(client, key):
    body = {"status": "OK", "results": [{"formatted_address": "Street 1, Panjakent", "address_components": [
        {"long_name": "Panjakent", "types": ["locality"]}]}]}
    with fake_google(body) as m:
        r1 = get(client, "reverse-geocode", **LL)
        r2 = get(client, "reverse-geocode", **LL)
    assert r1.json() == {"data": {"status": "OK", "formattedAddress": "Street 1, Panjakent", "city": "Panjakent"}}
    assert r2.json() == r1.json()
    assert m.call_count == 1
    assert m.call_args.kwargs["params"]["key"] == "secret-key"


def test_autocomplete_with_key(client, key):
    body = {"status": "OK", "predictions": [{"place_id": "p1", "description": "Panjakent"}]}
    with fake_google(body):
        r = get(client, "autocomplete", input="Panj")
    assert r.json() == {"data": {"status": "OK", "predictions": [
        {"id": "p1", "placeId": "p1", "description": "Panjakent"}]}}


def test_place_details_with_key(client, key):
    body = {"status": "OK", "result": {"geometry": {"location": {"lat": 39.5, "lng": 67.6}},
                                       "formatted_address": "Panjakent", "name": "Center"}}
    with fake_google(body):
        r = get(client, "place-details", placeId="p1")
    assert r.json() == {"data": {"status": "OK", "result": {
        "geometry": {"location": {"lat": 39.5, "lng": 67.6}}, "formatted_address": "Panjakent", "name": "Center"}}}


def test_place_not_found_and_upstream_down(client, key):
    with fake_google({"status": "NOT_FOUND"}):
        assert get(client, "place-details", placeId="zz").status_code == 404
    with mock.patch("apps.core.maps.requests.get", side_effect=requests.ConnectionError("boom")):
        assert get(client, "autocomplete", input="Panj2").status_code == 502
