# ADR-0012: Address search goes through a Google Maps proxy on the server, admin maps use OSM

Status: Accepted

## Context

Apps on `react-native-maps` need Google Maps keys: without them the map screens are empty. The admin is
built on OSM (`docs/plan.md`, section 3). Google keys need a payment card attached and a
restriction by bundle id (section 4, item 6); the option of OSM tiles in the apps is kept as a fallback.
Nominatim is weak for Panjakent, so text addresses are not relied on: an address is a pin plus a landmark
and a comment (section 5). The reason for choosing a server proxy is not recorded in the documents; the code shows that
the server key does not get into logs and error messages.

## Decision

- A REST proxy `/maps/*` for address search in the customer app: `reverse_geocode`, `autocomplete`,
  `place_details` in `backend/apps/core/maps.py`. The request to Google is made by `_google` with the key
  `GOOGLE_MAPS_SERVER_API_KEY` and the timeout `GOOGLE_MAPS_TIMEOUT`; answers are cached for a day (`_cached`);
  the limit is `RATE_LIMIT` per minute per address, and `GOOGLE_MAPS_DAILY_LIMIT` calls to Google per day.
- Without a key nothing goes out: reverse geocoding answers with the delivery zone, and search with an empty result.
- The live courier map in the admin takes OpenStreetMap tiles: `OSM_TILES` and `LIVE_MAP_TILES` in
  `backend/apps/core/courier_map.py`.

## Consequences

- The Google key for search is stored on the server, not in the app; the map keys in the apps are set separately through EAS.
- This is the only place where a request handler calls an external service (an exception to P4).
- Heavy use of OSM tiles in the office needs its own tile server through `LIVE_MAP_TILES`.
- Known debt: `core/maps.py` imports `apps.api.views.client_ip` (P8).

## When to revisit

If the Google keys turn out to be expensive or inconvenient: connect OSM tiles in `react-native-maps` through
`UrlTile`, and keep address choice as a pin (`docs/plan.md`, section 5).

## Related

- Principles: P4, P8 ([`principles.md`](../principles.md)); [`security.md`](../security.md), section 5.
- [`overview.md`](../overview.md); [`docs/plan.md`](../../plan.md), sections 3–5, 9.
