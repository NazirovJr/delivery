# Dastras backend

Python backend for the Dastras delivery service in Panjakent. It serves the
GraphQL API that the MIT-licensed Enatega customer, rider (courier) and store
(merchant) apps call, so those apps can run on our own server. The Django admin
is the back office.

Status (5 Dec 2026): phase 1 build. All 104 operations the three apps call in
multi-vendor mode are implemented and tested against the apps' own GraphQL
documents. The Docker setup runs a full order over HTTPS in CI
(`tools/smoke_test.py`). Not yet run against the real apps on a phone, not yet
connected to real SMS or push providers.

## What is in here

| Part | Where | Notes |
|---|---|---|
| GraphQL schema | `apps/api/schema.graphql` | Field names follow the Enatega apps exactly |
| Resolvers | `apps/api/resolvers/` | `customer.py`, `rider.py`, `store.py`, `catalog.py`, `config.py`, `subscriptions.py` |
| Order rules | `apps/orders/services.py` | Prices are recalculated on the server; app totals are ignored |
| Order states | `apps/orders/models.py` | django-fsm-2: PENDING, ACCEPTED, ASSIGNED, PICKED, DELIVERED, CANCELLED, CANCELLEDBYREST |
| Sessions | `apps/api/auth.py`, [docs/auth.md](docs/auth.md) | Short access JWT, rotating refresh token, office claim |
| Live updates | `apps/api/ws.py`, `apps/api/pubsub.py` | Websocket on `/graphql`, Redis pub/sub |
| SMS codes | `apps/accounts/otp.py`, `apps/accounts/sms.py` | OsonSMS, BudgetSMS fallback, console for development |
| Push | `apps/accounts/push.py` | Expo push service (the apps register Expo tokens) |
| Money | `apps/delivery/wallet.py` | Courier and merchant earnings, cash a courier still holds |
| Back office | `*/admin.py` | Django admin with django-unfold |
| App contract | `contract/` | Every operation the apps send, extracted by `tools/extract_enatega_ops.py` |

## Run locally

Needs Python 3.12+, PostgreSQL 16 with PostGIS, Redis, GDAL.

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # set DATABASE_URL and REDIS_URL for local services
python manage.py migrate
python manage.py compilemessages --ignore=.venv
python manage.py seed_demo    # demo zone, merchant, courier, logins
uvicorn config.asgi:application --reload --port 8000
celery -A config worker -l info   # timed jobs (merchant SMS reminder)
celery -A config beat -l info     # schedule: lost-reminder sweep, daily cleanup
```

- API and websocket: `http://localhost:8000/graphql`
- Back office: `http://localhost:8000/admin/`
- With `SMS_BACKEND=console` the sign-in code is printed in the server log.

## Demo in one command

With Docker installed, on any computer:

```sh
./demo.sh          # start: builds, migrates, adds sample Panjakent data
./demo.sh logs     # follow the logs (SMS codes are printed here)
./demo.sh stop     # stop, keep the data
./demo.sh reset    # stop and delete the demo data
```

It serves plain HTTP on port 8000, so phones on the same Wi-Fi can use it:
set `EXPO_PUBLIC_API_URL=http://<computer IP>:8000` in the app's `.env`. The
sample data (`seed_demo --full`) has 6 merchants with menus in Russian and
Tajik, 3 couriers, customers, the coupon `DASTRAS10` and two weeks of orders,
so the dashboard and the money report have something to show. Logins are
printed at the end. Not for a real server: use the section below.

## Run with Docker (one server)

```bash
cp .env.example .env   # fill in secrets, domain, SMS and push settings
docker compose up -d --build
docker compose exec web python manage.py createsuperuser
```

Caddy gets HTTPS certificates for `API_DOMAIN` automatically. Full
step-by-step guide, backups and updates: [docs/deploy.md](docs/deploy.md).

Office staff guide (Russian), daily work in the admin and the money report: [docs/office-guide-ru.md](docs/office-guide-ru.md).

## Tests

```bash
pytest                                  # 14 tests incl. full order flow and every app operation
python tools/validate_contract.py       # schema check against all app documents
python tools/extract_enatega_ops.py --check ../apps contract   # committed contract matches the apps
ruff check .
```

After changing a GraphQL document in `apps/`, regenerate the contract and commit it
(CI fails if `contract/` is stale):

```bash
python tools/extract_enatega_ops.py ../apps contract   # needs graphql-core
python tools/validate_contract.py
```

## Decisions made in this build

- **Courier dispatch:** as in the Enatega apps, a new order is offered to all
  online couriers in its zone and the first to accept gets it. Operators can
  reassign in the admin by changing the order's courier.
- **Sign-in:** customers use phone + SMS code. Couriers and merchants keep the
  username and password their apps ask for; staff create those accounts.
- **Delivery fee:** the same formula the customer app uses (flat fee or rate x
  straight-line km), set in Platform settings. Merchant tax % is per merchant.
- **Money:** TJS with 2 decimals. Cash on delivery only.
- **Languages:** API messages in Russian (default) or Tajik (`X-App-Language: tg`).
  Admin labels in Russian. Tajik text was machine-written and needs review.
- **Input objects** are GraphQL scalars validated in Python, so a key the app
  adds or drops never breaks a request.

The apps are in `../apps`; see `../apps/README.md`.
